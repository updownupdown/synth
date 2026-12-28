import {
  composeStepPerformance,
  createPhraseMotif,
  type MotifMemory,
  selectPhrasingGrammar,
} from './composer';
import { MechanicalFoley } from './foley';
import {
  buildProgressionQueue,
  midiToFreq,
  planNextProgressionStep,
  SCALES,
  voiceLeadChord,
} from './harmony';
import { triggerSteelpanNote } from './mallet';
import { generateImpulseResponse } from './reverb';
import {
  BOWED_VIBE_ZONES,
  CELLO_ZONES,
  CHIME_ZONES,
  CLARINET_ZONES,
  computeStringLayerWeights,
  EGUITAR_ZONES,
  GLASS_ZONES,
  GLOCK_ZONES,
  HARMONIUM_ZONES,
  HARP_ZONES,
  HORN_ZONES,
  MARIMBA_ZONES,
  ORGAN_ZONES,
  PIANO_ZONES,
  REED_ZONES,
  SampleBank,
  type SampleBankState,
  STEELPAN_ZONES,
  VIBE_ZONES,
  VIOLA_ZONES,
  VIOLIN_ZONES,
  XYLO_ZONES,
} from './samples';
import { synthesizePaulStretchCloud } from './shimmer';
import { arrangeStudyBar, flattenStudyBars, getSongStudyById, type SongStudyDef } from './studies';
import type {
  PlannedChordStep,
  ReverbSpace,
  ScaleKey,
  SessionArcChapter,
  SessionScope,
  SynthParams,
  VoiceKey,
} from './types';
import { encodeWavPCM16 } from './wav';
import {
  blendSynthParams,
  buildSessionMetaArc,
  getWorldById,
  WORLDS,
} from './worlds';
import {
  buildWorkletProcessorCode,
  makeFixedTapeCurve,
  makeSoftCeilingCurve,
  WORKLET_PROCESSOR_NAME,
} from './worklet';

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
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }
    const xf = Math.min(2048, len >> 3);
    for (let i = 0; i < xf; i++) {
      const t = i / xf;
      const idx = len - xf + i;
      out[idx] = out[idx] * (1 - t) + out[i] * t;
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
  updateMix?: (p: SynthParams) => void;
}

interface ActiveCloudVoice {
  stop: (releaseSec: number) => void;
}

export interface EngineStateInfo {
  chordLabel: string;
  chordRoman: string;
  chordSymbol: string;
  chordFeeling: string;
  activeScaleKey: ScaleKey;
  activeNotes: number[];
  autoComposing: boolean;
  frozen: boolean;
  recording: boolean;
  sampleState: SampleBankState;
  progression: PlannedChordStep[];
  phraseStepIndex: number;
  stepStartedAt: number;
  stepDurationMs: number;
  // Session -> World -> Recipe Meta-Arc state
  activeWorldId: string;
  activeRecipeIdx: number;
  targetRecipeIdx: number;
  recipeProgress: number;
  chapterElapsedSec: number;
  sessionScope: SessionScope;
  instrumentDrift: boolean;
  driftSpeed: number;
  sessionArc: SessionArcChapter[];
  /** Non-null when playing a faithful multi-section Song Study instead of Session auto-generation. */
  activeStudyId: string | null;
  /** Active section name in a multi-section Song Study (e.g. "0:30 Distorted Metal Bell"). */
  activeSectionName: string;
  activeSectionIdx: number;
  sectionCount: number;
  /** Parameter keys currently locked by manual user edits so Auto Drift never fights the user. */
  manualOverrides: string[];
}

const QUEUE_LENGTH = 8;
const MAX_DRONE_VOICES = 14;
const BASE_RECIPE_SEC = 180; // 3 minutes per recipe at 1x real-time album pacing

export class SynthEngine {
  private ctx: AudioContext | null = null;
  private params: SynthParams;
  private activeDrones = new Map<number, ActiveDroneVoice>();
  private frozenVoices: ActiveDroneVoice[] = [];
  private frozenClouds: ActiveCloudVoice[] = [];
  private isFrozen = false;
  private autoComposeTimer: number | null = null;
  private driftTimer: number | null = null;
  private melodyTimers: number[] = [];
  private isAutoComposing = false;
  private currentChordNotes: number[] | null = null;
  private activeScaleKey: ScaleKey;
  private progression: PlannedChordStep[] = [];
  private phraseStepIndex = 0;
  private phraseMotif: MotifMemory = createPhraseMotif();
  private totalPlannedSteps = 0;
  private stepStartedAt = 0;
  private stepDurationMs = 8000;
  private lastChordLabel = '';
  private lastChordRoman = '';
  private lastChordSymbol = '';
  private lastChordFeeling = '';
  private currentSpace: ReverbSpace = 'cathedral';
  private activeConvolverSlot: 'A' | 'B' = 'A';
  private irCache = new Map<ReverbSpace, AudioBuffer>();

  // Session -> World -> Recipe continuous evolution state (+ Song Study mode + user override lock)
  private sessionScope: SessionScope = 'nearby';
  private instrumentDrift = true;
  private driftSpeed = 1;
  private sessionArc: SessionArcChapter[] = [];
  private activeWorldId: string = WORLDS[0].id;
  private activeRecipeIdx = 0;
  private targetRecipeIdx = 1;
  private driftOriginParams: SynthParams;
  private recipeElapsedSec = 0;
  private chapterElapsedSec = 0;
  private activeStudyId: string | null = null;
  private studyBarIndex = 0;
  private studyTotalBars = 0;
  private activeSectionName = '';
  private activeSectionIdx = 0;
  private sectionCount = 0;
  private manualOverrides = new Set<keyof SynthParams>();
  /** Smooth cosine parameter glide across Song Study section boundaries (zero jarring jumps!). */
  private sectionRamp: {
    from: SynthParams;
    to: SynthParams;
    startedAt: number;
    durationMs: number;
  } | null = null;

  // Hybrid CC0/CC-BY sample bank + mechanical foley + AudioWorklet shimmer/capture
  private sampleBank: SampleBank;
  private foley = new MechanicalFoley();
  private workletNode: AudioWorkletNode | null = null;
  private workletInitPromise: Promise<void> | null = null;
  private snapshotReqId = 1;
  private pendingSnapshots = new Map<
    number,
    (data: { left: Float32Array; right: Float32Array; rms: number }) => void
  >();

  // Graph nodes (including real-time per-instrument mix buses so sliders respond instantaneously!)
  private voiceBus: GainNode | null = null;
  private stringsBus: GainNode | null = null;
  private choirBus: GainNode | null = null;
  private clarinetBus: GainNode | null = null;
  private subBus: GainNode | null = null;
  private percBus: GainNode | null = null;
  private glassVibeBus: GainNode | null = null;
  private guitarChorusIn: GainNode | null = null;
  private foleyBus: GainNode | null = null;
  private tapePreGain: GainNode | null = null;
  private tapePostGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private convolverA: ConvolverNode | null = null;
  private convolverB: ConvolverNode | null = null;
  private convFadeA: GainNode | null = null;
  private convFadeB: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private echoSend: GainNode | null = null;
  private echoDelayL: DelayNode | null = null;
  private echoDelayR: DelayNode | null = null;
  private echoFbL: GainNode | null = null;
  private echoFbR: GainNode | null = null;
  private echoFilterL: BiquadFilterNode | null = null;
  private echoFilterR: BiquadFilterNode | null = null;
  private wowDepth: GainNode | null = null;
  private flutterDepth: GainNode | null = null;
  private eqLow: BiquadFilterNode | null = null;
  private eqHigh: BiquadFilterNode | null = null;
  private shimmerLpf: BiquadFilterNode | null = null;
  private shimmerOut: GainNode | null = null;
  private cloudBus: GainNode | null = null;
  private airGain: GainNode | null = null;
  private pauseGain: GainNode | null = null;
  private outputAwake = false;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private hammerBuf: AudioBuffer | null = null;

  // Optional on-demand WAV recording
  private recNode: ScriptProcessorNode | null = null;
  private recMute: GainNode | null = null;
  private recL: Float32Array[] = [];
  private recR: Float32Array[] = [];
  private isRecording = false;

  onStateChange?: (info: EngineStateInfo) => void;
  /** Fired smoothly when Auto-Drift morphs parameters so React UI faders & radar follow organically. */
  onParamsDrift?: (params: SynthParams) => void;

  constructor(initialParams: SynthParams, baseUrl = './', initialWorldId = WORLDS[0].id) {
    this.params = { ...initialParams, allowedChords: [...initialParams.allowedChords] };
    this.driftOriginParams = { ...this.params };
    this.activeScaleKey = initialParams.scaleKey;
    this.activeWorldId = initialWorldId;
    this.sessionArc = buildSessionMetaArc(initialWorldId, this.sessionScope, 5);
    this.sampleBank = new SampleBank(baseUrl);
    this.sampleBank.onProgress = () => {
      this.emitState();
    };
    this.rebuildUpcomingQueue(false);
  }

  private voicePulse: Record<VoiceKey, { level: number; at: number }> = {
    droneMix: { level: 0, at: 0 },
    pianoMix: { level: 0, at: 0 },
    malletMix: { level: 0, at: 0 },
    xyloMix: { level: 0, at: 0 },
    bellMix: { level: 0, at: 0 },
    choirMix: { level: 0, at: 0 },
    clarinetMix: { level: 0, at: 0 },
    pluckMix: { level: 0, at: 0 },
    subMix: { level: 0, at: 0 },
    percMix: { level: 0, at: 0 },
  };

  private pulseVoice(key: VoiceKey, amount: number): void {
    const now = performance.now();
    const cur = this.voicePulse[key];
    const elapsed = (now - cur.at) / 1000;
    const decayed = cur.level * Math.exp(-elapsed * 1.4);
    this.voicePulse[key] = { level: Math.min(1, Math.max(decayed, amount)), at: now };
  }

  /** Real-time per-instrument activity levels (0..1) combining sustained presence + live note pulses. */
  getVoiceLevels(): Record<VoiceKey, number> {
    const now = performance.now();
    const active = this.outputAwake && (this.isAutoComposing || this.activeDrones.size > 0 || this.isFrozen);
    const p = this.params;
    const keys: VoiceKey[] = [
      'droneMix',
      'pianoMix',
      'malletMix',
      'xyloMix',
      'bellMix',
      'choirMix',
      'clarinetMix',
      'pluckMix',
      'subMix',
      'percMix',
    ];
    const out = {} as Record<VoiceKey, number>;
    for (const k of keys) {
      const entry = this.voicePulse[k];
      const elapsed = Math.max(0, (now - entry.at) / 1000);
      const isSustain = k === 'droneMix' || k === 'subMix' || k === 'clarinetMix' || k === 'choirMix';
      const decayRate = isSustain ? 0.55 : 1.7;
      const pulsed = entry.level * Math.exp(-elapsed * decayRate);
      const sustainBase = active && isSustain ? p[k] * 0.62 : 0;
      out[k] = Math.min(1, Math.max(sustainBase, pulsed));
    }
    return out;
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

  getSessionArc(): SessionArcChapter[] {
    return this.sessionArc;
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
      toneMood: this.params.toneMood,
      modulateEvery: 6,
    };
  }

  private buildStudyQueue(study: SongStudyDef, startBar: number): PlannedChordStep[] {
    const out: PlannedChordStep[] = [];
    const len = study.chords.length;
    for (let i = 0; i < QUEUE_LENGTH; i++) {
      const idx = (startBar + i) % len;
      const c = study.chords[idx];
      out.push({
        uid: `${study.id}-${this.studyTotalBars + i}`,
        scaleKey: c.scaleKey,
        scaleLabel: c.scaleLabel,
        chordIndex: idx,
        roman: c.roman,
        symbol: c.symbol,
        label: c.symbol,
        feeling: c.symbol,
        elevation: c.elevation,
        midi: [...c.midi],
        pull: 'home',
        dir: 'steady',
        theoryRole: c.roman,
        isModulation: false,
        isSilence: false,
      });
    }
    return out;
  }

  /** Rebuilds the rolling 8-step lookahead queue (keeping step 0 = NOW anchored when `keepCurrent` is true). */
  rebuildUpcomingQueue(keepCurrent = true): void {
    if (this.activeStudyId) {
      const study = getSongStudyById(this.activeStudyId);
      if (study) {
        this.progression = this.buildStudyQueue(study, this.studyBarIndex);
        this.phraseStepIndex = 0;
        this.emitState();
        return;
      }
    }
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
      this.phraseStepIndex = 0;
      this.phraseMotif = createPhraseMotif();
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
    this.activeStudyId = null;
    this.phraseStepIndex = 0;
    this.phraseMotif = createPhraseMotif();
    this.rebuildUpcomingQueue(false);
  }

  // ============== SESSION -> WORLD -> RECIPE & SONG STUDY CONTROLS ==============

  /** Enters a faithful multi-section Song Study (evolves through Intro -> Build -> Climax -> Resolve!). */
  selectSongStudy(studyId: string | null): SynthParams | null {
    if (!studyId) {
      this.activeStudyId = null;
      this.activeSectionName = '';
      this.activeSectionIdx = 0;
      this.sectionCount = 0;
      this.manualOverrides.clear();
      this.rebuildUpcomingQueue(false);
      this.emitState();
      return this.params;
    }
    const study = getSongStudyById(studyId);
    if (!study) return null;

    this.activeStudyId = study.id;
    this.studyBarIndex = 0;
    this.studyTotalBars = 0;
    this.manualOverrides.clear();
    this.activeScaleKey = study.params.scaleKey;
    const firstSec = study.sections[0];
    this.activeSectionName = firstSec?.name ?? '';
    this.activeSectionIdx = 0;
    this.sectionCount = study.sections.length;

    const nextParams: SynthParams = {
      ...study.params,
      ...(firstSec?.paramsPatch ?? {}),
      source: this.params.source,
      master: this.params.master,
      allowedChords: [],
    };
    this.driftOriginParams = { ...nextParams };
    this.applyAudioParamsInternal(nextParams);
    this.progression = this.buildStudyQueue(study, 0);
    this.phraseStepIndex = 0;

    if (this.isAutoComposing) {
      if (this.autoComposeTimer) window.clearTimeout(this.autoComposeTimer);
      this.clearMelodyTimers();
      this.activeDrones.forEach((v) => v.stop(0.45));
      this.activeDrones.clear();
      this.triggerCurrentPlannedStep(true);
    } else {
      this.emitState();
    }
    return nextParams;
  }

  /** Jumps cleanly to any section of the active multi-section Song Study (crisp 0.5s audio transition!). */
  jumpToStudySection(sectionIdx: number): void {
    if (!this.activeStudyId) return;
    const study = getSongStudyById(this.activeStudyId);
    if (!study || sectionIdx < 0 || sectionIdx >= study.sections.length) return;
    const flat = flattenStudyBars(study);
    const hit = flat.find((b) => b.sectionIndex === sectionIdx);
    if (!hit) return;

    this.studyBarIndex = hit.barIndex;
    this.studyTotalBars += 1;
    this.activeSectionIdx = hit.sectionIndex;
    this.activeSectionName = hit.sectionName;
    this.sectionCount = study.sections.length;
    this.progression = this.buildStudyQueue(study, this.studyBarIndex);

    const merged: SynthParams = {
      ...study.params,
      ...hit.paramsPatch,
      source: this.params.source,
      master: this.params.master,
      allowedChords: [],
    };
    for (const key of this.manualOverrides) {
      (merged as unknown as Record<string, unknown>)[key] = this.params[key];
    }
    this.sectionRamp = null;
    this.applyAudioParamsInternal(merged);
    this.onParamsDrift?.(merged);

    if (this.isAutoComposing) {
      if (this.autoComposeTimer) window.clearTimeout(this.autoComposeTimer);
      this.clearMelodyTimers();
      this.activeDrones.forEach((v) => v.stop(0.45));
      this.activeDrones.clear();
      this.triggerCurrentPlannedStep(true);
    } else {
      this.emitState();
    }
  }

  selectWorld(worldId: string, recipeIdx = 0): SynthParams {
    const world = getWorldById(worldId);
    this.activeStudyId = null;
    this.activeSectionName = '';
    this.activeSectionIdx = 0;
    this.sectionCount = 0;
    this.manualOverrides.clear();
    this.activeWorldId = world.id;
    this.activeRecipeIdx = recipeIdx % world.recipes.length;
    this.targetRecipeIdx = (this.activeRecipeIdx + 1) % world.recipes.length;
    this.recipeElapsedSec = 0;
    this.chapterElapsedSec = 0;
    this.sessionArc = buildSessionMetaArc(world.id, this.sessionScope, 5);

    const recipe = world.recipes[this.activeRecipeIdx];
    const nextParams: SynthParams = {
      ...recipe.params,
      source: this.params.source,
      master: this.params.master,
      evolveKeys: this.params.evolveKeys,
      allowedChords: [...this.params.allowedChords],
      toneMood: this.params.toneMood,
      scaleKey: this.params.evolveKeys ? recipe.params.scaleKey : this.params.scaleKey,
    };
    this.driftOriginParams = { ...nextParams };
    this.setParams(nextParams, false);
    this.emitState();
    return nextParams;
  }

  selectRecipe(recipeIdx: number): SynthParams {
    const world = getWorldById(this.activeWorldId);
    this.activeStudyId = null;
    this.manualOverrides.clear();
    const idx = ((recipeIdx % world.recipes.length) + world.recipes.length) % world.recipes.length;
    this.activeRecipeIdx = idx;
    this.targetRecipeIdx = (idx + 1) % world.recipes.length;
    this.recipeElapsedSec = 0;

    const recipe = world.recipes[idx];
    const nextParams: SynthParams = {
      ...recipe.params,
      source: this.params.source,
      master: this.params.master,
      evolveKeys: this.params.evolveKeys,
      allowedChords: [...this.params.allowedChords],
      toneMood: this.params.toneMood,
      scaleKey: this.params.scaleKey,
    };
    this.driftOriginParams = { ...nextParams };
    this.setParams(nextParams, false);
    this.emitState();
    return nextParams;
  }

  jumpToSessionChapter(index: number): SynthParams | null {
    if (index < 0 || index >= this.sessionArc.length) return null;
    this.activeStudyId = null;
    this.manualOverrides.clear();
    if (index > 0) {
      this.sessionArc = this.sessionArc.slice(index);
      while (this.sessionArc.length < 5) {
        const last = this.sessionArc[this.sessionArc.length - 1];
        const ext = buildSessionMetaArc(last.worldId, this.sessionScope, 2);
        this.sessionArc.push(ext[1] ?? ext[0]);
      }
    }
    const head = this.sessionArc[0];
    const world = getWorldById(head.worldId);
    this.activeWorldId = world.id;
    this.activeRecipeIdx = 0;
    this.targetRecipeIdx = world.recipes.length > 1 ? 1 : 0;
    this.recipeElapsedSec = 0;
    this.chapterElapsedSec = 0;

    const recipe = world.recipes[0];
    const nextParams: SynthParams = {
      ...recipe.params,
      source: this.params.source,
      master: this.params.master,
      evolveKeys: this.params.evolveKeys,
      allowedChords: [...this.params.allowedChords],
      toneMood: this.params.toneMood,
      scaleKey: this.params.evolveKeys ? world.defaultScale : this.params.scaleKey,
    };
    this.driftOriginParams = { ...nextParams };
    this.setParams(nextParams, false);
    this.emitState();
    return nextParams;
  }

  setSessionScope(scope: SessionScope): void {
    this.sessionScope = scope;
    const head = this.sessionArc[0];
    const tail = buildSessionMetaArc(this.activeWorldId, scope, 5);
    this.sessionArc = head ? [head, ...tail.slice(1)] : tail;
    this.emitState();
  }

  setInstrumentDrift(enabled: boolean): void {
    this.instrumentDrift = enabled;
    if (enabled) {
      this.manualOverrides.clear();
      this.driftOriginParams = { ...this.params };
      this.recipeElapsedSec = 0;
    }
    this.emitState();
  }

  setDriftSpeed(multiplier: number): void {
    this.driftSpeed = Math.max(0.5, Math.min(20, multiplier));
    this.emitState();
  }

  refreshSessionArc(): void {
    this.activeStudyId = null;
    const head = this.sessionArc[0];
    const fresh = buildSessionMetaArc(this.activeWorldId, this.sessionScope, 5);
    this.sessionArc = head ? [head, ...fresh.slice(1)] : fresh;
    this.emitState();
  }

  private startDriftLoop(): void {
    if (this.driftTimer) window.clearInterval(this.driftTimer);
    this.driftTimer = window.setInterval(() => {
      this.tickSectionRamp();
      this.tickDrift(0.08);
    }, 80);
  }

  private stopDriftLoop(): void {
    if (this.driftTimer) window.clearInterval(this.driftTimer);
    this.driftTimer = null;
  }

  private startSectionCrossfade(target: SynthParams, durationMs = 500): void {
    const from: SynthParams = { ...this.params, allowedChords: [...this.params.allowedChords] };
    const to: SynthParams = { ...target, allowedChords: [...target.allowedChords] };
    this.sectionRamp = {
      from,
      to,
      startedAt: performance.now(),
      durationMs: Math.max(250, durationMs),
    };
  }

  private tickSectionRamp(): void {
    const ramp = this.sectionRamp;
    if (!ramp) return;
    const rawT = Math.max(0, Math.min(1, (performance.now() - ramp.startedAt) / ramp.durationMs));
    const blended = blendSynthParams(ramp.from, ramp.to, rawT, {
      lockDryVoices: false,
      keepSource: this.params.source,
      keepMaster: this.params.master,
    });
    blended.scaleKey = this.params.scaleKey;
    blended.toneMood = this.params.toneMood;
    blended.evolveKeys = this.params.evolveKeys;
    blended.allowedChords = [...this.params.allowedChords];
    for (const key of this.manualOverrides) {
      (blended as unknown as Record<string, unknown>)[key] = this.params[key];
    }
    this.applyAudioParamsInternal(blended);
    this.onParamsDrift?.(blended);
    if (rawT >= 1) {
      this.sectionRamp = null;
    }
  }

  private isHollowCavernVoice(): boolean {
    if (
      this.activeStudyId === 'study-moiety-caves' ||
      this.activeStudyId === 'study-gateroom' ||
      this.activeStudyId === 'study-catherine'
    ) {
      return true;
    }
    return !this.activeStudyId && this.activeWorldId === 'riven-cavern';
  }

  private tickDrift(dtSec: number): void {
    if (!this.isAutoComposing || this.activeStudyId) return;
    const stepDt = dtSec * this.driftSpeed;
    this.chapterElapsedSec += stepDt;

    const currentChapter = this.sessionArc[0];
    const chapterDurSec = (currentChapter?.durationMin ?? 15) * 60;

    // 1. Check if it's time to organically shift to the next Album World in the Session Meta-Arc
    if (this.sessionScope !== 'stay' && this.chapterElapsedSec >= chapterDurSec && this.sessionArc.length > 1) {
      this.chapterElapsedSec = 0;
      this.recipeElapsedSec = 0;
      this.driftOriginParams = { ...this.params };
      this.sessionArc.shift();
      const last = this.sessionArc[this.sessionArc.length - 1];
      const ext = buildSessionMetaArc(last.worldId, this.sessionScope, 2);
      this.sessionArc.push(ext[1] ?? ext[0]);

      const nextWorld = getWorldById(this.sessionArc[0].worldId);
      this.activeWorldId = nextWorld.id;
      this.activeRecipeIdx = 0;
      this.targetRecipeIdx = 0;
      this.emitState();
      return;
    }

    // 2. Smoothly evolve across the World's internal Recipes — NEVER overwriting manualOverrides!
    const world = getWorldById(this.activeWorldId);
    const targetRecipe = world.recipes[this.targetRecipeIdx % world.recipes.length];
    if (!targetRecipe) return;

    this.recipeElapsedSec += stepDt;
    const progress = Math.min(1, this.recipeElapsedSec / BASE_RECIPE_SEC);

    if (this.instrumentDrift) {
      const blended = blendSynthParams(this.driftOriginParams, targetRecipe.params, progress, {
        lockDryVoices: false,
        keepSource: this.params.source,
        keepMaster: this.params.master,
      });
      // Keep user's harmony constraints AND every manually adjusted slider/toggle intact!
      blended.scaleKey = this.params.scaleKey;
      blended.toneMood = this.params.toneMood;
      blended.evolveKeys = this.params.evolveKeys;
      blended.allowedChords = [...this.params.allowedChords];
      for (const key of this.manualOverrides) {
        (blended as unknown as Record<string, unknown>)[key] = this.params[key];
      }

      this.applyAudioParamsInternal(blended);
      this.onParamsDrift?.(blended);
    }

    if (progress >= 1) {
      this.activeRecipeIdx = this.targetRecipeIdx;
      this.targetRecipeIdx = (this.activeRecipeIdx + 1) % world.recipes.length;
      this.recipeElapsedSec = 0;
      this.driftOriginParams = { ...this.params };
    }

    this.emitState();
  }

  // ============== WEB AUDIO GRAPH & AUDIO WORKLET ==============

  async ensureStarted(): Promise<void> {
    if (!this.ctx) {
      this.buildGraph();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (this.ctx) {
      void this.ensureWorklet(this.ctx);
      if (this.params.source === 'hybrid') {
        void this.sampleBank.preload(this.ctx);
      }
    }
  }

  private async ensureWorklet(ctx: AudioContext): Promise<void> {
    if (this.workletNode || !ctx.audioWorklet || !this.eqHigh || !this.shimmerLpf) return;
    if (this.workletInitPromise) return this.workletInitPromise;

    this.workletInitPromise = (async () => {
      let blobUrl: string | null = null;
      try {
        const blob = new Blob([buildWorkletProcessorCode()], { type: 'application/javascript' });
        blobUrl = URL.createObjectURL(blob);
        await ctx.audioWorklet.addModule(blobUrl);
        if (!this.ctx || this.ctx !== ctx) return;

        const node = new AudioWorkletNode(ctx, WORKLET_PROCESSOR_NAME, {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        const mixParam = node.parameters.get('shimmerMix');
        if (mixParam) {
          mixParam.setValueAtTime(this.params.shimmer, ctx.currentTime);
        }
        node.port.onmessage = (e) => {
          if (e.data?.type === 'snapshot') {
            const cb = this.pendingSnapshots.get(e.data.id);
            if (cb) {
              this.pendingSnapshots.delete(e.data.id);
              cb({ left: e.data.left, right: e.data.right, rms: e.data.rms });
            }
          }
        };

        this.eqHigh?.connect(node);
        node.connect(this.shimmerLpf!);
        this.workletNode = node;
      } catch {
        // Gracefully continue without worklet if blocked
      } finally {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
      }
    })();

    return this.workletInitPromise;
  }

  private requestWorkletSnapshot(
    samples: number
  ): Promise<{ left: Float32Array; right: Float32Array; rms: number } | null> {
    const node = this.workletNode;
    if (!node) return Promise.resolve(null);
    return new Promise((resolve) => {
      const id = this.snapshotReqId++;
      const timer = window.setTimeout(() => {
        if (this.pendingSnapshots.has(id)) {
          this.pendingSnapshots.delete(id);
          resolve(null);
        }
      }, 300);
      this.pendingSnapshots.set(id, (data) => {
        window.clearTimeout(timer);
        resolve(data);
      });
      node.port.postMessage({ type: 'snapshot', id, samples });
    });
  }

  private buildGraph(): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ latencyHint: 'playback' });
    this.ctx = ctx;

    const voiceBus = ctx.createGain();
    voiceBus.gain.value = 0.54;
    this.voiceBus = voiceBus;

    // Live per-instrument mix buses so dragging any slider affects playing audio in 50ms!
    const stringsBus = ctx.createGain();
    stringsBus.gain.value = this.params.droneMix;
    stringsBus.connect(voiceBus);
    this.stringsBus = stringsBus;

    const choirBus = ctx.createGain();
    choirBus.gain.value = this.params.choirMix;
    choirBus.connect(voiceBus);
    this.choirBus = choirBus;

    const clarinetBus = ctx.createGain();
    clarinetBus.gain.value = this.params.clarinetMix;
    clarinetBus.connect(voiceBus);
    this.clarinetBus = clarinetBus;

    const subBus = ctx.createGain();
    subBus.gain.value = this.params.subMix;
    subBus.connect(voiceBus);
    this.subBus = subBus;

    const percBus = ctx.createGain();
    percBus.gain.value = 0.78;
    this.percBus = percBus;

    const glassVibeBus = ctx.createGain();
    glassVibeBus.gain.value = Math.max(this.params.malletMix, this.params.bellMix, this.params.shimmer * 0.45);
    glassVibeBus.connect(voiceBus);
    this.glassVibeBus = glassVibeBus;

    // Lush Stereo Modulated Chorus Bus for Clean Electric Guitar (Helios / Hammock warmth!)
    const guitarChorusIn = ctx.createGain();
    guitarChorusIn.gain.value = 1.0;
    this.guitarChorusIn = guitarChorusIn;

    const chorusDry = ctx.createGain();
    chorusDry.gain.value = 0.78;
    guitarChorusIn.connect(chorusDry).connect(voiceBus);

    const chorusDelayL = ctx.createDelay(0.08);
    chorusDelayL.delayTime.value = 0.014;
    const chorusDelayR = ctx.createDelay(0.08);
    chorusDelayR.delayTime.value = 0.021;

    const chorusLfoL = ctx.createOscillator();
    chorusLfoL.type = 'sine';
    chorusLfoL.frequency.value = 0.36;
    const chorusDepthL = ctx.createGain();
    chorusDepthL.gain.value = 0.0028;
    chorusLfoL.connect(chorusDepthL).connect(chorusDelayL.delayTime);
    chorusLfoL.start();

    const chorusLfoR = ctx.createOscillator();
    chorusLfoR.type = 'sine';
    chorusLfoR.frequency.value = 0.43;
    const chorusDepthR = ctx.createGain();
    chorusDepthR.gain.value = 0.0031;
    chorusLfoR.connect(chorusDepthR).connect(chorusDelayR.delayTime);
    chorusLfoR.start();

    const chorusPanL = ctx.createStereoPanner();
    chorusPanL.pan.value = -0.72;
    const chorusPanR = ctx.createStereoPanner();
    chorusPanR.pan.value = 0.72;

    const chorusWetL = ctx.createGain();
    chorusWetL.gain.value = 0.42;
    const chorusWetR = ctx.createGain();
    chorusWetR.gain.value = 0.42;

    guitarChorusIn.connect(chorusDelayL).connect(chorusWetL).connect(chorusPanL).connect(voiceBus);
    guitarChorusIn.connect(chorusDelayR).connect(chorusWetR).connect(chorusPanR).connect(voiceBus);

    const foleyBus = ctx.createGain();
    foleyBus.gain.value = 0.66;
    this.foleyBus = foleyBus;

    // Fixed tape WaveShaper + click-free pre/post drive gains
    const drive = 0.48 + this.params.warmth * 0.72;
    const tapePreGain = ctx.createGain();
    tapePreGain.gain.value = drive;
    this.tapePreGain = tapePreGain;

    const tapeShaper = ctx.createWaveShaper();
    tapeShaper.curve = makeFixedTapeCurve();
    tapeShaper.oversample = '2x';

    const tapePostGain = ctx.createGain();
    tapePostGain.gain.value = 0.85 / Math.max(0.45, Math.tanh(drive * 2.4) / Math.tanh(2.4));
    this.tapePostGain = tapePostGain;

    // Tape Wow & Flutter micro-delay
    const wowDelay = ctx.createDelay(0.1);
    wowDelay.delayTime.value = 0.016;

    const wowOsc = ctx.createOscillator();
    wowOsc.type = 'sine';
    wowOsc.frequency.value = 0.27;
    const wowDepth = ctx.createGain();
    wowDepth.gain.value = this.params.tapeWow * 0.0038;
    wowOsc.connect(wowDepth).connect(wowDelay.delayTime);
    wowOsc.start();
    this.wowDepth = wowDepth;

    const flutterOsc = ctx.createOscillator();
    flutterOsc.type = 'triangle';
    flutterOsc.frequency.value = 4.9;
    const flutterDepth = ctx.createGain();
    flutterDepth.gain.value = this.params.tapeWow * 0.00048;
    flutterOsc.connect(flutterDepth).connect(wowDelay.delayTime);
    flutterOsc.start();
    this.flutterDepth = flutterDepth;

    const eqLow = ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 140;
    eqLow.gain.value = 0.8 + this.params.warmth * 2.4;
    this.eqLow = eqLow;

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 3600;
    eqHigh.gain.value = -5.2 + this.params.brightness * 4.4;
    this.eqHigh = eqHigh;

    // Room air / tape floor
    const airBuf = createPinkNoiseBuffer(ctx, 6);
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = airBuf;
    airSrc.loop = true;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.value = 1450;
    airFilter.Q.value = 0.45;
    const airGain = ctx.createGain();
    airGain.gain.value = 0; // Starts completely silent; smoothly gated in only while sound is playing
    airSrc.connect(airFilter).connect(airGain);
    airSrc.start();
    this.airGain = airGain;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.88 - this.params.reverbMix * 0.42;
    this.dryGain = dryGain;

    // Stereo Dark Tape Echo
    const echoSend = ctx.createGain();
    echoSend.gain.value = this.params.echoMix * 0.46;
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
    echoFbL.gain.value = 0.34 + this.params.echoMix * 0.26;
    const echoFbR = ctx.createGain();
    echoFbR.gain.value = 0.36 + this.params.echoMix * 0.26;
    this.echoFbL = echoFbL;
    this.echoFbR = echoFbR;

    const echoMerger = ctx.createChannelMerger(2);
    echoSend.connect(echoDelayL);
    echoSend.connect(echoDelayR);
    echoDelayL.connect(echoFilterL).connect(echoFbL).connect(echoDelayR);
    echoDelayR.connect(echoFilterR).connect(echoFbR).connect(echoDelayL);
    echoFilterL.connect(echoMerger, 0, 0);
    echoFilterR.connect(echoMerger, 0, 1);

    // Pop-Free Dual-Convolver Equal-Power Crossfade Reverb
    const reverbInput = ctx.createGain();
    reverbInput.gain.value = 0.78;

    this.currentSpace = this.params.reverbSpace;
    const initialIR = this.getOrBuildIR(ctx, this.currentSpace);

    const convolverA = ctx.createConvolver();
    convolverA.buffer = initialIR;
    this.convolverA = convolverA;

    const convolverB = ctx.createConvolver();
    convolverB.buffer = initialIR;
    this.convolverB = convolverB;

    const convFadeA = ctx.createGain();
    convFadeA.gain.value = 1;
    this.convFadeA = convFadeA;

    const convFadeB = ctx.createGain();
    convFadeB.gain.value = 0;
    this.convFadeB = convFadeB;
    this.activeConvolverSlot = 'A';

    const wetGain = ctx.createGain();
    wetGain.gain.value = this.params.reverbMix * 0.82;
    this.wetGain = wetGain;

    reverbInput.connect(convolverA).connect(convFadeA).connect(wetGain);
    reverbInput.connect(convolverB).connect(convFadeB).connect(wetGain);

    // AudioWorklet Granular Shimmer Return Bus
    const shimmerHpf = ctx.createBiquadFilter();
    shimmerHpf.type = 'highpass';
    shimmerHpf.frequency.value = 360;
    shimmerHpf.Q.value = 0.6;

    const shimmerLpf = ctx.createBiquadFilter();
    shimmerLpf.type = 'lowpass';
    shimmerLpf.frequency.value = 2200 + this.params.brightness * 2200;
    shimmerLpf.Q.value = 0.65;
    this.shimmerLpf = shimmerLpf;

    const shimmerOut = ctx.createGain();
    shimmerOut.gain.value = this.params.shimmer * 0.68;
    this.shimmerOut = shimmerOut;

    const shimmerDry = ctx.createGain();
    shimmerDry.gain.value = 0.18;

    shimmerLpf.connect(shimmerHpf).connect(shimmerOut);
    shimmerOut.connect(reverbInput);
    shimmerOut.connect(shimmerDry);

    const cloudBus = ctx.createGain();
    cloudBus.gain.value = 0.72;
    this.cloudBus = cloudBus;

    // Master dynamics compressor + 1s silent pause gate + brickwall soft-ceiling safety limiter (±0.94 max!)
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 6.0;
    comp.attack.value = 0.008;
    comp.release.value = 0.25;

    const pauseGain = ctx.createGain();
    pauseGain.gain.value = 1;
    this.pauseGain = pauseGain;

    const safetyLimiter = ctx.createWaveShaper();
    safetyLimiter.curve = makeSoftCeilingCurve(2048);
    safetyLimiter.oversample = '2x';

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.params.master;
    this.masterGain = masterGain;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.86;
    this.analyser = analyser;

    voiceBus
      .connect(tapePreGain)
      .connect(tapeShaper)
      .connect(tapePostGain)
      .connect(wowDelay)
      .connect(eqLow)
      .connect(eqHigh);

    eqHigh.connect(dryGain).connect(comp);
    eqHigh.connect(echoSend);
    eqHigh.connect(reverbInput);

    foleyBus.connect(dryGain);
    foleyBus.connect(reverbInput);

    // Dry-forward percussion & wood bus: stays punchy and unmistakable even inside 80% infinite cavern reverb!
    const percReverbSend = ctx.createGain();
    percReverbSend.gain.value = 0.3;
    const percEchoSend = ctx.createGain();
    percEchoSend.gain.value = 0.72;
    percBus.connect(comp);
    percBus.connect(percEchoSend).connect(echoSend);
    percBus.connect(percReverbSend).connect(reverbInput);

    echoMerger.connect(comp);
    echoMerger.connect(reverbInput);

    shimmerDry.connect(comp);

    cloudBus.connect(reverbInput);
    cloudBus.connect(comp);

    wetGain.connect(comp);
    airGain.connect(comp);

    comp.connect(pauseGain).connect(safetyLimiter).connect(masterGain).connect(analyser).connect(ctx.destination);

    this.hammerBuf = createHammerNoiseBuffer(ctx);
    this.foley.init(ctx);
  }

  /**
   * Sample-accurate automation hold (Chromium/WebKit/Firefox) that freezes an AudioParam
   * at its exact live audio-thread value before ramping, eliminating mid-ramp click/crackle jumps.
   */
  private safeHoldParam(param: AudioParam, now: number): void {
    const withHold = param as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam };
    if (typeof withHold.cancelAndHoldAtTime === 'function') {
      try {
        withHold.cancelAndHoldAtTime(now);
        return;
      } catch {
        // Fallback below if browser rejects hold
      }
    }
    const cur = param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(cur, now);
  }

  /** Smoothly wakes the master pause gate & room air when playback resumes (zero click). */
  private wakeOutput(): void {
    this.outputAwake = true;
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.pauseGain) {
      this.safeHoldParam(this.pauseGain.gain, now);
      this.pauseGain.gain.setTargetAtTime(1, now, 0.035);
    }
    if (this.airGain) {
      this.safeHoldParam(this.airGain.gain, now);
      this.airGain.gain.setTargetAtTime(this.params.airMix * 0.08, now, 0.22);
    }
  }

  /** Smoothly fades the entire master bus & room air to 0.000 complete silence over `fadeSec` (default 1.0s). */
  private fadeOutToSilence(fadeSec = 1.0): void {
    this.outputAwake = false;
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = Math.max(0.15, fadeSec);
    if (this.pauseGain) {
      this.safeHoldParam(this.pauseGain.gain, now);
      this.pauseGain.gain.setTargetAtTime(0, now, dur / 5.5);
    }
    if (this.airGain) {
      this.safeHoldParam(this.airGain.gain, now);
      this.airGain.gain.setTargetAtTime(0, now, dur / 6.5);
    }
  }

  private getOrBuildIR(ctx: AudioContext, space: ReverbSpace): AudioBuffer {
    const cached = this.irCache.get(space);
    if (cached) return cached;
    const ir = generateImpulseResponse(ctx, space);
    this.irCache.set(space, ir);
    return ir;
  }

  private crossfadeReverbSpace(ctx: AudioContext, space: ReverbSpace): void {
    if (!this.convolverA || !this.convolverB || !this.convFadeA || !this.convFadeB) return;
    const now = ctx.currentTime;
    const ir = this.getOrBuildIR(ctx, space);
    if (this.activeConvolverSlot === 'A') {
      this.convolverB.buffer = ir;
      this.convFadeA.gain.setTargetAtTime(0, now, 0.15);
      this.convFadeB.gain.setTargetAtTime(1, now, 0.15);
      this.activeConvolverSlot = 'B';
    } else {
      this.convolverA.buffer = ir;
      this.convFadeB.gain.setTargetAtTime(0, now, 0.15);
      this.convFadeA.gain.setTargetAtTime(1, now, 0.15);
      this.activeConvolverSlot = 'A';
    }
  }

  private applyAudioParamsInternal(next: SynthParams): void {
    const spaceChanged = next.reverbSpace !== this.currentSpace;
    const sourceBecameHybrid = next.source === 'hybrid' && this.params.source !== 'hybrid';
    this.params = { ...next, allowedChords: [...next.allowedChords] };

    const ctx = this.ctx;
    if (!ctx) return;
    if (sourceBecameHybrid) {
      void this.sampleBank.preload(ctx);
    }

    const now = ctx.currentTime;
    const smooth = 0.08;

    const drive = 0.48 + next.warmth * 0.72;
    const postMakeup = 0.85 / Math.max(0.45, Math.tanh(drive * 2.4) / Math.tanh(2.4));
    this.tapePreGain?.gain.setTargetAtTime(drive, now, smooth);
    this.tapePostGain?.gain.setTargetAtTime(postMakeup, now, smooth);

    this.stringsBus?.gain.setTargetAtTime(next.droneMix, now, 0.05);
    this.choirBus?.gain.setTargetAtTime(next.choirMix, now, 0.05);
    this.clarinetBus?.gain.setTargetAtTime(next.clarinetMix, now, 0.05);
    this.subBus?.gain.setTargetAtTime(next.subMix, now, 0.05);
    this.glassVibeBus?.gain.setTargetAtTime(Math.max(next.malletMix, next.bellMix, next.shimmer * 0.45), now, 0.05);
    this.activeDrones.forEach((v) => v.updateMix?.(next));

    this.dryGain?.gain.setTargetAtTime(0.88 - next.reverbMix * 0.42, now, smooth);
    this.wetGain?.gain.setTargetAtTime(next.reverbMix * 0.82, now, smooth);
    this.echoSend?.gain.setTargetAtTime(next.echoMix * 0.46, now, smooth);
    this.echoFbL?.gain.setTargetAtTime(0.32 + next.echoMix * 0.28, now, smooth);
    this.echoFbR?.gain.setTargetAtTime(0.34 + next.echoMix * 0.28, now, smooth);
    this.echoFilterL?.frequency.setTargetAtTime(950 + next.brightness * 1800, now, smooth);
    this.echoFilterR?.frequency.setTargetAtTime(840 + next.brightness * 1650, now, smooth);
    this.shimmerOut?.gain.setTargetAtTime(next.shimmer * 0.68, now, smooth);
    this.shimmerLpf?.frequency.setTargetAtTime(2000 + next.brightness * 2400, now, smooth);
    this.wowDepth?.gain.setTargetAtTime(next.tapeWow * 0.0038, now, smooth);
    this.flutterDepth?.gain.setTargetAtTime(next.tapeWow * 0.00048, now, smooth);
    this.eqLow?.gain.setTargetAtTime(0.8 + next.warmth * 2.4, now, smooth);
    this.eqHigh?.gain.setTargetAtTime(-5.2 + next.brightness * 4.4, now, smooth);
    this.airGain?.gain.setTargetAtTime(this.outputAwake ? next.airMix * 0.08 : 0, now, smooth);
    this.masterGain?.gain.setTargetAtTime(next.master, now, 0.04);

    const mixParam = this.workletNode?.parameters.get('shimmerMix');
    if (mixParam) {
      mixParam.setTargetAtTime(next.shimmer, now, smooth);
    }

    if (spaceChanged) {
      this.currentSpace = next.reverbSpace;
      this.crossfadeReverbSpace(ctx, next.reverbSpace);
    }

    const beatDelay = Math.max(0.28, Math.min(1.4, next.pace * 0.085));
    this.echoDelayL?.delayTime.setTargetAtTime(beatDelay, now, 0.22);
    this.echoDelayR?.delayTime.setTargetAtTime(Math.min(1.85, beatDelay * 1.5), now, 0.22);
  }

  setParams(next: SynthParams, fromUser = true): void {
    const prev = this.params;
    const scaleChanged = next.scaleKey !== prev.scaleKey;
    const toneChanged = next.toneMood !== prev.toneMood;
    const evolveChanged = next.evolveKeys !== prev.evolveKeys;
    const allowedChanged =
      next.allowedChords.length !== prev.allowedChords.length ||
      next.allowedChords.some((v, idx) => v !== prev.allowedChords[idx]);

    if (fromUser) {
      (Object.keys(next) as Array<keyof SynthParams>).forEach((k) => {
        if (k === 'allowedChords') return;
        if (next[k] !== prev[k]) {
          this.manualOverrides.add(k);
          (this.driftOriginParams as unknown as Record<string, unknown>)[k] = next[k];
        }
      });
    }

    this.applyAudioParamsInternal(next);

    if (scaleChanged) {
      this.activeScaleKey = next.scaleKey;
    }
    if (!this.activeStudyId && (scaleChanged || toneChanged || evolveChanged || allowedChanged)) {
      this.rebuildUpcomingQueue(this.isAutoComposing && !scaleChanged);
    } else if (fromUser) {
      this.emitState();
    }
  }

  /**
   * Click-free staggered overlap-crossfade sustain player for MP3 buffers (Cello, Viola, Clarinet, Bowed Vibe).
   * Every segment starts at gain=0 and ramps back to gain=0 over 0.48s — zero loop clicks on any browser.
   */
  private startCrossfadedSampleLoop(
    ctx: AudioContext,
    dest: AudioNode,
    buffer: AudioBuffer,
    playbackRate: number,
    layerGain: number
  ): () => void {
    const safeStart = Math.min(0.45, buffer.duration * 0.15);
    const safeEnd = Math.max(safeStart + 0.9, buffer.duration - 0.35);
    const srcSpan = safeEnd - safeStart;
    const soundingSeg = Math.max(0.95, Math.min(2.3, srcSpan / Math.max(0.4, playbackRate)));
    const fadeSec = Math.min(0.48, soundingSeg * 0.32);
    const stepMs = Math.max(450, Math.floor((soundingSeg - fadeSec) * 1000));

    let alive = true;
    const activeSources = new Set<AudioBufferSourceNode>();
    let timerId: number | null = null;

    const spawnSegment = (isFirst: boolean) => {
      if (!alive) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = playbackRate;

      const g = ctx.createGain();
      const segFadeIn = isFirst ? 0.08 : fadeSec;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(layerGain, now + segFadeIn);
      g.gain.setValueAtTime(layerGain, Math.max(now + segFadeIn, now + soundingSeg - fadeSec));
      g.gain.linearRampToValueAtTime(0, now + soundingSeg);

      src.connect(g).connect(dest);
      const offset = isFirst
        ? Math.min(0.18, safeStart) + Math.random() * 0.05
        : safeStart + Math.random() * 0.12;
      src.start(now, offset, srcSpan);
      src.stop(now + soundingSeg + 0.04);
      activeSources.add(src);

      src.onended = () => {
        activeSources.delete(src);
        try {
          g.disconnect();
        } catch {
          // ignore
        }
      };
    };

    spawnSegment(true);
    timerId = window.setInterval(() => spawnSegment(false), stepMs);

    return () => {
      alive = false;
      if (timerId !== null) window.clearInterval(timerId);
      const t = ctx.currentTime;
      activeSources.forEach((s) => {
        try {
          s.stop(t + 0.05);
        } catch {
          // ignore
        }
      });
      activeSources.clear();
    };
  }

  private trimVoicePolyphony(): void {
    while (this.activeDrones.size + this.frozenVoices.length > MAX_DRONE_VOICES) {
      const oldestKey = this.activeDrones.keys().next().value;
      if (oldestKey !== undefined) {
        const v = this.activeDrones.get(oldestKey);
        this.activeDrones.delete(oldestKey);
        v?.stop(0.65);
      } else if (this.frozenVoices.length > 0) {
        const v = this.frozenVoices.shift();
        v?.stop(0.8);
      } else {
        break;
      }
    }
  }

  /**
   * Triggers a sustained polyphonic voice layer combining whichever sustained Dry Ingredients are active:
   *  - Bowed Chamber Strings (CC0 Cello/Viola or analog formant stack)
   *  - Tape Clarinet Choir (CC0 Concert Clarinet susLong v1 or hollow odd-harmonic synth)
   *  - Ethereal Bowed Vibraphone sustain halo (when Solaris Steelpan `malletMix` is raised)
   *  - Sub-Harmonic Bass bed (`isSub`)
   */
  private triggerDroneVoice(midi: number, velocity = 0.72, isSub = false): ActiveDroneVoice {
    this.trimVoicePolyphony();
    const ctx = this.ctx!;
    const bus = this.voiceBus!;
    const p = this.params;
    const now = ctx.currentTime;
    const freq = midiToFreq(midi);

    const sustainEnergy = isSub
      ? 0.16
      : Math.max(p.droneMix * 0.11, p.choirMix * 0.12, p.clarinetMix * 0.1, p.malletMix * 0.05);
    const initialSustainEnergy = Math.max(0.015, sustainEnergy);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, now);
    const targetGain = Math.max(0.0005, sustainEnergy * velocity);
    const atk = Math.max(0.08, p.attack * (isSub ? 1.15 : 0.85 + Math.random() * 0.3));
    env.gain.linearRampToValueAtTime(targetGain, now + atk);

    const liveScale = ctx.createGain();
    liveScale.gain.value = 1.0;

    const pan = ctx.createStereoPanner();
    pan.pan.value = isSub ? 0 : Math.random() * 1.2 - 0.6;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    const baseCut = isSub ? 230 + p.brightness * 210 : 420 + p.brightness * 3000;
    lpf.frequency.setValueAtTime(baseCut * 0.74, now);
    lpf.frequency.exponentialRampToValueAtTime(baseCut * 1.16, now + atk * 1.15);
    lpf.Q.value = isSub ? 0.6 : 0.78;

    const stoppables: AudioScheduledSourceNode[] = [];
    const loopStoppers: Array<() => void> = [];
    const extraNodes: AudioNode[] = [liveScale];

    if (isSub) {
      this.pulseVoice('subMix', Math.min(1, p.subMix * 0.95));
      const addSub = (type: OscillatorType, detCents: number, gainAmt: number) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        o.detune.value = detCents;
        const g = ctx.createGain();
        g.gain.value = gainAmt;
        o.connect(g).connect(lpf);
        o.start(now);
        stoppables.push(o);
        extraNodes.push(g);
      };
      const hollowCavern = this.isHollowCavernVoice();
      addSub('sine', 0, hollowCavern ? 0.86 : 0.72);
      addSub('triangle', 1.5, hollowCavern ? 0.28 : 0.24);
      // Massive Bellows Harmonium & Open Church Pedal (VCSL CC0 — Atomos I, Greg Haines, SotL — skipped in hollow Riven caverns!)
      if (!hollowCavern && p.subMix > 0.28 && p.source === 'hybrid' && this.sampleBank.hasAnyHarmonium()) {
        let hMidi = midi;
        while (hMidi < 36) hMidi += 12;
        while (hMidi > 54) hMidi -= 12;
        const harmHit = this.sampleBank.getNearestLoadedZone(HARMONIUM_ZONES, hMidi);
        if (harmHit) {
          const harmLp = ctx.createBiquadFilter();
          harmLp.type = 'lowpass';
          harmLp.frequency.value = 340 + p.brightness * 540 + p.warmth * 160;
          harmLp.Q.value = 0.65;
          harmLp.connect(lpf);
          extraNodes.push(harmLp);
          const harmWeight = Math.min(0.88, 0.34 + p.subMix * 0.62);
          loopStoppers.push(
            this.startCrossfadedSampleLoop(
              ctx,
              harmLp,
              harmHit.buffer,
              harmHit.selection.playbackRate,
              harmWeight
            )
          );
        }
      }
      // Warm CC0 Quiet Pipe Organ Pedal foundation (Max Richter / Noumenon — skipped in hollow Riven caverns!)
      if (!hollowCavern && p.subMix > 0.35 && p.source === 'hybrid' && this.sampleBank.hasAnyOrgan()) {
        let orgMidi = midi;
        while (orgMidi < 36) orgMidi += 12;
        while (orgMidi > 54) orgMidi -= 12;
        const orgHit = this.sampleBank.getNearestLoadedZone(ORGAN_ZONES, orgMidi);
        if (orgHit) {
          loopStoppers.push(
            this.startCrossfadedSampleLoop(
              ctx,
              lpf,
              orgHit.buffer,
              orgHit.selection.playbackRate,
              0.52
            )
          );
        }
      }
      lpf.connect(env).connect(liveScale).connect(pan).connect(this.subBus ?? bus);
    } else {
      const hollowCavern = this.isHollowCavernVoice();
      if (p.droneMix > 0.08) this.pulseVoice('droneMix', Math.min(1, p.droneMix * 0.92));
      if (p.clarinetMix > 0.08) this.pulseVoice('clarinetMix', Math.min(1, p.clarinetMix * 0.92));
      const normScale = 1 / Math.max(0.12, sustainEnergy);
      const stringWeight = (p.droneMix * 0.11) * normScale;
      const clarinetWeight = (p.clarinetMix * 0.1) * normScale;
      const bowedVibeWeight = p.malletMix > 0.18 ? (p.malletMix * 0.05) * normScale : 0;

      // 1. Bowed Chamber Strings, French Horn, Bellows Harmonium & Hollow Riven Cavern Pad layer
      if (p.droneMix > 0.04 && hollowCavern) {
        // Robyn Miller Riven / Moiety Caves eerie hollow glassy breath-synth pad (pure hollow flute/choir, ZERO buzzy organ!)
        const addCavernOsc = (type: OscillatorType, ratio: number, det: number, gAmt: number) => {
          const o = ctx.createOscillator();
          o.type = type;
          o.frequency.value = freq * ratio;
          o.detune.value = det;
          const g = ctx.createGain();
          g.gain.value = gAmt * stringWeight;
          o.connect(g).connect(lpf);
          o.start(now);
          stoppables.push(o);
          extraNodes.push(g);
        };
        addCavernOsc('sine', 1, -4, 0.54);
        addCavernOsc('sine', 1, 4.5, 0.5);
        addCavernOsc('triangle', 2, -2.5, 0.18);
        addCavernOsc('sine', 1.498, 2, 0.14); // eerie hollow fifth shimmer
        if (this.sampleBank.hasAnyGlass()) {
          let gMidi = midi;
          while (gMidi < 72) gMidi += 12;
          while (gMidi > 86) gMidi -= 12;
          const glHit = this.sampleBank.getNearestLoadedZone(GLASS_ZONES, gMidi);
          if (glHit) {
            const glBp = ctx.createBiquadFilter();
            glBp.type = 'bandpass';
            glBp.frequency.value = 900 + p.brightness * 680;
            glBp.Q.value = 1.3;
            glBp.connect(lpf);
            extraNodes.push(glBp);
            loopStoppers.push(
              this.startCrossfadedSampleLoop(ctx, glBp, glHit.buffer, glHit.selection.playbackRate, 0.36 * stringWeight)
            );
          }
        }
        if (this.sampleBank.hasAnyBowedVibe()) {
          let bvMidi = midi;
          while (bvMidi < 57) bvMidi += 12;
          while (bvMidi > 79) bvMidi -= 12;
          const bvHit = this.sampleBank.getNearestLoadedZone(BOWED_VIBE_ZONES, bvMidi);
          if (bvHit) {
            loopStoppers.push(
              this.startCrossfadedSampleLoop(ctx, lpf, bvHit.buffer, bvHit.selection.playbackRate, 0.44 * stringWeight)
            );
          }
        }
      } else if (p.droneMix > 0.04) {
        const useHybridStrings = p.source === 'hybrid' && this.sampleBank.hasAnyStrings();
        if (useHybridStrings) {
          const weights = computeStringLayerWeights(midi, p.formant);
          const celloHit = weights.cello > 0.08 ? this.sampleBank.getNearestLoadedZone(CELLO_ZONES, midi) : null;
          const violaHit = weights.viola > 0.08 ? this.sampleBank.getNearestLoadedZone(VIOLA_ZONES, midi) : null;
          const spread = p.detune * 0.32;
          if (celloHit) {
            const rate = celloHit.selection.playbackRate * Math.pow(2, -spread / 1200);
            loopStoppers.push(
              this.startCrossfadedSampleLoop(ctx, lpf, celloHit.buffer, rate, weights.cello * 0.9 * stringWeight)
            );
          }
          if (violaHit) {
            const rate = violaHit.selection.playbackRate * Math.pow(2, spread / 1200);
            loopStoppers.push(
              this.startCrossfadedSampleLoop(ctx, lpf, violaHit.buffer, rate, weights.viola * 0.85 * stringWeight)
            );
          }
          // Soaring High Chamber Violin Section (VSCO-2-CE CC0 — First Sleep 1:30/2:02, AWVFTS, Solaris, Richter!)
          if ((midi >= 60 || p.formant >= 0.56) && this.sampleBank.hasAnyViolin()) {
            let vMidi = midi;
            while (vMidi < 55) vMidi += 12;
            while (vMidi > 86) vMidi -= 12;
            const vHit = this.sampleBank.getNearestLoadedZone(VIOLIN_ZONES, vMidi);
            if (vHit) {
              const vWeight =
                Math.min(0.95, Math.max(0.22, (p.formant - 0.32) * 1.45) + (midi >= 67 ? 0.3 : 0)) *
                stringWeight;
              if (vWeight > 0.05) {
                const rate = vHit.selection.playbackRate * Math.pow(2, (spread * 0.6) / 1200);
                loopStoppers.push(
                  this.startCrossfadedSampleLoop(ctx, lpf, vHit.buffer, rate, vWeight)
                );
              }
            }
          }
          // Warm Orchestral French Horn bloom (Stars of the Lid / AWVFTS / Greg Haines / Riven)
          if (p.droneMix > 0.38 && p.formant < 0.68 && this.sampleBank.hasAnyHorn()) {
            let hornMidi = midi;
            while (hornMidi > 60) hornMidi -= 12;
            while (hornMidi < 36) hornMidi += 12;
            const hornHit = this.sampleBank.getNearestLoadedZone(HORN_ZONES, hornMidi);
            if (hornHit) {
              const hornAmt =
                Math.max(0, 1 - p.formant * 1.05) *
                Math.min(1, (p.droneMix - 0.34) * 1.55) *
                0.56 *
                stringWeight;
              if (hornAmt > 0.04) {
                const hornLp = ctx.createBiquadFilter();
                hornLp.type = 'lowpass';
                hornLp.frequency.value = 920 + p.brightness * 1200;
                hornLp.Q.value = 0.6;
                hornLp.connect(lpf);
                extraNodes.push(hornLp);
                loopStoppers.push(
                  this.startCrossfadedSampleLoop(
                    ctx,
                    hornLp,
                    hornHit.buffer,
                    hornHit.selection.playbackRate,
                    hornAmt
                  )
                );
              }
            }
          }
          // Re-Amped Full-Stop Bellows Harmonium + Vibrating Free-Reed Whine (Atomos I, Atomos V, Haines, Noumenon!)
          if (p.subMix > 0.44 && p.formant < 0.68 && this.sampleBank.hasAnyHarmonium()) {
            let hMidi = midi;
            while (hMidi < 42) hMidi += 12;
            while (hMidi > 72) hMidi -= 12;
            const harmHit = this.sampleBank.getNearestLoadedZone(HARMONIUM_ZONES, hMidi);
            if (harmHit) {
              const harmAmt = Math.min(0.84, (p.subMix - 0.34) * 1.15) * stringWeight;
              if (harmAmt > 0.04) {
                // Warm bellows chest oomph (210Hz) + open reedy upper harmonics (NO 640Hz muffling!)
                const bellowsEq = ctx.createBiquadFilter();
                bellowsEq.type = 'peaking';
                bellowsEq.frequency.value = 210;
                bellowsEq.Q.value = 0.9;
                bellowsEq.gain.value = 3.8;

                const harmLp = ctx.createBiquadFilter();
                harmLp.type = 'lowpass';
                harmLp.frequency.value = 1350 + p.brightness * 2400;
                harmLp.Q.value = 0.72;
                bellowsEq.connect(harmLp).connect(lpf);
                extraNodes.push(bellowsEq, harmLp);
                loopStoppers.push(
                  this.startCrossfadedSampleLoop(
                    ctx,
                    bellowsEq,
                    harmHit.buffer,
                    harmHit.selection.playbackRate,
                    harmAmt
                  )
                );
              }
            }
            // Authentic Free-Reed Metal Whine layer (VCSL CC0 Hohner Free-Reed + nasal 1280Hz reed buzz + warm amp drive!)
            if (p.subMix >= 0.68 && this.sampleBank.hasAnyReed()) {
              let rMidi = midi;
              while (rMidi < 57) rMidi += 12;
              while (rMidi > 84) rMidi -= 12;
              const reedHit = this.sampleBank.getNearestLoadedZone(REED_ZONES, rMidi);
              if (reedHit) {
                const reedAmt = Math.min(0.56, (p.subMix - 0.58) * 1.25) * (0.55 + p.warmth * 0.6) * stringWeight;
                if (reedAmt > 0.03) {
                  const reedDrive = ctx.createGain();
                  reedDrive.gain.value = 1.6 + p.warmth * 1.1;
                  const reedShaper = ctx.createWaveShaper();
                  reedShaper.curve = makeFixedTapeCurve(1024);
                  const reedFormant = ctx.createBiquadFilter();
                  reedFormant.type = 'peaking';
                  reedFormant.frequency.value = 1280;
                  reedFormant.Q.value = 1.35;
                  reedFormant.gain.value = 4.6;
                  const reedLp = ctx.createBiquadFilter();
                  reedLp.type = 'lowpass';
                  reedLp.frequency.value = 1750 + p.brightness * 1850;
                  reedLp.Q.value = 0.7;
                  reedDrive.connect(reedShaper).connect(reedFormant).connect(reedLp).connect(lpf);
                  extraNodes.push(reedDrive, reedShaper, reedFormant, reedLp);
                  loopStoppers.push(
                    this.startCrossfadedSampleLoop(
                      ctx,
                      reedDrive,
                      reedHit.buffer,
                      reedHit.selection.playbackRate,
                      reedAmt
                    )
                  );
                }
              }
            }
          }
          // Quiet Pipe Organ Manual blend (Greg Haines / Joep Beving Noumenon / Max Richter)
          if (p.subMix > 0.48 && p.formant < 0.56 && this.sampleBank.hasAnyOrgan()) {
            let orgMidi = midi;
            while (orgMidi < 42) orgMidi += 12;
            while (orgMidi > 74) orgMidi -= 12;
            const orgHit = this.sampleBank.getNearestLoadedZone(ORGAN_ZONES, orgMidi);
            if (orgHit) {
              const orgAmt = Math.min(0.36, (p.subMix - 0.42) * 0.58) * stringWeight;
              if (orgAmt > 0.04) {
                loopStoppers.push(
                  this.startCrossfadedSampleLoop(
                    ctx,
                    lpf,
                    orgHit.buffer,
                    orgHit.selection.playbackRate,
                    orgAmt
                  )
                );
              }
            }
          }
          // Subtle warm analog bed glue
          const warmOsc = ctx.createOscillator();
          warmOsc.type = 'triangle';
          warmOsc.frequency.value = freq;
          const warmGain = ctx.createGain();
          warmGain.gain.value = 0.18 * stringWeight * (0.5 + p.warmth * 0.5);
          warmOsc.connect(warmGain).connect(lpf);
          warmOsc.start(now);
          stoppables.push(warmOsc);
          extraNodes.push(warmGain);
        } else {
          // Pure synthesis formant strings
          const d = p.detune;
          const addOsc = (type: OscillatorType, detCents: number, gainAmt: number) => {
            const o = ctx.createOscillator();
            o.type = type;
            o.frequency.value = freq;
            o.detune.value = detCents;
            const g = ctx.createGain();
            g.gain.value = gainAmt * stringWeight;
            o.connect(g).connect(lpf);
            o.start(now);
            stoppables.push(o);
            extraNodes.push(g);
          };
          addOsc('sawtooth', -d, 0.28);
          addOsc('sawtooth', d * 0.92, 0.28);
          addOsc('triangle', 0, 0.36);
        }
      }

      // 2. Breathy Tape Clarinet Choir layer (Bing & Ruth / Riven — CC0 VSCO-2-CE Concert Clarinet!)
      if (p.clarinetMix > 0.04) {
        let clarMidi = midi;
        while (clarMidi < 50) clarMidi += 12;
        while (clarMidi > 82) clarMidi -= 12;
        const clarHit = p.source === 'hybrid' ? this.sampleBank.getNearestLoadedZone(CLARINET_ZONES, clarMidi) : null;
        if (clarHit) {
          const clarFilter = ctx.createBiquadFilter();
          clarFilter.type = 'lowpass';
          clarFilter.frequency.value = 1100 + p.brightness * 1500;
          clarFilter.Q.value = 0.65;
          clarFilter.connect(lpf);
          extraNodes.push(clarFilter);
          const rate = clarHit.selection.playbackRate * Math.pow(2, (Math.random() * 6 - 3) / 1200);
          loopStoppers.push(
            this.startCrossfadedSampleLoop(ctx, clarFilter, clarHit.buffer, rate, 0.92 * clarinetWeight)
          );
        } else {
          const sq = ctx.createOscillator();
          sq.type = 'square';
          sq.frequency.value = midiToFreq(clarMidi);
          const wLp = ctx.createBiquadFilter();
          wLp.type = 'lowpass';
          wLp.frequency.value = 720 + p.brightness * 900;
          const wg = ctx.createGain();
          wg.gain.value = 0.22 * clarinetWeight;
          sq.connect(wLp).connect(wg).connect(lpf);
          sq.start(now);
          stoppables.push(sq);
          extraNodes.push(wLp, wg);
        }
      }

      // 2b. Dedicated Multi-Formant Ethereal Synth Choir ("Ooh / Aah" 3-Formant Vocal Bank — Moiety Caves, Riven, Richter!)
      if (p.choirMix > 0.03) {
        this.pulseVoice('choirMix', Math.min(1, p.choirMix * 0.96));
        const choirWeight = (p.choirMix * 0.12) * normScale;
        const choirFreq = freq < 145 ? freq * 2 : freq > 560 ? freq * 0.5 : freq;
        const choirMixIn = ctx.createGain();
        choirMixIn.gain.value = 1.0;

        // 3 chorus-detuned warm saw/triangle voices + gentle 4.8Hz vocal vibrato
        const vibLfo = ctx.createOscillator();
        vibLfo.type = 'sine';
        vibLfo.frequency.value = 4.6 + Math.random() * 0.6;
        const vibDepth = ctx.createGain();
        vibDepth.gain.value = 9; // ±9 cents organic choir vibrato
        vibLfo.connect(vibDepth);
        vibLfo.start(now);
        stoppables.push(vibLfo);
        extraNodes.push(vibDepth, choirMixIn);

        for (const [type, det, amp] of [
          ['sawtooth', -7.5, 0.24],
          ['sawtooth', 7.5, 0.24],
          ['triangle', 0, 0.52],
          ['sine', 2.0, 0.34],
        ] as Array<[OscillatorType, number, number]>) {
          const o = ctx.createOscillator();
          o.type = type;
          o.frequency.value = choirFreq;
          o.detune.value = det;
          vibDepth.connect(o.detune);
          const og = ctx.createGain();
          og.gain.value = amp;
          o.connect(og).connect(choirMixIn);
          o.start(now);
          stoppables.push(o);
          extraNodes.push(og);
        }

        // Parallel 3-band velvety cavern vocal formant bank (dark "Ooh" -> warm "Aah" via brightness!)
        const b = p.brightness;
        const formants: Array<[number, number, number]> = [
          [310 + b * 200, 4.0, 1.05],  // F1 deep vocal chest warmth
          [720 + b * 360, 4.8, 0.68],  // F2 dark velvety "Ooh" -> "Aah"
          [2150 + b * 320, 5.8, 0.14], // F3 soft ethereal air (no reedy harshness!)
        ];
        const choirVelvetLp = ctx.createBiquadFilter();
        choirVelvetLp.type = 'lowpass';
        choirVelvetLp.frequency.value = 1650 + b * 950;
        choirVelvetLp.Q.value = 0.6;
        const choirOut = ctx.createGain();
        choirOut.gain.value = Math.min(1.22, choirWeight * 1.22);
        extraNodes.push(choirVelvetLp, choirOut);
        for (const [fHz, q, gAmt] of formants) {
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = fHz;
          bp.Q.value = q;
          const fg = ctx.createGain();
          fg.gain.value = gAmt;
          choirMixIn.connect(bp).connect(fg).connect(choirVelvetLp);
          extraNodes.push(bp, fg);
        }
        choirVelvetLp.connect(choirOut).connect(lpf);
      }

      // 3. Ethereal Bowed Vibraphone & Bowed Wine Glasses halo (CC0 VCSL — Solaris / Riven glow!)
      if (bowedVibeWeight > 0.04 && p.source === 'hybrid' && this.sampleBank.hasAnyBowedVibe()) {
        let vibeMidi = midi;
        while (vibeMidi < 57) vibeMidi += 12;
        while (vibeMidi > 81) vibeMidi -= 12;
        const vibeHit = this.sampleBank.getNearestLoadedZone(BOWED_VIBE_ZONES, vibeMidi);
        if (vibeHit) {
          loopStoppers.push(
            this.startCrossfadedSampleLoop(
              ctx,
              lpf,
              vibeHit.buffer,
              vibeHit.selection.playbackRate,
              0.72 * bowedVibeWeight
            )
          );
        }
      }

      if (
        (p.malletMix > 0.22 || p.shimmer > 0.34) &&
        p.source === 'hybrid' &&
        this.sampleBank.hasAnyGlass()
      ) {
        let glassMidi = midi + 12;
        while (glassMidi < 73) glassMidi += 12;
        while (glassMidi > 88) glassMidi -= 12;
        const glassHit = this.sampleBank.getNearestLoadedZone(GLASS_ZONES, glassMidi);
        if (glassHit) {
          const glassAmt = Math.max(p.malletMix * 0.42, p.shimmer * 0.38) * 0.55;
          const glassLp = ctx.createBiquadFilter();
          glassLp.type = 'lowpass';
          glassLp.frequency.value = 2200 + p.brightness * 2200;
          glassLp.Q.value = 0.6;
          glassLp.connect(lpf);
          extraNodes.push(glassLp);
          loopStoppers.push(
            this.startCrossfadedSampleLoop(
              ctx,
              glassLp,
              glassHit.buffer,
              glassHit.selection.playbackRate,
              glassAmt
            )
          );
        }
      }

      lpf.connect(env).connect(liveScale).connect(pan).connect(bus);
    }

    let stopped = false;
    return {
      midi,
      updateMix: (next: SynthParams) => {
        if (stopped || isSub) return;
        const t = ctx.currentTime;
        const nextEnergy = Math.max(
          next.droneMix * 0.11,
          next.choirMix * 0.11,
          next.clarinetMix * 0.1,
          next.malletMix * 0.05
        );
        const ratio = Math.min(2.0, nextEnergy / initialSustainEnergy);
        liveScale.gain.setTargetAtTime(ratio, t, 0.05);
        const nextCut = 420 + next.brightness * 3000;
        lpf.frequency.setTargetAtTime(nextCut, t, 0.08);
      },
      stop: (relSec: number) => {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        const r = Math.max(0.35, relSec);
        this.safeHoldParam(env.gain, t);
        env.gain.setTargetAtTime(0, t, Math.max(0.06, r / 6.0));

        const end = t + r + 0.16;
        stoppables.forEach((o) => {
          try {
            o.stop(end);
          } catch {
            // ignore
          }
        });
        window.setTimeout(() => {
          loopStoppers.forEach((fn) => fn());
          try {
            env.disconnect();
            pan.disconnect();
            lpf.disconnect();
            extraNodes.forEach((n) => n.disconnect());
          } catch {
            // ignore
          }
        }, (r + 0.24) * 1000);
      },
    };
  }

  /**
   * Triggers a warm, mellow rubber-mallet Solaris Tenor Steelpan + soft woody Marimba under-anchor.
   * Restored to natural studio warmth (no honky 680Hz peak!) with gentle 360Hz bowl warmth and
   * smooth 1450–2500Hz low-pass sweep so it sings like Cliff Martinez's Solaris score.
   */
  triggerMalletNote(midi: number, velocity = 0.62): void {
    if (!this.ctx || !this.voiceBus) return;
    const p = this.params;
    if (p.malletMix <= 0.015) return;
    this.pulseVoice('malletMix', Math.min(1, p.malletMix * velocity * 1.15));

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vel = Math.max(0.2, Math.min(1, velocity));

    // Low bass pulse (MIDI < 55 — Cliff Martinez woody muted bass-marimba pulse)
    if (midi < 55 && p.source === 'hybrid' && this.sampleBank.hasAnyMarimba()) {
      let marMidi = midi;
      while (marMidi < 48) marMidi += 12;
      const marHit = this.sampleBank.getNearestLoadedZone(MARIMBA_ZONES, marMidi);
      if (marHit) {
        const src = ctx.createBufferSource();
        src.buffer = marHit.buffer;
        src.playbackRate.value = marHit.selection.playbackRate * Math.pow(2, (Math.random() * 2 - 1) / 1200);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 500 + p.brightness * 420;
        const g = ctx.createGain();
        const dur = Math.min(1.5, marHit.buffer.duration / marHit.selection.playbackRate - 0.04);
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(p.malletMix * 0.56 * vel, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0004, now + Math.max(0.14, dur - 0.04));
        g.gain.linearRampToValueAtTime(0, now + dur);
        const pan = ctx.createStereoPanner();
        pan.pan.value = (Math.random() - 0.5) * 0.28;
        src.connect(lp).connect(g).connect(pan).connect(this.voiceBus);
        src.start(now);
        src.stop(now + dur + 0.03);
        window.setTimeout(() => {
          lp.disconnect();
          g.disconnect();
          pan.disconnect();
        }, (dur + 0.16) * 1000);
        return;
      }
    }

    // 1. Natural Warm Studio Rubber-Mallet Solaris Tenor Steelpan (82%) + Soft Woody Marimba Anchor (18%)
    let panMidi = midi;
    while (panMidi < 58) panMidi += 12;
    while (panMidi > 80) panMidi -= 12;
    const steelHit =
      p.source === 'hybrid' && this.sampleBank.hasAnySteelpan()
        ? this.sampleBank.getNearestLoadedZone(STEELPAN_ZONES, panMidi)
        : null;

    if (steelHit) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-0.56, Math.min(0.56, ((panMidi - 67) / 16) * 0.68));

      const src = ctx.createBufferSource();
      src.buffer = steelHit.buffer;
      const humanDetune = Math.pow(2, (Math.random() * 2.6 - 1.3) / 1200);
      src.playbackRate.value = steelHit.selection.playbackRate * humanDetune;

      // Natural warm liquid lowpass (no nasal 680Hz boost!) — lets the organic steel drum harmonics sing cleanly
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      const cut = 1450 + p.brightness * 1050 + vel * 180;
      lp.frequency.setValueAtTime(Math.min(2750, cut * 1.06), now);
      lp.frequency.exponentialRampToValueAtTime(Math.max(820, cut * 0.66), now + 0.9);
      lp.Q.value = 0.58;

      const warmBody = ctx.createBiquadFilter();
      warmBody.type = 'peaking';
      warmBody.frequency.value = 360;
      warmBody.Q.value = 0.9;
      warmBody.gain.value = 1.6;

      const g = ctx.createGain();
      const dur = Math.min(2.0, Math.max(0.45, steelHit.buffer.duration / steelHit.selection.playbackRate - 0.05));
      const amp = p.malletMix * 0.6 * vel;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.009);
      g.gain.exponentialRampToValueAtTime(0.0004, now + Math.max(0.22, dur - 0.05));
      g.gain.linearRampToValueAtTime(0, now + dur);

      src.connect(lp).connect(warmBody).connect(g).connect(pan).connect(this.voiceBus);
      src.start(now, 0);
      src.stop(now + dur + 0.03);

      // Subtle warm woody Marimba under-anchor (18%) rounding out the rubber mallet body
      let mCleanup = 0;
      if (this.sampleBank.hasAnyMarimba() && panMidi <= 71) {
        const marHit = this.sampleBank.getNearestLoadedZone(MARIMBA_ZONES, panMidi);
        if (marHit) {
          const mSrc = ctx.createBufferSource();
          mSrc.buffer = marHit.buffer;
          mSrc.playbackRate.value = marHit.selection.playbackRate * humanDetune;
          const mLp = ctx.createBiquadFilter();
          mLp.type = 'lowpass';
          mLp.frequency.value = 620 + p.brightness * 360;
          const mg = ctx.createGain();
          const mDur = Math.min(1.05, marHit.buffer.duration / marHit.selection.playbackRate - 0.04);
          mg.gain.setValueAtTime(0, now);
          mg.gain.linearRampToValueAtTime(p.malletMix * 0.16 * vel, now + 0.008);
          mg.gain.exponentialRampToValueAtTime(0.0004, now + Math.max(0.12, mDur - 0.04));
          mg.gain.linearRampToValueAtTime(0, now + mDur);
          mSrc.connect(mLp).connect(mg).connect(pan);
          mSrc.start(now);
          mSrc.stop(now + mDur + 0.03);
          mCleanup = mDur;
          window.setTimeout(() => {
            mLp.disconnect();
            mg.disconnect();
          }, (mDur + 0.16) * 1000);
        }
      }

      window.setTimeout(() => {
        lp.disconnect();
        warmBody.disconnect();
        g.disconnect();
        pan.disconnect();
      }, (Math.max(dur, mCleanup) + 0.18) * 1000);
      return;
    }

    // Pure-synth / pre-decode modal steelpan fallback (kept warm & damped)
    triggerSteelpanNote(
      ctx,
      this.voiceBus,
      panMidi,
      vel,
      p.malletMix * 0.6,
      Math.min(0.45, p.brightness),
      p.release,
      this.hammerBuf
    );
  }

  /**
   * Triggers either:
   *  - Short, dry, warm-fuzzy muted Metallic Bar / electric kalimba tap (`drive > 0.15`, Cliff Martinez First Sleep 0:30!),
   *    routed through dry-forward `percBus` with a tight 0.30–0.44s decay & warm 1680Hz post-fuzz LPF, OR
   *  - Delicate clean crystal Glockenspiel starlight shimmer (`drive <= 0.15`, First Sleep 0:00 & 2:25!).
   * Directly controlled by the transparent `bellMix` slider.
   */
  triggerGlockNote(midi: number, velocity = 0.62, drive = 0.55): void {
    if (!this.ctx || !this.voiceBus) return;
    const p = this.params;
    if (p.bellMix <= 0.015) return;
    this.pulseVoice('bellMix', Math.min(1, p.bellMix * velocity * 1.1));

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vel = Math.max(0.15, Math.min(1, velocity));

    // A. Short, dry, warm-fuzzy muted Metallic Bar / electric kalimba tap (Solaris 0:30!)
    if (drive > 0.15 && p.source === 'hybrid' && this.sampleBank.hasAnyVibe()) {
      let vMidi = midi;
      while (vMidi > 76) vMidi -= 12;
      while (vMidi < 60) vMidi += 12;
      const hit = this.sampleBank.getNearestLoadedZone(VIBE_ZONES, vMidi);
      if (hit) {
        const src = ctx.createBufferSource();
        src.buffer = hit.buffer;
        src.playbackRate.value = hit.selection.playbackRate * Math.pow(2, (Math.random() * 2.2 - 1.1) / 1200);

        // Warm analog overdrive for muted metallic rasp without harsh top-end shriek
        const preDrive = ctx.createGain();
        preDrive.gain.value = 1.2 + Math.max(0, Math.min(1, drive)) * 2.8;
        const shaper = ctx.createWaveShaper();
        shaper.curve = makeFixedTapeCurve(1024);
        shaper.oversample = '2x';

        // Warm 1720Hz post-shaper lowpass keeps fuzz velvety & woody while cutting cleanly over steelpan!
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1720 + p.brightness * 640;
        lp.Q.value = 0.65;

        const body = ctx.createBiquadFilter();
        body.type = 'peaking';
        body.frequency.value = 960;
        body.Q.value = 1.0;
        body.gain.value = 3.2;

        // Very short, tight muted-bar decay (0.30–0.44s) routed through dry-forward percBus!
        const g = ctx.createGain();
        const dur = Math.min(0.44, Math.max(0.28, 0.32 + vel * 0.12));
        const amp = p.bellMix * 0.34 * vel;
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(amp, now + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0005, now + dur - 0.035);
        g.gain.linearRampToValueAtTime(0, now + dur);

        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.max(-0.54, Math.min(0.54, ((vMidi - 68) / 12) * 0.62));

        src
          .connect(preDrive)
          .connect(shaper)
          .connect(body)
          .connect(lp)
          .connect(g)
          .connect(pan)
          .connect(this.percBus ?? this.voiceBus);
        src.start(now);
        src.stop(now + dur + 0.04);
        window.setTimeout(() => {
          preDrive.disconnect();
          shaper.disconnect();
          body.disconnect();
          lp.disconnect();
          g.disconnect();
          pan.disconnect();
        }, (dur + 0.2) * 1000);
        return;
      }
    }

    // B. Delicate clean crystal Glockenspiel starlight (First Sleep 0:00 & 2:25 gentle high chimes)
    let gMidi = midi;
    while (gMidi < 76) gMidi += 12;
    while (gMidi > 91) gMidi -= 12;
    const hit =
      p.source === 'hybrid' && this.sampleBank.hasAnyGlock()
        ? this.sampleBank.getNearestLoadedZone(GLOCK_ZONES, gMidi)
        : null;

    if (hit) {
      const src = ctx.createBufferSource();
      src.buffer = hit.buffer;
      src.playbackRate.value = hit.selection.playbackRate;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2400 + p.brightness * 1000;
      const g = ctx.createGain();
      const dur = Math.min(1.9, Math.max(0.5, hit.buffer.duration / hit.selection.playbackRate - 0.04));
      const amp = p.bellMix * 0.16 * vel;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0004, now + Math.max(0.2, dur - 0.05));
      g.gain.linearRampToValueAtTime(0, now + dur);
      const pan = ctx.createStereoPanner();
      pan.pan.value = (Math.random() - 0.5) * 0.5;
      src.connect(lp).connect(g).connect(pan).connect(this.voiceBus);
      src.start(now);
      src.stop(now + dur + 0.04);
      window.setTimeout(() => {
        lp.disconnect();
        g.disconnect();
        pan.disconnect();
      }, (dur + 0.2) * 1000);
      return;
    }

    this.triggerChimeNote(gMidi - 12, vel * 0.7);
  }

  /**
   * Triggers a dry, crisp, hollow Rosewood Xylophone knock (VCSL Medium Mallets, CC0-1.0) routed through
   * the dry-forward `percBus` (direct + crisp stereo cavern echo, minimal reverb smear!) so Robyn Miller's
   * Moiety Caves & Riven wooden percussion cuts unmistakably over the ethereal synth choir!
   */
  triggerWoodXyloNote(midi: number, velocity = 0.62): void {
    if (!this.ctx || !this.voiceBus) return;
    const p = this.params;
    if (p.xyloMix <= 0.015) return;
    this.pulseVoice('xyloMix', Math.min(1, p.xyloMix * velocity * 1.15));

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vel = Math.max(0.18, Math.min(1, velocity));

    // Mid-high wooden xylophone (>= MIDI 64) uses dry VCSL Rosewood Xylophone; lower knocks use crisp Marimba
    const useXylo = midi >= 64 && p.source === 'hybrid' && this.sampleBank.hasAnyXylo();
    const hit = useXylo
      ? this.sampleBank.getNearestLoadedZone(XYLO_ZONES, Math.min(88, midi))
      : p.source === 'hybrid' && this.sampleBank.hasAnyMarimba()
        ? this.sampleBank.getNearestLoadedZone(MARIMBA_ZONES, Math.max(50, Math.min(76, midi)))
        : null;

    if (hit) {
      const src = ctx.createBufferSource();
      src.buffer = hit.buffer;
      src.playbackRate.value = hit.selection.playbackRate * Math.pow(2, (Math.random() * 2.8 - 1.4) / 1200);

      const woodKnock = ctx.createBiquadFilter();
      woodKnock.type = 'peaking';
      woodKnock.frequency.value = 1180;
      woodKnock.Q.value = 1.25;
      woodKnock.gain.value = 3.0;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2600 + p.brightness * 1800;
      lp.Q.value = 0.6;

      const g = ctx.createGain();
      const dur = Math.min(0.36, Math.max(0.2, hit.buffer.duration / hit.selection.playbackRate - 0.03));
      const amp = p.xyloMix * 0.68 * vel;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0005, now + dur - 0.03);
      g.gain.linearRampToValueAtTime(0, now + dur);

      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-0.74, Math.min(0.74, ((midi - 68) / 12) * 0.72 + (Math.random() - 0.5) * 0.24));

      src
        .connect(woodKnock)
        .connect(lp)
        .connect(g)
        .connect(pan)
        .connect(this.percBus ?? this.voiceBus);
      src.start(now);
      src.stop(now + dur + 0.03);
      window.setTimeout(() => {
        woodKnock.disconnect();
        lp.disconnect();
        g.disconnect();
        pan.disconnect();
      }, (dur + 0.18) * 1000);
      return;
    }

    // Pure-synth hollow wood knock fallback
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(p.xyloMix * 0.35 * vel, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0004, now + 0.22);
    g.gain.linearRampToValueAtTime(0, now + 0.24);
    osc.connect(g).connect(this.percBus ?? this.voiceBus);
    osc.start(now);
    osc.stop(now + 0.26);
    window.setTimeout(() => g.disconnect(), 360);
  }

  /**
   * Triggers a clear, expressive soaring Chamber Violin phrase swell (First Sleep 1:30 & 2:02, Atomos I climax, Dead Texan).
   */
  triggerSoaringViolinNote(midi: number, velocity = 0.68, durSec = 3.6): void {
    if (!this.ctx || !this.voiceBus) return;
    const p = this.params;
    if (p.droneMix <= 0.03) return;
    this.pulseVoice('droneMix', Math.min(1, p.droneMix * velocity * 1.1));

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vel = Math.max(0.18, Math.min(1, velocity));
    let vMidi = midi;
    while (vMidi < 60) vMidi += 12;
    while (vMidi > 86) vMidi -= 12;

    const hit =
      p.source === 'hybrid' && this.sampleBank.hasAnyViolin()
        ? this.sampleBank.getNearestLoadedZone(VIOLIN_ZONES, vMidi)
        : null;
    if (!hit) return;

    const src = ctx.createBufferSource();
    src.buffer = hit.buffer;
    src.playbackRate.value = hit.selection.playbackRate * Math.pow(2, (Math.random() * 2.5 - 1.25) / 1200);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2050 + p.brightness * 2500;
    lp.Q.value = 0.62;

    const dur = Math.min(Math.max(1.2, durSec), Math.max(1.2, hit.buffer.duration / hit.selection.playbackRate - 0.1));
    const atk = Math.min(0.88, dur * 0.32);
    const rel = Math.min(1.05, dur * 0.35);
    const amp = p.droneMix * 0.32 * vel;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(amp, now + atk);
    g.gain.setValueAtTime(amp * 0.92, now + Math.max(atk, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0004, now + Math.max(atk + 0.1, dur - 0.05));
    g.gain.linearRampToValueAtTime(0, now + dur);

    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.55, Math.min(0.55, (Math.random() - 0.5) * 0.7));

    src.connect(lp).connect(g).connect(pan).connect(this.stringsBus ?? this.voiceBus);
    src.start(now, 0.12);
    src.stop(now + dur + 0.05);
    window.setTimeout(() => {
      lp.disconnect();
      g.disconnect();
      pan.disconnect();
    }, (dur + 0.2) * 1000);
  }

  /**
   * Triggers realistic multi-player Bowed Orchestral String Tremolo using TWO desynchronized bowers
   * (`10.4–12.2 Hz` left & `13.2–15.4 Hz` right, natural ±22% bow-reversal AM, subtle ±280Hz bow-pressure
   * filter ripple, and 5.3 Hz expressive vibrato) — zero helicopter synth artifact!
   */
  triggerTremoloStrings(midi: number, velocity = 0.72, durSec = 4.2): void {
    if (!this.ctx || !this.voiceBus) return;
    const p = this.params;
    if (p.droneMix <= 0.03) return;
    this.pulseVoice('droneMix', Math.min(1, p.droneMix * velocity * 1.18));

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vel = Math.max(0.18, Math.min(1, velocity));
    const dur = Math.max(1.4, Math.min(7.5, durSec));

    const zoneHit =
      p.source === 'hybrid'
        ? (midi >= 65 ? this.sampleBank.getNearestLoadedZone(VIOLIN_ZONES, Math.min(84, midi)) : null) ??
          (midi >= 53 ? this.sampleBank.getNearestLoadedZone(VIOLA_ZONES, midi) : null) ??
          this.sampleBank.getNearestLoadedZone(CELLO_ZONES, Math.max(36, midi))
        : null;

    const cleanupNodes: AudioNode[] = [];
    const stoppables: AudioScheduledSourceNode[] = [];
    const basePan = Math.max(-0.36, Math.min(0.36, ((midi - 62) / 18) * 0.42));

    // Spawn 2 desynchronized ensemble bowers so their rapid bow strokes shimmer like a real string section!
    const players = [
      { tremRate: 10.4 + Math.random() * 1.8, vibRate: 5.1 + Math.random() * 0.4, detCents: -6.5, panOff: -0.22, startOff: 0.14 },
      { tremRate: 13.2 + Math.random() * 2.2, vibRate: 5.5 + Math.random() * 0.4, detCents: 6.5, panOff: 0.22, startOff: 0.42 },
    ];

    for (const pl of players) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      const baseCut = (midi >= 65 ? 2350 : 1480) + p.brightness * 2100;
      lp.frequency.value = baseCut;
      lp.Q.value = 0.68;

      const rosinPeak = ctx.createBiquadFilter();
      rosinPeak.type = 'peaking';
      rosinPeak.frequency.value = midi >= 65 ? 1900 : 1200;
      rosinPeak.Q.value = 1.05;
      rosinPeak.gain.value = 2.2;

      const tremLfo = ctx.createOscillator();
      tremLfo.type = 'sine';
      tremLfo.frequency.value = pl.tremRate;

      // Natural orchestral bow-reversal modulation (0.56..1.00 — agitated & realistic, NEVER helicopter chop!)
      const tremAmpGain = ctx.createGain();
      tremAmpGain.gain.value = 0.78;
      const tremAmpDepth = ctx.createGain();
      tremAmpDepth.gain.value = 0.22;
      tremLfo.connect(tremAmpDepth).connect(tremAmpGain.gain);

      const tremFilterDepth = ctx.createGain();
      tremFilterDepth.gain.value = 280;
      tremLfo.connect(tremFilterDepth).connect(lp.frequency);

      const vibLfo = ctx.createOscillator();
      vibLfo.type = 'sine';
      vibLfo.frequency.value = pl.vibRate;

      const env = ctx.createGain();
      const atk = Math.min(0.72, dur * 0.22);
      const rel = Math.min(1.1, dur * 0.32);
      const amp = p.droneMix * 0.24 * vel;
      env.gain.setValueAtTime(0, now);
      env.gain.linearRampToValueAtTime(amp, now + atk);
      env.gain.setValueAtTime(amp * 0.94, now + Math.max(atk, dur - rel));
      env.gain.exponentialRampToValueAtTime(0.0004, now + Math.max(atk + 0.1, dur - 0.05));
      env.gain.linearRampToValueAtTime(0, now + dur);

      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-0.68, Math.min(0.68, basePan + pl.panOff));

      cleanupNodes.push(lp, rosinPeak, tremAmpGain, tremAmpDepth, tremFilterDepth, env, pan);
      stoppables.push(tremLfo, vibLfo);

      if (zoneHit) {
        const src = ctx.createBufferSource();
        src.buffer = zoneHit.buffer;
        src.loop = true;
        const bufDur = zoneHit.buffer.duration;
        src.loopStart = Math.min(0.45, bufDur * 0.18);
        src.loopEnd = Math.max(src.loopStart + 0.35, bufDur - 0.45);
        src.playbackRate.value = zoneHit.selection.playbackRate * Math.pow(2, pl.detCents / 1200);

        const vibDepth = ctx.createGain();
        vibDepth.gain.value = 15;
        vibLfo.connect(vibDepth).connect(src.detune);
        cleanupNodes.push(vibDepth);

        src.connect(rosinPeak);
        src.start(now, Math.min(pl.startOff, bufDur * 0.22));
        src.stop(now + dur + 0.06);
        stoppables.push(src);
      }

      // Soft band-limited rosin hair core (9% blend in hybrid) adds subtle bow bite without synth buzz
      const bowOsc = ctx.createOscillator();
      bowOsc.type = 'sawtooth';
      bowOsc.frequency.value = midiToFreq(midi);
      bowOsc.detune.value = pl.detCents;
      const vibOscDepth = ctx.createGain();
      vibOscDepth.gain.value = 15;
      vibLfo.connect(vibOscDepth).connect(bowOsc.detune);
      const bowHp = ctx.createBiquadFilter();
      bowHp.type = 'highpass';
      bowHp.frequency.value = 320;
      const bowGain = ctx.createGain();
      bowGain.gain.value = zoneHit ? 0.09 : 0.34;
      bowOsc.connect(bowHp).connect(bowGain).connect(rosinPeak);
      bowOsc.start(now);
      bowOsc.stop(now + dur + 0.06);
      cleanupNodes.push(vibOscDepth, bowHp, bowGain);
      stoppables.push(bowOsc);

      rosinPeak.connect(lp).connect(tremAmpGain).connect(env).connect(pan).connect(this.stringsBus ?? this.voiceBus);
      tremLfo.start(now);
      vibLfo.start(now);
      tremLfo.stop(now + dur + 0.08);
      vibLfo.stop(now + dur + 0.08);
    }

    window.setTimeout(() => {
      cleanupNodes.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      });
    }, (dur + 0.25) * 1000);
  }

  /**
   * Triggers a single sparse cavernous Hand Chime / glass droplet (Robyn Miller Riven — Catherine's Theme).
   */
  triggerChimeNote(midi: number, velocity = 0.45): void {
    if (!this.ctx || !this.voiceBus) return;
    const p = this.params;
    const chimeMix = Math.max(p.bellMix, p.malletMix * 0.45);
    if (chimeMix <= 0.015) return;
    this.pulseVoice(p.bellMix >= p.malletMix * 0.45 ? 'bellMix' : 'malletMix', Math.min(1, chimeMix * velocity * 0.95));

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vel = Math.max(0.15, Math.min(1, velocity));
    let chMidi = midi;
    while (chMidi < 60) chMidi += 12;
    while (chMidi > 78) chMidi -= 12;

    const chHit =
      p.source === 'hybrid' && this.sampleBank.hasAnyChime()
        ? this.sampleBank.getNearestLoadedZone(CHIME_ZONES, chMidi)
        : null;

    if (chHit) {
      const src = ctx.createBufferSource();
      src.buffer = chHit.buffer;
      src.playbackRate.value = chHit.selection.playbackRate * Math.pow(2, (Math.random() * 2 - 1) / 1200);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1250 + p.brightness * 1200;
      const g = ctx.createGain();
      const dur = Math.min(4.2, Math.max(0.6, chHit.buffer.duration / chHit.selection.playbackRate - 0.05));
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(chimeMix * 0.44 * vel, now + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0004, now + Math.max(0.2, dur - 0.06));
      g.gain.linearRampToValueAtTime(0, now + dur);
      const pan = ctx.createStereoPanner();
      pan.pan.value = (Math.random() - 0.5) * 0.85;
      src.connect(lp).connect(g).connect(pan).connect(this.voiceBus);
      src.start(now);
      src.stop(now + dur + 0.04);
      window.setTimeout(() => {
        lp.disconnect();
        g.disconnect();
        pan.disconnect();
      }, (dur + 0.2) * 1000);
      return;
    }

    // Soft glass bell synth fallback
    const freq = midiToFreq(chMidi);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(chimeMix * 0.22 * vel, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0004, now + 2.8);
    g.gain.linearRampToValueAtTime(0, now + 2.9);
    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 0.7;
    o.connect(g).connect(pan).connect(this.voiceBus);
    o.start(now);
    o.stop(now + 2.95);
    window.setTimeout(() => {
      g.disconnect();
      pan.disconnect();
    }, 3100);
  }

  /**
   * Triggers a warm Clean Studio Electric Guitar (CC0 Karoryfer Emilyguitar) through our Stereo Modulated Chorus!
   * Supports fingerpicking (`swelled = false`), Hammock volume-pedal swells (`swelled = true`),
   * and expressive Helios slide/bend glides (`bendFromMidi`).
   */
  triggerPluckNote(midi: number, velocity = 0.6, swelled = false, bendFromMidi?: number): void {
    if (!this.ctx || !this.voiceBus) return;
    const p = this.params;
    if (p.pluckMix <= 0.015) return;
    this.pulseVoice('pluckMix', Math.min(1, p.pluckMix * velocity * 1.15));

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vel = Math.max(0.15, Math.min(1, velocity));
    let pluckMidi = midi;
    while (pluckMidi < 40) pluckMidi += 12;
    while (pluckMidi > 74) pluckMidi -= 12;

    const targetBus = this.guitarChorusIn ?? this.voiceBus;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.58, Math.min(0.58, ((pluckMidi - 56) / 20) * 0.68));

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    const cut = (swelled ? 1250 : 1400) + p.brightness * 2100 + vel * 380;
    lpf.frequency.setValueAtTime(Math.min(4600, cut * (swelled ? 0.88 : 1.12)), now);
    lpf.frequency.exponentialRampToValueAtTime(Math.max(480, cut * 0.52), now + (swelled ? 3.6 : 2.2));
    lpf.Q.value = 0.68;

    // 1. Primary: Real Clean Hollow-Body Electric Guitar (CC0 Karoryfer Emilyguitar) through Stereo Chorus
    const guitarHit =
      p.source === 'hybrid' && this.sampleBank.hasAnyEGuitar()
        ? this.sampleBank.getNearestLoadedZone(EGUITAR_ZONES, pluckMidi)
        : null;

    if (guitarHit) {
      const src = ctx.createBufferSource();
      src.buffer = guitarHit.buffer;
      const targetRate = guitarHit.selection.playbackRate * Math.pow(2, (Math.random() * 2.2 - 1.1) / 1200);
      if (bendFromMidi !== undefined && bendFromMidi !== pluckMidi) {
        const startRatio = Math.pow(2, (bendFromMidi - pluckMidi) / 12);
        src.playbackRate.setValueAtTime(Math.max(0.5, targetRate * startRatio), now);
        src.playbackRate.exponentialRampToValueAtTime(targetRate, now + 0.16);
      } else {
        src.playbackRate.value = targetRate;
      }

      // Warm hollow-body resonance around 210Hz
      const bodyEq = ctx.createBiquadFilter();
      bodyEq.type = 'peaking';
      bodyEq.frequency.value = 210;
      bodyEq.Q.value = 1.0;
      bodyEq.gain.value = 2.2 + p.warmth * 2.2;

      const env = ctx.createGain();
      const amp = p.pluckMix * (swelled ? 0.56 : 0.58) * vel;
      const maxDur = Math.max(0.6, guitarHit.buffer.duration / targetRate - 0.08);
      const decay = Math.min(maxDur, swelled ? 4.8 : 3.2 + p.release * 0.14);
      const atk = swelled ? (bendFromMidi !== undefined ? 0.18 : Math.min(1.15, decay * 0.36)) : 0.016;

      env.gain.setValueAtTime(0, now);
      env.gain.linearRampToValueAtTime(amp, now + atk);
      env.gain.exponentialRampToValueAtTime(0.0004, now + Math.max(atk + 0.2, decay - 0.06));
      env.gain.linearRampToValueAtTime(0, now + decay);

      src.connect(lpf).connect(bodyEq).connect(env).connect(pan).connect(targetBus);
      src.start(now, swelled && bendFromMidi === undefined ? 0.08 : 0.01);
      src.stop(now + decay + 0.04);
      window.setTimeout(() => {
        lpf.disconnect();
        bodyEq.disconnect();
        env.disconnect();
        pan.disconnect();
      }, (decay + 0.2) * 1000);
      return;
    }

    // 2. Fallback: Concert Harp if electric guitar zones haven't decoded yet
    const harpHit = p.source === 'hybrid' ? this.sampleBank.getNearestLoadedZone(HARP_ZONES, pluckMidi) : null;
    if (harpHit) {
      const src = ctx.createBufferSource();
      src.buffer = harpHit.buffer;
      src.playbackRate.value = harpHit.selection.playbackRate * Math.pow(2, (Math.random() * 2 - 1) / 1200);

      const env = ctx.createGain();
      const amp = p.pluckMix * 0.42 * vel;
      const maxDur = Math.max(0.4, harpHit.buffer.duration / harpHit.selection.playbackRate - 0.06);
      const decay = Math.min(maxDur, 2.8 + p.release * 0.16);
      const atk = swelled ? 0.65 : 0.012;
      env.gain.setValueAtTime(0, now);
      env.gain.linearRampToValueAtTime(amp, now + atk);
      env.gain.exponentialRampToValueAtTime(0.0004, now + Math.max(atk + 0.15, decay - 0.05));
      env.gain.linearRampToValueAtTime(0, now + decay);

      src.connect(lpf).connect(env).connect(pan).connect(targetBus);
      src.start(now);
      src.stop(now + decay + 0.03);
      window.setTimeout(() => {
        lpf.disconnect();
        env.disconnect();
        pan.disconnect();
      }, (decay + 0.18) * 1000);
      return;
    }

    // 3. Pure-synth warm damped ambient guitar fallback
    const freq = midiToFreq(pluckMidi);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = freq * 2;

    const env = ctx.createGain();
    const amp = p.pluckMix * 0.24 * vel;
    const decay = swelled ? 3.2 : 2.2;
    const atk = swelled ? 0.65 : 0.012;
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(amp, now + atk);
    env.gain.exponentialRampToValueAtTime(0.0004, now + decay - 0.04);
    env.gain.linearRampToValueAtTime(0, now + decay);

    const g2 = ctx.createGain();
    g2.gain.value = 0.26;

    osc.connect(lpf);
    osc2.connect(g2).connect(lpf);
    lpf.connect(env).connect(pan).connect(targetBus);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + decay + 0.03);
    osc2.stop(now + decay + 0.03);
    window.setTimeout(() => {
      g2.disconnect();
      lpf.disconnect();
      env.disconnect();
      pan.disconnect();
    }, (decay + 0.2) * 1000);
  }

  /**
   * Synthesized Deep Cavern Percussion Drum & Low Tom (Robyn Miller — Moiety Caves 1:40, Atrus' Theme, Gateroom).
   * Layered pitch-dropping membrane (`132 Hz → 46 Hz`), resonant wooden cavern shell (`148 Hz`),
   * and damped felt mallet beater burst, routed through dry-forward `percBus` so it hits cleanly
   * without dissolving into blurry reverb mud! Controlled directly by the live `percMix` slider.
   */
  private triggerDustyPulse(midi: number, velocity = 0.52): void {
    if (!this.ctx || !this.voiceBus) return;
    const p = this.params;
    if (p.percMix <= 0.015) return;
    this.pulseVoice('percMix', Math.min(1, p.percMix * velocity * 1.2));

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vel = Math.max(0.14, Math.min(1.0, velocity));
    const targetBus = this.percBus ?? this.voiceBus;
    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 0.34;

    if (midi < 48) {
      // Deep Resonant Stone Cavern Drum / Taiko-like low membrane thud
      const pitchShift = Math.pow(2, (midi - 36) / 12);
      const startHz = Math.min(172, Math.max(88, 118 * pitchShift));
      const endHz = Math.min(64, Math.max(35, 41 * pitchShift));
      const tailDur = 0.96 + vel * 0.36;

      // 1. Sub membrane fundamental (deep dark pitch drop)
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(startHz, now);
      subOsc.frequency.exponentialRampToValueAtTime(endHz, now + 0.12);
      const subG = ctx.createGain();
      subG.gain.setValueAtTime(0, now);
      subG.gain.linearRampToValueAtTime(p.percMix * 0.76 * vel, now + 0.006);
      subG.gain.exponentialRampToValueAtTime(0.0005, now + tailDur - 0.04);
      subG.gain.linearRampToValueAtTime(0, now + tailDur);

      // 2. Hollow wooden/stone drum shell body resonance (~134Hz triangle + bandpass)
      const bodyOsc = ctx.createOscillator();
      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(startHz * 1.44, now);
      bodyOsc.frequency.exponentialRampToValueAtTime(endHz * 2.1, now + 0.08);
      const bodyBp = ctx.createBiquadFilter();
      bodyBp.type = 'bandpass';
      bodyBp.frequency.value = Math.min(230, 134 * pitchShift);
      bodyBp.Q.value = 1.65;
      const bodyG = ctx.createGain();
      bodyG.gain.setValueAtTime(0, now);
      bodyG.gain.linearRampToValueAtTime(p.percMix * 0.44 * vel, now + 0.004);
      bodyG.gain.exponentialRampToValueAtTime(0.0005, now + tailDur * 0.65);
      bodyG.gain.linearRampToValueAtTime(0, now + tailDur * 0.7);

      subOsc.connect(subG).connect(pan);
      bodyOsc.connect(bodyBp).connect(bodyG).connect(pan);
      pan.connect(targetBus);

      // Parallel dark cavern boom send into voiceBus so the low stone drum rings naturally in the cave without smearing the attack!
      let caveSend: GainNode | null = null;
      if (this.voiceBus && targetBus !== this.voiceBus) {
        caveSend = ctx.createGain();
        caveSend.gain.value = 0.36;
        pan.connect(caveSend).connect(this.voiceBus);
      }

      // 3. Soft damped felt beater strike transient (20ms)
      let beatBp: BiquadFilterNode | null = null;
      let beatG: GainNode | null = null;
      if (this.hammerBuf) {
        const beatSrc = ctx.createBufferSource();
        beatSrc.buffer = this.hammerBuf;
        beatBp = ctx.createBiquadFilter();
        beatBp.type = 'bandpass';
        beatBp.frequency.value = 300 + vel * 200;
        beatBp.Q.value = 1.1;
        beatG = ctx.createGain();
        beatG.gain.setValueAtTime(0, now);
        beatG.gain.linearRampToValueAtTime(p.percMix * 0.36 * vel, now + 0.003);
        beatG.gain.exponentialRampToValueAtTime(0.0004, now + 0.045);
        beatSrc.connect(beatBp).connect(beatG).connect(pan);
        beatSrc.start(now);
      }

      subOsc.start(now);
      bodyOsc.start(now);
      subOsc.stop(now + tailDur + 0.04);
      bodyOsc.stop(now + tailDur * 0.72);
      window.setTimeout(() => {
        subG.disconnect();
        bodyBp.disconnect();
        bodyG.disconnect();
        caveSend?.disconnect();
        beatBp?.disconnect();
        beatG?.disconnect();
        pan.disconnect();
      }, (tailDur + 0.2) * 1000);
    } else {
      // Muted hollow wooden rim / mid-tom pulse
      const tomHz = Math.min(260, Math.max(92, midiToFreq(midi)));
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(tomHz * 1.45, now);
      osc.frequency.exponentialRampToValueAtTime(tomHz, now + 0.06);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 620 + p.brightness * 420;
      const g = ctx.createGain();
      const dur = 0.42;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(p.percMix * 0.46 * vel, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0005, now + dur - 0.03);
      g.gain.linearRampToValueAtTime(0, now + dur);
      osc.connect(lp).connect(g).connect(pan).connect(targetBus);
      osc.start(now);
      osc.stop(now + dur + 0.03);
      window.setTimeout(() => {
        lp.disconnect();
        g.disconnect();
        pan.disconnect();
      }, (dur + 0.18) * 1000);
    }
  }

  /** Triggers a click-free felt upright piano note (CC0 Knight Upright in Hybrid mode, modal in Pure Synth). */
  triggerPianoNote(midi: number, velocity = 0.65): void {
    if (!this.ctx || !this.voiceBus) return;
    const p = this.params;
    if (p.pianoMix <= 0.01) return;
    this.pulseVoice('pianoMix', Math.min(1, p.pianoMix * velocity * 1.15));

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vel = Math.max(0.15, Math.min(1, velocity));

    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.65, Math.min(0.65, (midi - 60) / 30));

    if (this.foleyBus && p.foley > 0.02) {
      this.foley.triggerKeyDown(ctx, this.foleyBus, midi, vel, p.foley, p.felt);
    }

    const pianoHit = p.source === 'hybrid' ? this.sampleBank.getNearestLoadedZone(PIANO_ZONES, midi) : null;

    if (pianoHit) {
      const src = ctx.createBufferSource();
      src.buffer = pianoHit.buffer;
      const detuneRatio = Math.pow(2, (Math.random() * 2.4 - 1.2) / 1200);
      src.playbackRate.value = pianoHit.selection.playbackRate * detuneRatio;

      const feltFilter = ctx.createBiquadFilter();
      feltFilter.type = 'lowpass';
      const openCutoff = 480 + p.felt * 3200 + vel * 1100;
      feltFilter.frequency.setValueAtTime(Math.min(6800, openCutoff * 1.35), now);
      feltFilter.frequency.exponentialRampToValueAtTime(Math.max(280, openCutoff * 0.52), now + 2.2);
      feltFilter.Q.value = 0.65;

      const woodBody = ctx.createBiquadFilter();
      woodBody.type = 'peaking';
      woodBody.frequency.value = 225;
      woodBody.Q.value = 1.1;
      woodBody.gain.value = 1.2 + (1 - p.felt) * 2.8;

      const env = ctx.createGain();
      const targetAmp = p.pianoMix * 0.48 * vel;
      const attackSoft = 0.006 + (1 - p.felt) * 0.016;
      const maxBufDur = Math.max(0.4, pianoHit.buffer.duration / pianoHit.selection.playbackRate - 0.06);
      const decayDur = Math.min(maxBufDur, 3.0 + p.release * 0.22);

      env.gain.setValueAtTime(0, now);
      env.gain.linearRampToValueAtTime(targetAmp, now + attackSoft);
      env.gain.exponentialRampToValueAtTime(0.0005, now + Math.max(attackSoft + 0.15, decayDur - 0.06));
      env.gain.linearRampToValueAtTime(0, now + decayDur);

      src.connect(feltFilter).connect(woodBody).connect(env).connect(pan).connect(this.voiceBus);
      src.start(now);
      src.stop(now + decayDur + 0.03);

      window.setTimeout(() => {
        feltFilter.disconnect();
        woodBody.disconnect();
        env.disconnect();
        pan.disconnect();
      }, (decayDur + 0.2) * 1000);
      return;
    }

    // Pure-synthesis modal felt upright piano fallback
    const freq = midiToFreq(midi);
    const voiceOut = ctx.createGain();
    voiceOut.gain.value = p.pianoMix * 0.28 * vel;

    const feltFilter = ctx.createBiquadFilter();
    feltFilter.type = 'lowpass';
    const openCutoff = 420 + p.felt * 2400 + vel * 900;
    feltFilter.frequency.setValueAtTime(Math.min(5200, openCutoff * 1.45), now);
    feltFilter.frequency.exponentialRampToValueAtTime(Math.max(240, openCutoff * 0.45), now + 1.8);
    feltFilter.Q.value = 0.7;

    const B = midi < 48 ? 0.00055 : 0.00028;
    const decayBase = (midi < 52 ? 5.2 : midi < 68 ? 4.0 : 2.8) * (0.65 + p.release * 0.07);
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
      const atk = 0.011 + (1 - p.felt) * 0.014;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(pt.amp * 0.3, now + atk);
      g.gain.exponentialRampToValueAtTime(0.0004, now + Math.max(atk + 0.08, partialDecay - 0.04));
      g.gain.linearRampToValueAtTime(0, now + partialDecay);

      osc.connect(g).connect(feltFilter);
      osc.start(now);
      osc.stop(now + partialDecay + 0.03);
    });

    if (this.hammerBuf && p.hammer > 0.03) {
      const hSrc = ctx.createBufferSource();
      hSrc.buffer = this.hammerBuf;
      const hFilter = ctx.createBiquadFilter();
      hFilter.type = 'bandpass';
      hFilter.frequency.value = 340 + (midi - 48) * 16 + p.felt * 260;
      hFilter.Q.value = 1.2;
      const hGain = ctx.createGain();
      hGain.gain.value = p.hammer * 0.2 * vel;
      hSrc.connect(hFilter).connect(hGain).connect(pan);
      hSrc.start(now);
    }

    feltFilter.connect(voiceOut).connect(pan).connect(this.voiceBus);

    window.setTimeout(() => {
      feltFilter.disconnect();
      voiceOut.disconnect();
      pan.disconnect();
    }, (decayBase + 0.25) * 1000);
  }

  /** Triggers a single haunting breathy clarinet swell (Riven — Catherine's Theme / Bing & Ruth solo phrase). */
  private triggerSoloClarinetBreath(midi: number, velocity = 0.56): void {
    if (!this.ctx || !this.voiceBus) return;
    const p = this.params;
    if (p.clarinetMix <= 0.15) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    let clarMidi = midi;
    while (clarMidi < 55) clarMidi += 12;
    while (clarMidi > 79) clarMidi -= 12;
    const clarHit = p.source === 'hybrid' ? this.sampleBank.getNearestLoadedZone(CLARINET_ZONES, clarMidi) : null;
    if (!clarHit) return;

    const src = ctx.createBufferSource();
    src.buffer = clarHit.buffer;
    src.playbackRate.value = clarHit.selection.playbackRate * Math.pow(2, (Math.random() * 4 - 2) / 1200);

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 1150 + p.brightness * 1400;
    lpf.Q.value = 0.7;

    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 0.7 - 0.35;

    const env = ctx.createGain();
    const dur = Math.min(3.4, clarHit.buffer.duration / clarHit.selection.playbackRate - 0.15);
    const amp = p.clarinetMix * 0.24 * velocity;
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(amp, now + 0.55);
    env.gain.setValueAtTime(amp * 0.88, now + Math.max(0.7, dur * 0.55));
    env.gain.exponentialRampToValueAtTime(0.0004, now + Math.max(0.9, dur - 0.06));
    env.gain.linearRampToValueAtTime(0, now + dur);

    src.connect(lpf).connect(env).connect(pan).connect(this.voiceBus);
    src.start(now, 0.2, dur + 0.05);
    src.stop(now + dur + 0.04);
    window.setTimeout(() => {
      lpf.disconnect();
      env.disconnect();
      pan.disconnect();
    }, (dur + 0.2) * 1000);
  }

  /** Play a full chord across active instruments (legato common-tone reuse + staggered voice start = zero crackle). */
  async playChord(
    midiNotes: number[],
    chordLabel = '',
    chordRoman = '',
    holdAsDrone = true,
    chordSymbol = '',
    chordFeeling = '',
    sustainedOnly = false
  ): Promise<void> {
    await this.ensureStarted();
    this.wakeOutput();
    const p = this.params;

    if (this.ctx && this.foleyBus && p.pianoMix > 0.25 && p.foley > 0.08) {
      this.foley.triggerPedal(this.ctx, this.foleyBus, false, p.foley * 0.8, this.sampleBank, p.source === 'hybrid');
      const pedId = window.setTimeout(() => {
        if (!this.outputAwake) return;
        if (this.ctx && this.foleyBus) {
          this.foley.triggerPedal(this.ctx, this.foleyBus, true, p.foley, this.sampleBank, p.source === 'hybrid');
        }
      }, 95);
      this.melodyTimers.push(pedId);
    }

    // Manual one-shot chord preview (auto-compose uses composer.ts instead of chord rolls!)
    if (!sustainedOnly) {
      if (p.pianoMix > 0.08 && midiNotes.length > 0) {
        this.triggerPianoNote(midiNotes[0], 0.56);
        if (midiNotes.length > 2) {
          const tid = window.setTimeout(() => {
            if (!this.outputAwake) return;
            this.triggerPianoNote(midiNotes[2], 0.44);
          }, 95);
          this.melodyTimers.push(tid);
        }
      }
      if (p.pluckMix > 0.12 && midiNotes.length > 0) {
        const tid = window.setTimeout(() => {
          if (!this.outputAwake) return;
          this.triggerPluckNote(midiNotes[0], 0.5, false);
        }, 60);
        this.melodyTimers.push(tid);
      }
      if (p.malletMix > 0.12 && midiNotes.length > 1) {
        const tid = window.setTimeout(() => {
          if (!this.outputAwake) return;
          this.triggerMalletNote(midiNotes[1] + 12, 0.54);
        }, 80);
        this.melodyTimers.push(tid);
      }
    }

    // Sustained layer: Strings & Horn, Ethereal Synth Choir, Clarinet Choir, Bowed Vibraphone & Wine Glasses, Sub Tape
    // Reuse common tones legato without restarting them, and stagger genuinely new voices by 24ms to eliminate CPU spikes!
    const hasSustained =
      p.droneMix > 0.04 || p.choirMix > 0.04 || p.clarinetMix > 0.04 || p.subMix > 0.08 || p.malletMix > 0.18;
    if (holdAsDrone && hasSustained) {
      const nextSet = new Set(midiNotes);
      const relTime = Math.max(0.55, Math.min(2.2, p.release * 0.32));
      if (!this.isFrozen) {
        for (const [m, voice] of Array.from(this.activeDrones.entries())) {
          if (!nextSet.has(m)) {
            voice.stop(relTime);
            this.activeDrones.delete(m);
          }
        }
      }

      let spawnOrder = 0;
      midiNotes.forEach((m, idx) => {
        const isSub = idx === 0;
        if (!this.isFrozen && this.activeDrones.has(m)) {
          // Common tone already sounding smoothly — pulse UI presence without re-triggering AudioNodes
          if (isSub) this.pulseVoice('subMix', Math.min(1, p.subMix * 0.85));
          else {
            if (p.droneMix > 0.08) this.pulseVoice('droneMix', Math.min(1, p.droneMix * 0.82));
            if (p.choirMix > 0.08) this.pulseVoice('choirMix', Math.min(1, p.choirMix * 0.82));
          }
          return;
        }
        const delayMs = spawnOrder * 24;
        spawnOrder++;
        const startVoice = () => {
          if (!this.outputAwake || !this.ctx) return;
          const voice = this.triggerDroneVoice(m, isSub ? 0.82 : 0.58, isSub);
          if (this.isFrozen) {
            this.frozenVoices.push(voice);
          } else {
            const existing = this.activeDrones.get(m);
            if (existing) existing.stop(0.5);
            this.activeDrones.set(m, voice);
          }
        };
        if (delayMs === 0) {
          startVoice();
        } else {
          const tid = window.setTimeout(startVoice, delayMs);
          this.melodyTimers.push(tid);
        }
      });
    } else if (holdAsDrone && !this.isFrozen && this.activeDrones.size > 0) {
      for (const [, voice] of Array.from(this.activeDrones.entries())) {
        voice.stop(0.5);
      }
      this.activeDrones.clear();
    }

    this.currentChordNotes = midiNotes;
    this.emitState(chordLabel, chordRoman, chordSymbol, chordFeeling);
  }

  /** Manual single note trigger. */
  async noteOn(midi: number): Promise<void> {
    await this.ensureStarted();
    this.wakeOutput();
    if (this.params.pianoMix > 0.03) this.triggerPianoNote(midi, 0.7);
    if (this.params.malletMix > 0.04) this.triggerMalletNote(midi, 0.66);
    if (this.params.xyloMix > 0.04) this.triggerWoodXyloNote(midi, 0.66);
    if (this.params.bellMix > 0.04) this.triggerGlockNote(midi, 0.62, 0.5);
    if (this.params.pluckMix > 0.04) this.triggerPluckNote(midi, 0.65);
    if (
      (this.params.droneMix > 0.06 || this.params.choirMix > 0.06 || this.params.clarinetMix > 0.06) &&
      !this.activeDrones.has(midi)
    ) {
      const voice = this.triggerDroneVoice(midi, 0.64, midi < 45);
      if (this.isFrozen) this.frozenVoices.push(voice);
      else this.activeDrones.set(midi, voice);
    }
    this.emitState();
  }

  noteOff(midi: number): void {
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

  private async spawnPaulStretchCloud(): Promise<boolean> {
    const ctx = this.ctx;
    const cloudBus = this.cloudBus;
    if (!ctx || !cloudBus) return false;

    const snapSamples = Math.floor(ctx.sampleRate * 2.2);
    const snap = await this.requestWorkletSnapshot(snapSamples);
    if (!snap || snap.rms < 0.001) return false;

    const outputSamples = Math.floor(ctx.sampleRate * 5.8);
    const cloud = synthesizePaulStretchCloud(snap.left, snap.right, {
      windowSize: 4096,
      outputSamples,
      shimmerMix: Math.max(0.18, this.params.shimmer),
    });

    if (!this.isFrozen) return false;

    const buf = ctx.createBuffer(2, cloud.left.length, ctx.sampleRate);
    buf.getChannelData(0).set(cloud.left);
    buf.getChannelData(1).set(cloud.right);

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    const baseCut = 820 + this.params.brightness * 2200;
    lpf.frequency.value = baseCut;
    lpf.Q.value = 0.7;

    const breathOsc = ctx.createOscillator();
    breathOsc.type = 'sine';
    breathOsc.frequency.value = 0.09;
    const breathDepth = ctx.createGain();
    breathDepth.gain.value = baseCut * 0.26;
    breathOsc.connect(breathDepth).connect(lpf.frequency);

    const env = ctx.createGain();
    const now = ctx.currentTime;
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(0.46, now + 1.8);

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
        this.safeHoldParam(env.gain, t);
        env.gain.setTargetAtTime(0, t, Math.max(0.08, r / 6.0));
        const end = t + r + 0.16;
        try {
          src.stop(end);
          breathOsc.stop(end);
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          try {
            lpf.disconnect();
            breathDepth.disconnect();
            env.disconnect();
          } catch {
            // ignore
          }
        }, (r + 0.24) * 1000);
      },
    });
    return true;
  }

  async toggleFreeze(): Promise<{ frozen: boolean; hasPaulStretchCloud: boolean }> {
    this.isFrozen = !this.isFrozen;
    let hasPaulStretchCloud = false;
    if (this.isFrozen) {
      this.activeDrones.forEach((v) => this.frozenVoices.push(v));
      this.activeDrones.clear();
      this.emitState();
      hasPaulStretchCloud = await this.spawnPaulStretchCloud();
    } else {
      const rel = Math.max(1.0, Math.min(2.4, this.params.release * 0.45));
      this.frozenVoices.forEach((v) => v.stop(rel));
      this.frozenVoices = [];
      this.frozenClouds.forEach((c) => c.stop(rel));
      this.frozenClouds = [];
      if (!this.isAutoComposing && this.activeDrones.size === 0) {
        this.fadeOutToSilence(1.0);
      }
      this.emitState();
    }
    return { frozen: this.isFrozen, hasPaulStretchCloud };
  }

  private clearMelodyTimers(): void {
    this.melodyTimers.forEach((id) => window.clearTimeout(id));
    this.melodyTimers = [];
  }

  async toggleAutoCompose(enable?: boolean): Promise<boolean> {
    const next = enable ?? !this.isAutoComposing;
    if (next) {
      await this.ensureStarted();
      this.wakeOutput();
      this.isAutoComposing = true;
      this.driftOriginParams = { ...this.params };
      if (this.progression.length === 0) {
        this.rebuildUpcomingQueue(false);
      }
      this.startDriftLoop();
      this.triggerCurrentPlannedStep(true);
    } else {
      this.isAutoComposing = false;
      this.stopDriftLoop();
      if (this.autoComposeTimer) window.clearTimeout(this.autoComposeTimer);
      this.clearMelodyTimers();
      this.autoComposeTimer = null;
      this.stepStartedAt = 0;
      if (!this.isFrozen) {
        this.activeDrones.forEach((v) => v.stop(0.9));
        this.activeDrones.clear();
        this.fadeOutToSilence(1.0);
      }
    }
    this.emitState();
    return this.isAutoComposing;
  }

  /** Jump cleanly to any upcoming chord in the rolling lookahead queue (index 0..5). */
  async jumpToPlannedStep(index: number): Promise<void> {
    if (index < 0 || index >= this.progression.length) return;
    await this.ensureStarted();
    this.clearMelodyTimers();

    if (this.activeStudyId) {
      const study = getSongStudyById(this.activeStudyId);
      if (study) {
        this.studyBarIndex = (this.studyBarIndex + index) % study.chords.length;
        this.studyTotalBars += index;
        this.progression = this.buildStudyQueue(study, this.studyBarIndex);
      }
    } else if (index > 0) {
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
    this.phraseStepIndex = 0;

    if (this.isAutoComposing) {
      if (this.autoComposeTimer) window.clearTimeout(this.autoComposeTimer);
      this.triggerCurrentPlannedStep(true);
    } else {
      const step = this.progression[0];
      if (!step) return;
      this.activeScaleKey = step.scaleKey;
      const voiced = voiceLeadChord(this.currentChordNotes, step.midi);
      await this.playChord(voiced, step.label, step.roman, true, step.symbol, step.feeling, false);
    }
  }

  private triggerCurrentPlannedStep(playHeadNow = false): void {
    if (!this.isAutoComposing) return;

    // A. FAITHFUL MULTI-SECTION SONG STUDY MODE (full song arc: Intro -> Layer Entry -> Build -> Climax -> Resolve!)
    if (this.activeStudyId) {
      const study = getSongStudyById(this.activeStudyId);
      if (study) {
        const flat = flattenStudyBars(study);
        if (!playHeadNow) {
          this.studyBarIndex = (this.studyBarIndex + 1) % flat.length;
          this.studyTotalBars++;
        }
        const barInfo = flat[this.studyBarIndex % flat.length];
        const prevSec = this.activeSectionIdx;
        this.activeSectionIdx = barInfo.sectionIndex;
        this.activeSectionName = barInfo.sectionName;
        this.sectionCount = study.sections.length;

        // Smoothly glide instrument mix & acoustics when entering a new song section (ZERO jarring snaps!)
        if (playHeadNow || barInfo.sectionIndex !== prevSec) {
          const merged: SynthParams = {
            ...study.params,
            ...barInfo.paramsPatch,
            source: this.params.source,
            master: this.params.master,
            allowedChords: [],
          };
          for (const key of this.manualOverrides) {
            (merged as unknown as Record<string, unknown>)[key] = this.params[key];
          }
          if (playHeadNow) {
            this.sectionRamp = null;
            this.applyAudioParamsInternal(merged);
            this.onParamsDrift?.(merged);
          } else {
            this.startSectionCrossfade(merged, 500);
          }
        }

        this.progression = this.buildStudyQueue(study, this.studyBarIndex);
        this.phraseStepIndex = 0;

        const studyChord = barInfo.chord;
        const step = this.progression[0];
        const p = this.params;
        this.activeScaleKey = studyChord.scaleKey;

        const paceRatio = this.manualOverrides.has('pace')
          ? Math.max(0.5, Math.min(2.2, p.pace / Math.max(2, study.params.pace)))
          : 1;
        const chordMs = Math.round(studyChord.durationMs * paceRatio);

        this.stepStartedAt = performance.now();
        this.stepDurationMs = chordMs;
        // Always flush residual timers on every bar boundary so previous sections/bars NEVER bleed on top!
        this.clearMelodyTimers();

        // Atomic synchronous state emit so the scrolling harmonic graph NEVER jumps a frame!
        this.emitState(step.label, step.roman, step.symbol, step.feeling);
        void this.playChord(studyChord.midi, step.label, step.roman, true, step.symbol, step.feeling, true);

        const events = arrangeStudyBar(
          study,
          this.studyBarIndex,
          { ...studyChord, durationMs: chordMs },
          barInfo.arrangement
        );
        for (const ev of events) {
          const id = window.setTimeout(() => {
            if (!this.isAutoComposing || !this.outputAwake) return;
            switch (ev.voice) {
              case 'piano':
                this.triggerPianoNote(ev.midi, ev.velocity);
                break;
              case 'mallet':
                this.triggerMalletNote(ev.midi, ev.velocity);
                break;
              case 'glock':
                this.triggerGlockNote(ev.midi, ev.velocity, ev.drive ?? 0.58);
                break;
              case 'xylo':
                this.triggerWoodXyloNote(ev.midi, ev.velocity);
                break;
              case 'violin':
                this.triggerSoaringViolinNote(ev.midi, ev.velocity, ev.durSec ?? 3.6);
                break;
              case 'tremolo':
                this.triggerTremoloStrings(ev.midi, ev.velocity, ev.durSec ?? 4.2);
                break;
              case 'pluck':
                this.triggerPluckNote(ev.midi, ev.velocity, Boolean(ev.swelled), ev.bendFromMidi);
                break;
              case 'clarinet':
                this.pulseVoice('clarinetMix', Math.min(1, p.clarinetMix * 1.1));
                this.triggerSoloClarinetBreath(ev.midi, ev.velocity);
                break;
              case 'chime':
                this.triggerChimeNote(ev.midi, ev.velocity);
                break;
              case 'pulse':
                this.triggerDustyPulse(ev.midi, ev.velocity);
                break;
            }
          }, ev.timeMs);
          this.melodyTimers.push(id);
        }

        if (this.autoComposeTimer) window.clearTimeout(this.autoComposeTimer);
        this.autoComposeTimer = window.setTimeout(() => {
          this.triggerCurrentPlannedStep(false);
        }, chordMs);
        return;
      }
    }

    // B. CONTINUOUS ROLLING SESSION MODE (progression[0] = NOW anchored left, 1..7 buffered smoothly!)
    if (!playHeadNow) {
      this.progression.shift();
      this.totalPlannedSteps++;
      if (this.totalPlannedSteps % QUEUE_LENGTH === 0) {
        this.phraseMotif = createPhraseMotif();
      }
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
    this.phraseStepIndex = 0;

    const step = this.progression[0];
    if (!step) return;

    const p = this.params;
    this.activeScaleKey = step.scaleKey;
    const scale = SCALES[step.scaleKey];
    const voiced = voiceLeadChord(this.currentChordNotes, step.midi);

    const chordMs = Math.max(3200, p.pace * 1000 * (0.94 + Math.random() * 0.12));
    this.stepStartedAt = performance.now();
    this.stepDurationMs = chordMs;

    this.clearMelodyTimers();

    // Atomic synchronous state emit BEFORE async playChord so graph scrolling is 100% glitch-free!
    this.emitState(step.label, step.roman, step.symbol, step.feeling);

    // 1. Legato sustained harmonic ocean
    void this.playChord(voiced, step.label, step.roman, true, step.symbol, step.feeling, true);

    // 2. Organic human phrasing via composer.ts
    const grammar = selectPhrasingGrammar(p);
    const events = composeStepPerformance(
      grammar,
      voiced,
      scale,
      p,
      this.phraseMotif,
      this.totalPlannedSteps % QUEUE_LENGTH,
      chordMs
    );

    for (const ev of events) {
      const id = window.setTimeout(() => {
        if (!this.isAutoComposing || !this.outputAwake) return;
        switch (ev.voice) {
          case 'piano':
            this.triggerPianoNote(ev.midi, ev.velocity);
            break;
          case 'mallet':
            this.triggerMalletNote(ev.midi, ev.velocity);
            break;
          case 'glock':
            this.triggerGlockNote(ev.midi, ev.velocity, ev.drive ?? 0.55);
            break;
          case 'xylo':
            this.triggerWoodXyloNote(ev.midi, ev.velocity);
            break;
          case 'violin':
            this.triggerSoaringViolinNote(ev.midi, ev.velocity, ev.durSec ?? 3.6);
            break;
          case 'tremolo':
            this.triggerTremoloStrings(ev.midi, ev.velocity, ev.durSec ?? 4.2);
            break;
          case 'pluck':
            this.triggerPluckNote(ev.midi, ev.velocity, Boolean(ev.swelled), ev.bendFromMidi);
            break;
          case 'clarinet':
            this.pulseVoice('clarinetMix', Math.min(1, p.clarinetMix * 1.1));
            this.triggerSoloClarinetBreath(ev.midi, ev.velocity);
            break;
          case 'chime':
            this.triggerChimeNote(ev.midi, ev.velocity);
            break;
          case 'pulse':
            this.triggerDustyPulse(ev.midi, ev.velocity);
            break;
        }
      }, ev.timeMs);
      this.melodyTimers.push(id);
    }

    if (this.autoComposeTimer) window.clearTimeout(this.autoComposeTimer);
    this.autoComposeTimer = window.setTimeout(() => {
      this.triggerCurrentPlannedStep(false);
    }, chordMs);
  }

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
    this.recMute = mute;
    this.isRecording = true;
    this.emitState();
  }

  stopRecording(): Blob | null {
    if (!this.isRecording || !this.ctx) return null;
    this.isRecording = false;
    try {
      this.masterGain?.disconnect(this.recNode!);
      this.recNode?.disconnect();
      this.recMute?.disconnect();
    } catch {
      // ignore
    }
    this.recNode = null;
    this.recMute = null;
    const wav = encodeWavPCM16(this.recL, this.recR, this.ctx.sampleRate);
    this.recL = [];
    this.recR = [];
    this.emitState();
    return new Blob([wav], { type: 'audio/wav' });
  }

  releaseAll(): void {
    this.isFrozen = false;
    this.clearMelodyTimers();
    this.frozenVoices.forEach((v) => v.stop(0.9));
    this.frozenVoices = [];
    this.frozenClouds.forEach((c) => c.stop(0.9));
    this.frozenClouds = [];
    this.activeDrones.forEach((v) => v.stop(0.9));
    this.activeDrones.clear();
    this.fadeOutToSilence(1.0);
    this.lastChordLabel = '';
    this.lastChordRoman = '';
    this.lastChordSymbol = '';
    this.lastChordFeeling = '';
    this.emitState();
  }

  private emitState(
    chordLabel?: string,
    chordRoman?: string,
    chordSymbol?: string,
    chordFeeling?: string
  ): void {
    if (chordLabel !== undefined) this.lastChordLabel = chordLabel;
    if (chordRoman !== undefined) this.lastChordRoman = chordRoman;
    if (chordSymbol !== undefined) this.lastChordSymbol = chordSymbol;
    if (chordFeeling !== undefined) this.lastChordFeeling = chordFeeling;
    this.onStateChange?.({
      chordLabel: this.lastChordLabel,
      chordRoman: this.lastChordRoman,
      chordSymbol: this.lastChordSymbol,
      chordFeeling: this.lastChordFeeling,
      activeScaleKey: this.activeScaleKey,
      activeNotes: Array.from(this.activeDrones.keys()).concat(this.frozenVoices.map((v) => v.midi)),
      autoComposing: this.isAutoComposing,
      frozen: this.isFrozen,
      recording: this.isRecording,
      sampleState: this.sampleBank.getState(),
      progression: [...this.progression],
      phraseStepIndex: this.phraseStepIndex,
      stepStartedAt: this.stepStartedAt,
      stepDurationMs: this.stepDurationMs,
      activeWorldId: this.activeWorldId,
      activeRecipeIdx: this.activeRecipeIdx,
      targetRecipeIdx: this.targetRecipeIdx,
      recipeProgress: Math.min(1, this.recipeElapsedSec / BASE_RECIPE_SEC),
      chapterElapsedSec: this.chapterElapsedSec,
      sessionScope: this.sessionScope,
      instrumentDrift: this.instrumentDrift,
      driftSpeed: this.driftSpeed,
      sessionArc: [...this.sessionArc],
      activeStudyId: this.activeStudyId,
      activeSectionName: this.activeSectionName,
      activeSectionIdx: this.activeSectionIdx,
      sectionCount: this.sectionCount,
      manualOverrides: Array.from(this.manualOverrides),
    });
  }

  dispose(): void {
    if (this.autoComposeTimer) window.clearTimeout(this.autoComposeTimer);
    this.stopDriftLoop();
    this.clearMelodyTimers();
    try {
      this.workletNode?.port.postMessage({ type: 'clear' });
      this.workletNode?.disconnect();
    } catch {
      // ignore
    }
    this.releaseAll();
    void this.ctx?.close();
    this.ctx = null;
  }
}
