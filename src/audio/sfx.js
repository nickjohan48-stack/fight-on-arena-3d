// All sounds are synthesized with the Web Audio API, so the game needs no audio files.
// Browsers only allow audio after a click or key press, so call unlock() on the first one.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.muted = false;
    this.musicOn = false;
    this.musicTimer = null;
    this.step = 0;
    this.nextTime = 0;
    try { this.muted = localStorage.getItem('fightOn.muted') === '1'; } catch (e) { /* storage unavailable */ }
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.7;
    this.master.connect(this.ctx.destination);
    const length = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  }

  setMuted(muted) {
    this.muted = muted;
    try { localStorage.setItem('fightOn.muted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.7, this.ctx.currentTime, 0.03);
  }

  toggleMute() { this.setMuted(!this.muted); return this.muted; }

  _tone({ type = 'sine', from, to, time = 0.15, gain = 0.3, delay = 0, attack = 0.005 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to ?? from), t0 + time);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + time);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + time + 0.02);
  }

  _noise({ from = 2000, to = 600, time = 0.15, gain = 0.25, delay = 0, type = 'bandpass', q = 1 }) {
    if (!this.ctx || !this.noise) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type; filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + time);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + time);
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start(t0, Math.random() * 0.5); src.stop(t0 + time + 0.02);
  }

  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'whooshLight': this._noise({ from: 1400, to: 3200, time: 0.13, gain: 0.16, q: 0.8 }); break;
      case 'whooshHeavy': this._noise({ from: 700, to: 2600, time: 0.22, gain: 0.24, q: 0.7 }); break;
      case 'whooshSpecial':
        this._noise({ from: 400, to: 3600, time: 0.35, gain: 0.28, q: 0.6 });
        this._tone({ type: 'sawtooth', from: 160, to: 640, time: 0.3, gain: 0.08 });
        break;
      case 'hitLight':
        this._tone({ type: 'sine', from: 170, to: 60, time: 0.12, gain: 0.5 });
        this._noise({ from: 3500, to: 900, time: 0.07, gain: 0.3, type: 'highpass' });
        break;
      case 'hitHeavy':
        this._tone({ type: 'sine', from: 120, to: 40, time: 0.22, gain: 0.7 });
        this._noise({ from: 3000, to: 500, time: 0.14, gain: 0.4, type: 'highpass' });
        break;
      case 'hitSpecial':
        this._tone({ type: 'sine', from: 90, to: 28, time: 0.4, gain: 0.85 });
        this._tone({ type: 'square', from: 520, to: 90, time: 0.2, gain: 0.12 });
        this._noise({ from: 5000, to: 300, time: 0.3, gain: 0.5, type: 'highpass' });
        break;
      case 'block':
        this._tone({ type: 'square', from: 900, to: 620, time: 0.09, gain: 0.14 });
        this._tone({ type: 'sine', from: 1400, to: 900, time: 0.14, gain: 0.12 });
        this._noise({ from: 6000, to: 2500, time: 0.06, gain: 0.2, type: 'highpass' });
        break;
      case 'guardBreak':
        this._tone({ type: 'sawtooth', from: 700, to: 80, time: 0.4, gain: 0.25 });
        this._noise({ from: 4000, to: 200, time: 0.35, gain: 0.35, type: 'highpass' });
        break;
      case 'dash': this._noise({ from: 2500, to: 700, time: 0.16, gain: 0.18, q: 0.6 }); break;
      case 'jump': this._tone({ type: 'sine', from: 260, to: 520, time: 0.12, gain: 0.1 }); break;
      case 'land': this._tone({ type: 'sine', from: 110, to: 60, time: 0.08, gain: 0.2 }); break;
      case 'deny': this._tone({ type: 'square', from: 180, to: 140, time: 0.12, gain: 0.1 }); break;
      case 'ko':
        this._tone({ type: 'sine', from: 140, to: 30, time: 0.9, gain: 0.9 });
        this._tone({ type: 'sawtooth', from: 900, to: 60, time: 0.7, gain: 0.15 });
        this._noise({ from: 6000, to: 150, time: 0.7, gain: 0.5, type: 'highpass' });
        break;
      case 'round':
        this._tone({ type: 'triangle', from: 440, time: 0.18, gain: 0.25 });
        this._tone({ type: 'triangle', from: 440, time: 0.18, gain: 0.25, delay: 0.22 });
        break;
      case 'fight':
        this._tone({ type: 'sawtooth', from: 330, to: 660, time: 0.35, gain: 0.25 });
        this._tone({ type: 'triangle', from: 660, time: 0.35, gain: 0.2, delay: 0.05 });
        break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => this._tone({ type: 'triangle', from: f, time: 0.28, gain: 0.22, delay: i * 0.12 }));
        break;
      case 'lose':
        [392, 330, 262, 196].forEach((f, i) => this._tone({ type: 'triangle', from: f, time: 0.32, gain: 0.22, delay: i * 0.15 }));
        break;
      case 'pickup':
        this._tone({ type: 'triangle', from: 660, to: 990, time: 0.09, gain: 0.16 });
        this._tone({ type: 'triangle', from: 990, to: 1320, time: 0.12, gain: 0.14, delay: 0.07 });
        break;
      case 'levelup':
        [392, 494, 587, 784, 988].forEach((f, i) => this._tone({ type: 'triangle', from: f, time: 0.3, gain: 0.2, delay: i * 0.09 }));
        break;
      case 'rest':
        [523, 659, 784].forEach((f, i) => this._tone({ type: 'sine', from: f, time: 0.9, gain: 0.14, delay: i * 0.12 }));
        break;
      case 'discover':
        this._tone({ type: 'sine', from: 880, to: 1320, time: 0.5, gain: 0.14 });
        this._tone({ type: 'sine', from: 1320, to: 1760, time: 0.6, gain: 0.1, delay: 0.15 });
        break;
      case 'ui': this._tone({ type: 'triangle', from: 660, to: 880, time: 0.07, gain: 0.15 }); break;
      default: break;
    }
  }

  // Gentle wind for exploring: filtered noise whose pitch drifts slowly.
  startAmbient() {
    if (!this.ctx || this.ambient) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    const gain = this.ctx.createGain(); gain.gain.value = 0.05;
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start();
    this.ambient = { src, filter, gain };
  }

  // Wind is louder at night and when high up (called from the game loop).
  setAmbient(level, pitch = 420) {
    if (!this.ambient || !this.ctx) return;
    this.ambient.gain.gain.setTargetAtTime(0.03 + level * 0.05, this.ctx.currentTime, 0.5);
    this.ambient.filter.frequency.setTargetAtTime(pitch, this.ctx.currentTime, 0.5);
  }

  // A quiet looping bass line and pulse, scheduled a little ahead of time.
  startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.musicTimer = setInterval(() => this._scheduleMusic(), 90);
  }

  stopMusic() {
    this.musicOn = false;
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  _scheduleMusic() {
    if (!this.ctx || !this.musicOn) return;
    const stepTime = 60 / 112 / 2;
    const bass = [55, 55, 82.4, 55, 65.4, 65.4, 98, 65.4, 49, 49, 73.4, 49, 61.7, 61.7, 92.5, 73.4];
    while (this.nextTime < this.ctx.currentTime + 0.35) {
      const i = this.step % 16;
      const t = this.nextTime;
      if (!this.muted) {
        const osc = this.ctx.createOscillator(); const g = this.ctx.createGain(); const f = this.ctx.createBiquadFilter();
        osc.type = 'sawtooth'; osc.frequency.value = bass[i];
        f.type = 'lowpass'; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(180, t + stepTime);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + stepTime * 0.95);
        osc.connect(f); f.connect(g); g.connect(this.master); osc.start(t); osc.stop(t + stepTime);
        if (i % 4 === 0) {
          const k = this.ctx.createOscillator(); const kg = this.ctx.createGain();
          k.frequency.setValueAtTime(110, t); k.frequency.exponentialRampToValueAtTime(40, t + 0.12);
          kg.gain.setValueAtTime(0.16, t); kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
          k.connect(kg); kg.connect(this.master); k.start(t); k.stop(t + 0.16);
        }
        if (i % 2 === 1) {
          const src = this.ctx.createBufferSource(); src.buffer = this.noise;
          const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
          const hg = this.ctx.createGain(); hg.gain.setValueAtTime(0.04, t); hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
          src.connect(hp); hp.connect(hg); hg.connect(this.master); src.start(t); src.stop(t + 0.06);
        }
      }
      this.nextTime += stepTime;
      this.step += 1;
    }
  }
}
