import { WeaponDefinition } from '../types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.65;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(1.5);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain) {
      this.masterGain.gain.value = this.volume;
    }
  }

  private createNoiseBuffer(durationSec: number): AudioBuffer {
    const ctx = this.ctx!;
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playGunshot(soundType: WeaponDefinition['soundType'], distance = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (this.ctx.state === 'suspended') return;

    const atten = Math.max(0, 1 - distance / 95);
    if (atten <= 0.02) return;

    const now = this.ctx.currentTime;
    const gainScale = atten * atten;

    if (soundType === 'knife') {
      // Quick whoosh
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.14);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.28 * gainScale, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      src.connect(filter).connect(gain).connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.16);
      return;
    }

    const params: Record<
      Exclude<WeaponDefinition['soundType'], 'knife'>,
      { punchFreq: number; endFreq: number; noiseFreq: number; decay: number; vol: number }
    > = {
      ar: { punchFreq: 190, endFreq: 42, noiseFreq: 1400, decay: 0.16, vol: 0.42 },
      smg: { punchFreq: 250, endFreq: 68, noiseFreq: 2100, decay: 0.1, vol: 0.34 },
      shotgun: { punchFreq: 135, endFreq: 28, noiseFreq: 850, decay: 0.32, vol: 0.65 },
      dmr: { punchFreq: 170, endFreq: 36, noiseFreq: 1200, decay: 0.22, vol: 0.5 },
      sniper: { punchFreq: 125, endFreq: 24, noiseFreq: 950, decay: 0.42, vol: 0.72 },
      pistol: { punchFreq: 280, endFreq: 75, noiseFreq: 1900, decay: 0.12, vol: 0.35 },
      revolver: { punchFreq: 160, endFreq: 38, noiseFreq: 1150, decay: 0.26, vol: 0.55 }
    };

    const p = params[soundType];

    // Noise burst (crack + tail)
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(p.noiseFreq, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + p.decay);
    filter.Q.value = 0.7;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(p.vol * gainScale, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + p.decay);

    noise.connect(filter).connect(nGain).connect(this.masterGain);
    noise.start(now);
    noise.stop(now + p.decay + 0.02);

    // Low-end mechanical punch
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(p.punchFreq, now);
    osc.frequency.exponentialRampToValueAtTime(p.endFreq, now + Math.min(0.14, p.decay));
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(p.vol * 0.85 * gainScale, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + Math.min(0.16, p.decay));
    osc.connect(oGain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + Math.min(0.18, p.decay));
  }

  public playHitmarker(headshot: boolean, kill: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = headshot ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(headshot ? 1480 : 920, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 2100 : 520, now + 0.065);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(headshot ? 0.32 : 0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);

    if (kill) {
      const kOsc = this.ctx.createOscillator();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(880, now + 0.04);
      kOsc.frequency.exponentialRampToValueAtTime(1320, now + 0.14);
      const kg = this.ctx.createGain();
      kg.gain.setValueAtTime(0.24, now + 0.04);
      kg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      kOsc.connect(kg).connect(this.masterGain);
      kOsc.start(now + 0.04);
      kOsc.stop(now + 0.19);
    }
  }

  public playReload(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const clicks = [0, 0.28, 0.72];
    clicks.forEach((offset, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 2 ? 640 : 420, now + offset);
      osc.frequency.exponentialRampToValueAtTime(160, now + offset + 0.04);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.11, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.045);
      osc.connect(g).connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.05);
    });
  }

  public playExplosion(distance = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const atten = Math.max(0.06, 1 - distance / 110);
    const now = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(700, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 0.85);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.75 * atten, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    noise.connect(filter).connect(ng).connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.98);

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(92, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 0.55);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.65 * atten, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    sub.connect(sg).connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.62);
  }

  public playFootstep(sprinting: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = sprinting ? 460 : 320;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(sprinting ? 0.09 : 0.05, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(filter).connect(g).connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.065);
  }

  public playGrenadeBounce(distance = 0): void {
    if (!this.ctx || !this.masterGain) return;
    const atten = Math.max(0.05, 1 - distance / 45);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.045);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playUiClick(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.035);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public playMedal(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.12, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.24);
      osc.connect(g).connect(this.masterGain!);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.25);
    });
  }
}
