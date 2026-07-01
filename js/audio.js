export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._engineOsc = null;
    this._engineGain = null;
  }

  _ensureCtx() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      this._buildEngine();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  start() {
    this._ensureCtx();
  }

  _buildEngine() {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 60;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;

    const gain = ctx.createGain();
    gain.gain.value = this.muted ? 0 : 0.05;

    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start();

    this._engineOsc = osc;
    this._engineGain = gain;
    this._engineFilter = filter;
  }

  updateEngine(speedRatio) {
    if (!this.ctx || !this._engineOsc) return;
    const f = 55 + speedRatio * 160;
    this._engineOsc.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.05);
    this._engineFilter.frequency.setTargetAtTime(300 + speedRatio * 900, this.ctx.currentTime, 0.05);
    if (!this.muted) {
      this._engineGain.gain.setTargetAtTime(0.035 + speedRatio * 0.05, this.ctx.currentTime, 0.05);
    }
  }

  _blip(freqStart, freqEnd, duration, type = 'sine', volume = 0.15) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  }

  boost() { this._blip(220, 880, 0.35, 'sawtooth', 0.18); }
  crash() { this._blip(180, 40, 0.3, 'square', 0.22); }
  lap() { this._blip(440, 660, 0.25, 'triangle', 0.16); }
  finish() { this._blip(440, 990, 0.8, 'triangle', 0.2); }

  setMuted(muted) {
    this.muted = muted;
    if (this._engineGain) this._engineGain.gain.value = muted ? 0 : 0.05;
  }
}
