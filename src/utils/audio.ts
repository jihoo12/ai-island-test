/** 100% procedural Web Audio API sound foley for the 3D Island Sandbox (zero external files). */

class SandboxAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (enabled) {
      this.ensureContext();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public play(kind: 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none') {
    if (!this.enabled || kind === 'none') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (kind === 'walk') {
      // Soft muffled step on grass
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.055);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    } else if (kind === 'take') {
      // Bright wooden marimba pluck
      this.tone(ctx, 523.25, 0.09, 'sine', 0.06, now);
      this.tone(ctx, 659.25, 0.11, 'sine', 0.05, now + 0.045);
    } else if (kind === 'build') {
      // Warm two-note crafting chord + knock
      this.tone(ctx, 293.66, 0.12, 'triangle', 0.07, now);
      this.tone(ctx, 440.0, 0.14, 'sine', 0.055, now + 0.04);
      this.tone(ctx, 587.33, 0.18, 'sine', 0.045, now + 0.08);
    } else if (kind === 'dismantle') {
      // Descending soft wood tap
      this.tone(ctx, 392.0, 0.08, 'triangle', 0.06, now);
      this.tone(ctx, 261.63, 0.1, 'triangle', 0.05, now + 0.05);
    } else if (kind === 'say') {
      // Gentle vocal bell chime
      this.tone(ctx, 698.46, 0.09, 'sine', 0.045, now);
      this.tone(ctx, 880.0, 0.14, 'sine', 0.035, now + 0.055);
    }
  }

  private tone(
    ctx: AudioContext,
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime: number,
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

export const sandboxAudio = new SandboxAudioEngine();
