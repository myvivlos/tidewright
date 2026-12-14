import { ABILITIES, PALETTE, SPAWNS, UNIT_DEFS } from './config.js';
import { generateMap } from './map.js';
import { getReachable, previewAction, tileAt, unitAt } from './rules.js';

function makeUnit(s) {
  const def = UNIT_DEFS[s.cls];
  return {
    id: s.id,
    team: s.team,
    cls: s.cls,
    role: def.role,
    name: s.name,
    x: s.x,
    y: s.y,
    renderX: s.x,
    renderY: s.y,
    hp: def.maxHp,
    maxHp: def.maxHp,
    move: def.move,
    speed: s.speed,
    abilities: def.abilities.slice(),
    moved: false,
    acted: false,
    stunned: 0,
    guarded: 0,
    taunt: 0,
    marked: 0,
    empowered: 0,
    alive: true,
  };
}

export function sortInitiative(units) {
  return units
    .filter((u) => u.alive)
    .sort((a, b) => {
      if (b.speed !== a.speed) return b.speed - a.speed;
      if (a.team !== b.team) return a.team === 'player' ? -1 : 1;
      return a.id < b.id ? -1 : 1;
    })
    .map((u) => u.id);
}

export function getActiveUnit(state) {
  return state.units.find((u) => u.id === state.activeId && u.alive) ?? null;
}

export function getInitiativePreview(state, count = 6) {
  const out = [];
  const living = new Set(state.units.filter((u) => u.alive).map((u) => u.id));
  const idx = state.roundQueue.indexOf(state.activeId);
  if (idx >= 0) {
    for (let i = idx; i < state.roundQueue.length && out.length < count; i += 1) {
      const id = state.roundQueue[i];
      if (living.has(id)) out.push(id);
    }
  }
  const nextOrder = sortInitiative(state.units);
  if (nextOrder.length > 0) {
    while (out.length < count) {
      for (let i = 0; i < nextOrder.length && out.length < count; i += 1) {
        out.push(nextOrder[i]);
      }
    }
  }
  return out;
}

export function pushLog(state, msg) {
  state.log.unshift(msg);
  if (state.log.length > 10) state.log.length = 10;
}

export function pushFx(state, fx) {
  state.fx.push({ ttl: 0.75, maxTtl: 0.75, ...fx });
}

function markDead(state, unit, cause = 'slain') {
  if (!unit.alive) return;
  unit.hp = 0;
  unit.alive = false;
  state.stats.slain += 1;
  if (cause === 'drown') state.stats.drowned += 1;
}

export function checkEnd(state) {
  const playersAlive = state.units.some((u) => u.team === 'player' && u.alive);
  const enemiesAlive = state.units.some((u) => u.team === 'enemy' && u.alive);
  if (!enemiesAlive) {
    state.screen = 'win';
    return true;
  }
  if (!playersAlive) {
    state.screen = 'lose';
    return true;
  }
  return false;
}

function advanceTide(state) {
  state.tideLevel += 1;
  for (let y = 0; y < state.map.h; y += 1) {
    for (let x = 0; x < state.map.w; x += 1) {
      const t = state.map.tiles[y][x];
      if (t.type !== 'R' && t.type !== 'L' && t.elev <= state.tideLevel) {
        t.type = 'D';
        t.haze = false;
      } else if (t.type === 'S' && t.elev === state.tideLevel + 1) {
        t.type = 'W';
      }
    }
  }
  pushLog(state, `Tide rises (Lv ${state.tideLevel}): low flats flood!`);

  for (const u of state.units) {
    if (!u.alive) continue;
    const t = tileAt(state.map, u.x, u.y);
    if (!t || t.type !== 'D') continue;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    let best = null;
    for (const [dx, dy] of dirs) {
      const cand = tileAt(state.map, u.x + dx, u.y + dy);
      if (!cand || (cand.type !== 'S' && cand.type !== 'W')) continue;
      if (unitAt(state.units, cand.x, cand.y, u.id)) continue;
      if (!best || cand.elev > best.elev) best = cand;
    }
    if (best) {
      u.x = best.x;
      u.y = best.y;
      u.renderX = best.x;
      u.renderY = best.y;
      u.hp = Math.max(0, u.hp - 2);
      pushFx(state, { kind: 'text', x: u.x, y: u.y, text: '-2 SURGE', color: PALETTE.tideWarn });
      if (u.hp <= 0) {
        markDead(state, u, 'drown');
        pushLog(state, `${u.name} swept away by rising tide!`);
      } else {
        pushLog(state, `${u.name} scrambles from tide (-2 HP).`);
      }
    } else {
      markDead(state, u, 'drown');
      pushFx(state, { kind: 'text', x: u.x, y: u.y, text: 'DROWN!', color: PALETTE.tideWarn });
      pushLog(state, `${u.name} drowned in rising tide!`);
    }
  }
  checkEnd(state);
}

function startTurnOn(state, unit) {
  state.activeId = unit.id;
  unit.guarded = 0;
  unit.taunt = 0;
  unit.moved = false;
  unit.acted = false;
  state.selectedAbility = unit.abilities[0];
  state.hoverTile = null;
  if (unit.team === 'player') {
    state.cursor = { x: unit.x, y: unit.y };
  }
}

export function createState(seed = 7) {
  const map = generateMap(seed);
  for (let y = 0; y < map.h; y += 1) {
    for (let x = 0; x < map.w; x += 1) {
      map.tiles[y][x].hadHaze = map.tiles[y][x].haze;
    }
  }
  const units = SPAWNS.map(makeUnit);
  const roundQueue = sortInitiative(units);
  const state = {
    seed,
    screen: 'play',
    round: 1,
    turnCount: 1,
    tideLevel: 0,
    map,
    units,
    activeId: roundQueue[0],
    roundQueue,
    selectedAbility: 'hook',
    hoverTile: null,
    cursor: { x: 1, y: 2 },
    log: ['Skirmish at dusk. Push or pull Drifters into deep water!'],
    fx: [],
    stats: { slain: 0, drowned: 0, stunned: 0 },
  };
  const first = getActiveUnit(state);
  if (first) startTurnOn(state, first);
  return state;
}

export function moveUnit(state, unitId, tx, ty) {
  if (state.screen !== 'play') return { ok: false };
  const unit = getActiveUnit(state);
  if (!unit || unit.id !== unitId || unit.moved) return { ok: false };
  const reach = getReachable(state.map, state.units, unit);
  if (!reach.has(`${tx},${ty}`)) return { ok: false };
  const from = { x: unit.x, y: unit.y };
  unit.x = tx;
  unit.y = ty;
  unit.moved = true;
  if (unit.team === 'player') state.cursor = { x: tx, y: ty };
  const dest = tileAt(state.map, tx, ty);
  pushLog(state, `${unit.name} moves to (${tx},${ty}).`);
  return { ok: true, splash: dest?.type === 'W', from, to: { x: tx, y: ty } };
}

export function useAbility(state, unitId, abilityId, tx, ty) {
  if (state.screen !== 'play') return { ok: false, reason: 'NOT IN PLAY' };
  const unit = getActiveUnit(state);
  if (!unit || unit.id !== unitId || unit.acted) return { ok: false, reason: 'ALREADY ACTED' };
  if (!unit.abilities.includes(abilityId)) return { ok: false, reason: 'INVALID ABILITY' };
  const ab = ABILITIES[abilityId];
  const pv = previewAction(state, unit, abilityId, tx, ty);
  if (!pv.canTarget) return { ok: false, reason: pv.reason };

  unit.acted = true;
  if (ab.ranged && (tx !== unit.x || ty !== unit.y)) {
    const lineColor = abilityId === 'chant' ? PALETTE.singer : PALETTE.amber;
    pushFx(state, { kind: 'line', x: unit.x, y: unit.y, x2: tx, y2: ty, color: lineColor, ttl: 0.45, maxTtl: 0.45 });
  }

  if (!pv.willHit) {
    unit.empowered = 0;
    pushFx(state, { kind: 'text', x: tx, y: ty, text: 'MISS: HAZE', color: PALETTE.muted });
    pushLog(state, `${unit.name}'s ${ab.name} misses in dusk haze!`);
    return { ok: true, outcome: 'miss' };
  }

  if (pv.guard) {
    unit.guarded = 1;
    unit.taunt = 1;
    pushFx(state, { kind: 'ring', x: unit.x, y: unit.y, color: PALETTE.player, ttl: 0.65, maxTtl: 0.65 });
    pushFx(state, { kind: 'text', x: unit.x, y: unit.y, text: 'GUARD + TAUNT', color: PALETTE.player });
    pushLog(state, `${unit.name} braces shield (-2 dmg, Taunt r3).`);
    return { ok: true, outcome: 'guard' };
  }

  if (pv.heal) {
    const healed = Math.min(pv.target.maxHp - pv.target.hp, ab.heal);
    pv.target.hp += healed;
    pv.target.empowered = ab.empower || 1;
    pushFx(state, { kind: 'text', x: tx, y: ty, text: `+${healed} HP +1 DMG`, color: PALETTE.heal });
    pushLog(state, `${unit.name} chants: ${pv.target.name} +${healed} HP & Empowered.`);
    return { ok: true, outcome: 'heal' };
  }

  if (ab.aoe) {
    unit.empowered = 0;
    for (let oy = -ab.aoe; oy <= ab.aoe; oy += 1) {
      for (let ox = -ab.aoe; ox <= ab.aoe; ox += 1) {
        const at = tileAt(state.map, tx + ox, ty + oy);
        if (!at) continue;
        if (at.haze) {
          at.haze = false;
          at.hazeClearUntil = state.round + (ab.clearsHaze || 3);
        }
      }
    }
    pushFx(state, { kind: 'ring', x: tx, y: ty, color: PALETTE.amber, ttl: 0.65, maxTtl: 0.65 });
    for (const hit of pv.aoeTargets) {
      hit.unit.hp = Math.max(0, hit.unit.hp - hit.dmg);
      hit.unit.marked = ab.mark || 2;
      pushFx(state, { kind: 'text', x: hit.unit.x, y: hit.unit.y, text: `-${hit.dmg} MARK`, color: PALETTE.amber });
      if (hit.unit.hp <= 0) {
        markDead(state, hit.unit, 'slain');
        pushLog(state, `${unit.name}'s Flare burns ${hit.unit.name} down!`);
      }
    }
    if (pv.aoeTargets.length === 0) {
      pushFx(state, { kind: 'text', x: tx, y: ty, text: 'HAZE CLEARED', color: PALETTE.amber });
    }
    pushLog(state, `${unit.name} launches Flare at (${tx},${ty}), clearing haze.`);
    checkEnd(state);
    return { ok: true, outcome: 'flare' };
  }

  unit.empowered = 0;
  const target = pv.target;
  target.hp = Math.max(0, target.hp - pv.dmg);

  let outcome = 'hit';
  if (pv.disp) {
    if (pv.disp.drown) {
      markDead(state, target, 'drown');
      target.x = pv.disp.endX;
      target.y = pv.disp.endY;
      pushFx(state, { kind: 'text', x: tx, y: ty, text: 'DROWN!', color: PALETTE.tideWarn });
      pushLog(state, `${unit.name} ${ab.name}s ${target.name} into deep water — DROWNED!`);
      outcome = 'drown';
    } else {
      target.x = pv.disp.endX;
      target.y = pv.disp.endY;
      if (pv.disp.bonusDmg > 0) target.hp = Math.max(0, target.hp - pv.disp.bonusDmg);
      if (pv.disp.stun) {
        target.stunned = Math.max(target.stunned, 1);
        state.stats.stunned += 1;
        outcome = 'stun';
      }
      const note = pv.disp.stun ? `-${pv.totalDmg} STUN!` : `-${pv.totalDmg}`;
      pushFx(state, { kind: 'text', x: target.x, y: target.y, text: note, color: pv.disp.stun ? PALETTE.stun : PALETTE.amber });
      pushLog(state, `${unit.name} ${ab.name}s ${target.name} for ${pv.totalDmg}${pv.disp.stun ? ' (Reef Stun!)' : ''}.`);
      if (target.hp <= 0) markDead(state, target, 'slain');
    }
  } else {
    pushFx(state, { kind: 'text', x: tx, y: ty, text: `-${pv.totalDmg}`, color: PALETTE.amber });
    pushLog(state, `${unit.name} hits ${target.name} with ${ab.name} for ${pv.totalDmg}.`);
    if (target.hp <= 0) {
      markDead(state, target, 'slain');
      pushLog(state, `${target.name} falls!`);
    }
  }

  checkEnd(state);
  return { ok: true, outcome };
}

export function endTurn(state) {
  if (state.screen !== 'play') return;
  const prev = getActiveUnit(state);
  if (prev) prev.marked = Math.max(0, prev.marked - 1);

  for (let guard = 0; guard < 24; guard += 1) {
    if (checkEnd(state)) return;
    let idx = state.roundQueue.indexOf(state.activeId);
    let nextUnit = null;
    for (let i = idx + 1; i < state.roundQueue.length; i += 1) {
      const cand = state.units.find((u) => u.id === state.roundQueue[i] && u.alive);
      if (cand) {
        nextUnit = cand;
        break;
      }
    }
    if (!nextUnit) {
      state.round += 1;
      for (let y = 0; y < state.map.h; y += 1) {
        for (let x = 0; x < state.map.w; x += 1) {
          const t = state.map.tiles[y][x];
          if (t.hadHaze && !t.haze && t.type !== 'D' && state.round >= t.hazeClearUntil) {
            t.haze = true;
          }
        }
      }
      if (state.round % 3 === 1 && state.tideLevel < 3) {
        advanceTide(state);
        if (state.screen !== 'play') return;
      }
      state.roundQueue = sortInitiative(state.units);
      state.activeId = state.roundQueue[0] ?? null;
      nextUnit = getActiveUnit(state);
    }
    if (!nextUnit) return;
    state.turnCount += 1;
    startTurnOn(state, nextUnit);
    if (nextUnit.stunned > 0) {
      nextUnit.stunned -= 1;
      pushFx(state, { kind: 'text', x: nextUnit.x, y: nextUnit.y, text: 'STUNNED', color: PALETTE.stun });
      pushLog(state, `${nextUnit.name} is stunned and loses turn.`);
      continue;
    }
    return;
  }
}
