import { decideEnemyTurn } from './ai.js';
import { getReachable, previewAction, tileAt } from './rules.js';
import { createState, endTurn, getActiveUnit, moveUnit, useAbility } from './state.js';

const FOCUS_CLASS = {
  hook: 'hooker',
  gaff: 'hooker',
  flare: 'lamplighter',
  shot: 'lamplighter',
  shove: 'anchor',
  guard: 'anchor',
};

function dist(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function candidatePositions(state, unit) {
  const list = [{ x: unit.x, y: unit.y }];
  for (const node of getReachable(state.map, state.units, unit).values()) {
    list.push({ x: node.x, y: node.y });
  }
  return list;
}

function withActorAt(state, unit, pos) {
  return {
    ...state,
    units: state.units.map((u) => (u.id === unit.id ? { ...u, x: pos.x, y: pos.y } : u)),
  };
}

function decidePlayerBot(state, unit, mode) {
  const enemies = state.units.filter((u) => u.team === 'enemy' && u.alive);
  if (enemies.length === 0) return { moveTo: null, abilityId: null, target: null };
  const positions = candidatePositions(state, unit);

  if (mode === 'reckless') {
    const nearest = enemies.slice().sort((a, b) => dist(unit, a) - dist(unit, b))[0];
    const movePos = positions.slice().sort((a, b) => dist(a, nearest) - dist(b, nearest))[0];
    return { moveTo: movePos, abilityId: null, target: null };
  }

  let best = null;
  for (const pos of positions) {
    const sim = withActorAt(state, unit, pos);
    const actor = sim.units.find((u) => u.id === unit.id);
    const tile = tileAt(state.map, pos.x, pos.y);
    for (const abId of unit.abilities) {
      if (abId === 'guard') {
        const nearEnemies = enemies.filter((e) => dist(pos, e) <= 3).length;
        if (unit.hp <= 7 || nearEnemies >= 2) {
          const score = 22 + nearEnemies * 8 + (unit.hp <= 6 ? 12 : 0);
          if (!best || score > best.score) best = { score, pos, abilityId: 'guard', target: { x: pos.x, y: pos.y } };
        }
        continue;
      }
      if (abId === 'flare') {
        for (const e of enemies) {
          const pv = previewAction(sim, actor, 'flare', e.x, e.y);
          if (!pv.canTarget) continue;
          const score = 16 + pv.aoeTargets.length * 14 + pv.hazedCount * 10 + tile.elev * 2;
          if (!best || score > best.score) best = { score, pos, abilityId: 'flare', target: { x: e.x, y: e.y } };
        }
        continue;
      }
      for (const e of enemies) {
        const pv = previewAction(sim, actor, abId, e.x, e.y);
        if (!pv.canTarget || !pv.willHit) continue;
        let score = pv.totalDmg * 8 + tile.elev * 3;
        if (pv.disp?.drown) score += 60;
        if (pv.disp?.stun) score += 35;
        if (pv.totalDmg >= e.hp) score += 28;
        if (!best || score > best.score) best = { score, pos, abilityId: abId, target: { x: e.x, y: e.y } };
      }
    }
  }
  if (best) return { moveTo: best.pos, abilityId: best.abilityId, target: best.target };

  const nearest = enemies.slice().sort((a, b) => dist(unit, a) - dist(unit, b))[0];
  const movePos = positions.slice().sort((a, b) => {
    const da = dist(a, nearest);
    const db = dist(b, nearest);
    if (da !== db) return da - db;
    return tileAt(state.map, b.x, b.y).elev - tileAt(state.map, a.x, a.y).elev;
  })[0];
  return { moveTo: movePos, abilityId: null, target: null };
}

function stepOneTurn(state, playerMode) {
  const actor = getActiveUnit(state);
  if (!actor || state.screen !== 'play') return;
  const plan = actor.team === 'enemy'
    ? decideEnemyTurn(state, actor)
    : decidePlayerBot(state, actor, playerMode);
  if (plan.moveTo && (plan.moveTo.x !== actor.x || plan.moveTo.y !== actor.y)) {
    moveUnit(state, actor.id, plan.moveTo.x, plan.moveTo.y);
  }
  if (state.screen === 'play' && plan.abilityId && plan.target) {
    useAbility(state, actor.id, plan.abilityId, plan.target.x, plan.target.y);
  }
  if (state.screen === 'play') endTurn(state);
}

function findBestFocusTarget(state, actor, focus) {
  if (!actor || !focus) return null;
  const enemies = state.units.filter((u) => u.team === 'enemy' && u.alive);
  if (focus === 'guard') return { x: actor.x, y: actor.y, score: 10 };

  let best = null;
  for (const e of enemies) {
    const pv = previewAction(state, actor, focus, e.x, e.y);
    if (focus === 'flare' && pv.canTarget) {
      const score = (pv.hazedCount > 0 ? 40 : 10) + pv.aoeTargets.length * 15;
      if (!best || score > best.score) best = { x: e.x, y: e.y, score };
    } else if (pv.canTarget && pv.willHit) {
      const score = (pv.disp?.drown ? 80 : 0) + (pv.disp?.stun ? 45 : 0) + pv.totalDmg * 5;
      if (!best || score > best.score) best = { x: e.x, y: e.y, score };
    }
  }
  if (best) return best;

  for (const e of enemies) {
    const pv = previewAction(state, actor, focus, e.x, e.y);
    if (pv.canTarget) return { x: e.x, y: e.y, score: 1 };
  }
  if (focus === 'flare') {
    for (let y = 0; y < state.map.h; y += 1) {
      for (let x = 0; x < state.map.w; x += 1) {
        if (state.map.tiles[y][x].haze && previewAction(state, actor, 'flare', x, y).canTarget) {
          return { x, y, score: 5 };
        }
      }
    }
  }
  return null;
}

function syncRenderPositions(state) {
  for (const u of state.units) {
    u.renderX = u.x;
    u.renderY = u.y;
  }
  state.fx = [];
}

export function stageFromUrl(params) {
  try {
    const rawScene = params.get('scene') ?? params.get('shot') ?? 'title';
    const sceneMap = { start: 'title', play: 'play', end: 'lose', title: 'title', win: 'win', lose: 'lose' };
    const scene = sceneMap[rawScene] ?? 'title';
    const parsedSeed = Number.parseInt(params.get('seed') ?? '7', 10);
    const seed = Number.isInteger(parsedSeed) && parsedSeed !== 0 ? parsedSeed : 7;

    const state = createState(seed);
    if (scene === 'title') {
      state.screen = 'title';
      syncRenderPositions(state);
      return state;
    }

    if (scene === 'win' || scene === 'lose') {
      const mode = scene === 'win' ? 'optimal' : 'reckless';
      for (let i = 0; i < 140 && state.screen === 'play'; i += 1) {
        stepOneTurn(state, mode);
      }
      syncRenderPositions(state);
      return state;
    }

    const turnParam = Number.parseInt(params.get('turn') ?? '', 10);
    const tParam = Number.parseFloat(params.get('t') ?? '');
    const targetTurn = Number.isInteger(turnParam) && turnParam > 0
      ? turnParam
      : Number.isFinite(tParam) && tParam > 0
        ? Math.max(1, Math.floor(tParam / 3))
        : 6;
    const focus = params.get('focus') ?? '';
    const focusCls = FOCUS_CLASS[focus] ?? null;

    let bestPreTurn = null;
    for (let i = 0; i < targetTurn + 16 && state.screen === 'play'; i += 1) {
      const active = getActiveUnit(state);
      if (focusCls && active && active.cls === focusCls && !active.moved && !active.acted) {
        const cand = findBestFocusTarget(state, active, focus);
        if (cand) {
          if (state.turnCount >= targetTurn) break;
          bestPreTurn = state.turnCount;
        }
      }
      if (!focusCls && state.turnCount >= targetTurn) break;
      stepOneTurn(state, 'optimal');
    }

    let finalState = state;
    if (finalState.screen !== 'play' && bestPreTurn !== null) {
      finalState = createState(seed);
      while (finalState.screen === 'play' && finalState.turnCount < bestPreTurn) {
        stepOneTurn(finalState, 'optimal');
      }
    }

    const active = getActiveUnit(finalState);
    if (active && active.team === 'player') {
      if (focusCls && active.abilities.includes(focus)) {
        finalState.selectedAbility = focus;
        const tgt = findBestFocusTarget(finalState, active, focus);
        if (tgt) {
          finalState.hoverTile = { x: tgt.x, y: tgt.y };
          finalState.cursor = { x: tgt.x, y: tgt.y };
        }
      } else if (focus.includes(',')) {
        const [fx, fy] = focus.split(',').map((v) => Number.parseInt(v, 10));
        if (Number.isInteger(fx) && Number.isInteger(fy)) {
          finalState.hoverTile = { x: fx, y: fy };
          finalState.cursor = { x: fx, y: fy };
        }
      } else {
        const enemies = finalState.units.filter((u) => u.team === 'enemy' && u.alive);
        if (enemies.length > 0) {
          enemies.sort((a, b) => dist(active, a) - dist(active, b));
          finalState.hoverTile = { x: enemies[0].x, y: enemies[0].y };
          finalState.cursor = { x: enemies[0].x, y: enemies[0].y };
        }
      }
    }

    syncRenderPositions(finalState);
    return finalState;
  } catch (err) {
    console.warn('devhook fallback:', err);
    const fallback = createState(7);
    fallback.screen = 'title';
    syncRenderPositions(fallback);
    return fallback;
  }
}
