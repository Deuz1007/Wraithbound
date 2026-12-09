(function (global) {
  'use strict';

  const ReaperGame = (global.ReaperGame = global.ReaperGame || {});

  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let noiseBuffer = null;
  let muted = false;
  let ambienceStarted = false;
  let ambienceNodes = null;
  let ambienceGain = null;

  const MASTER_VOLUME = 0.55;

  function createNoiseBuffer(audioCtx, durationSec) {
    const sampleRate = audioCtx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = audioCtx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(muted ? 0 : MASTER_VOLUME, ctx.currentTime);

      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      noiseBuffer = createNoiseBuffer(ctx, 2.0);
    }

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function getOutputNode() {
    return compressor || masterGain;
  }

  function canPlay() {
    const audioCtx = ensureContext();
    if (!audioCtx || muted) return null;
    if (audioCtx.state === 'suspended') return null;
    return audioCtx;
  }

  function playTone(opts) {
    const audioCtx = canPlay();
    if (!audioCtx) return;

    const now = audioCtx.currentTime + (opts.delay || 0);
    const duration = opts.duration || 0.2;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = opts.type || 'sine';
    const startFreq = Math.max(20, opts.startFreq || 220);
    const endFreq = Math.max(20, opts.endFreq || startFreq);

    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
      if (opts.expFreq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      } else {
        osc.frequency.linearRampToValueAtTime(endFreq, now + duration);
      }
    }

    const peak = opts.gain || 0.2;
    const attack = opts.attack || 0.008;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    let lastNode = osc;
    if (opts.filterFreq) {
      const filter = audioCtx.createBiquadFilter();
      filter.type = opts.filterType || 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, now);
      if (opts.filterEndFreq) {
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(40, opts.filterEndFreq),
          now + duration
        );
      }
      if (opts.q) filter.Q.setValueAtTime(opts.q, now);
      lastNode.connect(filter);
      lastNode = filter;
    }

    lastNode.connect(gain);
    gain.connect(getOutputNode());

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise(opts) {
    const audioCtx = canPlay();
    if (!audioCtx || !noiseBuffer) return;

    const now = audioCtx.currentTime + (opts.delay || 0);
    const duration = opts.duration || 0.15;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(Math.max(40, opts.startFreq || 800), now);
    if (opts.endFreq && opts.endFreq !== opts.startFreq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), now + duration);
    }
    filter.Q.setValueAtTime(opts.q || 1.5, now);

    const gain = audioCtx.createGain();
    const peak = opts.gain || 0.15;
    const attack = opts.attack || 0.006;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(getOutputNode());

    const offset = Math.random() * 0.8;
    src.start(now, offset, duration + 0.03);
  }

  const Audio = {
    init: function () {
      return ensureContext();
    },

    toggleMute: function () {
      muted = !muted;
      if (ctx && masterGain) {
        masterGain.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, ctx.currentTime, 0.02);
      }
      return muted;
    },

    isMuted: function () {
      return muted;
    },

    startAmbience: function () {
      const audioCtx = ensureContext();
      if (!audioCtx || ambienceStarted) return;
      ambienceStarted = true;

      const now = audioCtx.currentTime;
      ambienceGain = audioCtx.createGain();
      ambienceGain.gain.setValueAtTime(0.0001, now);
      ambienceGain.gain.linearRampToValueAtTime(0.065, now + 2.4);
      ambienceGain.connect(getOutputNode());

      // Deep gothic cathedral sub-drone (D2 + A2 + faint F3 minor color)
      const droneFilter = audioCtx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.setValueAtTime(340, now);
      droneFilter.Q.setValueAtTime(1.2, now);
      droneFilter.connect(ambienceGain);

      const osc1 = audioCtx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(73.42, now); // D2
      const g1 = audioCtx.createGain();
      g1.gain.setValueAtTime(0.45, now);
      osc1.connect(g1);
      g1.connect(droneFilter);

      const osc2 = audioCtx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(110.0, now); // A2
      const g2 = audioCtx.createGain();
      g2.gain.setValueAtTime(0.28, now);
      osc2.connect(g2);
      g2.connect(droneFilter);

      const osc3 = audioCtx.createOscillator();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(174.61, now); // F3
      const g3 = audioCtx.createGain();
      g3.gain.setValueAtTime(0.11, now);
      osc3.connect(g3);
      g3.connect(droneFilter);

      // Slow spectral breath LFO modulating filter cutoff
      const lfo = audioCtx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.11, now);
      const lfoGain = audioCtx.createGain();
      lfoGain.gain.setValueAtTime(110, now);
      lfo.connect(lfoGain);
      lfoGain.connect(droneFilter.frequency);

      // Distant crypt wind loop
      const windSrc = audioCtx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      const windFilter = audioCtx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(420, now);
      windFilter.Q.setValueAtTime(2.6, now);
      const windGain = audioCtx.createGain();
      windGain.gain.setValueAtTime(0.12, now);
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ambienceGain);

      osc1.start(now);
      osc2.start(now);
      osc3.start(now);
      lfo.start(now);
      windSrc.start(now);

      ambienceNodes = { osc1, osc2, osc3, lfo, windSrc };
    },

    playJump: function () {
      playNoise({
        filterType: 'bandpass',
        startFreq: 420,
        endFreq: 1350,
        q: 1.6,
        duration: 0.11,
        gain: 0.14,
      });
      playTone({
        type: 'triangle',
        startFreq: 170,
        endFreq: 390,
        expFreq: true,
        duration: 0.13,
        gain: 0.15,
      });
    },

    playLand: function () {
      playTone({
        type: 'sine',
        startFreq: 115,
        endFreq: 44,
        expFreq: true,
        duration: 0.11,
        gain: 0.22,
      });
      playNoise({
        filterType: 'lowpass',
        startFreq: 520,
        endFreq: 160,
        q: 1.0,
        duration: 0.08,
        gain: 0.14,
      });
    },

    playDash: function () {
      playNoise({
        filterType: 'bandpass',
        startFreq: 1600,
        endFreq: 360,
        q: 1.4,
        duration: 0.19,
        gain: 0.22,
      });
      playTone({
        type: 'sawtooth',
        startFreq: 260,
        endFreq: 92,
        expFreq: true,
        filterFreq: 750,
        filterEndFreq: 200,
        duration: 0.18,
        gain: 0.12,
      });
      playTone({
        type: 'sine',
        startFreq: 680,
        endFreq: 440,
        expFreq: true,
        duration: 0.16,
        gain: 0.07,
      });
    },

    playSlash: function () {
      playNoise({
        filterType: 'highpass',
        startFreq: 1900,
        endFreq: 680,
        q: 1.2,
        duration: 0.12,
        gain: 0.19,
      });
      playTone({
        type: 'triangle',
        startFreq: 760,
        endFreq: 230,
        expFreq: true,
        duration: 0.1,
        gain: 0.13,
      });
      playTone({
        type: 'sine',
        startFreq: 1420,
        endFreq: 980,
        expFreq: true,
        duration: 0.08,
        gain: 0.06,
      });
    },

    playHit: function () {
      playTone({
        type: 'square',
        startFreq: 185,
        endFreq: 62,
        expFreq: true,
        filterFreq: 900,
        duration: 0.11,
        gain: 0.18,
      });
      playNoise({
        filterType: 'bandpass',
        startFreq: 1250,
        endFreq: 420,
        q: 1.8,
        duration: 0.09,
        gain: 0.18,
      });
      playTone({
        type: 'sine',
        startFreq: 880,
        endFreq: 1120,
        expFreq: true,
        duration: 0.09,
        gain: 0.08,
      });
    },

    playPogo: function () {
      playTone({
        type: 'triangle',
        startFreq: 340,
        endFreq: 860,
        expFreq: true,
        duration: 0.15,
        gain: 0.2,
      });
      playTone({
        type: 'sine',
        startFreq: 1120,
        endFreq: 1680,
        expFreq: true,
        duration: 0.14,
        gain: 0.12,
      });
      playNoise({
        filterType: 'bandpass',
        startFreq: 2100,
        endFreq: 950,
        q: 2.0,
        duration: 0.08,
        gain: 0.11,
      });
    },

    playHurt: function () {
      playTone({
        type: 'sawtooth',
        startFreq: 165,
        endFreq: 52,
        expFreq: true,
        filterFreq: 650,
        filterEndFreq: 160,
        duration: 0.28,
        gain: 0.25,
      });
      playTone({
        type: 'square',
        startFreq: 118,
        endFreq: 46,
        expFreq: true,
        filterFreq: 420,
        duration: 0.24,
        gain: 0.16,
      });
      playNoise({
        filterType: 'lowpass',
        startFreq: 900,
        endFreq: 180,
        duration: 0.18,
        gain: 0.2,
      });
    },

    playHeal: function () {
      const notes = [392.0, 493.88, 587.33, 783.99];
      notes.forEach((freq, idx) => {
        playTone({
          type: 'sine',
          startFreq: freq,
          endFreq: freq * 1.02,
          delay: idx * 0.055,
          duration: 0.36,
          attack: 0.03,
          gain: 0.11,
        });
      });
      playNoise({
        filterType: 'bandpass',
        startFreq: 1400,
        endFreq: 2600,
        q: 3.0,
        duration: 0.32,
        attack: 0.04,
        gain: 0.06,
      });
    },

    playCast: function () {
      playTone({
        type: 'sine',
        startFreq: 740,
        endFreq: 280,
        expFreq: true,
        duration: 0.24,
        gain: 0.18,
      });
      playTone({
        type: 'triangle',
        startFreq: 1180,
        endFreq: 520,
        expFreq: true,
        duration: 0.19,
        gain: 0.11,
      });
      playNoise({
        filterType: 'bandpass',
        startFreq: 1800,
        endFreq: 620,
        q: 2.2,
        duration: 0.2,
        gain: 0.14,
      });
    },

    playUrnBreak: function () {
      playNoise({
        filterType: 'highpass',
        startFreq: 1500,
        endFreq: 900,
        q: 1.0,
        duration: 0.16,
        gain: 0.2,
      });
      [980, 1460, 2120].forEach((freq, idx) => {
        playTone({
          type: 'triangle',
          startFreq: freq,
          endFreq: freq * 0.72,
          delay: idx * 0.025,
          duration: 0.09,
          gain: 0.09,
        });
      });
    },

    playBossRoar: function () {
      playTone({
        type: 'sawtooth',
        startFreq: 96,
        endFreq: 42,
        expFreq: true,
        filterFreq: 460,
        filterEndFreq: 140,
        duration: 0.95,
        attack: 0.06,
        gain: 0.26,
      });
      playTone({
        type: 'sawtooth',
        startFreq: 103,
        endFreq: 45,
        expFreq: true,
        filterFreq: 520,
        filterEndFreq: 150,
        duration: 0.92,
        attack: 0.08,
        gain: 0.22,
      });
      playNoise({
        filterType: 'bandpass',
        startFreq: 480,
        endFreq: 170,
        q: 1.4,
        duration: 0.85,
        attack: 0.05,
        gain: 0.22,
      });
    },

    playShrine: function () {
      // Haunting crystalline cathedral arpeggio (D minor 9)
      const chord = [293.66, 440.0, 523.25, 659.25, 880.0];
      chord.forEach((freq, idx) => {
        playTone({
          type: 'sine',
          startFreq: freq,
          endFreq: freq,
          delay: idx * 0.075,
          duration: 0.75,
          attack: 0.02,
          gain: 0.12,
        });
      });
    },

    playVictory: function () {
      // Solemn triumphant gothic fanfare (D -> F -> A -> D5)
      const notes = [
        { f: 293.66, d: 0.0, len: 0.45 },
        { f: 349.23, d: 0.16, len: 0.45 },
        { f: 440.0, d: 0.32, len: 0.55 },
        { f: 587.33, d: 0.52, len: 1.05 },
        { f: 880.0, d: 0.54, len: 0.95 },
      ];
      notes.forEach((n) => {
        playTone({
          type: 'triangle',
          startFreq: n.f,
          endFreq: n.f,
          delay: n.d,
          duration: n.len,
          attack: 0.025,
          filterFreq: 2200,
          gain: 0.14,
        });
      });
    },
  };

  ReaperGame.Audio = Audio;
})(window);
