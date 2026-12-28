// All sound is synthesised live with the Web Audio API: a generative fantasy
// score (pad + harp + bass + bells, plus drums in battle), ambience (wind,
// birds) and every sound effect. No audio files to download.
import { settings } from './storage.js';

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
// D dorian-ish progression: Dm  Bb  F  C  | Dm  Gm  Bb  A
const CHORDS = [
  [50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [41, 53, 57, 60, 65], [48, 55, 60, 64, 67],
  [50, 57, 62, 65, 69], [43, 55, 58, 62, 67], [46, 53, 58, 62, 65], [45, 57, 61, 64, 69],
];
const SCALE = [62, 64, 65, 67, 69, 72, 74, 76, 77, 79, 81];

class AudioSystem {
  constructor() {
    this.ctx = null; this.mode = null; this.timer = null; this.step = 0; this.nextTime = 0;
    this.melodyIdx = 4; this.ambTimer = null;
  }

  /** Must be called from a user gesture (browsers block audio before one). */
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    let ctx;
    try { ctx = this.ctx = new AC(); } catch { return; }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    this.master = ctx.createGain();
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.ratio.value = 4;
    this.master.connect(this.comp); this.comp.connect(ctx.destination);
    this.musicBus = ctx.createGain(); this.sfxBus = ctx.createGain(); this.ambBus = ctx.createGain();
    for (const b of [this.musicBus, this.sfxBus, this.ambBus]) b.connect(this.master);
    // reverb from a generated impulse response
    const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    this.reverb = ctx.createConvolver(); this.reverb.buffer = ir;
    this.reverbGain = ctx.createGain(); this.reverbGain.gain.value = 0.5;
    this.reverb.connect(this.reverbGain); this.reverbGain.connect(this.master);
    this.musicSend = ctx.createGain(); this.musicSend.gain.value = 0.55;
    this.musicBus.connect(this.musicSend); this.musicSend.connect(this.reverb);
    this.sfxSend = ctx.createGain(); this.sfxSend.gain.value = 0.22;
    this.sfxBus.connect(this.sfxSend); this.sfxSend.connect(this.reverb);
    // shared noise buffer
    const nb = this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    if (this.pendingMode) this.music(this.pendingMode);
    this.startAmbient();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, m = settings.muted ? 0 : 1;
    this.master.gain.setTargetAtTime(m, t, 0.05);
    this.musicBus.gain.setTargetAtTime(settings.music * 0.5, t, 0.08);
    this.sfxBus.gain.setTargetAtTime(settings.sfx * 0.9, t, 0.05);
    this.ambBus.gain.setTargetAtTime(settings.ambient * 0.5, t, 0.1);
  }

  suspend() { if (this.ctx?.state === 'running') this.ctx.suspend().catch(() => {}); }
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }

  // ------------------------------------------------------------ primitives
  tone({ f = 440, f2 = null, type = 'sine', t = 0, dur = 0.2, a = 0.005, vol = 0.3, bus = null, detune = 0 }) {
    const ctx = this.ctx; if (!ctx) return;
    const t0 = ctx.currentTime + t, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0); o.detune.value = detune;
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(bus || this.sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  noise({ t = 0, dur = 0.2, f = 1000, f2 = null, q = 1, type = 'bandpass', vol = 0.3, a = 0.005, bus = null }) {
    const ctx = this.ctx; if (!ctx) return;
    const t0 = ctx.currentTime + t, src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noiseBuf; src.loop = true;
    flt.type = type; flt.Q.value = q; flt.frequency.setValueAtTime(f, t0);
    if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt); flt.connect(g); g.connect(bus || this.sfxBus);
    src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
  }

  // ------------------------------------------------------------ sound effects
  sfx(name) {
    if (!this.ctx || settings.muted) return;
    const T = (o) => this.tone(o), N = (o) => this.noise(o);
    switch (name) {
      case 'click': T({ f: 720, f2: 980, type: 'triangle', dur: 0.07, vol: 0.2 }); break;
      case 'back': T({ f: 620, f2: 420, type: 'triangle', dur: 0.09, vol: 0.18 }); break;
      case 'select': T({ f: 880, dur: 0.12, vol: 0.18 }); T({ f: 1320, t: 0.03, dur: 0.14, vol: 0.1 }); break;
      case 'deselect': T({ f: 660, f2: 520, dur: 0.1, vol: 0.12 }); break;
      case 'draw': N({ f: 900, f2: 3200, dur: 0.16, vol: 0.16, q: 1.5 }); T({ f: 1200, t: 0.1, dur: 0.08, vol: 0.05 }); break;
      case 'place':
        T({ f: 150, f2: 55, dur: 0.22, vol: 0.5 }); N({ f: 500, type: 'lowpass', dur: 0.12, vol: 0.25 });
        break;
      case 'summon':
        T({ f: 150, f2: 50, dur: 0.3, vol: 0.5 }); N({ f: 400, f2: 4000, dur: 0.4, vol: 0.12, q: 2 });
        [0, 4, 7, 12].forEach((s, i) => T({ f: NOTE(74 + s), t: 0.05 + i * 0.05, dur: 0.5, vol: 0.1 }));
        break;
      case 'attack': N({ f: 300, f2: 2200, dur: 0.16, vol: 0.22, q: 1.2 }); break;
      case 'hit':
        N({ f: 1800, f2: 200, type: 'lowpass', dur: 0.2, vol: 0.5 }); T({ f: 120, f2: 45, dur: 0.22, vol: 0.5 });
        break;
      case 'herohit':
        N({ f: 1400, f2: 120, type: 'lowpass', dur: 0.35, vol: 0.55 }); T({ f: 90, f2: 35, dur: 0.4, vol: 0.6 });
        T({ f: 233, type: 'sawtooth', dur: 0.25, vol: 0.08 });
        break;
      case 'block': T({ f: 520, type: 'square', dur: 0.06, vol: 0.12 }); T({ f: 1400, t: 0.01, dur: 0.25, vol: 0.14 }); break;
      case 'dodge': N({ f: 600, f2: 2600, dur: 0.22, vol: 0.14, q: 3 }); T({ f: 500, f2: 1100, dur: 0.16, vol: 0.1 }); break;
      case 'spell':
        [0, 7, 12, 19].forEach((s, i) => T({ f: NOTE(69 + s), f2: NOTE(69 + s + 5), t: i * 0.04, dur: 0.5, vol: 0.09 }));
        N({ f: 2000, f2: 7000, dur: 0.5, vol: 0.06, q: 4 });
        break;
      case 'fire':
        N({ f: 2600, f2: 180, type: 'lowpass', dur: 0.55, vol: 0.45 }); T({ f: 110, f2: 40, type: 'sawtooth', dur: 0.5, vol: 0.2 });
        break;
      case 'ice':
        for (let i = 0; i < 6; i++) T({ f: 2200 + Math.random() * 2800, t: i * 0.035, dur: 0.3, vol: 0.07 });
        N({ f: 6000, type: 'highpass', dur: 0.3, vol: 0.06 });
        break;
      case 'lightning':
        N({ f: 3000, f2: 300, type: 'lowpass', dur: 0.35, vol: 0.5 }); T({ f: 1800, f2: 90, type: 'sawtooth', dur: 0.18, vol: 0.18 });
        break;
      case 'shadow':
        T({ f: 220, f2: 55, type: 'sawtooth', dur: 0.6, vol: 0.2 }); T({ f: 233, f2: 58, type: 'sawtooth', dur: 0.6, vol: 0.14 });
        N({ f: 300, type: 'lowpass', dur: 0.5, vol: 0.2 });
        break;
      case 'heal': [72, 76, 79, 84].forEach((n, i) => T({ f: NOTE(n), t: i * 0.07, dur: 0.45, vol: 0.13 })); break;
      case 'buff': [67, 72, 76].forEach((n, i) => T({ f: NOTE(n), type: 'triangle', t: i * 0.05, dur: 0.3, vol: 0.13 })); break;
      case 'shield': T({ f: 440, dur: 0.9, vol: 0.16 }); T({ f: 660, dur: 0.9, vol: 0.1 }); T({ f: 1320, dur: 0.5, vol: 0.05 }); break;
      case 'mana': [81, 86, 88, 93].forEach((n, i) => T({ f: NOTE(n), t: i * 0.045, dur: 0.3, vol: 0.09 })); break;
      case 'death':
        T({ f: 320, f2: 50, type: 'sawtooth', dur: 0.5, vol: 0.18 }); N({ f: 900, f2: 150, type: 'lowpass', dur: 0.5, vol: 0.3 });
        break;
      case 'turn': T({ f: NOTE(79), dur: 0.5, vol: 0.16 }); T({ f: NOTE(84), t: 0.12, dur: 0.7, vol: 0.16 }); break;
      case 'enemyturn': T({ f: NOTE(67), dur: 0.5, vol: 0.13 }); T({ f: NOTE(62), t: 0.12, dur: 0.7, vol: 0.13 }); break;
      case 'endturn': T({ f: 300, f2: 180, type: 'triangle', dur: 0.14, vol: 0.3 }); T({ f: 900, dur: 0.06, vol: 0.1 }); break;
      case 'error': T({ f: 150, type: 'square', dur: 0.13, vol: 0.1 }); T({ f: 110, type: 'square', t: 0.07, dur: 0.14, vol: 0.1 }); break;
      case 'victory':
        [60, 64, 67, 72, 76, 79].forEach((n, i) => {
          T({ f: NOTE(n), type: 'sawtooth', t: i * 0.11, dur: 0.5, vol: 0.09 }); T({ f: NOTE(n + 12), t: i * 0.11, dur: 0.6, vol: 0.08 });
        });
        [60, 64, 67, 72].forEach((n) => { T({ f: NOTE(n), type: 'sawtooth', t: 0.7, dur: 1.8, vol: 0.07, a: 0.05 }); T({ f: NOTE(n + 12), t: 0.7, dur: 2, vol: 0.07 }); });
        break;
      case 'defeat':
        [69, 65, 62, 57].forEach((n, i) => { T({ f: NOTE(n), type: 'triangle', t: i * 0.3, dur: 0.9, vol: 0.14 }); T({ f: NOTE(n - 12), t: i * 0.3, dur: 1, vol: 0.1 }); });
        break;
      default: break;
    }
  }

  // ------------------------------------------------------------ music
  music(mode) {
    this.pendingMode = mode;
    if (!this.ctx || this.mode === mode) return;
    this.mode = mode;
    if (this.timer) return;
    this.step = 0; this.nextTime = this.ctx.currentTime + 0.15;
    this.timer = setInterval(() => this.schedule(), 90);
  }

  schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const battle = this.mode === 'battle';
    const stepDur = (60 / (battle ? 92 : 70)) / 2; // eighth notes
    if (this.nextTime < ctx.currentTime) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.4) {
      this.playStep(this.step, this.nextTime - ctx.currentTime, stepDur, battle);
      this.step++; this.nextTime += stepDur;
    }
  }

  playStep(step, t, sd, battle) {
    const bar = Math.floor(step / 8), pos = step % 8;
    const chord = CHORDS[Math.floor(bar / 2) % CHORDS.length];
    const bus = this.musicBus, T = (o) => this.tone({ ...o, bus });
    if (pos === 0 && bar % 2 === 0) { // pad, held for two bars
      for (const n of chord.slice(1)) {
        for (const det of [-7, 7]) T({ f: NOTE(n), type: 'sawtooth', detune: det, t, dur: sd * 17, a: sd * 4, vol: 0.016 });
        T({ f: NOTE(n + 12), t, dur: sd * 16, a: sd * 5, vol: 0.02 });
      }
    }
    if (pos === 0 || (pos === 4 && battle)) T({ f: NOTE(chord[0] - 12), type: 'triangle', t, dur: sd * 3.6, a: 0.02, vol: 0.16 });
    // harp arpeggio
    const pat = battle ? [0, 2, 1, 3, 2, 4, 3, 1] : [0, 2, 3, 4, 3, 2, 1, 2];
    if (battle || pos % 2 === 0 || Math.random() < 0.3) {
      const n = chord[pat[pos]] + 12 + (pos === 5 && Math.random() < 0.4 ? 12 : 0);
      T({ f: NOTE(n), type: 'triangle', t, dur: 0.9, a: 0.004, vol: 0.07 });
      T({ f: NOTE(n) * 2, t, dur: 0.4, a: 0.004, vol: 0.025 });
    }
    // sparse bell melody that wanders along the scale
    if (pos % 2 === 0 && Math.random() < (battle ? 0.42 : 0.3)) {
      this.melodyIdx = Math.max(0, Math.min(SCALE.length - 1, this.melodyIdx + Math.floor(Math.random() * 5) - 2));
      const f = NOTE(SCALE[this.melodyIdx] + 12);
      T({ f, t, dur: 1.4, a: 0.006, vol: 0.05 }); T({ f: f * 2.01, t, dur: 0.5, vol: 0.012 });
    }
    if (battle) {
      if (pos === 0 || pos === 3 || pos === 6) this.tone({ f: 105, f2: 48, t, dur: 0.28, vol: pos === 0 ? 0.3 : 0.18, bus });
      if (pos % 2 === 1) this.noise({ f: 6500, type: 'highpass', t, dur: 0.05, vol: 0.022, bus });
      if (pos === 4) this.noise({ f: 1800, q: 0.8, t, dur: 0.14, vol: 0.05, bus });
    }
  }

  // ------------------------------------------------------------ ambience
  startAmbient() {
    const ctx = this.ctx;
    if (!ctx || this.wind) return;
    const src = this.wind = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noiseBuf; src.loop = true;
    flt.type = 'bandpass'; flt.frequency.value = 420; flt.Q.value = 0.6; g.gain.value = 0.16;
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 0.09; lg.gain.value = 190; lfo.connect(lg); lg.connect(flt.frequency); lfo.start();
    src.connect(flt); flt.connect(g); g.connect(this.ambBus); src.start();
    const chirp = () => {
      if (this.ctx.state === 'running' && !settings.muted) {
        const base = 2400 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) this.tone({ f: base, f2: base * (1.15 + Math.random() * 0.3), t: i * 0.13, dur: 0.09, vol: 0.035, bus: this.ambBus });
        if (Math.random() < 0.5) this.tone({ f: 700 + Math.random() * 300, f2: 1500, t: 0.6, dur: 0.05, vol: 0.03, bus: this.ambBus }); // water drip
      }
      this.ambTimer = setTimeout(chirp, 3500 + Math.random() * 7000);
    };
    this.ambTimer = setTimeout(chirp, 2500);
  }
}

export const audio = new AudioSystem();
