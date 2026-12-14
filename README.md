# tidewright

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/myvivlos/tidewright/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/myvivlos/tidewright/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

TIDEWRIGHT is a turn-based tactics game on a dusk tidal flat: three Wardens against five Rust Tide drifters on one small board, with a rising tide that floods the low ground every three rounds. Hook an enemy into deep water to drown it, shove it into a reef to stun it, flare the dusk haze so the Lamplighter's bolts stop missing, and hold the lantern posts for the extra range they give. Everything is plain static files and hand-drawn canvas art, with procedural WebAudio blips and no network request at all.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Hand the game in (writes `out/dossier.json` beside a copy of `game/` and `screenshots/`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=67gkvpx2&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
