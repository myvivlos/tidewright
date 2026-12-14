import { ABILITIES, TERRAIN } from './config.js';

export function inBounds(map, x, y) {
  return x >= 0 && x < map.w && y >= 0 && y < map.h;
}

export function tileAt(map, x, y) {
  return inBounds(map, x, y) ? map.tiles[y][x] : null;
}

export function unitAt(units, x, y, ignoreId = null) {
  for (let i = 0; i < units.length; i += 1) {
    const u = units[i];
    if (u.alive && u.id !== ignoreId && u.x === x && u.y === y) return u;
  }
  return null;
}

export function nextToLantern(map, x, y) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const t = tileAt(map, x + dx, y + dy);
    if (t && t.type === 'L') return true;
  }
  return false;
}

export function getAbilityRange(actor, ab, map) {
  const bonus = ab.ranged && nextToLantern(map, actor.x, actor.y) ? 1 : 0;
  return { minRng: ab.minRng, maxRng: ab.maxRng + bonus, lanternBonus: bonus > 0 };
}

export function getReachable(map, units, unit) {
  const occupied = new Set();
  for (const u of units) {
    if (u.alive && u.id !== unit.id) occupied.add(`${u.x},${u.y}`);
  }
  const dist = new Map();
  const parent = new Map();
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  const startKey = `${unit.x},${unit.y}`;
  dist.set(startKey, 0);

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    const ck = `${cur.x},${cur.y}`;
    if (cur.cost > dist.get(ck)) continue;

    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const t = tileAt(map, nx, ny);
      if (!t || !TERRAIN[t.type].passable) continue;
      const nk = `${nx},${ny}`;
      if (occupied.has(nk)) continue;
      const nextCost = cur.cost + TERRAIN[t.type].cost;
      if (nextCost > unit.move) continue;
      if (nextCost < (dist.get(nk) ?? Infinity)) {
        dist.set(nk, nextCost);
        parent.set(nk, ck);
        queue.push({ x: nx, y: ny, cost: nextCost });
      }
    }
  }

  const result = new Map();
  for (const [k, cost] of dist.entries()) {
    if (k === startKey) continue;
    const [xs, ys] = k.split(',');
    result.set(k, { x: Number(xs), y: Number(ys), cost, parent: parent.get(k) });
  }
  return result;
}

export function getPath(reachable, tx, ty) {
  const tk = `${tx},${ty}`;
  if (!reachable.has(tk)) return [];
  const path = [];
  let cur = tk;
  while (reachable.has(cur)) {
    const node = reachable.get(cur);
    path.push({ x: node.x, y: node.y });
    cur = node.parent;
  }
  path.reverse();
  return path;
}

export function hasLOS(map, x1, y1, x2, y2) {
  let x = x1;
  let y = y1;
  const dx = Math.abs(x2 - x1);
  const dy = Math.abs(y2 - y1);
  const sx = x1 < x2 ? 1 : -1;
  const sy = y1 < y2 ? 1 : -1;
  let err = dx - dy;

  while (x !== x2 || y !== y2) {
    if ((x !== x1 || y !== y1) && map.tiles[y][x].type === 'R') {
      return { ok: false, blocker: { x, y } };
    }
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return { ok: true, blocker: null };
}

export function resolveDisplacement(map, units, target, sx, sy, steps) {
  let cx = target.x;
  let cy = target.y;
  for (let s = 0; s < steps; s += 1) {
    const nx = cx + sx;
    const ny = cy + sy;
    const t = tileAt(map, nx, ny);
    if (!t || t.type === 'D') {
      return { endX: nx, endY: ny, drown: true, stun: false, bonusDmg: 0, hitType: 'drown' };
    }
    if (t.type === 'R') {
      return { endX: cx, endY: cy, drown: false, stun: true, bonusDmg: 1, hitType: 'reef' };
    }
    const occ = unitAt(units, nx, ny, target.id);
    if (t.type === 'L' || occ) {
      return { endX: cx, endY: cy, drown: false, stun: false, bonusDmg: 1, hitType: occ ? 'unit' : 'lantern' };
    }
    cx = nx;
    cy = ny;
  }
  return {
    endX: cx,
    endY: cy,
    drown: false,
    stun: false,
    bonusDmg: 0,
    hitType: cx !== target.x || cy !== target.y ? 'moved' : 'none',
  };
}

export function previewAction(state, actor, abilityId, tx, ty) {
  const ab = ABILITIES[abilityId];
  if (!ab || !inBounds(state.map, tx, ty)) {
    return { canTarget: false, willHit: false, dmg: 0, totalDmg: 0, reason: 'OUT OF BOUNDS' };
  }
  const dist = Math.abs(tx - actor.x) + Math.abs(ty - actor.y);
  const { minRng, maxRng } = getAbilityRange(actor, ab, state.map);
  if (dist < minRng || dist > maxRng) {
    return { canTarget: false, willHit: false, dmg: 0, totalDmg: 0, reason: 'OUT OF RANGE' };
  }
  if (ab.line && tx !== actor.x && ty !== actor.y) {
    return { canTarget: false, willHit: false, dmg: 0, totalDmg: 0, reason: 'NEEDS STRAIGHT LINE' };
  }
  if (ab.los) {
    const los = hasLOS(state.map, actor.x, actor.y, tx, ty);
    if (!los.ok) {
      return {
        canTarget: false,
        willHit: false,
        dmg: 0,
        totalDmg: 0,
        reason: 'BLOCKED: REEF COVER',
        blocker: los.blocker,
      };
    }
  }

  const tile = state.map.tiles[ty][tx];
  const target = unitAt(state.units, tx, ty);

  if (ab.target === 'self') {
    return {
      canTarget: true,
      willHit: true,
      dmg: 0,
      totalDmg: 0,
      guard: true,
      target: actor,
      reason: 'GUARD -2 DMG / TAUNT R3',
    };
  }
  if (ab.target === 'enemy' && (!target || target.team === actor.team)) {
    return {
      canTarget: false,
      willHit: false,
      dmg: 0,
      totalDmg: 0,
      reason: target ? 'ALLY TILE' : 'NO ENEMY TARGET',
    };
  }
  if (ab.target === 'ally' && (!target || target.team !== actor.team || target.id === actor.id)) {
    return { canTarget: false, willHit: false, dmg: 0, totalDmg: 0, reason: 'NO ALLY TARGET' };
  }

  if (ab.hazeMiss && tile.haze) {
    return {
      canTarget: true,
      willHit: false,
      dmg: 0,
      totalDmg: 0,
      target,
      reason: 'MISS: DUSK HAZE',
    };
  }

  if (ab.heal) {
    return {
      canTarget: true,
      willHit: true,
      dmg: 0,
      totalDmg: 0,
      heal: ab.heal,
      target,
      reason: `HEAL +${ab.heal} & +1 DMG`,
    };
  }

  if (ab.aoe) {
    const aoeTargets = [];
    let hazedCount = 0;
    for (let oy = -ab.aoe; oy <= ab.aoe; oy += 1) {
      for (let ox = -ab.aoe; ox <= ab.aoe; ox += 1) {
        const ax = tx + ox;
        const ay = ty + oy;
        const at = tileAt(state.map, ax, ay);
        if (!at) continue;
        if (at.haze) hazedCount += 1;
        const u = unitAt(state.units, ax, ay);
        if (u && u.team !== actor.team) {
          const base = ab.dmg + (actor.empowered > 0 ? 1 : 0) + (u.marked > 0 ? 1 : 0);
          const dmg = u.guarded > 0 ? Math.max(0, base - 2) : base;
          aoeTargets.push({ unit: u, dmg });
        }
      }
    }
    const primary = aoeTargets.find((e) => e.unit.id === target?.id) ?? aoeTargets[0] ?? null;
    const dmg = primary ? primary.dmg : 0;
    return {
      canTarget: true,
      willHit: true,
      dmg,
      totalDmg: dmg,
      target,
      aoeTargets,
      hazedCount,
      reason: aoeTargets.length > 0
        ? `${dmg} DMG + MARK (${hazedCount} HAZE)`
        : `CLEAR ${hazedCount} HAZE TILE${hazedCount === 1 ? '' : 'S'}`,
    };
  }

  const base = ab.dmg + (actor.empowered > 0 ? 1 : 0) + (target.marked > 0 ? 1 : 0);
  const dmg = target.guarded > 0 ? Math.max(0, base - 2) : base;

  let disp = null;
  if (ab.pull || ab.push) {
    const dx = Math.sign(tx - actor.x);
    const dy = Math.sign(ty - actor.y);
    const sx = ab.pull ? -dx : dx;
    const sy = ab.pull ? -dy : dy;
    const steps = ab.pull || ab.push;
    disp = resolveDisplacement(state.map, state.units, target, sx, sy, steps);
  }

  const bonusDmg = disp ? disp.bonusDmg : 0;
  const totalDmg = dmg + bonusDmg;
  let reason = `${totalDmg} DMG`;
  if (disp?.drown) reason = 'DROWN! (INSTANT KILL)';
  else if (disp?.stun) reason = `${totalDmg} DMG + STUN 1T`;
  else if (bonusDmg > 0) reason = `${totalDmg} DMG (COLLISION +1)`;
  else if (totalDmg >= target.hp) reason = `${totalDmg} DMG (LETHAL)`;

  return {
    canTarget: true,
    willHit: true,
    dmg,
    bonusDmg,
    totalDmg,
    disp,
    target,
    reason,
  };
}
