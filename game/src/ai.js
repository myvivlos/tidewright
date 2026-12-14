import { getReachable, previewAction, tileAt } from './rules.js';

function dist(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function nearDeep(map, x, y) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const t = tileAt(map, x + dx, y + dy);
    if (!t || t.type === 'D') return true;
  }
  return false;
}

function candidatePositions(state, unit) {
  const list = [{ x: unit.x, y: unit.y, cost: 0 }];
  for (const node of getReachable(state.map, state.units, unit).values()) {
    list.push({ x: node.x, y: node.y, cost: node.cost });
  }
  return list;
}

function withActorAt(state, unit, pos) {
  return {
    ...state,
    units: state.units.map((u) => (u.id === unit.id ? { ...u, x: pos.x, y: pos.y } : u)),
  };
}

function taunterInRange(players, pos) {
  return players.find((p) => p.taunt > 0 && dist(p, pos) <= 3) ?? null;
}

function decideSinger(state, unit, positions, players, allies) {
  const injured = allies.filter((a) => a.hp < a.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  if (injured.length > 0) {
    let best = null;
    for (const pos of positions) {
      const sim = withActorAt(state, unit, pos);
      const actor = sim.units.find((u) => u.id === unit.id);
      for (const ally of injured) {
        const pv = previewAction(sim, actor, 'chant', ally.x, ally.y);
        if (!pv.canTarget) continue;
        const minWarden = Math.min(...players.map((p) => dist(pos, p)));
        const tile = tileAt(state.map, pos.x, pos.y);
        const score = 100 - (ally.hp / ally.maxHp) * 40 + tile.elev * 4 + minWarden * 3;
        if (!best || score > best.score) best = { score, pos, abilityId: 'chant', target: { x: ally.x, y: ally.y } };
      }
    }
    if (best) return { moveTo: best.pos, abilityId: best.abilityId, target: best.target };
  }

  const unbuffed = allies.filter((a) => a.empowered === 0);
  if (unbuffed.length > 0) {
    let best = null;
    for (const pos of positions) {
      const sim = withActorAt(state, unit, pos);
      const actor = sim.units.find((u) => u.id === unit.id);
      for (const ally of unbuffed) {
        const pv = previewAction(sim, actor, 'chant', ally.x, ally.y);
        if (!pv.canTarget) continue;
        const front = Math.min(...players.map((p) => dist(ally, p)));
        const score = 40 - front * 2 + tileAt(state.map, pos.x, pos.y).elev * 2;
        if (!best || score > best.score) best = { score, pos, abilityId: 'chant', target: { x: ally.x, y: ally.y } };
      }
    }
    if (best) return { moveTo: best.pos, abilityId: best.abilityId, target: best.target };
  }

  let bestWail = null;
  for (const pos of positions) {
    const sim = withActorAt(state, unit, pos);
    const actor = sim.units.find((u) => u.id === unit.id);
    const taunter = taunterInRange(players, pos);
    const targets = taunter ? [taunter] : players;
    for (const p of targets) {
      const pv = previewAction(sim, actor, 'wail', p.x, p.y);
      if (!pv.canTarget || !pv.willHit) continue;
      const d = dist(pos, p);
      const score = 20 + (d >= 2 ? 6 : 0) + (pv.totalDmg >= p.hp ? 20 : 0) + tileAt(state.map, pos.x, pos.y).elev * 2;
      if (!bestWail || score > bestWail.score) bestWail = { score, pos, abilityId: 'wail', target: { x: p.x, y: p.y } };
    }
  }
  if (bestWail) return { moveTo: bestWail.pos, abilityId: bestWail.abilityId, target: bestWail.target };

  const nearest = players.slice().sort((a, b) => dist(unit, a) - dist(unit, b))[0];
  const movePos = positions.slice().sort((a, b) => {
    const da = Math.abs(dist(a, nearest) - 2);
    const db = Math.abs(dist(b, nearest) - 2);
    if (da !== db) return da - db;
    return tileAt(state.map, b.x, b.y).elev - tileAt(state.map, a.x, a.y).elev;
  })[0];
  return { moveTo: movePos, abilityId: null, target: null };
}

export function decideEnemyTurn(state, unit) {
  const players = state.units.filter((u) => u.team === 'player' && u.alive);
  const allies = state.units.filter((u) => u.team === 'enemy' && u.alive && u.id !== unit.id);
  if (players.length === 0) return { moveTo: null, abilityId: null, target: null };

  const positions = candidatePositions(state, unit);
  if (unit.cls === 'singer') return decideSinger(state, unit, positions, players, allies);

  const abilityId = unit.abilities[0];
  let best = null;
  let anyTauntHit = false;

  for (const pos of positions) {
    const sim = withActorAt(state, unit, pos);
    const actor = sim.units.find((u) => u.id === unit.id);
    const taunter = taunterInRange(players, pos);
    const tile = tileAt(state.map, pos.x, pos.y);
    for (const p of players) {
      const pv = previewAction(sim, actor, abilityId, p.x, p.y);
      if (!pv.canTarget || !pv.willHit) continue;
      if (taunter && p.id === taunter.id) anyTauntHit = true;

      let score = 0;
      if (unit.cls === 'mite') {
        score += (taunter && p.id === taunter.id ? 20 : 0);
        score += (pv.totalDmg >= p.hp ? 15 : 0) + (10 - p.hp);
        score += (tile.elev >= 2 ? 3 : 0) - (nearDeep(state.map, pos.x, pos.y) ? 6 : 0);
      } else {
        score += (pv.disp?.drown ? 45 : 0) + (pv.disp?.stun ? 25 : 0);
        score += (taunter && p.id === taunter.id ? 20 : 0);
        score += (pv.totalDmg >= p.hp ? 12 : 0) + 8;
      }
      const isTauntTarget = !taunter || p.id === taunter.id;
      if (!best || (isTauntTarget && !best.isTauntTarget) || (isTauntTarget === best.isTauntTarget && score > best.score)) {
        best = { score, pos, abilityId, target: { x: p.x, y: p.y }, isTauntTarget };
      }
    }
  }

  if (best && (!anyTauntHit || best.isTauntTarget)) {
    return { moveTo: best.pos, abilityId: best.abilityId, target: best.target };
  }

  const taunted = players.find((p) => p.taunt > 0 && dist(unit, p) <= 4);
  const focus = taunted ?? players.slice().sort((a, b) => dist(unit, a) - dist(unit, b))[0];
  const movePos = positions.slice().sort((a, b) => {
    const da = dist(a, focus);
    const db = dist(b, focus);
    if (da !== db) return da - db;
    const elevDiff = tileAt(state.map, b.x, b.y).elev - tileAt(state.map, a.x, a.y).elev;
    if (elevDiff !== 0) return elevDiff;
    return (nearDeep(state.map, a.x, a.y) ? 1 : 0) - (nearDeep(state.map, b.x, b.y) ? 1 : 0);
  })[0];

  return { moveTo: movePos, abilityId: null, target: null };
}
