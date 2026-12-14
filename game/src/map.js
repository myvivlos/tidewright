import { GRID_H, GRID_W, SPAWNS } from './config.js';
import { createRng, pickOne, shuffle } from './random.js';

const ALWAYS_DEEP = new Set([
  '0,0', '1,0', '0,1', '8,0', '7,0', '8,1',
  '0,6', '1,6', '0,5', '8,6', '7,6', '8,5',
  '4,0', '4,6',
]);
const FLANK_POOLS = [[3, 1], [5, 1], [3, 5], [5, 5]];
const CROWN = new Set(['4,3', '4,2', '4,4', '3,3', '5,3']);
const HIGH_CORNERS = new Set(['3,2', '5,2', '3,4', '5,4']);
const SPAWN_KEYS = new Set(SPAWNS.map((s) => `${s.x},${s.y}`));

function key(x, y) {
  return `${x},${y}`;
}

function isWalkableType(type) {
  return type === 'S' || type === 'W';
}

function ensureConnected(tiles) {
  const start = tiles[3][4];
  const visited = new Set();
  const queue = [start];
  visited.add(key(start.x, start.y));
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || nx >= GRID_W || ny < 0 || ny >= GRID_H) continue;
      const k = key(nx, ny);
      if (visited.has(k)) continue;
      if (!isWalkableType(tiles[ny][nx].type)) continue;
      visited.add(k);
      queue.push(tiles[ny][nx]);
    }
  }
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      const t = tiles[y][x];
      if (isWalkableType(t.type) && !visited.has(key(x, y))) {
        return false;
      }
    }
  }
  return true;
}

export function generateMap(seed) {
  const rng = createRng(seed);
  const tiles = [];
  const pool = pickOne(rng, FLANK_POOLS);
  const poolKey = key(pool[0], pool[1]);

  for (let y = 0; y < GRID_H; y += 1) {
    const row = [];
    for (let x = 0; x < GRID_W; x += 1) {
      const k = key(x, y);
      if (ALWAYS_DEEP.has(k) || k === poolKey) {
        row.push({ x, y, type: 'D', elev: 0, haze: false, hazeClearUntil: 0 });
      } else if (CROWN.has(k)) {
        row.push({ x, y, type: 'S', elev: 4, haze: false, hazeClearUntil: 0 });
      } else if (HIGH_CORNERS.has(k)) {
        row.push({ x, y, type: 'S', elev: 3, haze: false, hazeClearUntil: 0 });
      } else {
        row.push({ x, y, type: 'S', elev: 2, haze: false, hazeClearUntil: 0 });
      }
    }
    tiles.push(row);
  }

  // Place 6-8 shallow water tiles (elev 1) on outer non-spawn sand tiles.
  const shallowCandidates = [];
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      const k = key(x, y);
      const t = tiles[y][x];
      if (t.type !== 'S' || t.elev >= 3 || SPAWN_KEYS.has(k)) continue;
      if (x <= 1 || x >= 7 || y <= 1 || y >= 5) shallowCandidates.push(t);
    }
  }
  const shallowCount = 6 + Math.floor(rng() * 3);
  for (const t of shuffle(rng, shallowCandidates).slice(0, shallowCount)) {
    t.type = 'W';
    t.elev = 1;
  }

  // Place 2 lantern posts: one west (2..3, 2..4), one east (5..6, 2..4).
  const westLanterns = [];
  const eastLanterns = [];
  for (let y = 2; y <= 4; y += 1) {
    for (let x = 2; x <= 3; x += 1) {
      const k = key(x, y);
      if (!SPAWN_KEYS.has(k) && k !== '4,3' && tiles[y][x].type !== 'D') westLanterns.push(tiles[y][x]);
    }
    for (let x = 5; x <= 6; x += 1) {
      const k = key(x, y);
      if (!SPAWN_KEYS.has(k) && k !== '4,3' && tiles[y][x].type !== 'D') eastLanterns.push(tiles[y][x]);
    }
  }
  const lanterns = [];
  for (const group of [westLanterns, eastLanterns]) {
    const chosen = pickOne(rng, group);
    chosen.type = 'L';
    chosen.elev = 4;
    lanterns.push(chosen);
  }

  // Place 3-4 reef walls in x:3..5, y:1..5, preserving connectivity.
  const reefCandidates = [];
  for (let y = 1; y <= 5; y += 1) {
    for (let x = 3; x <= 5; x += 1) {
      const k = key(x, y);
      const t = tiles[y][x];
      if (k === '4,3' || SPAWN_KEYS.has(k) || t.type === 'D' || t.type === 'L') continue;
      reefCandidates.push(t);
    }
  }
  const reefTarget = 3 + Math.floor(rng() * 2);
  let placedReefs = 0;
  for (const t of shuffle(rng, reefCandidates)) {
    if (placedReefs >= reefTarget) break;
    const prevType = t.type;
    const prevElev = t.elev;
    t.type = 'R';
    t.elev = 4;
    if (ensureConnected(tiles)) {
      placedReefs += 1;
    } else {
      t.type = prevType;
      t.elev = prevElev;
    }
  }

  // Place 6-8 dusk haze tiles in x:4..7, y:1..5 away from lanterns (dist > 2).
  const hazeCandidates = [];
  for (let y = 1; y <= 5; y += 1) {
    for (let x = 4; x <= 7; x += 1) {
      const t = tiles[y][x];
      if (!isWalkableType(t.type)) continue;
      const nearLantern = lanterns.some((l) => Math.abs(l.x - x) + Math.abs(l.y - y) <= 2);
      if (!nearLantern) hazeCandidates.push(t);
    }
  }
  const hazeTarget = 6 + Math.floor(rng() * 3);
  for (const t of shuffle(rng, hazeCandidates).slice(0, hazeTarget)) {
    t.haze = true;
  }

  return { w: GRID_W, h: GRID_H, tiles };
}
