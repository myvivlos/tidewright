export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, dur, type = 'triangle', gainVal = 0.08, delay = 0, endFreq = null) {
    const c = ensureCtx();
    if (!c) return;
    try {
      const now = c.currentTime + delay;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + dur);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // Audio failure must never interrupt gameplay.
    }
  }

  const EFFECTS = {
    step: () => tone(220, 0.06, 'triangle', 0.05, 0, 160),
    splash: () => tone(180, 0.14, 'sine', 0.07, 0, 95),
    hook: () => { tone(420, 0.09, 'sawtooth', 0.06, 0, 620); tone(260, 0.1, 'triangle', 0.06, 0.07, 180); },
    shove: () => tone(150, 0.13, 'square', 0.07, 0, 75),
    flare: () => { tone(520, 0.16, 'sine', 0.07, 0, 880); tone(760, 0.12, 'triangle', 0.04, 0.08, 420); },
    guard: () => tone(240, 0.15, 'triangle', 0.07, 0, 320),
    hit: () => tone(190, 0.1, 'square', 0.06, 0, 90),
    drown: () => { tone(240, 0.22, 'sine', 0.09, 0, 65); tone(140, 0.25, 'triangle', 0.07, 0.09, 55); },
    stun: () => { tone(480, 0.12, 'square', 0.06, 0, 290); },
    miss: () => tone(310, 0.1, 'sine', 0.04, 0, 210),
    tide: () => { tone(110, 0.35, 'sine', 0.08, 0, 165); },
    win: () => { tone(392, 0.14, 'triangle', 0.08, 0); tone(494, 0.14, 'triangle', 0.08, 0.12); tone(587, 0.24, 'triangle', 0.09, 0.24); },
    lose: () => { tone(262, 0.18, 'sawtooth', 0.06, 0); tone(220, 0.18, 'sawtooth', 0.06, 0.15); tone(165, 0.3, 'sawtooth', 0.07, 0.3); },
  };

  return {
    play(name) {
      if (muted) return;
      const fn = EFFECTS[name];
      if (fn) fn();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
