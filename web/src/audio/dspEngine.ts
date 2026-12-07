import type { RemixPreset } from '../types/music';

export const EQ_BANDS = [
  25, 40, 63, 100, 160, 250, 400, 630, 1000, 1600, 2500, 4000, 6300, 10000, 16000,
] as const;

export const EQ_PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'AutoEQ (Harman)': [2, 3, 2.5, 1.5, 0, -1, -0.5, 0, 0.5, 1.5, 2.5, 3, 2.5, 1.5, 1],
  'Bass Boost': [6, 5.5, 5, 4, 2.5, 1, 0, 0, 0, 0.5, 1, 1.5, 1.5, 1, 0.5],
  Vocal: [-2, -2, -1.5, -1, 0, 1, 2, 3.5, 4, 4, 3, 2, 1, 0, -1],
  Electronic: [4.5, 4, 3, 1.5, 0, -1.5, -1, 0, 1.5, 2.5, 3, 3.5, 4, 3.5, 3],
  Rock: [3.5, 3, 2, 0.5, -1, -1.5, -0.5, 1, 2, 2.5, 3, 3.5, 3, 2.5, 2],
  'Late Night': [-3, -2, -1, 0.5, 1.5, 2, 2, 1.5, 1, 0.5, 0, -0.5, -1, -2, -2.5],
};

export interface RemixConfig {
  label: string;
  rate: number;
  preservesPitch: boolean;
  reverbWet: number;
  panner8D: boolean;
  bassBoostDb: number;
}

export const REMIX_CONFIGS: Record<RemixPreset, RemixConfig> = {
  normal: { label: 'Normal', rate: 1, preservesPitch: true, reverbWet: 0, panner8D: false, bassBoostDb: 0 },
  'slowed-reverb': { label: 'Slowed + Reverb', rate: 0.85, preservesPitch: false, reverbWet: 0.34, panner8D: false, bassBoostDb: 2.5 },
  nightcore: { label: 'Nightcore', rate: 1.24, preservesPitch: false, reverbWet: 0.08, panner8D: false, bassBoostDb: 1 },
  vaporwave: { label: 'Vaporwave', rate: 0.78, preservesPitch: false, reverbWet: 0.42, panner8D: false, bassBoostDb: 3 },
  '8d': { label: '8D Spatial', rate: 1, preservesPitch: true, reverbWet: 0.22, panner8D: true, bassBoostDb: 1.5 },
  'bass-boost': { label: 'Bass Boosted', rate: 1, preservesPitch: true, reverbWet: 0, panner8D: false, bassBoostDb: 7 },
  lofi: { label: 'Lo-Fi Warm', rate: 0.94, preservesPitch: true, reverbWet: 0.26, panner8D: false, bassBoostDb: 2 },
};

export class DspAudioEngine {
  private ctx: AudioContext | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private bassFilter: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private panner: StereoPannerNode | null = null;
  private masterGain: GainNode | null = null;
  private rafId: number | null = null;
  private panPhase = 0;
  private eqGains = [...EQ_PRESETS.Flat];
  private reverbAmount = 0;
  private pannerActive = false;
  private bassDb = 0;
  private targetVolume = 0.88;
  private fadeMultiplier = 1;
  private loudnessGain = 1;

  attach(audio: HTMLAudioElement) {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(audio);

    const bass = ctx.createBiquadFilter();
    bass.type = 'lowshelf';
    bass.frequency.value = 95;
    bass.gain.value = 0;

    const filters = EQ_BANDS.map((freq) => {
      const f = ctx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = freq;
      f.Q.value = 1.4;
      f.gain.value = 0;
      return f;
    });

    const dryGain = ctx.createGain();
    dryGain.gain.value = 1;

    // Lightweight algorithmic stereo delay/reverb tail for Slowed+Reverb & Vaporwave
    const delayL = ctx.createDelay(0.5);
    delayL.delayTime.value = 0.085;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.42;
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2800;
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0;

    const panner = ctx.createStereoPanner();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.ratio.value = 3;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.targetVolume;

    let prev: AudioNode = source;
    prev.connect(bass);
    prev = bass;
    for (const f of filters) {
      prev.connect(f);
      prev = f;
    }

    prev.connect(dryGain);
    dryGain.connect(panner);

    prev.connect(delayL);
    delayL.connect(damp);
    damp.connect(feedback);
    feedback.connect(delayL);
    damp.connect(wetGain);
    wetGain.connect(panner);

    panner.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.ctx = ctx;
    this.source = source;
    this.bassFilter = bass;
    this.filters = filters;
    this.dryGain = dryGain;
    this.wetGain = wetGain;
    this.panner = panner;
    this.masterGain = masterGain;

    this.applyEq(this.eqGains);
    this.applyReverb(this.reverbAmount);
    this.applyBassBoost(this.bassDb);
    this.updateGain();
  }

  async resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
  }

  applyEq(gains: number[]) {
    this.eqGains = [...gains];
    this.filters.forEach((f, idx) => {
      f.gain.value = gains[idx] ?? 0;
    });
  }

  applyBassBoost(db: number) {
    this.bassDb = db;
    if (this.bassFilter) {
      this.bassFilter.gain.value = db;
    }
  }

  applyReverb(wet: number) {
    this.reverbAmount = wet;
    if (this.wetGain && this.dryGain) {
      this.wetGain.gain.value = wet;
      this.dryGain.gain.value = Math.max(0.65, 1 - wet * 0.45);
    }
  }

  set8DPanning(enabled: boolean) {
    this.pannerActive = enabled;
    if (!enabled) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.panner) this.panner.pan.value = 0;
      return;
    }
    if (this.rafId !== null) return;
    const step = () => {
      if (!this.pannerActive) return;
      this.panPhase += 0.018;
      if (this.panner) {
        this.panner.pan.value = Math.sin(this.panPhase) * 0.85;
      }
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  setVolume(vol: number) {
    this.targetVolume = Math.max(0, Math.min(1, vol));
    this.updateGain();
  }

  setFade(multiplier: number) {
    this.fadeMultiplier = Math.max(0, Math.min(1, multiplier));
    this.updateGain();
  }

  setLoudnessDb(loudnessDb: number | null | undefined, normalize: boolean) {
    if (!normalize || loudnessDb == null || !Number.isFinite(loudnessDb)) {
      this.loudnessGain = 1;
    } else {
      const deltaDb = Math.max(-12, Math.min(6, -14 - loudnessDb));
      this.loudnessGain = Math.pow(10, deltaDb / 20);
    }
    this.updateGain();
  }

  private updateGain() {
    if (this.masterGain) {
      this.masterGain.gain.value = Math.min(1.15, this.targetVolume * this.fadeMultiplier * this.loudnessGain);
    }
  }

  dispose() {
    this.set8DPanning(false);
    if (this.source) {
      try {
        this.source.disconnect();
      } catch {
        // ignore
      }
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
    }
  }
}
