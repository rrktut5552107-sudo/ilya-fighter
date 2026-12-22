/* ============================================================
   ИЛЬЯ: ОГОНЬ И ЛЁД — 8-битный звук и музыка (WebAudio)
   ============================================================ */
(function () {
  'use strict';
  const FF = (window.FF = window.FF || {});
  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const STEP = 60 / 144 / 4; // длительность 16-й доли (144 BPM)

  // ---------- Музыка: 4 такта по 16 долей, Dm | Dm | Bb | A ----------
  const LEAD_BARS = [
    [[69, 2], [74, 2], [77, 2], [76, 2], [74, 2], [72, 2], [74, 4]],
    [[69, 2], [74, 2], [79, 2], [77, 2], [76, 2], [74, 2], [69, 4]],
    [[70, 2], [74, 2], [77, 2], [74, 2], [79, 2], [77, 2], [74, 4]],
    [[69, 2], [73, 2], [76, 2], [73, 2], [81, 2], [79, 2], [76, 2], [73, 2]]
  ];
  const ARP_CHORDS = [[62, 65, 69, 74], [62, 65, 69, 74], [58, 62, 65, 70], [57, 61, 64, 69]];
  const BASS_BARS = [
    [38, null, 38, null, 50, null, 38, null, 38, null, 38, null, 50, null, 45, null],
    [38, null, 38, null, 50, null, 38, null, 38, null, 38, null, 50, null, 45, null],
    [46, null, 46, null, 58, null, 46, null, 46, null, 46, null, 58, null, 53, null],
    [45, null, 45, null, 57, null, 45, null, 45, null, 45, null, 57, null, 52, null]
  ];

  const LEAD_FLAT = [];
  const ARP_FLAT = [];
  const BASS_FLAT = [];
  for (let bar = 0; bar < 4; bar++) {
    const lbar = new Array(16).fill(null);
    let s = 0;
    for (const [m, len] of LEAD_BARS[bar]) { lbar[s] = { m, len }; s += len; }
    for (let i = 0; i < 16; i++) {
      LEAD_FLAT.push(lbar[i]);
      const ch = ARP_CHORDS[bar];
      ARP_FLAT.push(ch[(i + (i >> 2)) % ch.length]);
      BASS_FLAT.push(BASS_BARS[bar][i]);
    }
  }

  const Sound = {
    ctx: null, master: null, musicBus: null, sfxBus: null,
    wave25: null, wave12: null, noiseBuf: null,
    enabled: true, musicOn: false, _timer: null, _step: 0, _nextT: 0, _vol: 0.5,

    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        const ctx = new AC();
        this.ctx = ctx;
        this.master = ctx.createGain();
        this.master.gain.value = this.enabled ? this._vol : 0;
        this.master.connect(ctx.destination);
        this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0.85; this.musicBus.connect(this.master);
        this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = 1.0; this.sfxBus.connect(this.master);
        const mk = (d) => {
          const n = 28, re = new Float32Array(n), im = new Float32Array(n);
          for (let i = 1; i < n; i++) re[i] = (4 / (i * Math.PI)) * Math.sin(i * Math.PI * d);
          return ctx.createPeriodicWave(re, im);
        };
        this.wave25 = mk(0.25);
        this.wave12 = mk(0.125);
        const len = Math.floor(ctx.sampleRate * 1.0);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        let s = 987654321;
        for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 1073741823.5) - 1; }
        this.noiseBuf = buf;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        return ctx;
      } catch (e) {
        this.ctx = null;
        return null;
      }
    },

    // ---------- низкоуровневые генераторы ----------
    tone(dest, type, freq, t, dur, vol, opt) {
      const ctx = this.ctx;
      if (!ctx || !dest) return;
      opt = opt || {};
      const o = ctx.createOscillator(), g = ctx.createGain();
      if (type === 'pulse25') o.setPeriodicWave(this.wave25);
      else if (type === 'pulse12') o.setPeriodicWave(this.wave12);
      else o.type = type;
      o.frequency.setValueAtTime(Math.max(20, freq), t);
      if (opt.to) {
        const sl = opt.slide || dur;
        o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.to), t + sl);
      }
      const atk = opt.attack != null ? opt.attack : 0.005;
      if (opt.exp) {
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + atk);
        g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
      } else {
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + atk);
        g.gain.setValueAtTime(vol, t + Math.max(atk, dur - 0.04));
        g.gain.linearRampToValueAtTime(0.0001, t + dur);
      }
      if (opt.vib) {
        const l = ctx.createOscillator(), lg = ctx.createGain();
        l.frequency.value = opt.vib;
        lg.gain.value = opt.vibDepth || 6;
        l.connect(lg); lg.connect(o.frequency);
        l.start(t); l.stop(t + dur + 0.03);
      }
      o.connect(g); g.connect(dest);
      o.start(t); o.stop(t + dur + 0.04);
    },

    noise(dest, t, dur, vol, opt) {
      const ctx = this.ctx;
      if (!ctx || !dest) return;
      opt = opt || {};
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = opt.filter || 'highpass';
      flt.frequency.setValueAtTime(opt.freq || 1000, t);
      if (opt.to) flt.frequency.exponentialRampToValueAtTime(Math.max(40, opt.to), t + dur);
      if (opt.q) flt.Q.value = opt.q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
      src.connect(flt); flt.connect(g); g.connect(dest);
      src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.03);
    },

    // ---------- музыка ----------
    startMusic() {
      if (!this.enabled) return;
      const ctx = this.ensure();
      if (!ctx || this.musicOn) return;
      this.musicOn = true;
      this._step = 0;
      this._nextT = ctx.currentTime + 0.1;
      this._timer = setInterval(() => this._sched(), 40);
    },
    stopMusic() {
      this.musicOn = false;
      if (this._timer) { clearInterval(this._timer); this._timer = null; }
    },
    _sched() {
      const ctx = this.ctx;
      if (!ctx || !this.musicOn) return;
      if (this._nextT < ctx.currentTime - 0.25) this._nextT = ctx.currentTime + 0.05;
      while (this._nextT < ctx.currentTime + 0.16) {
        this._playStep(this._step, this._nextT);
        this._nextT += STEP;
        this._step = (this._step + 1) % 64;
      }
    },
    _playStep(step, t) {
      const bus = this.musicBus;
      const bar = step >> 4, s = step & 15;
      const bn = BASS_FLAT[step];
      if (bn) this.tone(bus, 'triangle', midi(bn), t, STEP * 1.8, 0.2);
      if (ARP_FLAT[step]) this.tone(bus, 'pulse12', midi(ARP_FLAT[step]), t, STEP * 0.9, 0.03);
      const ld = LEAD_FLAT[step];
      if (ld) this.tone(bus, 'pulse25', midi(ld.m), t, ld.len * STEP * 0.92, 0.075, { vib: 6, vibDepth: 5 });
      // барабаны
      if (s === 0 || s === 8 || (s === 10 && bar !== 2) || (s === 14 && (bar === 1 || bar === 3))) {
        this.tone(bus, 'triangle', 150, t, 0.11, 0.42, { to: 42, exp: true });
        this.noise(bus, t, 0.04, 0.12, { filter: 'lowpass', freq: 320 });
      }
      if (s === 4 || s === 12) {
        this.noise(bus, t, 0.12, 0.22, { filter: 'bandpass', freq: 1900, q: 0.8 });
        this.tone(bus, 'triangle', 220, t, 0.07, 0.16, { to: 120, exp: true });
      }
      if (s % 2 === 0) this.noise(bus, t, 0.03, s % 4 === 2 ? 0.1 : 0.045, { filter: 'highpass', freq: 6500 });
    },

    // ---------- звуковые эффекты ----------
    ui() { const c = this.ensure(); if (!c) return; this.tone(this.sfxBus, 'pulse25', 880, c.currentTime, 0.07, 0.15); },
    whoosh(heavy) {
      const c = this.ensure(); if (!c) return; const t = c.currentTime;
      this.noise(this.sfxBus, t, heavy ? 0.17 : 0.09, heavy ? 0.26 : 0.15, { filter: 'bandpass', freq: heavy ? 450 : 900, to: heavy ? 1500 : 2300, q: 1.2 });
    },
    hit(heavy) {
      const c = this.ensure(); if (!c) return; const t = c.currentTime; const v = heavy ? 1 : 0.72;
      this.noise(this.sfxBus, t, heavy ? 0.16 : 0.09, 0.5 * v, { filter: 'lowpass', freq: heavy ? 3200 : 5200 });
      this.tone(this.sfxBus, 'square', heavy ? 190 : 260, t, heavy ? 0.16 : 0.1, 0.24 * v, { to: heavy ? 55 : 90, exp: true });
      if (heavy) this.tone(this.sfxBus, 'triangle', 120, t, 0.24, 0.4, { to: 40, exp: true });
    },
    block() {
      const c = this.ensure(); if (!c) return; const t = c.currentTime;
      this.tone(this.sfxBus, 'pulse25', 1400, t, 0.07, 0.16, { to: 900, exp: true });
      this.tone(this.sfxBus, 'square', 2300, t, 0.05, 0.1, { to: 1800, exp: true });
      this.noise(this.sfxBus, t, 0.06, 0.22, { filter: 'highpass', freq: 3200 });
    },
    jump() { const c = this.ensure(); if (!c) return; this.tone(this.sfxBus, 'pulse12', 230, c.currentTime, 0.12, 0.1, { to: 560, exp: true }); },
    fire() {
      const c = this.ensure(); if (!c) return; const t = c.currentTime;
      this.noise(this.sfxBus, t, 0.32, 0.3, { filter: 'bandpass', freq: 2400, to: 480 });
      this.tone(this.sfxBus, 'sawtooth', 760, t, 0.28, 0.14, { to: 170, exp: true });
      this.tone(this.sfxBus, 'square', 380, t, 0.22, 0.09, { to: 90, exp: true });
    },
    fireHit() {
      const c = this.ensure(); if (!c) return; const t = c.currentTime;
      this.noise(this.sfxBus, t, 0.34, 0.5, { filter: 'lowpass', freq: 2600, to: 180 });
      this.tone(this.sfxBus, 'triangle', 150, t, 0.3, 0.42, { to: 38, exp: true });
      this.tone(this.sfxBus, 'pulse25', 420, t, 0.14, 0.12, { to: 80, exp: true });
    },
    ice() {
      const c = this.ensure(); if (!c) return; const t = c.currentTime;
      this.noise(this.sfxBus, t, 0.26, 0.22, { filter: 'bandpass', freq: 1400, to: 4600, q: 2 });
      this.tone(this.sfxBus, 'sine', 880, t, 0.26, 0.18, { to: 1900, exp: true });
      this.tone(this.sfxBus, 'pulse12', 1500, t, 0.18, 0.07, { to: 2500, exp: true });
    },
    iceHit() {
      const c = this.ensure(); if (!c) return; const t = c.currentTime;
      this.noise(this.sfxBus, t, 0.2, 0.34, { filter: 'highpass', freq: 3600 });
      this.tone(this.sfxBus, 'pulse12', 1900, t, 0.17, 0.13, { to: 620, exp: true });
      this.tone(this.sfxBus, 'sine', 2500, t, 0.12, 0.1, { to: 1400, exp: true });
    },
    teleport() {
      const c = this.ensure(); if (!c) return; const t = c.currentTime;
      this.tone(this.sfxBus, 'pulse25', 280, t, 0.09, 0.18, { to: 1700, exp: true });
      this.tone(this.sfxBus, 'pulse25', 1700, t + 0.09, 0.13, 0.16, { to: 180, exp: true });
      this.noise(this.sfxBus, t, 0.2, 0.18, { filter: 'highpass', freq: 2200 });
    },
    ultCharge() {
      const c = this.ensure(); if (!c) return; const t = c.currentTime;
      this.tone(this.sfxBus, 'pulse25', 130, t, 0.56, 0.2, { to: 980, attack: 0.1, vib: 22, vibDepth: 22 });
      this.tone(this.sfxBus, 'triangle', 65, t, 0.56, 0.3, { to: 340, attack: 0.1 });
      this.noise(this.sfxBus, t, 0.55, 0.16, { filter: 'highpass', freq: 1200, to: 6000 });
    },
    ultFire() {
      const c = this.ensure(); if (!c) return; const t = c.currentTime;
      this.noise(this.sfxBus, t, 0.9, 0.55, { filter: 'lowpass', freq: 1900, to: 110 });
      this.tone(this.sfxBus, 'sawtooth', 210, t, 0.7, 0.24, { to: 40, exp: true });
      this.tone(this.sfxBus, 'triangle', 95, t, 0.85, 0.5, { to: 28, exp: true });
      this.tone(this.sfxBus, 'pulse25', 620, t, 0.3, 0.12, { to: 70, exp: true });
    },
    ko() {
      const c = this.ensure(); if (!c) return; const t = c.currentTime;
      this.noise(this.sfxBus, t, 0.8, 0.5, { filter: 'lowpass', freq: 1600, to: 100 });
      this.tone(this.sfxBus, 'triangle', 110, t, 0.9, 0.5, { to: 30, exp: true });
      this.tone(this.sfxBus, 'pulse25', 220, t, 0.7, 0.16, { to: 55, exp: true });
    },
    roundStart() {
      const c = this.ensure(); if (!c) return; const t = c.currentTime;
      this.tone(this.sfxBus, 'pulse25', 523, t, 0.1, 0.16);
      this.tone(this.sfxBus, 'pulse25', 659, t + 0.11, 0.1, 0.16);
      this.tone(this.sfxBus, 'pulse25', 784, t + 0.22, 0.14, 0.17);
    },
    fight() {
      const c = this.ensure(); if (!c) return; const t = c.currentTime;
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => {
        this.tone(this.sfxBus, 'pulse25', f, t + i * 0.045, 0.07, 0.17);
        this.tone(this.sfxBus, 'pulse25', f, t + 0.2, 0.3, 0.13);
      });
      this.noise(this.sfxBus, t + 0.2, 0.3, 0.2, { filter: 'highpass', freq: 2500 });
    },
    win() {
      const c = this.ensure(); if (!c) return; const t = c.currentTime + 0.02;
      const mel = [[523, 0, 0.11], [659, 0.11, 0.11], [784, 0.22, 0.11], [1047, 0.33, 0.24], [988, 0.59, 0.11], [1047, 0.7, 0.14], [1319, 0.86, 0.55]];
      for (const [f, off, d] of mel) {
        this.tone(this.sfxBus, 'pulse25', f, t + off, d, 0.17);
        this.tone(this.sfxBus, 'pulse12', f / 2, t + off, d, 0.1);
      }
      for (const [f, off, d] of [[131, 0, 0.3], [165, 0.33, 0.25], [196, 0.59, 0.2], [262, 0.86, 0.6]]) {
        this.tone(this.sfxBus, 'triangle', f, t + off, d, 0.34);
      }
    },
    lose() {
      const c = this.ensure(); if (!c) return; const t = c.currentTime + 0.02;
      const mel = [[392, 0, 0.26], [370, 0.26, 0.2], [349, 0.46, 0.2], [330, 0.66, 0.24], [262, 0.92, 0.7]];
      for (const [f, off, d] of mel) {
        this.tone(this.sfxBus, 'pulse25', f, t + off, d, 0.15, { vib: 6, vibDepth: 4 });
      }
      for (const [f, off, d] of [[98, 0, 0.5], [87, 0.46, 0.45], [65, 0.92, 0.8]]) {
        this.tone(this.sfxBus, 'triangle', f, t + off, d, 0.34);
      }
    },
    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) {
        const c = this.ensure();
        if (c && this.master) this.master.gain.value = this._vol;
      } else if (this.ctx && this.master) {
        this.master.gain.value = 0;
        this.stopMusic();
      }
      return this.enabled;
    }
  };

  FF.Sound = Sound;
})();
