import { MechanicalFoley } from './foley';
import {
  buildProgressionQueue,
  midiToFreq,
  pickMelodicNote,
  planNextProgressionStep,
  SCALES,
  voiceLeadChord,
} from './harmony';
import { generateImpulseResponse } from './reverb';
import {
  CELLO_ZONES,
  computeStringLayerWeights,
  PIANO_ZONES,
  SampleBank,
  type SampleBankState,
  VIOLA_ZONES,
} from './samples';
import {
  createHannWindow,
  planShimmerGrain,
  StereoRingBuffer,
  synthesizePaulStretchCloud,
} from './shimmer';
import type { PlannedChordStep, ReverbSpace, ScaleKey, SynthParams } from './types';
import { encodeWavPCM16 } from './wav';

function makeTapeCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const arr = new Float32Array(new ArrayBuffer(n * 4));
  const k = 1 + amount * 3.8;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    // Soft warm odd-harmonic tanh tape compression
    arr[i] = Math.tanh(x * k) / Math.tanh(k);
  }
  return arr;
}

function createPinkNoiseBuffer(ctx: AudioContext, seconds = 6): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
  }
  return buf;
}

function createHammerNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 0.065);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const out = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const env = Math.sin(Math.min(1, t * 8) * (Math.PI / 2)) * Math.pow(1 - t, 2.4);
    out[i] = (Math.random() * 2 - 1) * env;
  }
  return buf;
}

interface ActiveDroneVoice {
  midi: number;
  stop: (releaseSec: number) => void;
}

interface ActiveCloudVoice {
  stop: (releaseSec: number) => void;
}

export interface EngineStateInfo {
  chordLabel: string;
  chordRoman: string;
  chordSymbol: string;
  activeScaleKey: ScaleKey;
  activeNotes: number[];
  autoComposing: boolean;
  frozen: boolean;
  recording: boolean;
  sampleState: SampleBankState;
  progression: PlannedChordStep[];
  stepStartedAt: number;
  stepDurationMs: number;
}

const QUEUE_LENGTH = 6;

/**
 * Core Web Audio Nocturnal Drone & Chamber Synthesizer (v2 Hybrid Engine).
 *
 * Signal Flow:
 *   [Hybrid CC0 Chamber Strings / Bowed Formant Drones + Hybrid CC0 Knight Felt Piano / Modal Piano
 *    + Mechanical Key-Bed Foley + Sub Bed]
 *     → Warm Tape Saturation (WaveShaper)
 *     → Tape Wow & Flutter (Dual-LFO modulated delay)
 *     → Passive Shelf EQ (Low warmth + silky air)
 *     → Rolling Stereo Ring-Buffer Tap → True Granular Pitch-Shifted Shimmer (+12st / +7st)
 *                                      & True FFT PaulStretch Cloud Freeze
 *     → Parallel: Dry + Stereo Dark Tape Echo + Procedural Vault Convolution Reverb
 *     → Soft Limiter → Master Gain → Analyser → Speakers (& optional WAV Recorder)
 */
export class SynthEngine {
  private ctx: AudioContext | null = null;
  private params: SynthParams;
  private activeDrones = new Map<number, ActiveDroneVoice>();
  private frozenVoices: ActiveDroneVoice[] = [];
  private frozenClouds: ActiveCloudVoice[] = [];
  private isFrozen = false;
  private autoComposeTimer: number | null = null;
  private melodyTimers: number[] = [];
  private shimmerTimer: number | null = null;
  private isAutoComposing = false;
  private currentChordNotes: number[] | null = null;
  private activeScaleKey: ScaleKey;
  private progression: PlannedChordStep[] = [];
  private totalPlannedSteps = 0;
  private stepStartedAt = 0;
  private stepDurationMs = 8000;
  private lastChordLabel = '';
  private lastChordRoman = '';
  private lastChordSymbol = '';
  private currentSpace: ReverbSpace = 'cathedral';
  private irCache = new Map<ReverbSpace, AudioBuffer>();

  // v2 Hybrid CC0 sample bank + mechanical foley + rolling stereo capture
  private sampleBank: SampleBank;
  private foley = new MechanicalFoley();
  private ringBuffer: StereoRingBuffer | null = null;
  private captureNode: ScriptProcessorNode | null = null;
  private hannCache = new Map<number, Float32Array>();

  // Graph nodes
  private voiceBus: GainNode | null = null;
  private foleyBus: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private echoSend: GainNode | null = null;
  private echoDelayL: DelayNode | null = null;
  private echoDelayR: DelayNode | null = null;
  private echoFbL: GainNode | null = null;
  private echoFbR: GainNode | null = null;
  private echoFilterL: BiquadFilterNode | null = null;
  private echoFilterR: BiquadFilterNode | null = null;
  private tapeShaper: WaveShaperNode | null = null;
  private wowDepth: GainNode | null = null;
  private flutterDepth: GainNode | null = null;
  private eqLow: BiquadFilterNode | null = null;
  private eqHigh: BiquadFilterNode | null = null;
  private convolver: ConvolverNode | null = null;
  private shimmerIn: GainNode | null = null;
  private shimmerLpf: BiquadFilterNode | null = null;
  private shimmerOut: GainNode | null = null;
  private cloudBus: GainNode | null = null;
  private airGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private hammerBuf: AudioBuffer | null = null;

  // Optional WAV recording
  private recNode: ScriptProcessorNode | null = null;
  private recL: Float32Array[] = [];
  private recR: Float32Array[] = [];
  private isRecording = false;

  onStateChange?: (info: EngineStateInfo) => void;

  constructor(initialParams: SynthParams, baseUrl = './') {
    this.params = { ...initialParams, allowedChords: [...initialParams.allowedChords] };
    this.activeScaleKey = initialParams.scaleKey;
    this.sampleBank = new SampleBank(baseUrl);
    this.sampleBank.onProgress = () => {
      this.emitState();
    };
    this.rebuildUpcomingQueue(false);
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  getParams(): SynthParams {
    return this.params;
  }

  getSampleState(): SampleBankState {
    return this.sampleBank.getState();
  }

  getProgression(): PlannedChordStep[] {
    return this.progression;
  }

  getActiveScaleKey(): ScaleKey {
    return this.activeScaleKey;
  }

  getIsReady(): boolean {
    return this.ctx !== null;
  }

  private planOpts() {
    return {
      droneBias: this.params.droneMix,
      silence: this.params.silence,
      evolveKeys: this.params.evolveKeys,
      allowedChords: this.params.allowedChords,
      modulateEvery: 6,
    };
  }

  /** Rebuilds the lookahead progression queue (preserving step 0 if `keepCurrent` is true). */
  rebuildUpcomingQueue(keepCurrent = true): void {
    if (keepCurrent && this.progression.length > 0) {
      const head = this.progression[0];
      const tail = buildProgressionQueue(
        this.activeScaleKey,
        QUEUE_LENGTH - 1,
        this.planOpts(),
        head,
        this.totalPlannedSteps + 1
      );
      this.progression = [head, ...tail];
    } else {
      this.totalPlannedSteps = 0;
      this.progression = buildProgressionQueue(
        this.activeScaleKey,
        QUEUE_LENGTH,
        this.planOpts(),
        null,
        0
      );
    }
    this.emitState();
  }

  regenerateProgression(): void {
    this.rebuildUpcomingQueue(this.isAutoComposing);
  }

  async ensureStarted(): Promise<void> {
    if (!this.ctx) {
      this.buildGraph();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (this.ctx && this.params.source === 'hybrid') {
      void this.sampleBank.preload(this.ctx);
    }
  }

  private buildGraph(): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ latencyHint: 'playback' });
    this.ctx = ctx;

    // Input summing bus for all pitched voices
    const voiceBus = ctx.createGain();
    voiceBus.gain.value = 0.85;
    this.voiceBus = voiceBus;

    // Intimate close-miked mechanical foley bus (joins after tape saturation for crisp wooden presence)
    const foleyBus = ctx.createGain();
    foleyBus.gain.value = 0.82;
    this.foleyBus = foleyBus;

    // Tape saturation
    const tapeShaper = ctx.createWaveShaper();
    tapeShaper.curve = makeTapeCurve(this.params.warmth);
    tapeShaper.oversample = '2x';
    this.tapeShaper = tapeShaper;

    // Tape Wow & Flutter micro-delay
    const wowDelay = ctx.createDelay(0.1);
    wowDelay.delayTime.value = 0.016;

    const wowOsc = ctx.createOscillator();
    wowOsc.type = 'sine';
    wowOsc.frequency.value = 0.27;
    const wowDepth = ctx.createGain();
    wowDepth.gain.value = this.params.tapeWow * 0.0042;
    wowOsc.connect(wowDepth).connect(wowDelay.delayTime);
    wowOsc.start();
    this.wowDepth = wowDepth;

    const flutterOsc = ctx.createOscillator();
    flutterOsc.type = 'triangle';
    flutterOsc.frequency.value = 4.9;
    const flutterDepth = ctx.createGain();
    flutterDepth.gain.value = this.params.tapeWow * 0.00055;
    flutterOsc.connect(flutterDepth).connect(wowDelay.delayTime);
    flutterOsc.start();
    this.flutterDepth = flutterDepth;

    // Soft passive EQ (inspired by AWVFTS passive EQ warmth)
    const eqLow = ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 145;
    eqLow.gain.value = 1.5 + this.params.warmth * 3.5;
    this.eqLow = eqLow;

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 4800;
    eqHigh.gain.value = -4 + this.params.brightness * 5.5;
    this.eqHigh = eqHigh;

    // Room air / subtle tape hiss floor
    const airBuf = createPinkNoiseBuffer(ctx, 6);
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = airBuf;
    airSrc.loop = true;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.value = 1450;
    airFilter.Q.value = 0.45;
    const airGain = ctx.createGain();
    airGain.gain.value = this.params.airMix * 0.14;
    airSrc.connect(airFilter).connect(airGain);
    airSrc.start();
    this.airGain = airGain;

    // Dry bus
    const dryGain = ctx.createGain();
    dryGain.gain.value = 1 - this.params.reverbMix * 0.48;
    this.dryGain = dryGain;

    // Stereo Dark Tape Echo (RE-201 inspired)
    const echoSend = ctx.createGain();
    echoSend.gain.value = this.params.echoMix * 0.65;
    this.echoSend = echoSend;

    const echoDelayL = ctx.createDelay(2.0);
    echoDelayL.delayTime.value = 0.48;
    const echoDelayR = ctx.createDelay(2.0);
    echoDelayR.delayTime.value = 0.72;
    this.echoDelayL = echoDelayL;
    this.echoDelayR = echoDelayR;

    const echoFilterL = ctx.createBiquadFilter();
    echoFilterL.type = 'lowpass';
    echoFilterL.frequency.value = 1650;
    const echoFilterR = ctx.createBiquadFilter();
    echoFilterR.type = 'lowpass';
    echoFilterR.frequency.value = 1450;
    this.echoFilterL = echoFilterL;
    this.echoFilterR = echoFilterR;

    const echoFbL = ctx.createGain();
    echoFbL.gain.value = 0.42 + this.params.echoMix * 0.25;
    const echoFbR = ctx.createGain();
    echoFbR.gain.value = 0.44 + this.params.echoMix * 0.25;
    this.echoFbL = echoFbL;
    this.echoFbR = echoFbR;

    const echoMerger = ctx.createChannelMerger(2);
    echoSend.connect(echoDelayL);
    echoSend.connect(echoDelayR);
    echoDelayL.connect(echoFilterL).connect(echoFbL).connect(echoDelayR);
    echoDelayR.connect(echoFilterR).connect(echoFbR).connect(echoDelayL);
    echoFilterL.connect(echoMerger, 0, 0);
    echoFilterR.connect(echoMerger, 0, 1);

    // Procedural Stereo Convolution Reverb
    const convolver = ctx.createConvolver();
    this.currentSpace = this.params.reverbSpace;
    convolver.buffer = this.getOrBuildIR(ctx, this.currentSpace);
    this.convolver = convolver;

    const wetGain = ctx.createGain();
    wetGain.gain.value = this.params.reverbMix * 1.15;
    this.wetGain = wetGain;

    // Granular Pitch-Shifted Shimmer Bus (+12st / +7st grains -> silky filter -> Cathedral reverb + gentle feedback)
    const shimmerIn = ctx.createGain();
    shimmerIn.gain.value = 1.0;
    this.shimmerIn = shimmerIn;

    const shimmerHpf = ctx.createBiquadFilter();
    shimmerHpf.type = 'highpass';
    shimmerHpf.frequency.value = 340;
    shimmerHpf.Q.value = 0.6;

    const shimmerLpf = ctx.createBiquadFilter();
    shimmerLpf.type = 'lowpass';
    shimmerLpf.frequency.value = 2400 + this.params.brightness * 2200;
    shimmerLpf.Q.value = 0.65;
    this.shimmerLpf = shimmerLpf;

    const shimmerOut = ctx.createGain();
    shimmerOut.gain.value = this.params.shimmer * 0.92;
    this.shimmerOut = shimmerOut;

    const shimmerDry = ctx.createGain();
    shimmerDry.gain.value = 0.24;

    const shimmerFb = ctx.createGain();
    shimmerFb.gain.value = 0.14;

    // PaulStretch Cloud Freeze Bus
    const cloudBus = ctx.createGain();
    cloudBus.gain.value = 0.9;
    this.cloudBus = cloudBus;

    // Rolling stereo capture tap (3.4 seconds) powering live Granular Shimmer + PaulStretch Freeze
    this.ringBuffer = new StereoRingBuffer(Math.floor(ctx.sampleRate * 3.4));
    const captureNode = ctx.createScriptProcessor(2048, 2, 2);
    captureNode.onaudioprocess = (e) => {
      this.ringBuffer?.push(e.inputBuffer.getChannelData(0), e.inputBuffer.getChannelData(1));
    };
    const silentSink = ctx.createGain();
    silentSink.gain.value = 0;
    captureNode.connect(silentSink).connect(ctx.destination);
    this.captureNode = captureNode;

    // Gentle master dynamics compressor (prevents harsh clipping on giant chords)
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 24;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.04;
    comp.release.value = 0.32;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.params.master;
    this.masterGain = masterGain;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.86;
    this.analyser = analyser;

    // Wire main signal chain
    voiceBus.connect(tapeShaper).connect(wowDelay).connect(eqLow).connect(eqHigh);
    eqHigh.connect(dryGain).connect(comp);
    eqHigh.connect(echoSend);
    eqHigh.connect(convolver);
    eqHigh.connect(captureNode);

    // Foley joins cleanly into dry + reverb room
    foleyBus.connect(dryGain);
    foleyBus.connect(convolver);

    // Echo -> compressor + reverb
    echoMerger.connect(comp);
    echoMerger.connect(convolver);

    // Granular shimmer -> reverb + gentle dry halo + subtle self-feedback into capture tap
    shimmerIn.connect(shimmerHpf).connect(shimmerLpf).connect(shimmerOut);
    shimmerOut.connect(convolver);
    shimmerOut.connect(shimmerDry).connect(comp);
    shimmerOut.connect(shimmerFb).connect(captureNode);

    // Frozen PaulStretch cloud -> reverb + direct stereo spread
    cloudBus.connect(convolver);
    cloudBus.connect(comp);

    convolver.connect(wetGain).connect(comp);
    airGain.connect(comp);

    comp.connect(masterGain).connect(analyser).connect(ctx.destination);

    // Cache procedural foley & hammer buffers
    this.hammerBuf = createHammerNoiseBuffer(ctx);
    this.foley.init(ctx);

    // Start real-time granular shimmer scheduler
    this.startShimmerScheduler();
  }

  private getHann(length: number): Float32Array {
    // Quantize length to nearest 64 samples so we reuse cached Hann windows cleanly
    const q = Math.max(64, Math.round(length / 64) * 64);
    let win = this.hannCache.get(q);
    if (!win) {
      win = createHannWindow(q);
      this.hannCache.set(q, win);
    }
    return win;
  }

  private startShimmerScheduler(): void {
    if (this.shimmerTimer) window.clearInterval(this.shimmerTimer);
    this.shimmerTimer = window.setInterval(() => {
      this.fireShimmerGrain();
    }, 135);
  }

  private fireShimmerGrain(): void {
    const ctx = this.ctx;
    const ring = this.ringBuffer;
    const shimmerIn = this.shimmerIn;
    if (!ctx || !ring || !shimmerIn || ctx.state !== 'running') return;
    const amt = this.params.shimmer;
    if (amt <= 0.025) return;
    if (ring.filledSamples < ctx.sampleRate * 0.45) return;

    const spec = planShimmerGrain(ctx.sampleRate, amt);
    const snap = ring.snapshot(spec.grainSamples, spec.offsetBack);
    // Gate silently when nothing is sounding
    if (snap.rms < 0.0022) return;

    const win = this.getHann(snap.left.length);
    const len = Math.min(snap.left.length, win.length);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    const outL = buf.getChannelData(0);
    const outR = buf.getChannelData(1);
    for (let i = 0; i < len; i++) {
      const w = win[i];
      outL[i] = snap.left[i] * w;
      outR[i] = snap.right[i] * w;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = spec.rate;

    const g = ctx.createGain();
    g.gain.value = spec.gain;

    const pan = ctx.createStereoPanner();
    pan.pan.value = spec.pan;

    src.connect(g).connect(pan).connect(shimmerIn);
    const now = ctx.currentTime;
    src.start(now);

    const soundingMs = ((len / ctx.sampleRate) / spec.rate) * 1000 + 80;
    window.setTimeout(() => {
      g.disconnect();
      pan.disconnect();
    }, soundingMs);
  }

  private getOrBuildIR(ctx: AudioContext, space: ReverbSpace): AudioBuffer {
    const cached = this.irCache.get(space);
    if (cached) return cached;
    const ir = generateImpulseResponse(ctx, space);
    this.irCache.set(space, ir);
    return ir;
  }

  setParams(next: SynthParams): void {
    const spaceChanged = next.reverbSpace !== this.currentSpace;
    const sourceBecameHybrid = next.source === 'hybrid' && this.params.source !== 'hybrid';
    const scaleChanged = next.scaleKey !== this.params.scaleKey;
    const evolveChanged = next.evolveKeys !== this.params.evolveKeys;
    const allowedChanged =
      next.allowedChords.length !== this.params.allowedChords.length ||
      next.allowedChords.some((v, idx) => v !== this.params.allowedChords[idx]);

    this.params = { ...next, allowedChords: [...next.allowedChords] };

    if (scaleChanged) {
      this.activeScaleKey = next.scaleKey;
    }
    if (scaleChanged || evolveChanged || allowedChanged) {
      this.rebuildUpcomingQueue(this.isAutoComposing && !scaleChanged);
    }

    const ctx = this.ctx;
    if (!ctx) return;

    if (sourceBecameHybrid) {
      void this.sampleBank.preload(ctx);
    }

    const now = ctx.currentTime;
    const smooth = 0.08;

    this.dryGain?.gain.setTargetAtTime(1 - next.reverbMix * 0.48, now, smooth);
    this.wetGain?.gain.setTargetAtTime(next.reverbMix * 1.15, now, smooth);
    this.echoSend?.gain.setTargetAtTime(next.echoMix * 0.65, now, smooth);
    this.echoFbL?.gain.setTargetAtTime(0.36 + next.echoMix * 0.32, now, smooth);
    this.echoFbR?.gain.setTargetAtTime(0.38 + next.echoMix * 0.32, now, smooth);
    this.echoFilterL?.frequency.setTargetAtTime(950 + next.brightness * 1800, now, smooth);
    this.echoFilterR?.frequency.setTargetAtTime(840 + next.brightness * 1650, now, smooth);
    this.shimmerOut?.gain.setTargetAtTime(next.shimmer * 0.92, now, smooth);
    this.shimmerLpf?.frequency.setTargetAtTime(2100 + next.brightness * 2500, now, smooth);
    this.wowDepth?.gain.setTargetAtTime(next.tapeWow * 0.0042, now, smooth);
    this.flutterDepth?.gain.setTargetAtTime(next.tapeWow * 0.00055, now, smooth);
    this.eqLow?.gain.setTargetAtTime(1.5 + next.warmth * 3.5, now, smooth);
    this.eqHigh?.gain.setTargetAtTime(-4 + next.brightness * 5.5, now, smooth);
    this.airGain?.gain.setTargetAtTime(next.airMix * 0.14, now, smooth);
    this.masterGain?.gain.setTargetAtTime(next.master, now, 0.05);

    if (this.tapeShaper) {
      this.tapeShaper.curve = makeTapeCurve(next.warmth);
    }

    if (spaceChanged && this.convolver) {
      this.currentSpace = next.reverbSpace;
      this.convolver.buffer = this.getOrBuildIR(ctx, next.reverbSpace);
    }

    // Retune echo slightly to scale pace
    const beatDelay = Math.max(0.32, Math.min(1.4, next.pace * 0.085));
    this.echoDelayL?.delayTime.setTargetAtTime(beatDelay, now, 0.2);
    this.echoDelayR?.delayTime.setTargetAtTime(Math.min(1.85, beatDelay * 1.5), now, 0.2);
  }

  /**
   * Triggers a sustained bowed voice:
   * - In Hybrid mode (when VSCO-2-CE CC0 cello/viola zones are decoded): crossfades real
   *   chamber cello & viola sections by register + Formant fader, warmly grounded by subtle analog drone body.
   * - In Pure Synth mode (or before decode completes): full multi-oscillator analog formant stack.
   */
  private triggerDroneVoice(midi: number, velocity = 0.72, isSub = false): ActiveDroneVoice {
    const ctx = this.ctx!;
    const bus = this.voiceBus!;
    const p = this.params;
    const now = ctx.currentTime;
    const freq = midiToFreq(midi);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    const targetGain = (isSub ? p.subMix * 0.22 : p.droneMix * 0.15) * velocity;
    const atk = Math.max(0.08, p.attack * (isSub ? 1.15 : 0.85 + Math.random() * 0.35));
    env.gain.exponentialRampToValueAtTime(Math.max(0.0005, targetGain), now + atk);

    // Stereo gentle placement
    const pan = ctx.createStereoPanner();
    pan.pan.value = isSub ? 0 : Math.random() * 1.3 - 0.65;

    // Low-pass warmth filter (darkened when brightness is low)
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    const baseCut = isSub ? 240 + p.brightness * 220 : 420 + p.brightness * 3200;
    lpf.frequency.setValueAtTime(baseCut * 0.72, now);
    lpf.frequency.exponentialRampToValueAtTime(baseCut * 1.18, now + atk * 1.2);
    lpf.Q.value = isSub ? 0.6 : 0.8;

    const stoppables: AudioScheduledSourceNode[] = [];
    const extraNodes: AudioNode[] = [];

    // Check if Hybrid CC0 chamber strings are active & decoded
    const useHybridStrings = !isSub && p.source === 'hybrid' && this.sampleBank.hasAnyStrings();

    if (useHybridStrings) {
      const weights = computeStringLayerWeights(midi, p.formant);
      const celloHit = weights.cello > 0.08 ? this.sampleBank.getNearestLoadedZone(CELLO_ZONES, midi) : null;
      const violaHit = weights.viola > 0.08 ? this.sampleBank.getNearestLoadedZone(VIOLA_ZONES, midi) : null;

      const addSampleLayer = (
        hit: NonNullable<ReturnType<SampleBank['getNearestLoadedZone']>>,
        layerWeight: number,
        detuneCents: number
      ) => {
        const src = ctx.createBufferSource();
        src.buffer = hit.buffer;
        src.playbackRate.value = hit.selection.playbackRate * Math.pow(2, detuneCents / 1200);
        if (hit.selection.zone.loopStart !== undefined && hit.selection.zone.loopEnd !== undefined) {
          src.loop = true;
          src.loopStart = hit.selection.zone.loopStart;
          src.loopEnd = Math.min(hit.selection.zone.loopEnd, Math.max(hit.selection.zone.loopStart + 0.5, hit.buffer.duration - 0.12));
        }
        const g = ctx.createGain();
        g.gain.value = layerWeight * 1.45;
        src.connect(g).connect(lpf);
        // Subtle random start offset inside bow-in prevents phase flanging across chord notes
        src.start(now, Math.random() * 0.08);
        stoppables.push(src);
        extraNodes.push(g);
      };

      const spread = p.detune * 0.35;
      if (celloHit) addSampleLayer(celloHit, weights.cello, -spread);
      if (violaHit) addSampleLayer(violaHit, weights.viola, spread);

      // Gentle foundational analog warmth underneath real strings (28% blend for Wiltzie/SotL glue)
      const warmOsc = ctx.createOscillator();
      warmOsc.type = 'triangle';
      warmOsc.frequency.value = freq;
      const warmGain = ctx.createGain();
      warmGain.gain.value = 0.24 * (0.5 + p.warmth * 0.5);
      warmOsc.connect(warmGain).connect(lpf);
      warmOsc.start(now);
      stoppables.push(warmOsc);
      extraNodes.push(warmGain);

      lpf.connect(env).connect(pan).connect(bus);
    } else {
      // Pure synthesis formant drone choir (or sub-harmonic bass bed)
      const f1 = ctx.createBiquadFilter();
      const f2 = ctx.createBiquadFilter();
      f1.type = 'peaking';
      f2.type = 'peaking';
      const fm = p.formant;
      f1.frequency.value = 195 + fm * 240;
      f1.Q.value = 1.6;
      f1.gain.value = isSub ? 1 : 4.2;
      f2.frequency.value = 510 + fm * 690;
      f2.Q.value = 1.8;
      f2.gain.value = isSub ? 0 : 2.8;
      extraNodes.push(f1, f2);

      // Slow stochastic bow-motion drift LFO
      const driftOsc = ctx.createOscillator();
      driftOsc.type = 'sine';
      driftOsc.frequency.value = 0.08 + Math.random() * 0.14;
      const driftGain = ctx.createGain();
      driftGain.gain.value = freq * 0.0012 * (0.4 + p.motion);
      driftOsc.connect(driftGain);
      driftOsc.start(now);
      stoppables.push(driftOsc);
      extraNodes.push(driftGain);

      const addOsc = (type: OscillatorType, mult: number, detCents: number, gainAmt: number) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq * mult;
        o.detune.value = detCents;
        driftGain.connect(o.frequency);
        const g = ctx.createGain();
        g.gain.value = gainAmt;
        o.connect(g).connect(lpf);
        o.start(now);
        stoppables.push(o);
        extraNodes.push(g);
      };

      if (isSub) {
        addOsc('sine', 1, 0, 0.72);
        addOsc('triangle', 1, 1.5, 0.32);
      } else {
        const d = p.detune;
        addOsc('sawtooth', 1, -d, 0.34);
        addOsc('sawtooth', 1, d * 0.92, 0.34);
        addOsc('triangle', 1, 0, 0.42);
      }

      lpf.connect(f1).connect(f2).connect(env).connect(pan).connect(bus);
    }

    let stopped = false;
    return {
      midi,
      stop: (relSec: number) => {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        const r = Math.max(0.25, relSec);
        env.gain.cancelScheduledValues(t);
        env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + r);
        const end = t + r + 0.12;
        stoppables.forEach((o) => {
          try {
            o.stop(end);
          } catch {
            // ignore already stopped
          }
        });
        window.setTimeout(() => {
          env.disconnect();
          pan.disconnect();
          lpf.disconnect();
          extraNodes.forEach((n) => n.disconnect());
        }, (r + 0.28) * 1000);
      },
    };
  }

  /**
   * Triggers a felt upright piano note:
   * - In Hybrid mode (when CC0 Knight Upright Piano zones are decoded): plays close-miked
   *   `Player_vl1` pianissimo samples through velocity-sensitive felt damping + warm wood body.
   * - In Pure Synth mode (or fallback): pure additive/modal upright with inharmonic partials.
   * - Both modes layer tactile key-bed mechanical foley when `params.foley > 0`.
   */
  triggerPianoNote(midi: number, velocity = 0.65): void {
    if (!this.ctx || !this.voiceBus) return;
    const p = this.params;
    if (p.pianoMix <= 0.01) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vel = Math.max(0.15, Math.min(1, velocity));

    // Gentle stereo panning matching keyboard register (low left, high right)
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.65, Math.min(0.65, (midi - 60) / 30));

    // Mechanical key-bed thud on key-down (routes into close foley bus)
    if (this.foleyBus && p.foley > 0.02) {
      this.foley.triggerKeyDown(ctx, this.foleyBus, midi, vel, p.foley, p.felt);
    }

    const pianoHit = p.source === 'hybrid' ? this.sampleBank.getNearestLoadedZone(PIANO_ZONES, midi) : null;

    if (pianoHit) {
      const src = ctx.createBufferSource();
      src.buffer = pianoHit.buffer;
      // Subtle organic upright micro-detuning (±1.2 cents)
      const detuneRatio = Math.pow(2, (Math.random() * 2.4 - 1.2) / 1200);
      src.playbackRate.value = pianoHit.selection.playbackRate * detuneRatio;

      // Felt blanket low-pass shaping (transforms open upright into intimate felt upright!)
      const feltFilter = ctx.createBiquadFilter();
      feltFilter.type = 'lowpass';
      const openCutoff = 480 + p.felt * 3200 + vel * 1100;
      feltFilter.frequency.setValueAtTime(Math.min(6800, openCutoff * 1.35), now);
      feltFilter.frequency.exponentialRampToValueAtTime(Math.max(280, openCutoff * 0.52), now + 2.2);
      feltFilter.Q.value = 0.65;

      // Subtle close-miked wooden soundboard body bump (~220Hz)
      const woodBody = ctx.createBiquadFilter();
      woodBody.type = 'peaking';
      woodBody.frequency.value = 225;
      woodBody.Q.value = 1.1;
      woodBody.gain.value = 1.5 + (1 - p.felt) * 3.2;

      const env = ctx.createGain();
      const targetAmp = p.pianoMix * 0.72 * vel;
      const attackSoft = 0.004 + (1 - p.felt) * 0.016; // soft felt attack rounding
      const decayDur = Math.min(
        pianoHit.buffer.duration / pianoHit.selection.playbackRate,
        3.2 + p.release * 0.25
      );
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(targetAmp, now + attackSoft);
      env.gain.setTargetAtTime(0.0001, now + Math.max(0.2, decayDur * 0.55), decayDur * 0.32);

      src.connect(feltFilter).connect(woodBody).connect(env).connect(pan).connect(this.voiceBus);
      src.start(now);
      src.stop(now + decayDur + 0.35);

      window.setTimeout(() => {
        feltFilter.disconnect();
        woodBody.disconnect();
        env.disconnect();
        pan.disconnect();
      }, (decayDur + 0.55) * 1000);
      return;
    }

    // Pure-synthesis modal felt upright piano voice
    const freq = midiToFreq(midi);
    const voiceOut = ctx.createGain();
    voiceOut.gain.value = p.pianoMix * 0.34 * vel;

    const feltFilter = ctx.createBiquadFilter();
    feltFilter.type = 'lowpass';
    const openCutoff = 420 + p.felt * 2400 + vel * 900;
    feltFilter.frequency.setValueAtTime(Math.min(5200, openCutoff * 1.45), now);
    feltFilter.frequency.exponentialRampToValueAtTime(Math.max(240, openCutoff * 0.45), now + 1.8);
    feltFilter.Q.value = 0.7;

    const B = midi < 48 ? 0.00055 : 0.00028;
    const decayBase = (midi < 52 ? 5.6 : midi < 68 ? 4.2 : 2.9) * (0.65 + p.release * 0.08);
    const partials = [
      { n: 1, amp: 1.0, det: 0 },
      { n: 1, amp: 0.42, det: 1.4 },
      { n: 1, amp: 0.38, det: -1.3 },
      { n: 2, amp: 0.32 * (0.4 + p.felt * 0.6), det: 0.6 },
      { n: 3, amp: 0.14 * (0.25 + p.felt * 0.75), det: -0.5 },
      { n: 4, amp: 0.06 * p.felt, det: 1.1 },
    ];

    partials.forEach((pt, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 3 ? 'triangle' : 'sine';
      const inharm = Math.sqrt(1 + B * pt.n * pt.n);
      osc.frequency.value = freq * pt.n * inharm;
      osc.detune.value = pt.det;

      const g = ctx.createGain();
      const partialDecay = decayBase / (1 + (pt.n - 1) * 0.72);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(pt.amp * 0.32, now + 0.011 + (1 - p.felt) * 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, now + partialDecay);

      osc.connect(g).connect(feltFilter);
      osc.start(now);
      osc.stop(now + partialDecay + 0.05);
    });

    // Subtle mechanical felt hammer thump
    if (this.hammerBuf && p.hammer > 0.03) {
      const hSrc = ctx.createBufferSource();
      hSrc.buffer = this.hammerBuf;
      const hFilter = ctx.createBiquadFilter();
      hFilter.type = 'bandpass';
      hFilter.frequency.value = 340 + (midi - 48) * 16 + p.felt * 260;
      hFilter.Q.value = 1.2;
      const hGain = ctx.createGain();
      hGain.gain.value = p.hammer * 0.22 * vel;
      hSrc.connect(hFilter).connect(hGain).connect(pan);
      hSrc.start(now);
    }

    feltFilter.connect(voiceOut).connect(pan).connect(this.voiceBus);

    window.setTimeout(() => {
      feltFilter.disconnect();
      voiceOut.disconnect();
      pan.disconnect();
    }, (decayBase + 0.4) * 1000);
  }

  /** Play a full manual chord (supports both chamber string/drone swells and felt piano arpeggiation!). */
  async playChord(
    midiNotes: number[],
    chordLabel = '',
    chordRoman = '',
    holdAsDrone = true,
    chordSymbol = ''
  ): Promise<void> {
    await this.ensureStarted();
    const p = this.params;

    // Subtle upright pedal re-pedaling foley on chord changes when piano is prominent
    if (this.ctx && this.foleyBus && p.pianoMix > 0.25 && p.foley > 0.08) {
      this.foley.triggerPedal(this.ctx, this.foleyBus, false, p.foley * 0.8, this.sampleBank, p.source === 'hybrid');
      window.setTimeout(() => {
        if (this.ctx && this.foleyBus) {
          this.foley.triggerPedal(this.ctx, this.foleyBus, true, p.foley, this.sampleBank, p.source === 'hybrid');
        }
      }, 95);
    }

    // Gentle piano rolled chord
    if (p.pianoMix > 0.04) {
      const spreadMs = p.felt < 0.35 ? 115 : 65;
      midiNotes.forEach((m, idx) => {
        const delay = idx * spreadMs + Math.random() * 26;
        window.setTimeout(() => {
          this.triggerPianoNote(m, idx === 0 ? 0.62 : 0.42 + Math.random() * 0.22);
        }, delay);
      });
    }

    // Swap bowed drone / chamber string layer smoothly with crossfade release
    if (holdAsDrone && p.droneMix > 0.04) {
      if (!this.isFrozen) {
        this.activeDrones.forEach((v) => v.stop(Math.max(1.2, p.release * 0.65)));
        this.activeDrones.clear();
      }
      midiNotes.forEach((m, idx) => {
        const voice = this.triggerDroneVoice(m, idx === 0 ? 0.85 : 0.62, idx === 0);
        if (this.isFrozen) {
          this.frozenVoices.push(voice);
        } else {
          this.activeDrones.set(m, voice);
        }
      });
    }

    this.currentChordNotes = midiNotes;
    this.emitState(chordLabel, chordRoman, chordSymbol);
  }

  /** Manual single key press (computer keyboard or touch strip). */
  async noteOn(midi: number): Promise<void> {
    await this.ensureStarted();
    if (this.params.pianoMix > 0.03) {
      this.triggerPianoNote(midi, 0.72);
    }
    if (this.params.droneMix > 0.06 && !this.activeDrones.has(midi)) {
      const voice = this.triggerDroneVoice(midi, 0.68, midi < 45);
      if (this.isFrozen) this.frozenVoices.push(voice);
      else this.activeDrones.set(midi, voice);
    }
    this.emitState();
  }

  noteOff(midi: number): void {
    // Intimate damper-return foley on key release (especially expressive on Joep Beving)
    if (this.ctx && this.foleyBus && this.params.pianoMix > 0.1 && this.params.foley > 0.03) {
      this.foley.triggerKeyRelease(
        this.ctx,
        this.foleyBus,
        midi,
        this.params.foley,
        this.sampleBank,
        this.params.source === 'hybrid'
      );
    }

    if (this.isFrozen) return;
    const v = this.activeDrones.get(midi);
    if (v) {
      v.stop(Math.max(0.9, this.params.release * 0.5));
      this.activeDrones.delete(midi);
      this.emitState();
    }
  }

  /**
   * Spawns a seamless FFT phase-randomized PaulStretch stereo cloud from the most recent
   * 2.2 seconds of live played audio — works even on a single felt piano note!
   */
  private spawnPaulStretchCloud(): boolean {
    const ctx = this.ctx;
    const ring = this.ringBuffer;
    const cloudBus = this.cloudBus;
    if (!ctx || !ring || !cloudBus) return false;

    const snapSamples = Math.floor(ctx.sampleRate * 2.2);
    const snap = ring.snapshot(snapSamples, 0);
    if (snap.rms < 0.0012) return false;

    const outputSamples = Math.floor(ctx.sampleRate * 5.8);
    const cloud = synthesizePaulStretchCloud(snap.left, snap.right, {
      windowSize: 4096,
      outputSamples,
      shimmerMix: Math.max(0.18, this.params.shimmer),
    });

    const buf = ctx.createBuffer(2, cloud.left.length, ctx.sampleRate);
    buf.getChannelData(0).set(cloud.left);
    buf.getChannelData(1).set(cloud.right);

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    // Slow ethereal breathing low-pass filter so the frozen cloud feels alive
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    const baseCut = 820 + this.params.brightness * 2400;
    lpf.frequency.value = baseCut;
    lpf.Q.value = 0.7;

    const breathOsc = ctx.createOscillator();
    breathOsc.type = 'sine';
    breathOsc.frequency.value = 0.09;
    const breathDepth = ctx.createGain();
    breathDepth.gain.value = baseCut * 0.28;
    breathOsc.connect(breathDepth).connect(lpf.frequency);

    const env = ctx.createGain();
    const now = ctx.currentTime;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.58, now + 1.8);

    src.connect(lpf).connect(env).connect(cloudBus);
    src.start(now);
    breathOsc.start(now);

    let stopped = false;
    this.frozenClouds.push({
      stop: (relSec: number) => {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        const r = Math.max(0.5, relSec);
        env.gain.cancelScheduledValues(t);
        env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + r);
        const end = t + r + 0.12;
        try {
          src.stop(end);
          breathOsc.stop(end);
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          lpf.disconnect();
          breathDepth.disconnect();
          env.disconnect();
        }, (r + 0.25) * 1000);
      },
    });
    return true;
  }

  /** Wiltzie / PaulStretch Freeze — freezes live audio into an endless phase-smeared stereo cloud + holds active drones. */
  toggleFreeze(): { frozen: boolean; hasPaulStretchCloud: boolean } {
    this.isFrozen = !this.isFrozen;
    let hasPaulStretchCloud = false;
    if (this.isFrozen) {
      this.activeDrones.forEach((v) => this.frozenVoices.push(v));
      this.activeDrones.clear();
      hasPaulStretchCloud = this.spawnPaulStretchCloud();
    } else {
      const rel = Math.max(1.8, this.params.release * 0.75);
      this.frozenVoices.forEach((v) => v.stop(rel));
      this.frozenVoices = [];
      this.frozenClouds.forEach((c) => c.stop(rel));
      this.frozenClouds = [];
    }
    this.emitState();
    return { frozen: this.isFrozen, hasPaulStretchCloud };
  }

  private clearMelodyTimers(): void {
    this.melodyTimers.forEach((id) => window.clearTimeout(id));
    this.melodyTimers = [];
  }

  /** Starts/stops the endless evolving neo-classical score. */
  async toggleAutoCompose(enable?: boolean): Promise<boolean> {
    const next = enable ?? !this.isAutoComposing;
    if (next) {
      await this.ensureStarted();
      this.isAutoComposing = true;
      if (this.progression.length === 0) {
        this.rebuildUpcomingQueue(false);
      }
      this.triggerCurrentPlannedStep(true);
    } else {
      this.isAutoComposing = false;
      if (this.autoComposeTimer) window.clearTimeout(this.autoComposeTimer);
      this.clearMelodyTimers();
      this.autoComposeTimer = null;
      this.stepStartedAt = 0;
      if (!this.isFrozen) {
        this.activeDrones.forEach((v) => v.stop(Math.max(1.5, this.params.release * 0.6)));
        this.activeDrones.clear();
      }
    }
    this.emitState();
    return this.isAutoComposing;
  }

  /** Jump straight to any upcoming planned step in the visual progression strip. */
  async jumpToPlannedStep(index: number): Promise<void> {
    if (index < 0 || index >= this.progression.length) return;
    await this.ensureStarted();
    if (index > 0) {
      this.progression = this.progression.slice(index);
      this.totalPlannedSteps += index;
      while (this.progression.length < QUEUE_LENGTH) {
        const last = this.progression[this.progression.length - 1] ?? null;
        this.progression.push(
          planNextProgressionStep(
            last,
            this.totalPlannedSteps + this.progression.length,
            this.activeScaleKey,
            this.planOpts()
          )
        );
      }
    }
    if (this.isAutoComposing) {
      if (this.autoComposeTimer) window.clearTimeout(this.autoComposeTimer);
      this.triggerCurrentPlannedStep(true);
    } else {
      // Audition the selected planned chord immediately even when paused
      const step = this.progression[0];
      if (!step) return;
      this.activeScaleKey = step.scaleKey;
      if (step.isSilence) {
        this.activeDrones.forEach((v) => v.stop(this.params.release * 0.8));
        this.activeDrones.clear();
        this.emitState(step.label, step.roman, step.symbol);
      } else {
        const voiced = voiceLeadChord(this.currentChordNotes, step.midi);
        await this.playChord(voiced, step.label, step.roman, true, step.symbol);
      }
    }
  }

  private triggerCurrentPlannedStep(playHeadNow = false): void {
    if (!this.isAutoComposing) return;

    if (!playHeadNow) {
      // Advance queue forward by 1 and plan a fresh step at the tail
      this.progression.shift();
      this.totalPlannedSteps++;
    }
    while (this.progression.length < QUEUE_LENGTH) {
      const last = this.progression[this.progression.length - 1] ?? null;
      this.progression.push(
        planNextProgressionStep(
          last,
          this.totalPlannedSteps + this.progression.length,
          this.activeScaleKey,
          this.planOpts()
        )
      );
    }

    const step = this.progression[0];
    if (!step) return;

    const p = this.params;
    this.activeScaleKey = step.scaleKey;
    const scale = SCALES[step.scaleKey];
    const voiced = voiceLeadChord(this.currentChordNotes, step.midi);

    const chordMs = Math.max(3000, p.pace * 1000 * (0.9 + Math.random() * 0.2));
    this.stepStartedAt = performance.now();
    this.stepDurationMs = chordMs;

    if (step.isSilence) {
      this.activeDrones.forEach((v) => v.stop(p.release * 0.8));
      this.activeDrones.clear();
      if (this.ctx && this.foleyBus && p.pianoMix > 0.25 && p.foley > 0.08) {
        this.foley.triggerPedal(this.ctx, this.foleyBus, false, p.foley * 0.7, this.sampleBank, p.source === 'hybrid');
      }
      this.emitState(step.label, step.roman, step.symbol);
    } else {
      void this.playChord(voiced, step.label, step.roman, true, step.symbol);
    }

    // Sparse delicate piano melody floating over sustained chords
    this.clearMelodyTimers();
    if (!step.isSilence && p.pianoMix > 0.14) {
      const subNotes = p.droneMix > 0.7 ? 1 : 2 + Math.floor(Math.random() * 2);
      for (let k = 0; k < subNotes; k++) {
        const t = chordMs * (0.28 + k * 0.24) + Math.random() * 350;
        if (t < chordMs - 700) {
          const id = window.setTimeout(() => {
            if (!this.isAutoComposing) return;
            const n = pickMelodicNote(voiced, scale);
            this.triggerPianoNote(n, 0.34 + Math.random() * 0.26);
          }, t);
          this.melodyTimers.push(id);
        }
      }
    }

    if (this.autoComposeTimer) window.clearTimeout(this.autoComposeTimer);
    this.autoComposeTimer = window.setTimeout(() => {
      this.triggerCurrentPlannedStep(false);
    }, chordMs);
  }

  /** Starts recording master output directly to a stereo WAV buffer. */
  async startRecording(): Promise<void> {
    await this.ensureStarted();
    if (!this.ctx || !this.masterGain || this.isRecording) return;
    this.recL = [];
    this.recR = [];
    const node = this.ctx.createScriptProcessor(4096, 2, 2);
    node.onaudioprocess = (e) => {
      if (!this.isRecording) return;
      this.recL.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      this.recR.push(new Float32Array(e.inputBuffer.getChannelData(1)));
    };
    this.masterGain.connect(node);
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    node.connect(mute).connect(this.ctx.destination);
    this.recNode = node;
    this.isRecording = true;
    this.emitState();
  }

  stopRecording(): Blob | null {
    if (!this.isRecording || !this.ctx) return null;
    this.isRecording = false;
    try {
      this.masterGain?.disconnect(this.recNode!);
      this.recNode?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    this.recNode = null;
    const wav = encodeWavPCM16(this.recL, this.recR, this.ctx.sampleRate);
    this.recL = [];
    this.recR = [];
    this.emitState();
    return new Blob([wav], { type: 'audio/wav' });
  }

  releaseAll(): void {
    this.isFrozen = false;
    this.frozenVoices.forEach((v) => v.stop(1.2));
    this.frozenVoices = [];
    this.frozenClouds.forEach((c) => c.stop(1.2));
    this.frozenClouds = [];
    this.activeDrones.forEach((v) => v.stop(1.2));
    this.activeDrones.clear();
    this.lastChordLabel = '';
    this.lastChordRoman = '';
    this.lastChordSymbol = '';
    this.emitState();
  }

  private emitState(chordLabel?: string, chordRoman?: string, chordSymbol?: string): void {
    if (chordLabel !== undefined) this.lastChordLabel = chordLabel;
    if (chordRoman !== undefined) this.lastChordRoman = chordRoman;
    if (chordSymbol !== undefined) this.lastChordSymbol = chordSymbol;
    this.onStateChange?.({
      chordLabel: this.lastChordLabel,
      chordRoman: this.lastChordRoman,
      chordSymbol: this.lastChordSymbol,
      activeScaleKey: this.activeScaleKey,
      activeNotes: Array.from(this.activeDrones.keys()).concat(this.frozenVoices.map((v) => v.midi)),
      autoComposing: this.isAutoComposing,
      frozen: this.isFrozen,
      recording: this.isRecording,
      sampleState: this.sampleBank.getState(),
      progression: [...this.progression],
      stepStartedAt: this.stepStartedAt,
      stepDurationMs: this.stepDurationMs,
    });
  }

  dispose(): void {
    if (this.autoComposeTimer) window.clearTimeout(this.autoComposeTimer);
    this.clearMelodyTimers();
    if (this.shimmerTimer) window.clearInterval(this.shimmerTimer);
    try {
      this.captureNode?.disconnect();
    } catch {
      // ignore
    }
    this.releaseAll();
    this.ringBuffer?.clear();
    void this.ctx?.close();
    this.ctx = null;
  }
}
