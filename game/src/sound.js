// A few oscillator blips, nothing more: chop, gather, build, eat, hurt,
// a wolf going down, night falling, dawn, winning and losing. Everything is
// guarded, so a browser without audio (or a headless screenshot run) simply
// stays silent. AudioContext is only created on a user gesture.
export function createSound() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx !== null) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    } catch {
      ctx = null;
    }
  }
  function tone(freq, dur, type, gain, slideTo) {
    if (muted || ctx === null) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      g.gain.setValueAtTime(gain || 0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Silence is always acceptable.
    }
  }
  return {
    ensure,
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    chop() { tone(180, 0.08, 'square', 0.05); },
    gather() { tone(660, 0.12, 'sine', 0.08, 990); },
    build() { tone(220, 0.15, 'triangle', 0.09, 330); },
    eat() { tone(520, 0.1, 'sine', 0.07, 700); },
    hit() { tone(140, 0.25, 'sawtooth', 0.1, 70); },
    wolfDie() { tone(320, 0.3, 'sawtooth', 0.08, 90); },
    night() { tone(110, 0.6, 'sine', 0.08, 55); },
    day() { tone(440, 0.4, 'sine', 0.07, 660); },
    over() { tone(220, 0.8, 'sawtooth', 0.08, 55); },
    win() { tone(523, 0.25, 'sine', 0.09); setTimeout(() => tone(659, 0.25, 'sine', 0.09), 180); setTimeout(() => tone(784, 0.5, 'sine', 0.09), 360); },
  };
}
