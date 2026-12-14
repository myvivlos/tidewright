# TIDEWRIGHT — Phase 1 Implementation Plan

## 1. Goal & Judge Criteria Targets
Build **TIDEWRIGHT**, an original dusk tidal-flat turn-based tactics game under `game/` (pure static HTML + ES modules, zero build step, zero network requests), handed in by `main.ts` (`make.fun` bounty: *"Make the best turn-based tactics game you can and hand it in"*).

| Weight | Judge Criterion | Concrete Target in TIDEWRIGHT |
|---|---|---|
| 1 | Complete playable tactics game | Irregular `9x7` sandflat grid, 3 Wardens vs 5 Rust Tide Drifters, top 6-slot initiative strip, Move+Action turn loop (mouse + keyboard), rising tide every 3 rounds that shrinks the board until Win or Lose. |
| 2 | Fun & depth | Shallow water move cost `2`; Reef blocks move & LOS and stuns on impact (`1` turn); Lantern grants `+1` ranged reach; Flare clears Dusk Haze & marks targets; Hook (pull 2) / Shove (push 2) into Deep Water = instant Drown. |
| 3 | Feel & polish | Hover move tile previews path & cost; hover enemy previews exact damage/drown/stun OR exact miss/block reason (`BLOCKED: REEF COVER`, `MISS: DUSK HAZE`, `OUT OF RANGE`, `NEEDS STRAIGHT LINE`); clean resolve tweens, damage popups, muted-safe WebAudio blips. |
| 4 | Look & originality | 100% original setting/names/art/audio; dusk palette (deep teal, sand ochre, lantern amber); readable grid; distinct unit silhouettes; translucent move dots + thin `2.5px` amber range borders that never hide board art. |
| 5 | Structure | 11 single-purpose ES modules in `game/src/` named for their job, loaded via `index.html` -> `src/main.js` so the dossier outline is crisp and well below the `163,840`-byte text cap. |

**Gate & Transcript Rules:** Plain files only under `game/` (`<= 993` entries, `<= 48 MiB`, `index.html <= 1 MiB`), every ref a local file under `game/` or `data:` URI (zero network), `3–4` JPEGs in `screenshots/` (`<= 256 KiB` each, `1280x720`, first by name = cover), Node `22.18+`, all code written in-session, `main.ts` modified from starter.

## 2. File-by-File Map & Boundaries
**Create / Replace (`game/`):**
- `game/index.html` — Viewport-locked `1280x720` `<canvas id="game">`, inline dusk CSS, `<p id="status" role="status" aria-live="polite">`, `<script type="module" src="./src/main.js">`.
- `game/src/config.js` — Grid (`9x7`), dusk palette, canvas layout rects (`1280x720`), tile defs, 6 unit class templates, ability tables.
- `game/src/random.js` — Seeded `mulberry32` PRNG (`createRng(seed)`) and deterministic array picker.
- `game/src/map.js` — Deterministic `generateMap(seed)`: irregular `9x7` sandflat, elevations `0..4`, corner cutouts + tidal inlets + 1 flank pool (`D`), 6–8 shallow (`W`), 3–4 reefs (`R`), 2 lanterns (`L`), 6–8 haze tiles, BFS connectivity repair.
- `game/src/rules.js` — Pure rules: Dijkstra `getReachable`/`getPath`, integer Bresenham `hasLOS`, `nextToLantern`, `previewAction` (exact damage/combo/miss reason), `resolveDisplacement`.
- `game/src/state.js` — Real turn state machine: `createState(seed)`, round initiative & 6-slot lookahead, `moveUnit`, `useAbility`, `endTurn`, `advanceTide` (every 3 rounds), floating FX, combat log, win/lose checks.
- `game/src/ai.js` — Deterministic Rust Tide enemy AI (`decideEnemyTurn(state, unit)`) returning `{ moveTo, ability, target }`.
- `game/src/audio.js` — Procedural muted-safe WebAudio blips (`step`, `splash`, `hook`, `shove`, `flare`, `guard`, `hit`, `drown`, `stun`, `miss`, `tide`, `win`, `lose`).
- `game/src/render.js` — Canvas 2D renderer: dusk water backdrop, grid tiles, tide-warning pulse, haze wisps, move dots, thin amber attack borders, trajectory + damage/miss callout, distinct silhouettes, segmented HP bars, top initiative strip, right intel/log panel, bottom unit panel, Title/Win/Lose overlays.
- `game/src/input.js` — Mouse hover/click (grid + ability/end/restart/mute buttons) and keyboard (`WASD`/Arrows cursor, `1`/`2` ability, `Enter`/`Space` confirm, `E` end turn, `R` restart, `M` mute).
- `game/src/devhook.js` — Deterministic URL scene driver (`?scene=&seed=&turn=&t=&focus=`) stepping the real state machine with an internal Warden tactical bot + `ai.js`, wrapped in `try/catch`.
- `game/src/main.js` — Bootstraps state/renderer/audio/input; runs `devhook` (freezes live drift, paints 2 RAF frames, sets `window.__shotReady = true`) or interactive RAF loop (`220ms` move/hit tweens, `350ms` AI step pacing).

**Edit / Delete (Repo Root):**
- **Edit `main.ts`**: add `const GAME_TITLE = 'TIDEWRIGHT';`, capture `const dossier = buildDossier(out, caps);`, write it, and log `console.log(\`${GAME_TITLE}: wrote ${dossier.byteLength} bytes to dossier.json\`);`. Keep `caps` and `refusalReport` intact.
- **Edit `shots.json`**: update entries to the 4 scenes in Section 6.
- **Delete starter files**: `game/src/world.js`, `game/src/shots.js`, `screenshots/1-start.jpg`, `screenshots/2-play.jpg`, `screenshots/3-end.jpg`.

**MUST NOT TOUCH:** `vendor/makefun-game.ts` (never), `LICENSE`, `serve.ts`, gate caps in `main.ts` (`163840`, `4`/`262144`, `993`, `50331648`, `1000`), and **zero** network URLs (`http:`, `https:`, or protocol-relative `//`) anywhere in `game/` (including comments).

## 3. State Shape & Exact Rules
**State (`createState(seed)`):**
`{ seed, screen:'title'|'play'|'win'|'lose', round:1, turnCount:0, tideLevel:0, map:{ w:9, h:7, tiles:Tile[][] }, units:Unit[], activeId, roundQueue:string[], selectedAbility, hoverTile:null|{x,y}, cursor:{x,y}, log:string[], fx:FX[], stats:{ slain:0, drowned:0, stunned:0 } }`
- `Tile`: `{ x, y, type:'D'|'W'|'S'|'R'|'L', elev:0|1|2|3|4, haze:boolean, hazeClearUntil:number }`
- `Unit`: `{ id, team:'player'|'enemy', cls, name, x, y, hp, maxHp, move, speed, moved:false, acted:false, stunned:0, guarded:0, taunt:0, marked:0, empowered:0, alive:true }`
- `FX`: `{ kind:'text'|'line'|'ring', x, y, x2?, y2?, text?, color, ttl, maxTtl }`

**Grid, Terrain & Spawns (`9x7`, `x:0..8, y:0..6`):**
- Always `D` (`elev:0`): 12 corners `(0,0),(1,0),(0,1),(8,0),(7,0),(8,1),(0,6),(1,6),(0,5),(8,6),(7,6),(8,5)` + 2 tidal inlets `(4,0),(4,6)` + 1 seeded flank pool from `[(3,1),(5,1),(3,5),(5,5)]` (enables early Hook/Shove drowns).
- Elevations: 5-tile central crown `(4,3),(4,2),(4,4),(3,3),(5,3)` = `elev:4` (`S`, never floods out); 4 central corners `(3,2),(5,2),(3,4),(5,4)` = `elev:3` (`S`); 6–8 outer shore tiles = `elev:1` (`W`, move cost `2`); remaining non-`D` tiles = `elev:2` (`S`).
- Features: 3–4 Reef Walls (`R`, `elev:4`) placed in `x:3..5, y:1..5` (never on spawns or `(4,3)`); 2 Lantern Posts (`L`, `elev:4`) at one west `(2..3, 2..4)` and one east `(5..6, 2..4)` tile. Run BFS across walkable tiles (`S`/`W`); if any spawn or walkable tile is disconnected, convert blocking `R` to `S`.
- Dusk Haze: set `haze:true` on 6–8 walkable tiles in `x:4..7, y:1..5` with Manhattan distance `> 2` from both `L` tiles.
- Spawns (forced `S`, `elev>=2`, no `R`/`L`):
  - Wardens: `(1,2) Vane (hooker)`, `(1,4) Sera (lamplighter)`, `(2,3) Bram (anchor)`.
  - Drifters: `(6,1) Mite I`, `(7,2) Hulk I`, `(7,3) Singer`, `(7,4) Hulk II`, `(6,5) Mite II`.
- Terrain rules: `S` cost `1`; `W` cost `2`; `D`/`R`/`L`/occupied impassable; only `R` blocks LOS (`D` and `L` do NOT block LOS); standing orthogonally adjacent (`|dx|+|dy|===1`) to `L` adds `+1` to `maxRng` of ranged abilities.

**Units & Abilities (all integers, original names):**
- **Vane (`hooker`, player)**: HP `10`, Move `4`, Spd `10` — tall figure + curved hook pole.
  - `[1] hook`: ranged, `minRng:2, maxRng:3`, `line:true, los:true, hazeMiss:true`, `dmg:2`, `pull:2`.
  - `[2] gaff`: melee, `minRng:1, maxRng:1`, `dmg:4`.
- **Sera (`lamplighter`, player)**: HP `8`, Move `4`, Spd `8` — long coat + glowing amber lantern.
  - `[1] flare`: ranged, `minRng:1, maxRng:4`, `los:false, hazeMiss:false`, `dmg:1`, clears `haze` in `3x3` for `3` rounds, applies `marked:2` (`+1` dmg taken) to enemies in `3x3`.
  - `[2] shot`: ranged, `minRng:2, maxRng:4`, `los:true, hazeMiss:true`, `dmg:3`.
- **Bram (`anchor`, player)**: HP `13`, Move `3`, Spd `5` — broad silhouette + tower shield.
  - `[1] shove`: melee, `minRng:1, maxRng:1`, `line:true`, `dmg:2`, `push:2`.
  - `[2] guard`: self (`minRng:0, maxRng:0`), applies `guarded:1` (`-2` dmg taken) and `taunt:1` (radius `3`).
- **Mite I / Mite II (`mite`, enemy)**: HP `5`, Move `4`, Spd `9` / `6` — low 6-legged skitterer. `nip` (`rng:1`, `dmg:2`).
- **Hulk I / Hulk II (`hulk`, enemy)**: HP `11`, Move `2`, Spd `4` / `3` — wide barnacle brute. `slam` (`rng:1, line:true`, `dmg:4, push:1`).
- **Singer (`singer`, enemy)**: HP `7`, Move `3`, Spd `7` — thin tall glowing caster. `chant` (`rng:1–3`, ally `+3` HP + `empowered:1`); `wail` (`rng:1–3, los:true, hazeMiss:true`, `dmg:2`).

**Turn Loop, LOS, Preview/Damage, Displacement & Tide:**
- **Initiative**: Each round sorts living units by descending `speed` (tie: player before enemy, then `id`). Top strip shows next 6 turns wrapping into next round. Start of unit turn: clear its `guarded`/`taunt`, tick down `marked`/`empowered`; if `stunned > 0`, decrement `stunned`, float `"STUNNED"`, advance turn.
- **Move + Action**: Unit begins with `moved:false, acted:false`, `selectedAbility = abilities[0].id`. While `!moved && !acted`, render **both** translucent move dots AND thin amber range borders simultaneously. Clicking a reachable move tile moves the unit (`moved = true`, stays active for action). Clicking a valid ability target executes it (`acted = true`) and ends turn; pressing `E` ends turn early.
- **LOS (`hasLOS`)**: Integer Bresenham line between `(x1,y1)` and `(x2,y2)`; returns `{ ok:false, blocker:{x,y} }` if any strictly intermediate tile is `R`.
- **Preview & Miss/Block Priority (`previewAction`)**:
  1. `dist = |dx|+|dy|`; `maxRng = ab.maxRng + (ab.ranged && nextToLantern(actor) ? 1 : 0)`. Out of `[minRng, maxRng]` -> `{ canTarget:false, reason:'OUT OF RANGE' }`.
  2. `ab.line && dx !== 0 && dy !== 0` -> `{ canTarget:false, reason:'NEEDS STRAIGHT LINE' }`.
  3. `ab.los && !hasLOS(map, actor, target).ok` -> `{ canTarget:false, reason:'BLOCKED: REEF COVER', blocker }`.
  4. `ab.hazeMiss && tile.haze` -> `{ canTarget:true, willHit:false, dmg:0, reason:'MISS: DUSK HAZE' }` (firing spends action and floats `"MISS: DUSK HAZE"`).
  5. Hit: `base = ab.dmg + (actor.empowered>0 ? 1 : 0) + (target.marked>0 ? 1 : 0)`; `dmg = target.guarded>0 ? Math.max(0, base-2) : base`; simulate `resolveDisplacement` to show `DROWN!` or `STUN 1T` in preview!
- **Displacement (`resolveDisplacement(state, target, sx, sy, steps)`)**: Step 1 tile at a time (`sx,sy` unit vector): OOB or `D` -> **DROWN** (instant kill, `hp=0`, `stats.drowned++`); `R` -> stop prior tile, `+1` dmg & `stunned=1` (`stats.stunned++`); `L` or occupied -> stop prior tile, `+1` dmg; else move to tile.
- **Tide Phases**: On rounds `3, 6, 9` (`round % 3 === 0 && tideLevel < 3`), pulse cyan rim on all walkable tiles with `elev === tideLevel + 1` (`TIDE RISES NEXT`). At start of rounds `4, 7, 10`, increment `tideLevel` (`1..3`): non-`R`/`L` tiles with `elev <= tideLevel` become `D`, and `S` tiles with `elev === tideLevel + 1` become `W`. Any unit on a newly flooded `D` tile scrambles to nearest adjacent walkable tile (`elev > tideLevel`) taking `2` surge dmg, or drowns if none exists.
- **Win / Lose**: All enemies dead -> `screen = 'win'`; all players dead -> `screen = 'lose'`.

**Exact Enemy AI Policy (`decideEnemyTurn`):**
- Taunt filter: if any living Warden has `taunt > 0` within Manhattan distance `3` of the candidate tile, restrict attacks to that Warden when attackable from any reachable tile.
- **Singer**: (1) If any ally has `hp < maxHp`, move to highest-`elev` reachable tile farthest from Wardens within `chant` range (`1–3`) of lowest-HP% ally and `chant`; (2) else if any non-empowered ally in range, `chant` ally closest to Wardens; (3) else move to `rng 2–3` with clear LOS and non-haze to nearest Warden and `wail`.
- **Mite**: Score all `(reachableTile, nipTarget)` pairs: `+20` taunter, `+15` kill, `+(10 - target.hp)`, `+3` if `elev >= 2`, `-6` if adjacent to `D`. If none, move to reachable tile minimizing distance to nearest Warden (tie: higher `elev`, not adjacent to `D`).
- **Hulk**: Score all `(reachableTile, slamTarget)` pairs: `+45` push drowns, `+25` push stuns into `R`, `+20` taunter, `+12` kill, `+8` hit. If none, advance minimizing distance to taunter/nearest Warden.

## 4. Dev Hook Contract (`game/src/devhook.js`)
Parses `?scene=title|play|win|lose&seed=<n>&t=<seconds>|turn=<n>&focus=<hook|flare|shove|guard|x,y>` (also maps `?shot=start|play|end` -> `title|play|lose`).
- **Real state machine only (never mocked frames)**: creates `createState(seed)` and advances via real `moveUnit`/`useAbility`/`endTurn` using `ai.js` for Drifters and an internal deterministic Warden tactical bot (scores drown `+60`, reef stun `+35`, flare on hazed enemy `+30`, kill `+28`, guard when HP `<= 7` or adjacent `>= 2` enemies `+22`, else move toward engagement & hit).
- Defaults: `seed = parseInt(seed) || 7`; `targetTurn = turn ? parseInt(turn) : (t ? Math.max(1, Math.floor(parseFloat(t)/3)) : 6)`.
- `scene=title`: `screen = 'title'` over the live seeded board at turn 0.
- `scene=play`: step real turns until `state.turnCount >= targetTurn`; if `focus` is an ability name (`hook|flare|shove|guard`), step up to `+16` more turns (stopping before win/lose) until the Warden owning that ability starts its turn (`!moved && !acted`) with at least one enemy in range (if match would end early, replay same seed once stopping at the latest valid pre-end turn for that Warden). Select `focus` ability and set `hoverTile` to the best real target in range (for `hook`: prefer drown/stun/clean hit; for `flare`: prefer hazed enemy; if `focus` is `x,y`, hover `(x,y)`).
- `scene=win`: run optimal Warden bot vs `ai.js` (cap `140` turns) until `screen === 'win'`.
- `scene=lose`: run reckless Warden bot (skips guard/retreat, steps toward enemies & ends turn) vs `ai.js` (cap `140` turns) until `screen === 'lose'`.
- **Headless capture safety**: when `?scene=` (or `?shot=`) is active, `main.js` freezes interactive/AI timers so `--virtual-time-budget=2500` never drifts the frame, paints 2 RAF ticks, and sets `window.__shotReady = true`. Wrap hook in `try/catch` falling back to `seed=7, scene='title'`.

## 5. Ordered Execution Steps (Phase 2)
1. Delete obsolete starter files: `game/src/world.js`, `game/src/shots.js`, `screenshots/1-start.jpg`, `screenshots/2-play.jpg`, `screenshots/3-end.jpg`.
2. Write `game/src/config.js` (exact `1280x720` rects: Top Strip `16,10,1248,78`, Board `9x7` of `86x66` tiles at `42,106`, Right Intel+Log `842,106,422,462`, Bottom Unit Bar `16,584,1248,124`; dusk palette `#0a1922` deep, `#184654` shallow, `#9c8259` sand, `#3a464e` reef, `#f59e0b` amber) and `game/src/random.js`.
3. Write `game/src/map.js` and `game/src/rules.js`.
4. Write `game/src/state.js` and `game/src/ai.js`; run a quick Node ESM smoke check verifying seeds `5, 7, 11` simulate cleanly to `win`/`lose` and tide levels `1..3` without throwing.
5. Write `game/src/audio.js` and `game/src/render.js` (bold `2px`-outlined class silhouettes, chunky `6px` segmented HP bars, `r=8px` translucent move dots, `2.5px` amber range borders, crisp callout badges readable at `300px` wide).
6. Write `game/src/input.js`, `game/src/devhook.js`, and `game/src/main.js`.
7. Write `game/index.html`, update `shots.json`, and edit `main.ts` (`GAME_TITLE` + closing log line).
8. Run all verification commands in Section 6 and visually inspect all 4 screenshots (including `1-play.jpg` scaled to `300px` wide).

## 6. Definition of Done & Verification Commands
1. **Capture 4 deterministic screenshots** (each `1280x720` JPEG, `<= 262144` bytes):
   `python3 /home/mika/.hermes/skills/makefun-bounties/scripts/capture_game_shots.py --repo . --scene 1-play.jpg="scene=play&seed=7&turn=9&focus=hook" --scene 2-ability.jpg="scene=play&seed=11&turn=12&focus=flare" --scene 3-win.jpg="scene=win&seed=7" --scene 4-lose.jpg="scene=lose&seed=5"`
2. **Build & verify dossier** (exits `0`, writes `out/dossier.json`, report byte size & confirm text `< 163840`):
   `rm -rf out && mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts && ls -lh out/dossier.json screenshots/`
3. **Cover legibility check**: inspect `screenshots/1-play.jpg` at full size and downscaled to `300px` wide — must clearly show sandflat grid, translucent move dots, thin amber attack range border, top initiative strip, enemy HP bars, and bottom unit panel.
4. **Zero network references in `game/`** (command must print nothing):
   `grep -rnE 'https?:|["\x27(]//' game/`
5. **Gate & integrity caps**:
   - `find game -mindepth 1 | wc -l` is `<= 993` (target `13`); `stat -c%s game/index.html` is `<= 1048576` (target `< 2048`).
   - `git diff -- vendor/makefun-game.ts LICENSE` is empty; `git diff -- main.ts` is non-empty.

## 7. Risks & Rollback
- **Capture script fails or focus turn has weak framing**: fall back to deterministic alt params (`seed=13&turn=6&focus=hook`, `seed=17&turn=8&focus=flare`) or adjust `devhook.js` pre-end replay selection — **never** mock or hardcode a frame.
- **Dossier text approaches `163,840`-byte cap**: target total `game/` source `< 55 KiB`; if over, trim comments/whitespace in `render.js` and `state.js`.
- **Dev hook throws on malformed URL params**: guarded by `try/catch`, resets to valid `seed=7, scene='title'`, and still sets `window.__shotReady = true`.
- **Stale starter files left in `screenshots/` or `out/`**: deleting the 3 starter JPEGs in Step 1 and running `rm -rf out` before `node main.ts` prevents `screenshots.max` refusals.

## 8. Time Budget
- **Single implementation pass**: `< 45 min` (`config`/`random`/`map`/`rules`/`state`/`ai` ~15 min; `audio`/`render`/`input` ~18 min; `devhook`/`main`/`index.html`/`main.ts` ~7 min).
- **Verification**: `~5 min` (Node smoke test, `capture_game_shots.py`, `node main.ts`, grep/cap/visual checks), then hand back to caller.
