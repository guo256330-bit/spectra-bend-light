// SPECTRA — synthesized sound effects (WebAudio, no audio files).
// The AudioContext is created lazily on the first user gesture.

class SFX {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('spectra-muted') === '1';
  }

  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch (e) {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('spectra-muted', this.muted ? '1' : '0');
    return this.muted;
  }

  // Short oscillator blip with an exponential decay envelope.
  blip(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  click() { this.blip(660, 0.07, 'triangle', 0.08); }

  rotate() {
    this.blip(340, 0.06, 'square', 0.05);
    this.blip(520, 0.08, 'square', 0.045, 0.045);
  }

  lit() {
    this.blip(880, 0.18, 'sine', 0.1);
    this.blip(1318, 0.22, 'sine', 0.07, 0.05);
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.blip(f, 0.32, 'triangle', 0.11, i * 0.11));
    this.blip(1568, 0.5, 'sine', 0.06, 0.46);
  }

  denied() { this.blip(180, 0.12, 'sawtooth', 0.05, 0, 120); }
}

export const sfx = new SFX();
