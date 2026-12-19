'use strict';

/*
  MaiPri Sound Effects (Web Audio API)
  外部音声ファイル不要で動作する可愛いSE集
*/
window.Sound = (() => {
  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let lastHopAt = 0;

  function ensureContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.85;
      if (typeof ctx.createDynamicsCompressor === 'function') {
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -12;
        compressor.knee.value = 18;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.005;
        compressor.release.value = 0.12;
        masterGain.connect(compressor);
        compressor.connect(ctx.destination);
      } else {
        masterGain.connect(ctx.destination);
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    try {
      ensureContext();
    } catch (e) {}
  }

  function playTone({
    freq = 440,
    endFreq = null,
    type = 'sine',
    start = 0,
    duration = 0.16,
    gain = 0.25,
    attack = 0.01
  }) {
    const c = ensureContext();
    if (!c || !masterGain) return;
    const t0 = c.currentTime + start;
    const osc = c.createOscillator();
    const env = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(env);
    env.connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  function playButton() {
    playTone({ freq: 580, endFreq: 860, type: 'sine', duration: 0.09, gain: 0.22 });
    playTone({ freq: 1160, type: 'triangle', start: 0.03, duration: 0.07, gain: 0.12 });
  }

  function playScan() {
    playTone({ freq: 784, type: 'triangle', start: 0, duration: 0.14, gain: 0.24 });
    playTone({ freq: 1047, type: 'triangle', start: 0.07, duration: 0.18, gain: 0.26 });
    playTone({ freq: 1568, type: 'sine', start: 0.14, duration: 0.24, gain: 0.16 });
  }

  function playAppear() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((f, i) => {
      playTone({ freq: f, type: 'triangle', start: i * 0.045, duration: 0.24, gain: 0.2 });
      playTone({ freq: f * 2, type: 'sine', start: i * 0.045 + 0.01, duration: 0.2, gain: 0.08 });
    });
    playTone({ freq: 340, endFreq: 760, type: 'sine', start: 0, duration: 0.18, gain: 0.2 });
  }

  function playCountdown() {
    playTone({ freq: 880, type: 'triangle', duration: 0.12, gain: 0.24 });
    playTone({ freq: 1760, type: 'sine', duration: 0.08, gain: 0.1 });
  }

  function playStart() {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      playTone({ freq: f, type: 'triangle', start: i * 0.04, duration: 0.34, gain: 0.22 });
    });
    playTone({ freq: 1567.98, type: 'sine', start: 0.14, duration: 0.35, gain: 0.16 });
  }

  function playHop() {
    const now = performance.now();
    if (now - lastHopAt < 420) return;
    lastHopAt = now;
    playTone({ freq: 380, endFreq: 860, type: 'sine', duration: 0.14, gain: 0.22, attack: 0.008 });
    playTone({ freq: 760, endFreq: 1180, type: 'triangle', start: 0.025, duration: 0.11, gain: 0.1, attack: 0.008 });
  }

  function playSuccess(combo = 1) {
    const isPerfect = combo >= 5;
    const base = isPerfect
      ? [1046.5, 1318.5, 1567.98, 2093, 2637, 3135.96]
      : [783.99, 1046.5, 1318.5, 1567.98, 2093];
    base.forEach((f, i) => {
      playTone({
        freq: f,
        type: i % 2 === 0 ? 'triangle' : 'sine',
        start: i * 0.038,
        duration: isPerfect ? 0.36 : 0.28,
        gain: isPerfect ? 0.23 : 0.2
      });
    });
    playTone({
      freq: isPerfect ? 2637 : 2093,
      endFreq: isPerfect ? 3520 : 2637,
      type: 'sine',
      start: 0.12,
      duration: 0.34,
      gain: 0.14
    });
  }

  function playMiss() {
    playTone({ freq: 320, endFreq: 210, type: 'sawtooth', start: 0, duration: 0.16, gain: 0.14 });
    playTone({ freq: 230, endFreq: 145, type: 'triangle', start: 0.12, duration: 0.24, gain: 0.22 });
  }

  function playFinish() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    const times = [0, 0.09, 0.18, 0.28, 0.4, 0.5];
    notes.forEach((f, i) => {
      playTone({
        freq: f,
        type: 'triangle',
        start: times[i],
        duration: i === notes.length - 1 ? 0.55 : 0.2,
        gain: 0.22
      });
    });
  }

  function playStarPop(index) {
    const scale = [523.25, 587.33, 659.25, 739.99, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.5];
    const f = scale[Math.max(0, Math.min(scale.length - 1, index))];
    playTone({ freq: f, type: 'triangle', duration: 0.24, gain: 0.22 });
    playTone({ freq: f * 2, type: 'sine', start: 0.02, duration: 0.22, gain: 0.12 });
  }

  function playResultReveal(stars = 5) {
    const high = stars >= 8;
    const fanfare = high
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093]
      : [523.25, 659.25, 783.99, 1046.5, 1318.5];
    fanfare.forEach((f, i) => {
      playTone({
        freq: f,
        type: i < 3 ? 'triangle' : 'sine',
        start: i * 0.055,
        duration: high ? 0.72 : 0.56,
        gain: 0.2
      });
    });
    // フィナーレのキラキラシャワー
    [2093, 2637, 3135.96, 2349.32, 3520].forEach((f, i) => {
      playTone({
        freq: f,
        type: 'sine',
        start: 0.22 + i * 0.055,
        duration: 0.42,
        gain: 0.1
      });
    });
  }

  return {
    unlock,
    playButton,
    playScan,
    playAppear,
    playCountdown,
    playStart,
    playHop,
    playSuccess,
    playMiss,
    playFinish,
    playStarPop,
    playResultReveal
  };
})();