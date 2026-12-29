export function createSoundEngine() {
  let ctx = null;
  let noiseBuf = null;
  let soundEnabled = true;
  let musicEnabled = false;
  let musicTimer = null;
  let musicStep = 0;
  let currentCombo = 0;
  let lastAlarmTime = -1;

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      // 1-second white noise buffer
      const sr = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, sr, sr);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < sr; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playSwing(heavy = false) {
    if (!soundEnabled) return;
    const c = ensureContext();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(heavy ? 320 : 620, now);
    filter.frequency.exponentialRampToValueAtTime(heavy ? 120 : 210, now + (heavy ? 0.24 : 0.14));
    filter.Q.value = 1.4;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(heavy ? 0.22 : 0.14, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.26 : 0.16));
    src.connect(filter).connect(gain).connect(c.destination);
    src.start(now);
    src.stop(now + 0.3);
  }

  const lastImpact = new Map();
  function playImpact(material, isDestroy = false, isCrit = false) {
    if (!soundEnabled) return;
    const c = ensureContext();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    // Avoid stacking dozens of identical voices for one chain of breakage.
    const key = material + (isDestroy ? '-break' : '-hit');
    if (now - (lastImpact.get(key) ?? -1) < 0.045) return;
    lastImpact.set(key, now);
    const gainScale = isDestroy ? 1.0 : 0.55;

    // Low punch thud
    const sub = c.createOscillator();
    const subG = c.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isCrit ? 150 : 120, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    subG.gain.setValueAtTime(0.28 * gainScale, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    sub.connect(subG).connect(c.destination);
    sub.start(now);
    sub.stop(now + 0.18);

    if (material === 'glass') {
      // Crystalline shard cascade
      const shards = isDestroy ? 7 : 3;
      for (let i = 0; i < shards; i++) {
        const delay = i * 0.022 + Math.random() * 0.03;
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(2400 + Math.random() * 3400, now + delay);
        osc.frequency.exponentialRampToValueAtTime(1600 + Math.random() * 900, now + delay + 0.12);
        g.gain.setValueAtTime(0.075 * gainScale, now + delay);
        g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.14);
        osc.connect(g).connect(c.destination);
        osc.start(now + delay);
        osc.stop(now + delay + 0.15);
      }
      playNoiseBurst(c, now, 3800, 'highpass', 0.22 * gainScale, isDestroy ? 0.34 : 0.12);
    } else if (material === 'ceramic') {
      for (let i = 0; i < (isDestroy ? 5 : 2); i++) {
        const d = i * 0.025;
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1100 + Math.random() * 1400, now + d);
        g.gain.setValueAtTime(0.09 * gainScale, now + d);
        g.gain.exponentialRampToValueAtTime(0.001, now + d + 0.09);
        osc.connect(g).connect(c.destination);
        osc.start(now + d);
        osc.stop(now + d + 0.1);
      }
      playNoiseBurst(c, now, 1800, 'bandpass', 0.18 * gainScale, 0.16);
    } else if (material === 'electronics') {
      // Electric zap + crunch
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.18);
      g.gain.setValueAtTime(0.14 * gainScale, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(g).connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.22);
      playNoiseBurst(c, now, 2200, 'bandpass', 0.2 * gainScale, 0.24);
    } else if (material === 'metal') {
      // Clang FM harmonic
      const osc = c.createOscillator();
      const osc2 = c.createOscillator();
      const g = c.createGain();
      osc.type = 'square';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(520 + Math.random() * 120, now);
      osc2.frequency.setValueAtTime(790 + Math.random() * 150, now);
      g.gain.setValueAtTime(0.08 * gainScale, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g); osc2.connect(g); g.connect(c.destination);
      osc.start(now); osc2.start(now);
      osc.stop(now + 0.3); osc2.stop(now + 0.3);
    } else {
      // Wood hollow crack
      playNoiseBurst(c, now, 540, 'bandpass', 0.24 * gainScale, 0.18);
    }
  }

  function playNoiseBurst(c, now, freq, type, vol, dur) {
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(f).connect(g).connect(c.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  function playHiss() {
    if (!soundEnabled) return;
    const c = ensureContext();
    if (!c || !noiseBuf) return;
    playNoiseBurst(c, c.currentTime, 3200, 'highpass', 0.16, 0.45);
  }

  function playExplosion() {
    if (!soundEnabled) return;
    const c = ensureContext();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.6);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.7);
    playNoiseBurst(c, now, 420, 'lowpass', 0.4, 0.68);
  }

  function playFuryStart() {
    if (!soundEnabled) return;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    [220, 330, 440, 660].forEach((freq, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, now + i * 0.045);
      o.frequency.exponentialRampToValueAtTime(freq * 1.12, now + i * 0.045 + 0.25);
      g.gain.setValueAtTime(0.06, now + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.3);
      o.connect(g).connect(c.destination);
      o.start(now + i * 0.045);
      o.stop(now + i * 0.045 + 0.32);
    });
  }

  function startMusicLoop() {
    if (musicTimer) return;
    musicTimer = window.setInterval(() => {
      if (!musicEnabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const step = musicStep % 16;
      musicStep++;
      // Minimal motorsport bass pulse (tight industrial groove)
      if (step % 4 === 0) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(98, now);
        o.frequency.exponentialRampToValueAtTime(36, now + 0.14);
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        o.connect(g).connect(ctx.destination);
        o.start(now);
        o.stop(now + 0.16);
      }
      if (step % 2 === 1 && currentCombo >= 3) {
        playNoiseBurst(ctx, now, 6200, 'highpass', 0.025, 0.045);
      }
      if (currentCombo >= 6 && (step === 0 || step === 6 || step === 10)) {
        const bass = ctx.createOscillator();
        const bg = ctx.createGain();
        bass.type = 'triangle';
        const notes = [65.4, 73.4, 82.4];
        bass.frequency.value = notes[step % notes.length];
        bg.gain.setValueAtTime(0.055, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        bass.connect(bg).connect(ctx.destination);
        bass.start(now);
        bass.stop(now + 0.19);
      }
    }, 130);
  }

  function playIntercomBeep() {
    if (!soundEnabled) return;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const notes = [880, 1175];
    notes.forEach((freq, i) => {
      const start = now + i * 0.085;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.09, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.08);
      o.connect(g).connect(c.destination);
      o.start(start);
      o.stop(start + 0.09);
    });
  }

  function playAlarmSiren() {
    if (!soundEnabled) return;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    if (lastAlarmTime >= 0 && now - lastAlarmTime < 0.6) return;
    lastAlarmTime = now;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(660, now);
    o.frequency.linearRampToValueAtTime(920, now + 0.08);
    o.frequency.linearRampToValueAtTime(660, now + 0.16);
    o.frequency.linearRampToValueAtTime(920, now + 0.24);
    o.frequency.linearRampToValueAtTime(660, now + 0.32);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1100;
    f.Q.value = 1.8;
    o.connect(f).connect(g).connect(c.destination);
    o.start(now);
    o.stop(now + 0.36);
  }

  function playMeetingBell() {
    if (!soundEnabled) return;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const partials = [
      { freq: 1046, gain: 0.12, dur: 0.55 },
      { freq: 1568, gain: 0.08, dur: 0.45 },
      { freq: 2093, gain: 0.055, dur: 0.38 },
    ];
    for (const p of partials) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(p.freq, now);
      g.gain.setValueAtTime(p.gain, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + p.dur);
      o.connect(g).connect(c.destination);
      o.start(now);
      o.stop(now + p.dur + 0.02);
    }
  }

  function playUsbPickup() {
    if (!soundEnabled) return;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const notes = [523, 659, 1046];
    notes.forEach((freq, i) => {
      const start = now + i * 0.07;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.11, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      o.connect(g).connect(c.destination);
      o.start(start);
      o.stop(start + 0.2);
    });
  }

  function playPurchase() {
    if (!soundEnabled) return;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const notes = [740, 1108];
    notes.forEach((freq, i) => {
      const start = now + i * 0.075;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.11, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
      o.connect(g).connect(c.destination);
      o.start(start);
      o.stop(start + 0.17);
    });
  }

  return {
    unlock: () => { ensureContext(); startMusicLoop(); },
    setSoundEnabled: (v) => { soundEnabled = Boolean(v); },
    setMusicEnabled: (v) => { musicEnabled = Boolean(v); if (v) startMusicLoop(); },
    setCombo: (c) => { currentCombo = c; },
    playSwing,
    playImpact,
    playHiss,
    playExplosion,
    playFuryStart,
    playIntercomBeep,
    playAlarmSiren,
    playMeetingBell,
    playUsbPickup,
    playPurchase,
  };
}
