class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.12,
    endFreq?: number,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playJump(): void {
    this.playTone(260, 0.16, 'triangle', 0.14, 580);
  }

  public playLaneShift(): void {
    this.playTone(420, 0.07, 'sine', 0.07, 520);
  }

  public playCoin(): void {
    this.playTone(880, 0.08, 'sine', 0.11);
    this.playTone(1318.5, 0.14, 'sine', 0.11, undefined, 0.06);
  }

  public playCatch(): void {
    this.playTone(540, 0.08, 'triangle', 0.1, 780);
  }

  public playHit(): void {
    this.playTone(170, 0.24, 'sawtooth', 0.13, 55);
  }

  public playTick(): void {
    this.playTone(660, 0.07, 'square', 0.06);
  }

  public playShoot(): void {
    this.playTone(920, 0.14, 'triangle', 0.12, 1200);
  }

  public playWin(): void {
    this.playTone(523.25, 0.1, 'triangle', 0.11, undefined, 0);
    this.playTone(659.25, 0.1, 'triangle', 0.11, undefined, 0.09);
    this.playTone(783.99, 0.2, 'triangle', 0.13, undefined, 0.18);
  }

  public playLose(): void {
    this.playTone(330, 0.14, 'sawtooth', 0.09, 250, 0);
    this.playTone(220, 0.24, 'sawtooth', 0.09, 140, 0.13);
  }

  public playLevelUp(): void {
    this.playTone(440, 0.09, 'sine', 0.1, undefined, 0);
    this.playTone(554.37, 0.09, 'sine', 0.1, undefined, 0.08);
    this.playTone(659.25, 0.09, 'sine', 0.1, undefined, 0.16);
    this.playTone(880, 0.22, 'sine', 0.12, undefined, 0.24);
  }
}

export const soundEngine = new SoundEngine();
