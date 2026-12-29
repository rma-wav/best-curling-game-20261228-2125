// WebAudio synth only — no audio files. Stone rumble follows the delivered stone's speed,
// brooms hiss while sweeping, granite clicks on impact, a small chime on scoring.
export class AudioEngine {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(ctx.destination);
    // Looping filtered noise = ice rumble + broom hiss, gain driven per frame.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
    this.rumbleFilter = ctx.createBiquadFilter(); this.rumbleFilter.type = 'lowpass'; this.rumbleFilter.frequency.value = 240;
    this.rumbleGain = ctx.createGain(); this.rumbleGain.gain.value = 0;
    src.connect(this.rumbleFilter).connect(this.rumbleGain).connect(this.master);
    src.start();
    const hiss = ctx.createBufferSource(); hiss.buffer = buffer; hiss.loop = true; hiss.playbackRate.value = 1.7;
    this.hissFilter = ctx.createBiquadFilter(); this.hissFilter.type = 'bandpass'; this.hissFilter.frequency.value = 2600;
    this.hissGain = ctx.createGain(); this.hissGain.gain.value = 0;
    hiss.connect(this.hissFilter).connect(this.hissGain).connect(this.master);
    hiss.start();
  }
  /** Called every frame with the delivered stone's speed and sweeping flag. */
  update(speed, sweeping) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rumble = this.muted ? 0 : Math.min(0.34, speed / 900);
    this.rumbleGain.gain.setTargetAtTime(rumble, t, 0.08);
    this.rumbleFilter.frequency.setTargetAtTime(160 + speed * 0.9, t, 0.1);
    this.hissGain.gain.setTargetAtTime(this.muted || !sweeping ? 0 : 0.12, t, 0.05);
  }
  click(force) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(); osc.type = 'triangle';
    osc.frequency.setValueAtTime(1900 + Math.min(900, force * 3), t);
    osc.frequency.exponentialRampToValueAtTime(700, t + 0.07);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.5, 0.08 + force / 500), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain).connect(this.master); osc.start(t); osc.stop(t + 0.14);
  }
  chime(good) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, notes = good ? [523, 659, 784, 1047] : [392, 330, 262];
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.11;
      const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain).connect(this.master); osc.start(t); osc.stop(t + 0.55);
    });
  }
  toggleMute() { this.muted = !this.muted; return this.muted; }
}
