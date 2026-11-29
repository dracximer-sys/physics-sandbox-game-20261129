// GRAVITY YARD — synthesized sound: every effect is built with
// WebAudio oscillators and filtered noise. No audio files, no network.
// The context starts on the first user gesture, as browsers require.

import { makeRng } from './rng.js';

const NOISE_SEED = 1234567;

/** One shared noise buffer, brewed once from a seeded generator. */
function noiseBuffer(ctx) {
  const length = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const rng = makeRng(NOISE_SEED);
  for (let i = 0; i < length; i++) data[i] = rng() * 2 - 1;
  return buffer;
}

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.muted = false;
    this.lastThud = 0;
  }

  /** Create the context. Call from a user gesture. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.noise = noiseBuffer(this.ctx);
  }

  toggleMuted() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type, gain, slideTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur);
  }

  burst(dur, gain, filterFreq) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur);
  }

  /** A dull impact. `hard` is 0..1; thuds are rate-limited per frame. */
  thud(hard) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastThud < 0.05) return;
    this.lastThud = now;
    this.tone(90 + hard * 40, 0.12, 'sine', 0.25 + hard * 0.45, 45);
    this.burst(0.08, 0.12 + hard * 0.2, 500);
  }

  place() {
    this.tone(520, 0.07, 'triangle', 0.2, 660);
  }

  link() {
    this.tone(700, 0.09, 'triangle', 0.22, 980);
  }

  pin() {
    this.tone(1200, 0.05, 'square', 0.12, 900);
    this.burst(0.04, 0.1, 3000);
  }

  erase() {
    this.tone(300, 0.12, 'sawtooth', 0.12, 140);
  }

  boom() {
    this.burst(0.7, 0.7, 900);
    this.tone(70, 0.5, 'sine', 0.6, 30);
  }

  chime() {
    this.tone(660, 0.18, 'sine', 0.25);
    window.setTimeout(() => this.tone(880, 0.22, 'sine', 0.25), 120);
    window.setTimeout(() => this.tone(1320, 0.3, 'sine', 0.2), 240);
  }

  click() {
    this.tone(800, 0.04, 'square', 0.08);
  }
}
