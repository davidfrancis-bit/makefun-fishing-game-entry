// Synthesized WebAudio effects: no audio files, nothing to download.
// The context is created on the first user gesture; every call is a
// no-op until then, and in screenshot mode, so headless renders stay mute.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }
  wake() {
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      try { this.ctx = new AudioContext(); } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  tone(freq, dur = 0.15, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
  noise(dur = 0.25, gain = 0.1, from = 1200, to = 300, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + dur);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(amp).connect(this.ctx.destination);
    src.start(t);
  }
  cast() { this.noise(0.35, 0.08, 500, 2400); }
  plip() { this.tone(620, 0.14, 'sine', 0.1, 180); this.noise(0.12, 0.05, 1800, 500); }
  nibble() { this.tone(880, 0.07, 'triangle', 0.06); }
  bite() { this.tone(1175, 0.12, 'triangle', 0.14); this.tone(1568, 0.18, 'triangle', 0.14, null, 0.09); }
  hook() { this.noise(0.2, 0.12, 900, 2600); this.tone(330, 0.16, 'sawtooth', 0.05, 520); }
  reelClick() { this.tone(1900, 0.03, 'square', 0.025); }
  splash(big = false) { this.noise(big ? 0.5 : 0.28, big ? 0.16 : 0.09, 1400, 350); }
  snap() { this.noise(0.16, 0.18, 3200, 700); this.tone(140, 0.3, 'sawtooth', 0.08, 60, 0.03); }
  coin() { this.tone(1320, 0.09, 'triangle', 0.1); this.tone(1760, 0.16, 'triangle', 0.1, null, 0.07); }
  caught() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.11, null, i * 0.11)); }
  goal() { [784, 988, 1319].forEach((f, i) => this.tone(f, 0.2, 'sine', 0.1, null, i * 0.09)); }
  ui() { this.tone(740, 0.06, 'triangle', 0.05); }
  deny() { this.tone(196, 0.18, 'triangle', 0.09, 147); }
}
