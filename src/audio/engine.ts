/**
 * The app's side of the instrument: starts the audio thread, sends it to places, applies the
 * listener's sliders and reports back what is playing. The sound itself is made in core/.
 */
import type { Moment, PlannedChord } from './core/conductor';
import { Conductor } from './core/conductor';
import { FAMILY, type Instrument } from './core/model';
import { Director } from './director';
import { describeChord } from './engine-view';
import { SCALES } from './harmony';
import { Loader } from './live/loader';
import type { FromAudio, ToAudio } from './live/processor';
import processorUrl from './live/processor.ts?worker&url';
import { DEFAULT_PARAMS } from './params';
import type { SampleBankState } from './samples';
import { MOOD_SCALE, paramsOf, rekey, reshape, VOICE_KEYS, type Touched } from './shape';
import type { PlannedChordStep, SessionArcChapter, SessionScope, SynthParams, VoiceKey } from './types';

export interface EngineStateInfo {
  autoComposing: boolean;
  /** The key that sounds now, such as "A minor". */
  keyLabel: string;
  sampleState: SampleBankState;
  progression: PlannedChordStep[];
  stepStartedAt: number;
  stepDurationMs: number;
  activeWorldId: string;
  activeRecipeIdx: number;
  targetRecipeIdx: number;
  recipeProgress: number;
  chapterElapsedSec: number;
  sessionScope: SessionScope;
  instrumentDrift: boolean;
  driftSpeed: number;
  sessionArc: SessionArcChapter[];
  activeStudyId: string | null;
  activeSectionIdx: number;
  activeSectionName: string;
  /** A second song the current one leans toward, and how far (0..1). */
  toward: { studyId: string; amount: number } | null;
  manualOverrides: string[];
}

const GLOBAL: ReadonlySet<keyof SynthParams> = new Set<keyof SynthParams>(['master', 'toneMood', 'scaleKey', 'evolveKeys']);
const SEED = 20261228;

export class SynthEngine {
  onStateChange?: (info: EngineStateInfo) => void;
  onParamsDrift?: (params: SynthParams) => void;

  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private analyser: AnalyserNode | null = null;
  private loader: Loader | null = null;
  private starting: Promise<void> | null = null;
  private playing = false;
  private sleep = 0;
  private timer = 0;
  private lastTick = 0;

  private readonly director: Director;
  private touched: Touched = {};
  private natural: SynthParams;
  private params: SynthParams;
  private keyLock: { tonic: number; scale: number[] } | null = null;
  private plan: PlannedChord[] = [];
  /** performance.now() at the audio thread's time zero. */
  private zero = 0;
  private levels = new Map<Instrument, number>();
  private shown = '';

  constructor(master: number, private readonly baseUrl: string, worldId: string) {
    this.director = new Director(worldId);
    this.natural = this.params = { ...DEFAULT_PARAMS, master };
    this.settle();
    this.preview();
  }

  // ---- where the music is

  /** The current place with everything the listener asked for. */
  private target(): Moment {
    let m = this.director.moment();
    const mood = MOOD_SCALE[this.params.toneMood];
    if (this.keyLock) m = rekey(m, { tonic: this.keyLock.tonic, scale: this.keyLock.scale.map((n) => (n - this.keyLock!.tonic + 12) % 12) });
    if (mood && !this.director.study) m = rekey(m, { scale: mood });
    this.natural = paramsOf(m, this.params);
    return reshape(m, this.natural, this.touched);
  }

  /** Recomputes what the sliders show. */
  private settle(): Moment {
    const m = this.target();
    this.params = { ...this.natural, ...this.touched };
    return m;
  }

  private aim(sec: number, fresh = false): void {
    const m = this.settle();
    this.loader?.want([...new Set(m.layers.map((l) => l.inst))], true);
    if (this.node) this.send({ k: 'aim', moment: m, sec, fresh });
    else this.preview();
    this.onParamsDrift?.(this.getParams());
    this.emit();
  }

  /** Before the first play there is no audio thread, so plan here to have something to show. */
  private preview(): void {
    const c = new Conductor(SEED);
    c.aim(this.target(), 0, 0);
    this.plan = c.ahead(0, 9);
    this.zero = 0;
  }

  selectWorld(worldId: string, recipe = 0): SynthParams {
    this.director.selectWorld(worldId, recipe);
    this.touched = { ...this.director.world.recipes[this.director.recipe].with };
    this.aim(4, true);
    return this.getParams();
  }
  selectRecipe(recipe: number): SynthParams {
    this.director.selectWorld(this.director.world.id, recipe);
    this.touched = { ...this.director.world.recipes[this.director.recipe].with };
    this.aim(10);
    return this.getParams();
  }
  selectSongStudy(id: string | null): SynthParams {
    this.director.selectStudy(id);
    this.touched = id ? {} : { ...this.director.world.recipes[this.director.recipe].with };
    this.aim(3, true);
    return this.getParams();
  }
  /** Leans the current song toward another one: 0 = this song, 1 = the other. */
  leanToward(id: string | null, amount: number): void {
    const had = this.director.toward?.study.id;
    this.director.lean(id, amount);
    this.aim(had === id ? 1.5 : 5);
  }
  jumpToStudySection(i: number): void { this.director.jumpScene(i); this.aim(5); this.send({ k: 'replan' }); }
  jumpToSessionChapter(i: number): SynthParams | null {
    if (!this.director.jumpChapter(i)) return null;
    this.touched = {};
    this.aim(8);
    return this.getParams();
  }
  setSessionScope(scope: SessionScope): void { this.director.scope = scope; this.director.plan(); this.emit(); }
  setInstrumentDrift(on: boolean): void { this.director.drift = on; this.emit(); }
  setDriftSpeed(speed: number): void { this.director.speed = speed; this.emit(); }
  refreshSessionArc(): void { this.director.plan(); this.emit(); }
  regenerateProgression(): void {
    if (this.node) this.send({ k: 'replan' });
    else { this.preview(); this.emit(); }
  }
  jumpToPlannedStep(index: number): void {
    const c = this.visible()[index];
    if (c) this.send({ k: 'skip', id: c.id });
  }

  // ---- the listener's sliders

  setParams(next: SynthParams): void {
    const prev = this.params;
    const t: Touched = { ...this.touched };
    let moved = false;
    for (const k of Object.keys(next) as Array<keyof SynthParams>) {
      if (GLOBAL.has(k) || next[k] === prev[k]) continue;
      Object.assign(t, { [k]: next[k] });
      moved = true;
    }
    this.touched = t;
    const lock = next.evolveKeys !== prev.evolveKeys || next.scaleKey !== prev.scaleKey;
    const mood = next.toneMood !== prev.toneMood;
    this.params = { ...next };
    if (next.master !== prev.master) this.send({ k: 'master', gain: this.volume() });
    if (lock) {
      if (next.scaleKey !== prev.scaleKey) {
        const s = SCALES[next.scaleKey];
        this.keyLock = { tonic: s.tonic, scale: s.intervals.map((n) => (n + s.tonic) % 12) };
        this.params.evolveKeys = false;
      } else if (next.evolveKeys) this.keyLock = null;
      else { const c = this.visible()[0]; if (c) this.keyLock = { tonic: c.tonic, scale: c.scale }; }
    }
    if (moved || mood || lock) this.aim(moved ? 0.15 : 6);
  }
  getParams(): SynthParams { return { ...this.params }; }
  private volume(): number { return Math.pow(this.params.master, 1.6) * 1.55; }

  // ---- playing

  async toggleAutoCompose(on = !this.playing): Promise<boolean> {
    if (on) {
      await this.ensureStarted();
      window.clearTimeout(this.sleep);
      await this.ctx!.resume();
      this.send({ k: 'gate', open: true, sec: 1.2 });
      this.playing = true;
      this.lastTick = performance.now();
      window.clearInterval(this.timer);
      this.timer = window.setInterval(() => this.tick(), 500);
    } else {
      this.playing = false;
      window.clearInterval(this.timer);
      this.send({ k: 'gate', open: false, sec: 0.9 });
      this.sleep = window.setTimeout(() => { if (!this.playing) void this.ctx?.suspend(); }, 1300);
    }
    this.emit();
    return this.playing;
  }

  private ensureStarted(): Promise<void> {
    this.starting ??= this.start().catch((e: unknown) => { this.starting = null; throw e; });
    return this.starting;
  }
  private async start(): Promise<void> {
    const ctx = new AudioContext({ latencyHint: 'playback' });
    this.ctx = ctx;
    await ctx.audioWorklet.addModule(processorUrl);
    const node = new AudioWorkletNode(ctx, 'synth-core', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { seed: (Math.random() * 1e9) | 0 } });
    node.port.onmessage = (e: MessageEvent<FromAudio>) => this.hear(e.data);
    this.node = node;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    node.connect(this.analyser);
    this.analyser.connect(ctx.destination);
    this.loader = new Loader(ctx, this.baseUrl.endsWith('/') ? this.baseUrl : `${this.baseUrl}/`,
      (inst, tables) => {
        const parts = new Set(tables.flatMap((t) => (t.kind === 'held' ? [t.data.buffer] : [t.left.buffer, t.right.buffer, ...(t.tail ? [t.tail.buffer] : [])])));
        node.port.postMessage({ k: 'tables', inst, tables } satisfies ToAudio, [...parts] as Transferable[]);
      }, () => this.emit());
    this.send({ k: 'master', gain: this.volume() });
    const m = this.settle();
    const need = [...new Set(m.layers.map((l) => l.inst))];
    this.loader.want(need, true);
    // start as soon as the first instruments are in; the rest join as they arrive
    const until = performance.now() + 9000;
    while (performance.now() < until && need.filter((i) => this.loader!.has(i)).length < Math.max(1, need.length * 0.6)) await new Promise((ok) => setTimeout(ok, 60));
    this.send({ k: 'aim', moment: m, sec: 0, fresh: false });
  }

  private send(m: ToAudio): void { this.node?.port.postMessage(m); }

  private hear(m: FromAudio): void {
    if (m.k === 'levels') {
      for (const [i, v] of this.levels) this.levels.set(i, v * 0.8);
      for (const [i, v] of Object.entries(m.levels) as Array<[Instrument, number]>) this.levels.set(i, Math.max(v, this.levels.get(i) ?? 0));
      return;
    }
    this.plan = m.plan;
    this.zero = performance.now() - m.now * 1000;
    this.emit();
  }

  private tick(): void {
    const now = performance.now();
    const sec = Math.min(5, (now - this.lastTick) / 1000);
    this.lastTick = now;
    const glide = this.director.tick(sec);
    if (glide > 0) this.aim(glide);
    else if (this.visible()[0]?.id.toString() !== this.shown) this.emit();
  }

  /** Harmonies from the current one on. */
  private visible(): PlannedChord[] {
    if (!this.zero) return this.plan.slice(0, 8);
    const t = (performance.now() - this.zero) / 1000;
    let i = 0;
    while (i < this.plan.length - 1 && this.plan[i + 1].t <= t) i++;
    return this.plan.slice(i, i + 8);
  }

  // ---- what the screens read

  getProgression(): PlannedChordStep[] {
    const v = this.visible();
    return v.map((c, i) => describeChord(c, i ? v[i - 1] : null));
  }
  getSessionArc(): SessionArcChapter[] { return this.director.arc; }
  getSampleState(): SampleBankState { return this.loader?.report() ?? { status: 'idle', loaded: 0, total: 0 }; }
  getAnalyser(): AnalyserNode | null { return this.analyser; }
  getVoiceLevels(): Record<VoiceKey, number> {
    const out = Object.fromEntries(VOICE_KEYS.map((k) => [k, 0])) as Record<VoiceKey, number>;
    if (!this.playing) return out;
    for (const [inst, v] of this.levels) out[FAMILY[inst]] = Math.max(out[FAMILY[inst]], Math.min(1, Math.sqrt(v * 7)));
    return out;
  }

  private emit(): void {
    const d = this.director;
    const steps = this.getProgression();
    const head = this.visible()[0];
    this.shown = String(head?.id);
    this.onStateChange?.({
      autoComposing: this.playing, keyLabel: steps[0]?.key ?? '', sampleState: this.getSampleState(), progression: steps,
      stepStartedAt: this.zero && head ? this.zero + head.t * 1000 : 0, stepDurationMs: (head?.dur ?? 8) * 1000,
      activeWorldId: d.world.id, activeRecipeIdx: d.recipe, targetRecipeIdx: d.nextRecipe, recipeProgress: d.progress, chapterElapsedSec: d.chapterAge,
      sessionScope: d.scope, instrumentDrift: d.drift, driftSpeed: d.speed, sessionArc: d.arc, activeStudyId: d.study?.id ?? null, activeSectionIdx: d.scene,
      activeSectionName: d.study?.sections[d.scene]?.name ?? '', toward: d.toward ? { studyId: d.toward.study.id, amount: d.toward.amount } : null,
      manualOverrides: Object.keys(this.touched),
    });
  }

  dispose(): void {
    window.clearInterval(this.timer);
    window.clearTimeout(this.sleep);
    this.loader?.dispose();
    this.node?.disconnect();
    void this.ctx?.close();
    this.node = null;
    this.ctx = null;
  }
}
