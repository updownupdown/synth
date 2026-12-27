import { chooseNextChordIndex, midiToFreq, pickMelodicNote, SCALES, voiceLeadChord } from './harmony';
import { generateImpulseResponse } from './reverb';
import type { ReverbSpace, SynthParams } from './types';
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

/**
 * Core Web Audio Nocturnal Drone & Chamber Synthesizer.
 * Signal Flow:
 *   [Drone/Formant Voices + Felt Modal Piano + Sub Bed + Shimmer]
 *     → Warm Tape Saturation (WaveShaper)
 *     → Tape Wow & Flutter (Dual-LFO modulated delay)
 *     → Passive Shelf EQ (Low warmth + silky air)
 *     → Parallel: Dry + Stereo Dark Tape Echo + Procedural Vault Convolution Reverb
 *     → Soft Limiter → Master Gain → Analyser → Speakers (& optional WAV Recorder)
 */
export class SynthEngine {
  private ctx: AudioContext | null = null;
  private params: SynthParams;
  private activeDrones = new Map<number, ActiveDroneVoice>();
  private frozenVoices: ActiveDroneVoice[] = [];
  private isFrozen = false;
  private autoComposeTimer: number | null = null;
  private melodyTimer: number | null = null;
  private isAutoComposing = false;
  private currentChordIdx = 0;
  private currentChordNotes: number[] | null = null;
  private scoreStep = 0;
  private currentSpace: ReverbSpace = 'cathedral';
  private irCache = new Map<ReverbSpace, AudioBuffer>();

  // Graph nodes
  private voiceBus: GainNode | null = null;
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
  private airGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private hammerBuf: AudioBuffer | null = null;

  // Optional WAV recording
  private recNode: ScriptProcessorNode | null = null;
  private recL: Float32Array[] = [];
  private recR: Float32Array[] = [];
  private isRecording = false;

  onStateChange?: (info: {
    chordLabel: string;
    chordRoman: string;
    activeNotes: number[];
    autoComposing: boolean;
    frozen: boolean;
    recording: boolean;
  }) => void;

  constructor(initialParams: SynthParams) {
    this.params = { ...initialParams };
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  getParams(): SynthParams {
    return this.params;
  }

  getIsReady(): boolean {
    return this.ctx !== null;
  }

  async ensureStarted(): Promise<void> {
    if (!this.ctx) {
      this.buildGraph();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  private buildGraph(): void {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ latencyHint: 'playback' });
    this.ctx = ctx;

    // Input summing bus for all voices
    const voiceBus = ctx.createGain();
    voiceBus.gain.value = 0.85;
    this.voiceBus = voiceBus;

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

    // Wire everything
    voiceBus.connect(tapeShaper).connect(wowDelay).connect(eqLow).connect(eqHigh);
    eqHigh.connect(dryGain).connect(comp);
    eqHigh.connect(echoSend);
    echoMerger.connect(comp);
    echoMerger.connect(convolver);
    eqHigh.connect(convolver);
    convolver.connect(wetGain).connect(comp);
    airGain.connect(comp);

    comp.connect(masterGain).connect(analyser).connect(ctx.destination);

    // Cache tiny felt hammer noise buffer
    this.hammerBuf = createHammerNoiseBuffer(ctx);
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
    this.params = { ...next };
    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    const smooth = 0.08;

    this.dryGain?.gain.setTargetAtTime(1 - next.reverbMix * 0.48, now, smooth);
    this.wetGain?.gain.setTargetAtTime(next.reverbMix * 1.15, now, smooth);
    this.echoSend?.gain.setTargetAtTime(next.echoMix * 0.65, now, smooth);
    this.echoFbL?.gain.setTargetAtTime(0.36 + next.echoMix * 0.32, now, smooth);
    this.echoFbR?.gain.setTargetAtTime(0.38 + next.echoMix * 0.32, now, smooth);
    this.echoFilterL?.frequency.setTargetAtTime(950 + next.brightness * 1800, now, smooth);
    this.echoFilterR?.frequency.setTargetAtTime(840 + next.brightness * 1650, now, smooth);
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

  /** Triggers an authentic multi-layer bowed drone + formant body + optional shimmer octave halo. */
  private triggerDroneVoice(midi: number, velocity = 0.72, isSub = false): ActiveDroneVoice {
    const ctx = this.ctx!;
    const bus = this.voiceBus!;
    const p = this.params;
    const now = ctx.currentTime;
    const freq = midiToFreq(midi);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    const targetGain = (isSub ? p.subMix * 0.22 : p.droneMix * 0.13) * velocity;
    const atk = Math.max(0.08, p.attack * (isSub ? 1.15 : 0.85 + Math.random() * 0.35));
    env.gain.exponentialRampToValueAtTime(Math.max(0.0005, targetGain), now + atk);

    // Stereo gentle placement
    const pan = ctx.createStereoPanner();
    pan.pan.value = isSub ? 0 : (Math.random() * 1.3 - 0.65);

    // Low-pass warmth filter (darkened when brightness is low)
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    const baseCut = isSub
      ? 240 + p.brightness * 220
      : 360 + p.brightness * 2400;
    lpf.frequency.setValueAtTime(baseCut * 0.72, now);
    lpf.frequency.exponentialRampToValueAtTime(baseCut * 1.18, now + atk * 1.2);
    lpf.Q.value = isSub ? 0.6 : 0.9;

    // 3-band wooden string-body formant filter (interpolates cello → viola → violin!)
    const f1 = ctx.createBiquadFilter();
    const f2 = ctx.createBiquadFilter();
    f1.type = 'peaking';
    f2.type = 'peaking';
    const fm = p.formant;
    f1.frequency.value = 195 + fm * 240; // ~200Hz cello → ~435Hz violin body
    f1.Q.value = 1.6;
    f1.gain.value = isSub ? 1 : 4.2;
    f2.frequency.value = 510 + fm * 690;
    f2.Q.value = 1.8;
    f2.gain.value = isSub ? 0 : 2.8;

    // Slow stochastic bow-motion drift LFO
    const driftOsc = ctx.createOscillator();
    driftOsc.type = 'sine';
    driftOsc.frequency.value = 0.08 + Math.random() * 0.14;
    const driftGain = ctx.createGain();
    driftGain.gain.value = freq * 0.0012 * (0.4 + p.motion);
    driftOsc.connect(driftGain);
    driftOsc.start(now);

    const oscs: OscillatorNode[] = [];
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
      oscs.push(o);
    };

    if (isSub) {
      addOsc('sine', 1, 0, 0.72);
      addOsc('triangle', 1, 1.5, 0.32);
    } else {
      // Analog Juno/Prophet-style detuned pair + gentle fifth/octave shimmer overtone
      const d = p.detune;
      addOsc('sawtooth', 1, -d, 0.34);
      addOsc('sawtooth', 1, d * 0.92, 0.34);
      addOsc('triangle', 1, 0, 0.42);
      if (p.shimmer > 0.04) {
        addOsc('sine', 2, d * 0.4, p.shimmer * 0.36);
        addOsc('triangle', 3, -d * 0.3, p.shimmer * 0.11);
      }
    }

    lpf.connect(f1).connect(f2).connect(env).connect(pan).connect(bus);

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
        const end = t + r + 0.1;
        oscs.forEach((o) => {
          try {
            o.stop(end);
          } catch {
            // ignore already stopped
          }
        });
        try {
          driftOsc.stop(end);
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          env.disconnect();
          pan.disconnect();
          lpf.disconnect();
          f1.disconnect();
          f2.disconnect();
        }, (r + 0.25) * 1000);
      },
    };
  }

  /**
   * Triggers a pure-synthesis modal felt upright piano note:
   * - Slightly inharmonic string partials: f * n * sqrt(1 + B*n²)
   * - Soft 3-string unison micro-detuning (±1.2 cents)
   * - Muffled felt hammer noise transient
   * - Velocity-sensitive low-pass damping for Joep Beving / O'Halloran warmth
   */
  triggerPianoNote(midi: number, velocity = 0.65): void {
    if (!this.ctx || !this.voiceBus) return;
    const p = this.params;
    if (p.pianoMix <= 0.01) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freq = midiToFreq(midi);
    const vel = Math.max(0.15, Math.min(1, velocity));

    const voiceOut = ctx.createGain();
    voiceOut.gain.value = p.pianoMix * 0.34 * vel;

    // Gentle stereo panning matching keyboard register (low left, high right)
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.65, Math.min(0.65, (midi - 60) / 30));

    // Felt damping low-pass filter
    const feltFilter = ctx.createBiquadFilter();
    feltFilter.type = 'lowpass';
    const openCutoff = 420 + p.felt * 2400 + vel * 900;
    feltFilter.frequency.setValueAtTime(Math.min(5200, openCutoff * 1.45), now);
    feltFilter.frequency.exponentialRampToValueAtTime(Math.max(240, openCutoff * 0.45), now + 1.8);
    feltFilter.Q.value = 0.7;

    // Inharmonicity factor B (slightly higher in bass registers like an upright piano)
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

  /** Play a full manual chord (supports both drone swells and felt piano arpeggiation!). */
  async playChord(midiNotes: number[], chordLabel = '', chordRoman = '', holdAsDrone = true): Promise<void> {
    await this.ensureStarted();
    const p = this.params;

    // Gentle piano rolled chord
    if (p.pianoMix > 0.04) {
      const spreadMs = p.felt < 0.35 ? 110 : 65;
      midiNotes.forEach((m, idx) => {
        const delay = idx * spreadMs + Math.random() * 26;
        window.setTimeout(() => {
          this.triggerPianoNote(m, idx === 0 ? 0.62 : 0.42 + Math.random() * 0.22);
        }, delay);
      });
    }

    // Swap bowed drone layer smoothly with crossfade release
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
    this.emitState(chordLabel, chordRoman);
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
    if (this.isFrozen) return;
    const v = this.activeDrones.get(midi);
    if (v) {
      v.stop(Math.max(0.9, this.params.release * 0.5));
      this.activeDrones.delete(midi);
      this.emitState();
    }
  }

  /** Wiltzie Freeze / Cloud Hold — locks all active notes into an infinite sustaining drone. */
  toggleFreeze(): boolean {
    this.isFrozen = !this.isFrozen;
    if (this.isFrozen) {
      this.activeDrones.forEach((v) => this.frozenVoices.push(v));
      this.activeDrones.clear();
    } else {
      const rel = Math.max(1.8, this.params.release * 0.75);
      this.frozenVoices.forEach((v) => v.stop(rel));
      this.frozenVoices = [];
    }
    this.emitState();
    return this.isFrozen;
  }

  /** Starts/stops the endless neo-classical generative composer. */
  async toggleAutoCompose(enable?: boolean): Promise<boolean> {
    const next = enable ?? !this.isAutoComposing;
    if (next) {
      await this.ensureStarted();
      this.isAutoComposing = true;
      this.scheduleNextAutoChord(true);
    } else {
      this.isAutoComposing = false;
      if (this.autoComposeTimer) window.clearTimeout(this.autoComposeTimer);
      if (this.melodyTimer) window.clearTimeout(this.melodyTimer);
      this.autoComposeTimer = null;
      this.melodyTimer = null;
      if (!this.isFrozen) {
        this.activeDrones.forEach((v) => v.stop(Math.max(1.5, this.params.release * 0.6)));
        this.activeDrones.clear();
      }
    }
    this.emitState();
    return this.isAutoComposing;
  }

  private scheduleNextAutoChord(immediate = false): void {
    if (!this.isAutoComposing) return;
    const run = () => {
      if (!this.isAutoComposing) return;
      const p = this.params;
      const scale = SCALES[p.scaleKey];
      const nextIdx = immediate
        ? 0
        : chooseNextChordIndex(this.currentChordIdx, this.scoreStep, p.droneMix);
      this.currentChordIdx = nextIdx;
      this.scoreStep++;

      const chord = scale.chords[nextIdx % scale.chords.length];
      const voiced = voiceLeadChord(this.currentChordNotes, chord.midi);

      // Respect silence/breathing room gently
      if (!immediate && Math.random() < p.silence * 0.28) {
        this.activeDrones.forEach((v) => v.stop(p.release * 0.8));
        this.activeDrones.clear();
        this.emitState('Silence', '—');
      } else {
        void this.playChord(voiced, chord.label, chord.roman, true);
      }

      // Sparse delicate piano melody floating over sustained chords
      if (this.melodyTimer) window.clearTimeout(this.melodyTimer);
      const chordMs = Math.max(3200, p.pace * 1000 * (0.85 + Math.random() * 0.35));
      if (p.pianoMix > 0.14) {
        const subNotes = p.droneMix > 0.7 ? 1 : 2 + Math.floor(Math.random() * 2);
        for (let k = 0; k < subNotes; k++) {
          const t = chordMs * (0.28 + k * 0.24) + Math.random() * 350;
          if (t < chordMs - 700) {
            window.setTimeout(() => {
              if (!this.isAutoComposing) return;
              const n = pickMelodicNote(voiced, scale);
              this.triggerPianoNote(n, 0.34 + Math.random() * 0.26);
            }, t);
          }
        }
      }

      this.autoComposeTimer = window.setTimeout(run, chordMs);
    };

    if (immediate) run();
    else this.autoComposeTimer = window.setTimeout(run, 100);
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
    // Keep ScriptProcessor ticking quietly in Chrome/Safari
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
    this.activeDrones.forEach((v) => v.stop(1.2));
    this.activeDrones.clear();
    this.emitState();
  }

  private emitState(chordLabel?: string, chordRoman?: string): void {
    this.onStateChange?.({
      chordLabel: chordLabel ?? '',
      chordRoman: chordRoman ?? '',
      activeNotes: Array.from(this.activeDrones.keys()).concat(this.frozenVoices.map((v) => v.midi)),
      autoComposing: this.isAutoComposing,
      frozen: this.isFrozen,
      recording: this.isRecording,
    });
  }

  dispose(): void {
    if (this.autoComposeTimer) window.clearTimeout(this.autoComposeTimer);
    if (this.melodyTimer) window.clearTimeout(this.melodyTimer);
    this.releaseAll();
    void this.ctx?.close();
    this.ctx = null;
  }
}
