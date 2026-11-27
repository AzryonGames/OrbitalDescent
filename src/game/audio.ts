import { GameSettings, MissionPhase } from './types';

function finiteOr(val: number, fallback = 0): number {
  return Number.isFinite(val) ? val : fallback;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private engineNoiseSource: AudioBufferSourceNode | null = null;
  private engineNoiseGain: GainNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineSubGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private windNoiseSource: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  private reentryNoiseSource: AudioBufferSourceNode | null = null;
  private reentryGain: GainNode | null = null;
  private reentryFilter: BiquadFilterNode | null = null;

  private spacePadOsc1: OscillatorNode | null = null;
  private spacePadOsc2: OscillatorNode | null = null;
  private spacePadGain: GainNode | null = null;

  private initialized = false;
  private unavailable = false;
  private disposed = false;
  private settings: GameSettings;

  constructor(settings: GameSettings) {
    this.settings = { ...settings };
  }

  public isAvailable(): boolean {
    return !this.unavailable && !this.disposed;
  }

  public unlock(): void {
    if (this.disposed || this.unavailable) return;
    if (!this.initialized) {
      this.init();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        void this.ctx.resume().catch(() => {
          // Ignore autoplay policy rejection until next user gesture
        });
      } catch {
        // Ignore resume failure
      }
    }
  }

  private init(): void {
    if (this.initialized || this.unavailable || this.disposed || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.unavailable = true;
      return;
    }

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.sfxGain = ctx.createGain();
      this.musicGain = ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      // Shared brownish-pink noise buffer (2 seconds)
      const bufferSize = Math.max(1024, Math.floor(ctx.sampleRate * 2));
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.04 * white) / 1.04;
        lastOut = data[i];
        data[i] *= 2.8;
      }

      // Main rocket engine continuous rumble
      this.engineNoiseSource = ctx.createBufferSource();
      this.engineNoiseSource.buffer = noiseBuffer;
      this.engineNoiseSource.loop = true;

      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 260;

      this.engineNoiseGain = ctx.createGain();
      this.engineNoiseGain.gain.value = 0;

      this.engineNoiseSource.connect(this.engineFilter);
      this.engineFilter.connect(this.engineNoiseGain);
      this.engineNoiseGain.connect(this.sfxGain);
      this.engineNoiseSource.start();

      this.engineSubOsc = ctx.createOscillator();
      this.engineSubOsc.type = 'sawtooth';
      this.engineSubOsc.frequency.value = 46;
      const subFilter = ctx.createBiquadFilter();
      subFilter.type = 'lowpass';
      subFilter.frequency.value = 95;
      this.engineSubGain = ctx.createGain();
      this.engineSubGain.gain.value = 0;
      this.engineSubOsc.connect(subFilter);
      subFilter.connect(this.engineSubGain);
      this.engineSubGain.connect(this.sfxGain);
      this.engineSubOsc.start();

      // Atmospheric wind / aerodynamic buffeting
      this.windNoiseSource = ctx.createBufferSource();
      this.windNoiseSource.buffer = noiseBuffer;
      this.windNoiseSource.loop = true;

      this.windFilter = ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 420;
      this.windFilter.Q.value = 1.6;

      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0;
      this.windNoiseSource.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.sfxGain);
      this.windNoiseSource.start();

      // Re-entry plasma roar
      this.reentryNoiseSource = ctx.createBufferSource();
      this.reentryNoiseSource.buffer = noiseBuffer;
      this.reentryNoiseSource.loop = true;

      this.reentryFilter = ctx.createBiquadFilter();
      this.reentryFilter.type = 'bandpass';
      this.reentryFilter.frequency.value = 780;
      this.reentryFilter.Q.value = 0.9;

      this.reentryGain = ctx.createGain();
      this.reentryGain.gain.value = 0;
      this.reentryNoiseSource.connect(this.reentryFilter);
      this.reentryFilter.connect(this.reentryGain);
      this.reentryGain.connect(this.sfxGain);
      this.reentryNoiseSource.start();

      // Ambient space pad (subtle deep drone)
      this.spacePadGain = ctx.createGain();
      this.spacePadGain.gain.value = 0;
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 340;
      padFilter.connect(this.spacePadGain);
      this.spacePadGain.connect(this.musicGain);

      this.spacePadOsc1 = ctx.createOscillator();
      this.spacePadOsc1.type = 'sine';
      this.spacePadOsc1.frequency.value = 65.41; // C2
      this.spacePadOsc1.connect(padFilter);
      this.spacePadOsc1.start();

      this.spacePadOsc2 = ctx.createOscillator();
      this.spacePadOsc2.type = 'triangle';
      this.spacePadOsc2.frequency.value = 98.0; // G2
      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.35;
      this.spacePadOsc2.connect(osc2Gain);
      osc2Gain.connect(padFilter);
      this.spacePadOsc2.start();

      this.initialized = true;
      this.applyVolumes();
    } catch {
      this.unavailable = true;
      this.cleanupNodes();
    }
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || this.ctx.state === 'closed' || !this.masterGain || !this.sfxGain || !this.musicGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : Math.min(1, Math.max(0, finiteOr(this.settings.masterVolume, 0.75)));
    const sfx = Math.min(1, Math.max(0, finiteOr(this.settings.sfxVolume, 0.85)));
    this.masterGain.gain.setTargetAtTime(master, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(sfx, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.settings.musicEnabled ? 0.25 : 0, now, 0.12);
  }

  public updateContinuous(
    phase: MissionPhase,
    throttle: number,
    altitudeM: number,
    velocityMs: number,
    heatIntensity: number,
    paused: boolean,
  ): void {
    if (!this.initialized || !this.ctx || this.ctx.state === 'closed') return;
    const now = this.ctx.currentTime;
    const safeThrottle = Math.min(1, Math.max(0, finiteOr(throttle, 0)));
    const safeAlt = Math.max(0, finiteOr(altitudeM, 0));
    const safeVel = Math.max(0, finiteOr(velocityMs, 0));
    const safeHeat = Math.min(1, Math.max(0, finiteOr(heatIntensity, 0)));

    if (paused || phase === MissionPhase.MENU) {
      this.engineNoiseGain?.gain.setTargetAtTime(0, now, 0.08);
      this.engineSubGain?.gain.setTargetAtTime(0, now, 0.08);
      this.windGain?.gain.setTargetAtTime(0, now, 0.08);
      this.reentryGain?.gain.setTargetAtTime(0, now, 0.08);
      const menuPad = !paused && phase === MissionPhase.MENU ? 0.16 : 0;
      this.spacePadGain?.gain.setTargetAtTime(menuPad, now, 0.35);
      return;
    }

    const engineActive =
      (phase === MissionPhase.IGNITION ||
        phase === MissionPhase.ASCENT ||
        phase === MissionPhase.BOOSTER_RECOVERY ||
        phase === MissionPhase.UPPER_STAGE_FLIGHT) &&
      safeThrottle > 0.01;

    const targetEngineNoise = engineActive ? 0.12 + safeThrottle * 0.42 : 0;
    const targetSub = engineActive ? 0.04 + safeThrottle * 0.16 : 0;
    const isVacuum = phase === MissionPhase.UPPER_STAGE_FLIGHT || safeAlt > 65000;

    if (this.engineFilter) {
      const cutoff = isVacuum ? 140 + safeThrottle * 160 : 220 + safeThrottle * 620;
      this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.08);
    }
    this.engineNoiseGain?.gain.setTargetAtTime(targetEngineNoise, now, 0.06);
    this.engineSubGain?.gain.setTargetAtTime(targetSub, now, 0.06);

    const atmoDensity = Math.max(0, 1 - safeAlt / 45000);
    const speedFactor = Math.min(1, safeVel / 450);
    const windLevel =
      phase === MissionPhase.PRE_LAUNCH ||
      phase === MissionPhase.COUNTDOWN ||
      phase === MissionPhase.MISSION_COMPLETE ||
      phase === MissionPhase.MISSION_FAILED
        ? 0
        : atmoDensity * speedFactor * 0.22;
    this.windGain?.gain.setTargetAtTime(windLevel, now, 0.1);
    if (this.windFilter) {
      this.windFilter.frequency.setTargetAtTime(240 + speedFactor * 640, now, 0.1);
    }

    const plasmaLevel = phase === MissionPhase.REENTRY ? safeHeat * 0.36 : 0;
    this.reentryGain?.gain.setTargetAtTime(plasmaLevel, now, 0.08);
    if (this.reentryFilter) {
      this.reentryFilter.frequency.setTargetAtTime(520 + safeHeat * 900, now, 0.1);
    }

    const inSpace =
      safeAlt > 50000 ||
      phase === MissionPhase.UPPER_STAGE_FLIGHT ||
      phase === MissionPhase.CAPSULE_SEPARATION ||
      phase === MissionPhase.MISSION_COMPLETE;
    this.spacePadGain?.gain.setTargetAtTime(inSpace ? 0.28 : 0.06, now, 0.5);
  }

  public playUiClick(): void {
    this.unlock();
    if (!this.ctx || this.ctx.state === 'closed' || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.055);
    } catch {
      // Ignore transient audio scheduling error
    }
  }

  public playCountdownBeep(finalZero = false): void {
    this.unlock();
    if (!this.ctx || this.ctx.state === 'closed' || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(finalZero ? 1046.5 : 784, now);
      gain.gain.setValueAtTime(finalZero ? 0.22 : 0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (finalZero ? 0.42 : 0.14));
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + (finalZero ? 0.45 : 0.16));
    } catch {
      // Ignore transient audio scheduling error
    }
  }

  public playIgnitionBurst(): void {
    this.unlock();
    if (!this.ctx || this.ctx.state === 'closed' || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.7);
      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.8);
    } catch {
      // Ignore transient audio scheduling error
    }
  }

  public playStageSeparation(): void {
    this.unlock();
    if (!this.ctx || this.ctx.state === 'closed' || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(62, now + 0.18);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.22);

      const osc2 = this.ctx.createOscillator();
      const gain2 = this.ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(920, now + 0.04);
      osc2.frequency.exponentialRampToValueAtTime(480, now + 0.24);
      gain2.gain.setValueAtTime(0.14, now + 0.04);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc2.connect(gain2);
      gain2.connect(this.sfxGain);
      osc2.start(now + 0.04);
      osc2.stop(now + 0.28);
    } catch {
      // Ignore transient audio scheduling error
    }
  }

  public playParachuteDeploy(): void {
    this.unlock();
    if (!this.ctx || this.ctx.state === 'closed' || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const bufferSize = Math.max(512, Math.floor(this.ctx.sampleRate * 0.45));
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.14));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(520, now);
      filter.frequency.exponentialRampToValueAtTime(190, now + 0.4);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
    } catch {
      // Ignore transient audio scheduling error
    }
  }

  public playLandingConfirm(success = true): void {
    this.unlock();
    if (!this.ctx || this.ctx.state === 'closed' || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const notes = success ? [523.25, 659.25, 783.99] : [349.23, 277.18];
      notes.forEach((freq, idx) => {
        if (!this.ctx || this.ctx.state === 'closed' || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.09;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    } catch {
      // Ignore transient audio scheduling error
    }
  }

  private cleanupNodes(): void {
    try {
      this.engineNoiseSource?.stop();
      this.windNoiseSource?.stop();
      this.reentryNoiseSource?.stop();
      this.engineSubOsc?.stop();
      this.spacePadOsc1?.stop();
      this.spacePadOsc2?.stop();
    } catch {
      // Ignore already-stopped nodes
    }
    try {
      this.engineNoiseSource?.disconnect();
      this.windNoiseSource?.disconnect();
      this.reentryNoiseSource?.disconnect();
      this.engineSubOsc?.disconnect();
      this.spacePadOsc1?.disconnect();
      this.spacePadOsc2?.disconnect();
      this.masterGain?.disconnect();
      this.sfxGain?.disconnect();
      this.musicGain?.disconnect();
    } catch {
      // Ignore disconnect errors
    }

    this.engineNoiseSource = null;
    this.windNoiseSource = null;
    this.reentryNoiseSource = null;
    this.engineSubOsc = null;
    this.spacePadOsc1 = null;
    this.spacePadOsc2 = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.engineNoiseGain = null;
    this.engineSubGain = null;
    this.engineFilter = null;
    this.windGain = null;
    this.windFilter = null;
    this.reentryGain = null;
    this.reentryFilter = null;
    this.spacePadGain = null;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cleanupNodes();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {
        // Ignore close errors
      });
    }
    this.initialized = false;
    this.ctx = null;
  }
}
