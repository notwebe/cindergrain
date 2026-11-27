import type { FrameAudioEvents } from '../sim/contracts';

type AudioContextCtor = new () => AudioContext;

function resolveAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * Procedural Web Audio synthesizer for Cindergrain.
 * Zero external audio assets; safe no-op in SSR/headless test environments.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private fireSource: AudioBufferSourceNode | null = null;
  private fireGain: GainNode | null = null;

  private sizzleSource: AudioBufferSourceNode | null = null;
  private sizzleGain: GainNode | null = null;

  private muted = false;
  private volume = 0.55;
  private lastSparkTime = -1;
  private lastExplosionTime = -1;
  private disposed = false;

  public unlock(): void {
    if (this.disposed) {
      return;
    }

    if (!this.ctx) {
      const Ctor = resolveAudioContextCtor();
      if (!Ctor) {
        return;
      }

      try {
        const ctx = new Ctor();
        const master = ctx.createGain();
        master.gain.value = this.muted ? 0 : this.volume;
        master.connect(ctx.destination);

        const noiseBuffer = this.createNoiseBuffer(ctx, 2.0);

        // Fire crackle bed: bandpass ~900Hz
        const fireSource = ctx.createBufferSource();
        fireSource.buffer = noiseBuffer;
        fireSource.loop = true;

        const fireFilter = ctx.createBiquadFilter();
        fireFilter.type = 'bandpass';
        fireFilter.frequency.value = 900;
        fireFilter.Q.value = 1.1;

        const fireGain = ctx.createGain();
        fireGain.gain.value = 0;

        fireSource.connect(fireFilter);
        fireFilter.connect(fireGain);
        fireGain.connect(master);
        fireSource.start();

        // Sizzle / acid fizz bed: highpass ~3200Hz
        const sizzleSource = ctx.createBufferSource();
        sizzleSource.buffer = noiseBuffer;
        sizzleSource.loop = true;

        const sizzleFilter = ctx.createBiquadFilter();
        sizzleFilter.type = 'highpass';
        sizzleFilter.frequency.value = 3200;
        sizzleFilter.Q.value = 0.7;

        const sizzleGain = ctx.createGain();
        sizzleGain.gain.value = 0;

        sizzleSource.connect(sizzleFilter);
        sizzleFilter.connect(sizzleGain);
        sizzleGain.connect(master);
        sizzleSource.start();

        this.ctx = ctx;
        this.masterGain = master;
        this.noiseBuffer = noiseBuffer;
        this.fireSource = fireSource;
        this.fireGain = fireGain;
        this.sizzleSource = sizzleSource;
        this.sizzleGain = sizzleGain;
      } catch {
        this.ctx = null;
        return;
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Gentle pink-tinted noise (3-tap weighted average) for warm crackle & hiss
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.8));
    }
    return buffer;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : this.volume,
        now,
        0.025
      );
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.masterGain && !this.muted) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.volume, now, 0.025);
    }
  }

  public updateFrame(events: FrameAudioEvents): void {
    if (
      this.disposed ||
      !this.ctx ||
      !this.fireGain ||
      !this.sizzleGain ||
      !this.masterGain
    ) {
      return;
    }
    if (this.ctx.state !== 'running') {
      return;
    }

    const now = this.ctx.currentTime;

    if (this.muted) {
      this.fireGain.gain.setTargetAtTime(0, now, 0.06);
      this.sizzleGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const fireLevel =
      events.fireCount > 0
        ? Math.min(0.28, Math.sqrt(events.fireCount) * 0.012)
        : 0;
    const fizzInput =
      Math.max(0, events.sizzleCount) + Math.max(0, events.acidCount) * 1.25;
    const sizzleLevel =
      fizzInput > 0 ? Math.min(0.24, Math.sqrt(fizzInput) * 0.014) : 0;

    this.fireGain.gain.setTargetAtTime(fireLevel, now, 0.06);
    this.sizzleGain.gain.setTargetAtTime(sizzleLevel, now, 0.06);

    if (events.sparkCount > 0 && now - this.lastSparkTime >= 0.075) {
      this.lastSparkTime = now;
      this.triggerSparkZap(now, Math.min(1, events.sparkCount / 12));
    }

    if (
      events.explosionIntensity > 0 &&
      now - this.lastExplosionTime >= 0.11
    ) {
      this.lastExplosionTime = now;
      this.triggerExplosionBoom(
        now,
        Math.min(1, Math.max(0.25, events.explosionIntensity / 4))
      );
    }
  }

  private triggerSparkZap(now: number, intensity: number): void {
    if (!this.ctx || !this.masterGain) {
      return;
    }
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    const startFreq = 1200 + Math.random() * 650;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.055);

    const peak = 0.055 + intensity * 0.065;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.065);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  private triggerExplosionBoom(now: number, intensity: number): void {
    if (!this.ctx || !this.masterGain) {
      return;
    }

    // Sub-bass sine drop: 110Hz -> 28Hz
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();

    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(110, now);
    subOsc.frequency.exponentialRampToValueAtTime(28, now + 0.34);

    const subPeak = 0.34 * intensity;
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(subPeak, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now);
    subOsc.stop(now + 0.4);
    subOsc.onended = () => {
      subOsc.disconnect();
      subGain.disconnect();
    };

    // Lowpass noise burst
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480, now);
      lp.frequency.exponentialRampToValueAtTime(85, now + 0.28);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.01);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

      noise.connect(lp);
      lp.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.32);
      noise.onended = () => {
        noise.disconnect();
        lp.disconnect();
        noiseGain.disconnect();
      };
    }
  }

  public playDiscoveryChime(): void {
    if (this.disposed || this.muted || !this.ctx || !this.masterGain) {
      return;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    // C5 - E5 - G5 - B5 ascending harmonic bell shimmer
    const notes = [523.25, 659.25, 783.99, 987.77];

    for (let i = 0; i < notes.length; i++) {
      const freq = notes[i]!;
      const t = now + i * 0.065;

      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const overtoneGain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, t);
      overtoneGain.gain.value = 0.16;

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);

      osc.connect(gain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
      gain.connect(this.masterGain);

      osc.start(t);
      overtone.start(t);
      osc.stop(t + 0.68);
      overtone.stop(t + 0.68);
      osc.onended = () => {
        osc.disconnect();
        overtone.disconnect();
        overtoneGain.disconnect();
        gain.disconnect();
      };
    }
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    try {
      this.fireSource?.stop();
      this.fireSource?.disconnect();
    } catch {
      // Ignore already-stopped audio source
    }
    try {
      this.sizzleSource?.stop();
      this.sizzleSource?.disconnect();
    } catch {
      // Ignore already-stopped audio source
    }

    this.fireSource = null;
    this.fireGain = null;
    this.sizzleSource = null;
    this.sizzleGain = null;
    this.masterGain = null;
    this.noiseBuffer = null;

    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
