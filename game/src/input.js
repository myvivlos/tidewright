import { ABILITIES, LAYOUT } from './config.js';
import { getReachable, previewAction, tileAt, unitAt } from './rules.js';
import { UI_RECTS } from './render.js';
import { endTurn, getActiveUnit, moveUnit, useAbility } from './state.js';

function toLogical(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / LAYOUT.W, rect.height / LAYOUT.H);
  const viewW = LAYOUT.W * scale;
  const viewH = LAYOUT.H * scale;
  const offX = rect.left + (rect.width - viewW) / 2;
  const offY = rect.top + (rect.height - viewH) / 2;
  return {
    x: (clientX - offX) / scale,
    y: (clientY - offY) / scale,
  };
}

function inRect(pt, r) {
  return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
}

function boardTileAt(pt) {
  const b = LAYOUT.board;
  const gx = Math.floor((pt.x - b.x) / b.tileW);
  const gy = Math.floor((pt.y - b.y) / b.tileH);
  if (gx < 0 || gx >= b.cols || gy < 0 || gy >= b.rows) return null;
  return { x: gx, y: gy };
}

export function createInput(canvas, hooks) {
  function actOnTile(state, tx, ty) {
    if (state.screen !== 'play') return;
    const actor = getActiveUnit(state);
    if (!actor || actor.team !== 'player') return;

    const ab = ABILITIES[state.selectedAbility];
    const target = unitAt(state.units, tx, ty);
    const tile = tileAt(state.map, tx, ty);
    const reach = !actor.moved ? getReachable(state.map, state.units, actor) : new Map();
    const fk = `${tx},${ty}`;

    const wantAbility = !actor.acted && (
      (ab.target === 'self' && tx === actor.x && ty === actor.y) ||
      (ab.target === 'enemy' && target && target.team === 'enemy') ||
      (ab.target === 'ally' && target && target.team === 'player') ||
      (ab.id === 'flare' && (actor.moved || Boolean(target) || Boolean(tile?.haze) || !reach.has(fk)))
    );

    if (wantAbility) {
      const res = useAbility(state, actor.id, ab.id, tx, ty);
      if (res.ok) {
        hooks.onAbility(ab.id, res.outcome, state);
        if (state.screen === 'play') endTurn(state);
        return;
      }
      hooks.onInvalid(res.reason);
      return;
    }

    if (!actor.moved && reach.has(fk)) {
      const res = moveUnit(state, actor.id, tx, ty);
      if (res.ok) hooks.onMove(res.splash);
    } else if (!actor.acted && ab) {
      const pv = previewAction(state, actor, ab.id, tx, ty);
      hooks.onInvalid(pv.reason);
    }
  }

  function selectAbilityIndex(state, index) {
    const actor = getActiveUnit(state);
    if (!actor || actor.team !== 'player' || actor.acted) return;
    const id = actor.abilities[index];
    if (!id) return;
    if (id === 'guard' && state.selectedAbility === 'guard') {
      actOnTile(state, actor.x, actor.y);
      return;
    }
    state.selectedAbility = id;
    hooks.onSelect(id);
  }

  canvas.addEventListener('mousemove', (e) => {
    const state = hooks.getState();
    if (state.screen !== 'play') return;
    const pt = toLogical(canvas, e.clientX, e.clientY);
    state.hoverTile = boardTileAt(pt);
  });

  canvas.addEventListener('mouseleave', () => {
    const state = hooks.getState();
    state.hoverTile = null;
  });

  canvas.addEventListener('click', (e) => {
    const state = hooks.getState();
    const pt = toLogical(canvas, e.clientX, e.clientY);

    if (inRect(pt, UI_RECTS.muteBtn)) {
      hooks.onToggleMute();
      return;
    }
    if (state.screen !== 'play') {
      if (inRect(pt, UI_RECTS.overlayBtn) || state.screen === 'title') {
        hooks.onStartOrRestart(state.screen === 'title' ? 'start' : 'restart');
      }
      return;
    }
    if (inRect(pt, UI_RECTS.restartBtn)) {
      hooks.onStartOrRestart('restart');
      return;
    }
    if (inRect(pt, UI_RECTS.ability0)) {
      selectAbilityIndex(state, 0);
      return;
    }
    if (inRect(pt, UI_RECTS.ability1)) {
      selectAbilityIndex(state, 1);
      return;
    }
    if (inRect(pt, UI_RECTS.endBtn)) {
      const actor = getActiveUnit(state);
      if (actor && actor.team === 'player') {
        endTurn(state);
        hooks.onEndTurn(state);
      }
      return;
    }
    const tile = boardTileAt(pt);
    if (tile) {
      state.cursor = { ...tile };
      state.hoverTile = { ...tile };
      actOnTile(state, tile.x, tile.y);
    }
  });

  window.addEventListener('keydown', (e) => {
    const state = hooks.getState();
    const k = e.key.toLowerCase();
    if (k === 'm') {
      hooks.onToggleMute();
      return;
    }
    if (k === 'r') {
      hooks.onStartOrRestart('restart');
      return;
    }
    if (state.screen !== 'play') {
      if (k === 'enter' || k === ' ') {
        e.preventDefault();
        hooks.onStartOrRestart(state.screen === 'title' ? 'start' : 'restart');
      }
      return;
    }

    const dirs = {
      arrowup: [0, -1], w: [0, -1],
      arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0],
      arrowright: [1, 0], d: [1, 0],
    };
    if (dirs[k]) {
      e.preventDefault();
      const [dx, dy] = dirs[k];
      const nx = Math.max(0, Math.min(LAYOUT.board.cols - 1, state.cursor.x + dx));
      const ny = Math.max(0, Math.min(LAYOUT.board.rows - 1, state.cursor.y + dy));
      state.cursor = { x: nx, y: ny };
      state.hoverTile = { x: nx, y: ny };
      return;
    }
    if (k === '1') { selectAbilityIndex(state, 0); return; }
    if (k === '2') { selectAbilityIndex(state, 1); return; }
    if (k === 'e') {
      const actor = getActiveUnit(state);
      if (actor && actor.team === 'player') {
        endTurn(state);
        hooks.onEndTurn(state);
      }
      return;
    }
    if (k === 'enter' || k === ' ') {
      e.preventDefault();
      const actor = getActiveUnit(state);
      if (!actor || actor.team !== 'player') return;
      if (state.hoverTile) actOnTile(state, state.hoverTile.x, state.hoverTile.y);
      else actOnTile(state, state.cursor.x, state.cursor.y);
    }
  });
}
