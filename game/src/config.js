export const GRID_W = 9;
export const GRID_H = 7;

export const LAYOUT = {
  W: 1280,
  H: 720,
  strip: { x: 16, y: 10, w: 1248, h: 78 },
  board: { x: 42, y: 106, cols: GRID_W, rows: GRID_H, tileW: 86, tileH: 66 },
  panel: { x: 842, y: 106, w: 422, h: 462 },
  bar: { x: 16, y: 584, w: 1248, h: 124 },
};

export const PALETTE = {
  bg: '#07131a',
  deep: '#0a1922',
  deepHi: '#102937',
  shallow: '#184654',
  shallowRim: '#26687c',
  sand: '#9c8259',
  sandHi: '#b1966a',
  sandCrown: '#baa073',
  reef: '#3a464e',
  reefHi: '#566670',
  lantern: '#44392c',
  amber: '#f59e0b',
  amberSoft: 'rgba(245, 158, 11, 0.22)',
  moveDot: 'rgba(130, 232, 224, 0.72)',
  tideWarn: '#38bdf8',
  haze: 'rgba(186, 208, 224, 0.42)',
  panel: '#0e202b',
  panelBorder: '#244557',
  text: '#eef4f7',
  muted: '#8ea8b8',
  player: '#38d9c0',
  playerDark: '#125c54',
  enemy: '#e86a58',
  enemyDark: '#6b221a',
  singer: '#c084fc',
  danger: '#ef4444',
  heal: '#4ade80',
  stun: '#fde047',
};

export const TERRAIN = {
  D: { name: 'Deep Water', cost: Infinity, passable: false, blocksLos: false },
  W: { name: 'Shallow Water', cost: 2, passable: true, blocksLos: false },
  S: { name: 'Sandflat', cost: 1, passable: true, blocksLos: false },
  R: { name: 'Reef Wall', cost: Infinity, passable: false, blocksLos: true },
  L: { name: 'Lantern Post', cost: Infinity, passable: false, blocksLos: false },
};

export const ABILITIES = {
  hook: {
    id: 'hook', name: 'Hook', key: '1', ranged: true, minRng: 2, maxRng: 3,
    line: true, los: true, hazeMiss: true, dmg: 2, pull: 2, push: 0,
    target: 'enemy', desc: 'Straight line. Pulls target 2 tiles.',
  },
  gaff: {
    id: 'gaff', name: 'Gaff', key: '2', ranged: false, minRng: 1, maxRng: 1,
    line: false, los: false, hazeMiss: false, dmg: 4, pull: 0, push: 0,
    target: 'enemy', desc: 'Heavy close-range hook strike.',
  },
  flare: {
    id: 'flare', name: 'Flare', key: '1', ranged: true, minRng: 1, maxRng: 4,
    line: false, los: false, hazeMiss: false, dmg: 1, pull: 0, push: 0,
    aoe: 1, clearsHaze: 3, mark: 2, target: 'any',
    desc: 'Lobbed 3x3: clears haze & marks (+1 dmg).',
  },
  shot: {
    id: 'shot', name: 'Shot', key: '2', ranged: true, minRng: 2, maxRng: 4,
    line: false, los: true, hazeMiss: true, dmg: 3, pull: 0, push: 0,
    target: 'enemy', desc: 'Direct amber bolt. Blocked by reef/haze.',
  },
  shove: {
    id: 'shove', name: 'Shove', key: '1', ranged: false, minRng: 1, maxRng: 1,
    line: true, los: false, hazeMiss: false, dmg: 2, pull: 0, push: 2,
    target: 'enemy', desc: 'Bash target 2 tiles away (drown/stun).',
  },
  guard: {
    id: 'guard', name: 'Guard', key: '2', ranged: false, minRng: 0, maxRng: 0,
    line: false, los: false, hazeMiss: false, dmg: 0, pull: 0, push: 0,
    guard: 1, taunt: 3, target: 'self', desc: '-2 dmg taken & taunts foes in range 3.',
  },
  nip: {
    id: 'nip', name: 'Nip', ranged: false, minRng: 1, maxRng: 1,
    line: false, los: false, hazeMiss: false, dmg: 2, pull: 0, push: 0,
    target: 'enemy', desc: 'Quick pincer bite.',
  },
  slam: {
    id: 'slam', name: 'Slam', ranged: false, minRng: 1, maxRng: 1,
    line: true, los: false, hazeMiss: false, dmg: 4, pull: 0, push: 1,
    target: 'enemy', desc: 'Crushes & pushes 1 tile.',
  },
  chant: {
    id: 'chant', name: 'Chant', ranged: true, minRng: 1, maxRng: 3,
    line: false, los: false, hazeMiss: false, dmg: 0, pull: 0, push: 0,
    heal: 3, empower: 1, target: 'ally', desc: 'Heals ally +3 HP & +1 next dmg.',
  },
  wail: {
    id: 'wail', name: 'Wail', ranged: true, minRng: 1, maxRng: 3,
    line: false, los: true, hazeMiss: true, dmg: 2, pull: 0, push: 0,
    target: 'enemy', desc: 'Ranged brine screech.',
  },
};

export const UNIT_DEFS = {
  hooker: { cls: 'hooker', role: 'Warden Hooker', maxHp: 10, move: 4, abilities: ['hook', 'gaff'] },
  lamplighter: { cls: 'lamplighter', role: 'Lamplighter', maxHp: 8, move: 4, abilities: ['flare', 'shot'] },
  anchor: { cls: 'anchor', role: 'Warden Anchor', maxHp: 13, move: 3, abilities: ['shove', 'guard'] },
  mite: { cls: 'mite', role: 'Rust Mite', maxHp: 5, move: 4, abilities: ['nip'] },
  hulk: { cls: 'hulk', role: 'Salt Hulk', maxHp: 11, move: 2, abilities: ['slam'] },
  singer: { cls: 'singer', role: 'Tide Singer', maxHp: 7, move: 3, abilities: ['chant', 'wail'] },
};

export const SPAWNS = [
  { id: 'w1', team: 'player', cls: 'hooker', name: 'Vane', x: 1, y: 2, speed: 10 },
  { id: 'w2', team: 'player', cls: 'lamplighter', name: 'Sera', x: 1, y: 4, speed: 8 },
  { id: 'w3', team: 'player', cls: 'anchor', name: 'Bram', x: 2, y: 3, speed: 5 },
  { id: 'e1', team: 'enemy', cls: 'mite', name: 'Mite I', x: 6, y: 1, speed: 9 },
  { id: 'e2', team: 'enemy', cls: 'hulk', name: 'Hulk I', x: 7, y: 2, speed: 4 },
  { id: 'e3', team: 'enemy', cls: 'singer', name: 'Singer', x: 7, y: 3, speed: 7 },
  { id: 'e4', team: 'enemy', cls: 'hulk', name: 'Hulk II', x: 7, y: 4, speed: 3 },
  { id: 'e5', team: 'enemy', cls: 'mite', name: 'Mite II', x: 6, y: 5, speed: 6 },
];
