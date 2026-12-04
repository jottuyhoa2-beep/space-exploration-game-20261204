// Sound, all synthesized with WebAudio: an engine hum that follows speed, and short
// blips for scans, pickups, discoveries and hits. No audio files.
export function createAudio() {
  let ctx = null;
  let hum = null;
  let humGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      hum = ctx.createOscillator();
      hum.type = 'sawtooth';
      hum.frequency.value = 42;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      humGain = ctx.createGain();
      humGain.gain.value = 0;
      hum.connect(filter);
      filter.connect(humGain);
      humGain.connect(ctx.destination);
      hum.start();
    } catch {
      ctx = null;
    }
  }

  function blip(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    try {
      const o = ctx.createOscillator();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol || 0.12, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + dur);
    } catch {
      // Audio is decoration; a failure never stops the game.
    }
  }

  return {
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setMuted(m) {
      muted = m;
      if (humGain) humGain.gain.value = 0;
    },
    isMuted() {
      return muted;
    },
    /** Called every frame: hum follows speed and thrust. */
    engine(speed, thrusting) {
      if (!ctx || muted || !humGain) return;
      const target = thrusting ? 0.05 + Math.min(0.05, speed / 9000) : 0.012;
      humGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
      hum.frequency.setTargetAtTime(42 + speed * 0.09, ctx.currentTime, 0.1);
    },
    scanStart() {
      blip(660, 0.18, 'sine', 0.1, 990);
    },
    scanDone() {
      blip(523, 0.14, 'sine', 0.14);
      setTimeout(() => blip(784, 0.22, 'sine', 0.14), 120);
      setTimeout(() => blip(1046, 0.3, 'sine', 0.12), 260);
    },
    pickup() {
      blip(880, 0.12, 'triangle', 0.12, 1320);
    },
    fuel() {
      blip(392, 0.16, 'sine', 0.12, 587);
    },
    hit() {
      blip(140, 0.25, 'square', 0.16, 70);
    },
    complete() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.35, 'sine', 0.13), i * 160));
    },
  };
}
