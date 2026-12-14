import { decideEnemyTurn } from './ai.js';
import { createAudio } from './audio.js';
import { stageFromUrl } from './devhook.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { createState, endTurn, getActiveUnit, moveUnit, useAbility } from './state.js';

const params = new URLSearchParams(window.location.search);
const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();

function announce(msg) {
  if (statusEl) statusEl.textContent = msg;
}

function playOutcomeAudio(audioSys, abilityId, outcome, state) {
  if (state.screen === 'win') { audioSys.play('win'); return; }
  if (state.screen === 'lose') { audioSys.play('lose'); return; }
  if (outcome === 'drown') audioSys.play('drown');
  else if (outcome === 'stun') audioSys.play('stun');
  else if (outcome === 'miss') audioSys.play('miss');
  else if (abilityId === 'hook' || abilityId === 'shove' || abilityId === 'flare' || abilityId === 'guard') {
    audioSys.play(abilityId);
  } else {
    audioSys.play('hit');
  }
}

if (params.has('scene') || params.has('shot')) {
  const staged = stageFromUrl(params);
  let painted = 0;
  function paintShot() {
    renderer.draw(staged, audio.isMuted(), 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paintShot);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paintShot);
} else {
  const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
  let seed = Number.isInteger(seedParam) && seedParam !== 0 ? seedParam : 7;
  let state = createState(seed);
  state.screen = 'title';

  let aiDelay = 0;
  let aiPlan = null;
  let lastRound = state.round;

  function startOrRestart(kind) {
    if (kind === 'restart') {
      seed = ((seed * 1664525 + 1013904223) >>> 0) % 99991 + 1;
      state = createState(seed);
    } else {
      state.screen = 'play';
    }
    aiDelay = 0;
    aiPlan = null;
    lastRound = state.round;
    announce('TIDEWRIGHT skirmish started.');
  }

  createInput(canvas, {
    getState: () => state,
    onStartOrRestart: startOrRestart,
    onSelect: () => audio.play('step'),
    onMove: (splash) => {
      audio.play(splash ? 'splash' : 'step');
      announce('Unit moved.');
    },
    onAbility: (abilityId, outcome, s) => {
      playOutcomeAudio(audio, abilityId, outcome, s);
      if (s.round > lastRound) {
        if ((s.round - 1) % 3 === 0) audio.play('tide');
        lastRound = s.round;
      }
      announce(s.log[0] ?? 'Action resolved.');
    },
    onEndTurn: (s) => {
      if (s.round > lastRound) {
        if ((s.round - 1) % 3 === 0) audio.play('tide');
        lastRound = s.round;
      }
      announce('Turn ended.');
    },
    onInvalid: (reason) => {
      audio.play('miss');
      announce(reason);
    },
    onToggleMute: () => audio.toggleMute(),
  });

  let prevTime = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - prevTime) / 1000);
    prevTime = now;

    // Smooth visual interpolation and floating FX decay
    for (const u of state.units) {
      const k = Math.min(1, dt * 11);
      u.renderX += (u.x - u.renderX) * k;
      u.renderY += (u.y - u.renderY) * k;
    }
    for (let i = state.fx.length - 1; i >= 0; i -= 1) {
      state.fx[i].ttl -= dt;
      if (state.fx[i].ttl <= 0) state.fx.splice(i, 1);
    }

    if (state.screen === 'play') {
      const active = getActiveUnit(state);
      if (active && active.team === 'enemy') {
        aiDelay += dt;
        if (!aiPlan && aiDelay >= 0.35) {
          aiPlan = decideEnemyTurn(state, active);
          if (aiPlan.moveTo && (aiPlan.moveTo.x !== active.x || aiPlan.moveTo.y !== active.y)) {
            const mv = moveUnit(state, active.id, aiPlan.moveTo.x, aiPlan.moveTo.y);
            if (mv.ok) audio.play(mv.splash ? 'splash' : 'step');
          }
        } else if (aiPlan && aiDelay >= 0.68) {
          if (aiPlan.abilityId && aiPlan.target) {
            const res = useAbility(state, active.id, aiPlan.abilityId, aiPlan.target.x, aiPlan.target.y);
            if (res.ok) playOutcomeAudio(audio, aiPlan.abilityId, res.outcome, state);
          }
          if (state.screen === 'play') endTurn(state);
          if (state.round > lastRound) {
            if ((state.round - 1) % 3 === 0) audio.play('tide');
            lastRound = state.round;
          }
          aiDelay = 0;
          aiPlan = null;
        }
      } else {
        aiDelay = 0;
        aiPlan = null;
      }
    }

    renderer.draw(state, audio.isMuted(), now / 1000);
  }

  announce('TIDEWRIGHT. Press Enter or click to start.');
  requestAnimationFrame(frame);
}
