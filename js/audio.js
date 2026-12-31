/* audio.js — fully procedural Web Audio soundscape (no audio files) */

export class DreamAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.zone = 0;
    this.tension = 0;
    this.timers = { thump: 4, drop: 1.5, note: 0.6, heart: 0 };
    this.zoneNodes = [null, null, null];
  }

  init() {
    if (this.ctx) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      const ctx = this.ctx;

      // master chain: master -> compressor -> destination
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.006; comp.release.value = 0.28;
      this.master.connect(comp); comp.connect(ctx.destination);

      this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = 1.0; this.sfxBus.connect(this.master);
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = this._makeImpulse(2.8, 2.6);
      this.reverbGain = ctx.createGain(); this.reverbGain.gain.value = 0.55;
      this.reverb.connect(this.reverbGain); this.reverbGain.connect(this.master);

      // shared white noise buffer (2s)
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const nd = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

      // tension layer (drone + tape hiss) — gain driven by tension
      this.tensionGain = ctx.createGain(); this.tensionGain.gain.value = 0;
      this.tensionGain.connect(this.master);
      const droneLP = ctx.createBiquadFilter(); droneLP.type = 'lowpass'; droneLP.frequency.value = 125; droneLP.Q.value = 2.2;
      droneLP.connect(this.tensionGain);
      const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 43;
      const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 51.6;
      const g1 = ctx.createGain(); g1.gain.value = 0.14; const g2 = ctx.createGain(); g2.gain.value = 0.10;
      o1.connect(g1); g1.connect(droneLP); o2.connect(g2); g2.connect(droneLP);
      o1.start(); o2.start();
      const hiss = ctx.createBufferSource(); hiss.buffer = this.noiseBuf; hiss.loop = true;
      const hissBP = ctx.createBiquadFilter(); hissBP.type = 'bandpass'; hissBP.frequency.value = 1900; hissBP.Q.value = 0.7;
      const hissG = ctx.createGain(); hissG.gain.value = 0.09;
      hiss.connect(hissBP); hissBP.connect(hissG); hissG.connect(this.tensionGain); hiss.start();

      // per-zone buses
      for (let i = 0; i < 3; i++) {
        const bus = ctx.createGain(); bus.gain.value = 0; bus.connect(this.master);
        const send = ctx.createGain(); send.gain.value = 0; bus.connect(send); send.connect(this.reverb);
        this.zoneNodes[i] = { bus, send, nodes: [], built: false, sendLevel: [0.25, 0.5, 0.45][i] };
      }
      this.zone = -1;
      this.setZone(this.zoneWant ?? 0, true);
      this.resume();
    } catch (e) {
      this.ctx = null;
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _makeImpulse(seconds, decay) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (1 - t * 0.3);
      }
    }
    return buf;
  }

  _noise() { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; return s; }

  _buildZone(idx) {
    const ctx = this.ctx, zn = this.zoneNodes[idx];
    if (!zn || zn.built) return;
    zn.built = true;
    const add = (n) => { zn.nodes.push(n); return n; };

    if (idx === 0) {
      // fluorescent hum (60/120/180 Hz) + air handler rumble
      const humLP = ctx.createBiquadFilter(); humLP.type = 'lowpass'; humLP.frequency.value = 420;
      const humG = ctx.createGain(); humG.gain.value = 0.9;
      humLP.connect(humG); humG.connect(zn.bus);
      add(humLP); add(humG);
      const freqs = [[60, 0.05], [120, 0.032], [180, 0.012], [240, 0.005]];
      for (const [f, v] of freqs) {
        const o = ctx.createOscillator(); o.type = f === 60 ? 'sine' : 'triangle'; o.frequency.value = f;
        const g = ctx.createGain(); g.gain.value = v;
        o.connect(g); g.connect(humLP); o.start(); add(o); add(g);
      }
      // slow flicker wobble
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.37;
      const lfoG = ctx.createGain(); lfoG.gain.value = 0.10;
      lfo.connect(lfoG); lfoG.connect(humG.gain); lfo.start(); add(lfo); add(lfoG);
      // air conditioner
      const air = this._noise(); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 230; bp.Q.value = 0.55;
      const ag = ctx.createGain(); ag.gain.value = 0.085;
      air.connect(bp); bp.connect(ag); ag.connect(zn.bus); air.start(); add(air); add(bp); add(ag);
      // faint room tone
      const room = this._noise(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160;
      const rg = ctx.createGain(); rg.gain.value = 0.05;
      room.connect(lp); lp.connect(rg); rg.connect(zn.bus); room.start(); add(room); add(lp); add(rg);
    } else if (idx === 1) {
      // water lapping
      const water = this._noise(); const wlp = ctx.createBiquadFilter(); wlp.type = 'lowpass'; wlp.frequency.value = 520; wlp.Q.value = 0.4;
      const wg = ctx.createGain(); wg.gain.value = 0.07;
      water.connect(wlp); wlp.connect(wg); wg.connect(zn.bus); water.start();
      const wlfo = ctx.createOscillator(); wlfo.frequency.value = 0.13;
      const wlfoG = ctx.createGain(); wlfoG.gain.value = 0.025;
      wlfo.connect(wlfoG); wlfoG.connect(wg.gain); wlfo.start();
      add(water); add(wlp); add(wg); add(wlfo); add(wlfoG);
      // sparkling high shimmer
      const sh = this._noise(); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4200;
      const sg = ctx.createGain(); sg.gain.value = 0.011;
      sh.connect(hp); hp.connect(sg); sg.connect(zn.bus); sh.start(); add(sh); add(hp); add(sg);
      // dreamy pad chord (Amaj9-ish, wide)
      const padLP = ctx.createBiquadFilter(); padLP.type = 'lowpass'; padLP.frequency.value = 760; padLP.Q.value = 0.6;
      const padG = ctx.createGain(); padG.gain.value = 0.55;
      padLP.connect(padG); padG.connect(zn.bus);
      add(padLP); add(padG);
      const chord = [110.0, 164.81, 220.0, 277.18, 329.63, 493.88];
      chord.forEach((f, i) => {
        for (const det of [-4, 4]) {
          const o = ctx.createOscillator(); o.type = i > 3 ? 'sine' : 'triangle'; o.frequency.value = f; o.detune.value = det + (i * 2 - 5) * 1.2;
          const g = ctx.createGain(); g.gain.value = i > 3 ? 0.018 : 0.030;
          // slow per-voice swell
          const l = ctx.createOscillator(); l.frequency.value = 0.05 + i * 0.017;
          const lg = ctx.createGain(); lg.gain.value = g.gain.value * 0.55;
          l.connect(lg); lg.connect(g.gain); l.start();
          o.connect(g); g.connect(padLP); o.start();
          add(o); add(g); add(l); add(lg);
        }
      });
      const plfo = ctx.createOscillator(); plfo.frequency.value = 0.043;
      const plfoG = ctx.createGain(); plfoG.gain.value = 210;
      plfo.connect(plfoG); plfoG.connect(padLP.frequency); plfo.start(); add(plfo); add(plfoG);
    } else {
      // soft wind
      const wind = this._noise(); const wbp = ctx.createBiquadFilter(); wbp.type = 'bandpass'; wbp.frequency.value = 380; wbp.Q.value = 0.35;
      const wg = ctx.createGain(); wg.gain.value = 0.11;
      wind.connect(wbp); wbp.connect(wg); wg.connect(zn.bus); wind.start();
      const wl = ctx.createOscillator(); wl.frequency.value = 0.07;
      const wlg = ctx.createGain(); wlg.gain.value = 0.05;
      wl.connect(wlg); wlg.connect(wg.gain); wl.start();
      const wfl = ctx.createOscillator(); wfl.frequency.value = 0.05;
      const wflg = ctx.createGain(); wflg.gain.value = 120;
      wfl.connect(wflg); wflg.connect(wbp.frequency); wfl.start();
      add(wind); add(wbp); add(wg); add(wl); add(wlg); add(wfl); add(wflg);
      // warm dreamy chord bed
      const padLP = ctx.createBiquadFilter(); padLP.type = 'lowpass'; padLP.frequency.value = 900;
      const padG = ctx.createGain(); padG.gain.value = 0.42;
      padLP.connect(padG); padG.connect(zn.bus); add(padLP); add(padG);
      const chord = [174.61, 261.63, 329.63, 440.0, 523.25];
      chord.forEach((f, i) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        const g = ctx.createGain(); g.gain.value = 0.032;
        const l = ctx.createOscillator(); l.frequency.value = 0.06 + i * 0.021;
        const lg = ctx.createGain(); lg.gain.value = 0.018;
        l.connect(lg); lg.connect(g.gain); l.start();
        o.connect(g); g.connect(padLP); o.start();
        add(o); add(g); add(l); add(lg);
      });
    }
  }

  setZone(idx, immediate = false) {
    this.zoneWant = idx;
    if (!this.ctx) return;
    if (this.zone === idx && !immediate) return;
    this.zone = idx;
    const t = this.ctx.currentTime, tau = immediate ? 0.02 : 0.5;
    for (let i = 0; i < 3; i++) {
      const zn = this.zoneNodes[i]; if (!zn) continue;
      if (i === idx) this._buildZone(i);
      zn.bus.gain.cancelScheduledValues(t);
      zn.bus.gain.setTargetAtTime(i === idx ? 0.9 : 0.0, t, tau);
      zn.send.gain.setTargetAtTime(i === idx ? zn.sendLevel : 0.0, t, tau);
    }
    this.timers.thump = 5; this.timers.drop = 1.2; this.timers.note = 0.5;
  }

  setMuted(m) {
    this.muted = m;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.06);
  }

  /* ---------------------------------------------------------------- SFX */
  _env(g, t, a, peak, d, end = 0.0001) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(end, t + a + d);
  }

  _tone({ type = 'sine', f0, f1 = null, dur = 0.2, peak = 0.15, attack = 0.005, dest = null, delay = 0, detune = 0, filter = null }) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 != null) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    if (detune) o.detune.value = detune;
    const g = ctx.createGain(); this._env(g, t, attack, peak, dur);
    let last = o;
    if (filter) {
      const fl = ctx.createBiquadFilter(); fl.type = filter.type || 'lowpass'; fl.frequency.value = filter.freq || 800; fl.Q.value = filter.q ?? 0.7;
      o.connect(fl); last = fl;
    }
    last.connect(g); g.connect(dest || this.sfxBus);
    o.start(t); o.stop(t + attack + dur + 0.08);
  }

  _noiseBurst({ dur = 0.15, peak = 0.12, attack = 0.005, type = 'lowpass', freq = 800, q = 0.8, dest = null, delay = 0 }) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); this._env(g, t, attack, peak, dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfxBus);
    s.start(t, Math.random()); s.stop(t + attack + dur + 0.08);
  }

  footstep(surface, run) {
    if (!this.ctx) return;
    const v = run ? 1.0 : 0.72;
    if (surface === 'water') {
      this._noiseBurst({ dur: 0.2, peak: 0.15 * v, type: 'bandpass', freq: 850 + Math.random() * 300, q: 0.7 });
      this._noiseBurst({ dur: 0.12, peak: 0.055 * v, type: 'highpass', freq: 2600 });
      this._tone({ type: 'sine', f0: 780 + Math.random() * 200, f1: 320, dur: 0.09, peak: 0.035 * v });
      // slight reverb splash
      this._noiseBurst({ dur: 0.35, peak: 0.05 * v, type: 'bandpass', freq: 1400, q: 0.6, dest: this.reverb, delay: 0.02 });
    } else if (surface === 'grass') {
      this._noiseBurst({ dur: 0.11, peak: 0.06 * v, type: 'lowpass', freq: 1100 + Math.random() * 400, q: 0.5 });
      this._tone({ type: 'sine', f0: 85, f1: 55, dur: 0.07, peak: 0.03 * v });
    } else {
      this._noiseBurst({ dur: 0.13, peak: 0.075 * v, type: 'lowpass', freq: 420 + Math.random() * 120, q: 0.5 });
      this._tone({ type: 'sine', f0: 72, f1: 46, dur: 0.09, peak: 0.055 * v });
    }
  }

  collect() {
    if (!this.ctx) return;
    const notes = [880, 1108.73, 1318.51, 1760];
    notes.forEach((f, i) => {
      this._tone({ type: 'triangle', f0: f, dur: 0.5, peak: 0.11, delay: i * 0.075, dest: this.reverb });
      this._tone({ type: 'sine', f0: f * 2, dur: 0.35, peak: 0.045, delay: i * 0.075 });
    });
    this._tone({ type: 'sine', f0: 220, f1: 440, dur: 0.5, peak: 0.05, attack: 0.05 });
  }

  doorLocked() {
    if (!this.ctx) return;
    this._tone({ type: 'sine', f0: 95, f1: 48, dur: 0.28, peak: 0.22 });
    this._noiseBurst({ dur: 0.07, peak: 0.10, type: 'bandpass', freq: 1400, q: 1.2 });
  }

  doorOpen() {
    if (!this.ctx) return;
    this._tone({ type: 'sawtooth', f0: 150, f1: 68, dur: 0.95, peak: 0.075, filter: { type: 'lowpass', freq: 520, q: 2 }, dest: this.reverb });
    this._noiseBurst({ dur: 1.1, peak: 0.09, type: 'bandpass', freq: 700, q: 0.5, dest: this.reverb });
    this._tone({ type: 'triangle', f0: 392, dur: 1.2, peak: 0.05, delay: 0.45, dest: this.reverb });
    this._tone({ type: 'triangle', f0: 587.33, dur: 1.3, peak: 0.05, delay: 0.62, dest: this.reverb });
  }

  /* v7 trigger volume — an old side-room door creaks open on its own + a cold draught sighs out */
  sideDoorCreak(vol = 1.0) {
    if (!this.ctx) return;
    const v = Math.max(0.15, Math.min(1.2, vol));
    /* low hinge groan: slow pitch-bending saw through a resonant band */
    this._tone({ type: 'sawtooth', f0: 92, f1: 148, dur: 1.15, peak: 0.055 * v, attack: 0.12, filter: { type: 'bandpass', freq: 420, q: 4.5 }, dest: this.reverb });
    /* squeak chirps riding on the hinge friction */
    this._tone({ type: 'triangle', f0: 640, f1: 880, dur: 0.34, peak: 0.020 * v, attack: 0.06, delay: 0.08, filter: { type: 'bandpass', freq: 1200, q: 6 }, dest: this.reverb });
    this._tone({ type: 'triangle', f0: 760, f1: 590, dur: 0.42, peak: 0.016 * v, attack: 0.08, delay: 0.46, filter: { type: 'bandpass', freq: 1050, q: 5 }, dest: this.reverb });
    /* rushing cold air from the opened room */
    this._noiseBurst({ dur: 1.6, peak: 0.050 * v, attack: 0.24, type: 'bandpass', freq: 520, q: 0.45, dest: this.reverb, delay: 0.16 });
    /* soft latch clunk at the end of the swing */
    this._tone({ type: 'sine', f0: 120, f1: 62, dur: 0.14, peak: 0.05 * v, delay: 1.1, dest: this.reverb });
  }

  transition() {
    if (!this.ctx) return;
    this._noiseBurst({ dur: 1.4, peak: 0.08, attack: 0.4, type: 'bandpass', freq: 1200, q: 0.4, dest: this.reverb });
    this._tone({ type: 'sine', f0: 196, f1: 392, dur: 1.3, peak: 0.06, attack: 0.3 });
    this._tone({ type: 'triangle', f0: 587.33, dur: 1.4, peak: 0.05, delay: 0.5, dest: this.reverb });
  }

  ending() {
    if (!this.ctx) return;
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    chord.forEach((f, i) => {
      this._tone({ type: 'sine', f0: f, dur: 4.2, peak: 0.075, attack: 1.0, detune: (i - 2) * 3, dest: this.reverb, delay: i * 0.11 });
      this._tone({ type: 'triangle', f0: f / 2, dur: 3.6, peak: 0.035, attack: 0.8, delay: i * 0.11 });
    });
  }

  resetSfx() {
    if (!this.ctx) return;
    this._tone({ type: 'sawtooth', f0: 320, f1: 40, dur: 1.1, peak: 0.14, filter: { type: 'lowpass', freq: 700, q: 1.5 } });
    this._noiseBurst({ dur: 0.6, peak: 0.16, type: 'bandpass', freq: 2500, q: 0.5 });
  }

  uiClick() {
    if (!this.ctx) return;
    this._tone({ type: 'square', f0: 720, f1: 520, dur: 0.06, peak: 0.035 });
  }

  uiHover() {
    if (!this.ctx) return;
    this._tone({ type: 'sine', f0: 940, dur: 0.04, peak: 0.018 });
  }

  glitch() {
    if (!this.ctx) return;
    this._noiseBurst({ dur: 0.22, peak: 0.08, type: 'bandpass', freq: 3200, q: 0.3 });
  }

  flickerBuzz() {
    if (!this.ctx) return;
    this._tone({ type: 'square', f0: 120, dur: 0.09, peak: 0.025, filter: { type: 'lowpass', freq: 900 } });
    this._noiseBurst({ dur: 0.06, peak: 0.03, type: 'highpass', freq: 3500 });
  }

  waterDrop() {
    if (!this.ctx) return;
    const f = 1200 + Math.random() * 900;
    this._tone({ type: 'sine', f0: f, f1: f * 0.45, dur: 0.11, peak: 0.055, dest: this.reverb });
    this._tone({ type: 'sine', f0: f * 0.95, f1: f * 0.4, dur: 0.1, peak: 0.02 });
  }

  distantThump() {
    if (!this.ctx) return;
    this._tone({ type: 'sine', f0: 62, f1: 34, dur: 0.4, peak: 0.18, dest: this.reverb });
    this._noiseBurst({ dur: 0.25, peak: 0.035, type: 'lowpass', freq: 190, dest: this.reverb });
  }

  distantSteps() {
    if (!this.ctx) return;
    for (let i = 0; i < 3; i++) {
      this._noiseBurst({ dur: 0.12, peak: 0.045, type: 'lowpass', freq: 380, dest: this.reverb, delay: i * 0.34 });
    }
  }

  musicBoxNote() {
    if (!this.ctx) return;
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const f = scale[Math.floor(Math.random() * scale.length)];
    this._tone({ type: 'sine', f0: f, dur: 1.5, peak: 0.05, attack: 0.008, dest: this.reverb });
    this._tone({ type: 'triangle', f0: f * 2, dur: 0.5, peak: 0.014, attack: 0.004 });
    if (Math.random() < 0.35) this._tone({ type: 'sine', f0: f * 1.5, dur: 1.2, peak: 0.03, delay: 0.22, dest: this.reverb });
  }

  scheduleHeartbeat(strength) {
    if (!this.ctx) return;
    const peak = 0.20 + strength * 0.28;
    this._tone({ type: 'sine', f0: 68, f1: 40, dur: 0.16, peak: peak });
    this._tone({ type: 'sine', f0: 58, f1: 34, dur: 0.20, peak: peak * 0.72, delay: 0.17 });
  }

  /* ---------------------------------------------------------------- per-frame */
  update(dt, info) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const tension = Math.max(0, Math.min(1, info.tension || 0));
    this.tension = tension;
    this.tensionGain.gain.setTargetAtTime(tension * 0.95, t, 0.25);

    const running = info.mode === 'play' || info.mode === 'title';
    if (!running) return;
    const zone = info.zone;

    // heartbeat when tense
    if (tension > 0.12) {
      this.timers.heart -= dt;
      if (this.timers.heart <= 0) {
        this.scheduleHeartbeat(tension);
        this.timers.heart = 1.18 - 0.62 * tension;
      }
    }

    if (zone === 0) {
      this.timers.thump -= dt;
      if (this.timers.thump <= 0) {
        if (Math.random() < 0.45) this.distantSteps(); else this.distantThump();
        this.timers.thump = 7 + Math.random() * 10;
      }
    } else if (zone === 1) {
      this.timers.drop -= dt;
      if (this.timers.drop <= 0) { this.waterDrop(); this.timers.drop = 1.8 + Math.random() * 3.8; }
    } else if (zone === 2) {
      this.timers.note -= dt;
      if (this.timers.note <= 0) { this.musicBoxNote(); this.timers.note = 0.42 + Math.random() * 0.5; }
    }
  }
}
