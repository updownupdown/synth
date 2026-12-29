/**
 * The app's side of the instrument: starts the audio thread, sends it to places, applies the
 * listener's sliders and reports back what is playing. The sound itself is made in core/.
 */
import type { Moment, PlannedChord } from './core/conductor';
import { Conductor } from './core/conductor';
import { FAMILY, type Instrument, type Role } from './core/model';
import { Director } from './director';
import { describeChord } from './engine-view';
import { SCALES } from './harmony';
import { writeEvening, type EveningChord as Written } from './evening';
import { Background } from './live/background';
import { Loader } from './live/loader';
import type { FromAudio, ToAudio } from './live/processor';
import processorUrl from './live/processor.ts?worker&url';
import { DEFAULT_PARAMS } from './params';
import { finishAt, Route, type Mix, type RoutePlace, type RouteStop } from './route';
import type { SampleBankState } from './samples';
import { harmonic, MOOD_SCALE, paramsOf, rekey, reshape, shown, written, VOICE_KEYS, type Touched } from './shape';
import { songById, studyOf } from './studies';
import type { PlannedChordStep, SessionArcChapter, SessionScope, SynthParams, VoiceKey, ScaleKey } from './types';

export type { Mix, RoutePlace, RouteStop } from './route';

/** A note, told a moment before it sounds. */
export interface SoundingNote {
  /** When it sounds, on the performance.now() clock. */
  at: number;
  midi: number;
  /** How long it is held, its fade-out not included. */
  sec: number;
  /** How hard it is played, 0..1. */
  vel: number;
  inst: Instrument;
  role: Role;
  /** Its layer, as in getLayers(). */
  id: string;
  /** How loud its layer is beside the loudest one, 0..1. */
  loud: number;
}

/** A harmony of the evening, sounding or not. `at` and `sec` are route seconds, as in getPlace().time. */
export interface EveningChord { id: string; at: number; sec: number; step: PlannedChordStep }
/** What happens when the last stop's minutes are over. */
export type RouteEnd = 'stay' | 'fade' | 'loop';

/** One strand of the music. */
export interface LayerInfo { id: string; inst: Instrument; role: Role; voice: VoiceKey; lo: number; hi: number; loud: number; level: number }

export interface EngineStateInfo {
  /** Grows whenever getEvening() has changed. */
  evening: number;
  /** Where a journey is, or null when none is followed. */
  place: RoutePlace | null;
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
  /** Notes as they are written, up to half a second before they sound. Silent while the page is hidden. */
  onNotes?: (notes: SoundingNote[]) => void;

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
  private readonly background: Background;
  /** What the listener changed everywhere. */
  private touched: Touched = {};
  /** What is changed here and now, a stop's own settings included. */
  private inForce: Touched = {};
  private natural: SynthParams;
  private current!: Moment;
  private params: SynthParams;
  private keyLock: { tonic: number; scale: number[] } | null = null;
  private plan: PlannedChord[] = [];
  /** performance.now() at the audio thread's time zero. */
  private zero = 0;
  private levels = new Map<Instrument, number>();
  private shown = '';
  private route: Route | null = null;
  /** Route time `t` was at audio time `core`. */
  private mark = { t: 0, core: 0 };
  /** Audio time in the last message. */
  private lastCore = 0;
  private sounding: SoundingNote[] = [];
  private resend = 0;
  private crossed = false;
  private end: RouteEnd = 'stay';
  private written: Written[] = [];
  private extra = 1200;
  private writtenFor = '';
  private evening = { version: 0, chords: [] as EveningChord[] };
  private readonly onVisible = () => this.send({ k: 'quiet', on: document.hidden });

  constructor(master: number, private readonly baseUrl: string, worldId: string) {
    this.background = new Background(`${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}icons/icon-512.png`, {
      play: () => { void this.toggleAutoCompose(true); }, pause: () => { void this.toggleAutoCompose(false); },
      next: () => this.hop(1), previous: () => this.hop(-1),
    });
    this.director = new Director(worldId);
    this.natural = this.params = { ...DEFAULT_PARAMS, master };
    this.settle();
    this.preview();
  }

  // ---- where the music is

  /** The current place with everything the listener asked for. */
  private target(): Moment {
    if (this.route) {
      const t = this.routeTime();
      const f = this.finish(this.route.moment(t), t);
      this.natural = f.natural;
      this.inForce = f.touched;
      return f.moment;
    }
    const m = this.recast(this.director.moment());
    this.natural = paramsOf(m, this.params);
    this.inForce = this.touched;
    return reshape(m, this.natural, this.touched);
  }
  /** Applies the key or mood the listener asked for. */
  private readonly recast = (m: Moment): Moment => {
    const mood = MOOD_SCALE[this.params.toneMood];
    if (this.keyLock) m = rekey(m, { tonic: this.keyLock.tonic, scale: this.keyLock.scale.map((n) => (n - this.keyLock!.tonic + 12) % 12) });
    return mood && !this.director.study ? rekey(m, { scale: mood }) : m;
  };
  private finish(m: Moment, t: number) { return finishAt(this.route!, m, t, this.touched, this.params, this.recast); }

  /** Recomputes what the sliders show. */
  private settle(): Moment {
    const m = this.target();
    this.params = shown(this.natural, this.inForce);
    this.current = m;
    return m;
  }

  private aim(sec: number, fresh = false): void {
    const m = this.settle();
    this.loader?.want([...new Set(m.layers.map((l) => l.inst))], true);
    if (this.node) {
      this.send({ k: 'aim', moment: m, sec, fresh });
      this.sendRoute(sec < 1);
    } else this.preview();
    this.onParamsDrift?.(this.getParams());
    this.emit();
  }

  /** Before the first play there is no audio thread, so plan here to have something to show. */
  private preview(): void {
    const c = new Conductor(SEED);
    c.aim(this.target(), 0, 0);
    if (this.route) c.follow(this.write(), -this.routeTime(), 0);
    this.plan = c.ahead(0, 9);
    while (this.plan.length > 1 && this.plan[1].t <= 0) this.plan.shift();
    this.zero = 0;
  }

  // ---- journeys

  /**
   * Follows a route. The audio thread holds all of it, so it goes on with the screen off.
   * Call it again with changed stops at any time; `from` says where to carry on, for
   * instance `getPlace()` for the same spot or `{ stop: 2 }` to jump. Without it the route
   * begins at the first stop. `sec` is the glide to whatever that changes now.
   */
  travel(stops: RouteStop[], opts: { from?: { stop: number; sec?: number }; sec?: number; fresh?: boolean; end?: RouteEnd } = {}): SynthParams {
    this.end = opts.end ?? 'stay';
    return this.setOff(stops, opts, false);
  }
  private setOff(stops: RouteStop[], opts: { from?: { stop: number; sec?: number }; sec?: number; fresh?: boolean }, carry: boolean): SynthParams {
    const old = this.route;
    const at = old ? this.routeTime() : 0;
    const plain = new Route(stops);
    const begin = opts.from ? plain.timeOf(opts.from.stop, opts.from.sec ?? 0) : 0;
    // a song that is already sounding carries on in the part it is in
    const parts = !carry || opts.fresh || !old ? {} : begin < 1 ? old.scenesAt(at) : old.scenes;
    this.extra = 1200;
    this.route = new Route(stops, Object.fromEntries(Object.entries(parts).filter(([id]) => id in plain.stops[0].mix)));
    this.director.selectStudy(null);
    this.mark = { t: begin, core: this.coreNow() };
    this.loader?.want(this.routeInstruments(), false);
    this.aim(opts.sec ?? (opts.fresh ? 0.8 : 1.5), opts.fresh ?? false);
    return this.getParams();
  }

  /** Goes to one place between the songs and stays. `with` replaces what the listener changed. */
  goTo(mix: Mix, opts: { sec: number; fresh?: boolean; with?: Partial<SynthParams> }): SynthParams {
    if (opts.with) this.touched = { ...opts.with };
    this.end = 'stay';
    return this.setOff([{ mix, minutes: 1 }], { sec: opts.sec, fresh: opts.fresh }, true);
  }

  /** Where the journey is, to the second. Null when none is followed. */
  getPlace(): RoutePlace | null { return this.route?.place(this.routeTime()) ?? null; }
  /** The stops as they stand, with what the listener changed at each. */
  /** Which phrase of its plan a stop is in, `sec` after its arrival, and when a phrase first begins. -1 without a plan. */
  partAt(stop: number, sec: number): number { return this.route?.stepAt(stop, sec) ?? -1; }
  partStart(stop: number, step: number): number { return this.route?.phrases(stop).find((p) => p.step === step)?.at ?? -1; }
  getRoute(): RouteStop[] { return this.route?.stops.map((s) => ({ ...s, mix: { ...s.mix }, ...(s.with ? { with: { ...s.with } } : {}) })) ?? []; }

  private coreNow(): number { return this.playing && this.zero ? (performance.now() - this.zero) / 1000 : this.lastCore; }
  private routeTime(): number { return Math.max(0, this.mark.t + (this.node ? this.coreNow() - this.mark.core : 0)); }
  private sendRoute(soon = false): void {
    if (!this.node) return;
    window.clearTimeout(this.resend);
    const go = () => {
      if (!this.route) { this.send({ k: 'free' }); return; }
      const t = this.routeTime();
      const last = this.route.span(this.route.stops.length - 1);
      this.send({ k: 'route', t, sheet: this.route.sheet(t, (m, at) => this.finish(m, at).moment), evening: this.write(), end: this.end, endAt: last.end });
    };
    // a slider being dragged asks many times a second, and the whole route has to follow it once
    if (soon && this.route) this.resend = window.setTimeout(() => { this.send({ k: 'aim', moment: this.settle(), sec: 0.3, fresh: false }); go(); }, 220);
    else go();
  }
  /**
   * Every harmony of the route, before any of it plays. The same stops, seeds, mood, key and
   * pace always give the same ones. Read it again when `EngineStateInfo.evening` has grown.
   */
  getEvening(): { version: number; chords: EveningChord[] } { this.write(); return this.evening; }
  private write(): Written[] {
    const r = this.route;
    if (!r) return [];
    // only what may change the harmonies: not levels, not the room
    const ask = r.stops.map((s) => harmonic({ ...this.touched, ...s.with }));
    const mark = JSON.stringify([r.stops.map((s, i) => [r.seedOf(i), s.mix, s.minutes, s.cross]), r.scenes, ask, this.keyLock, this.params.toneMood, this.extra]);
    if (mark === this.writtenFor) return this.written;
    this.writtenFor = mark;
    const shape = written(r.stops, this.touched);
    this.written = writeEvening(r, (m, i) => shape(this.recast(m), i), this.extra);
    this.evening = { version: this.evening.version + 1, chords: this.written.map((c, i) => ({ id: c.tag, at: c.t, sec: c.dur, step: describeChord(c, i ? this.written[i - 1] : null) })) };
    return this.written;
  }
  private routeInstruments(): Instrument[] {
    const out = new Set<Instrument>();
    for (const s of this.route?.stops ?? []) for (const id of Object.keys(s.mix)) for (const l of songById(id).layers) out.add(l.inst);
    return [...out];
  }
  private leave(): void { this.route = null; }
  /** The lock screen's next and previous: a stop of the journey, a part of a study, a movement of a world. */
  private hop(by: number): void {
    const d = this.director;
    const p = this.getPlace();
    if (p) {
      const to = p.stop + by;
      if (to >= 0 && to < this.route!.stops.length) this.travel(this.getRoute(), { from: { stop: to }, sec: 2 });
    } else if (d.study) this.jumpToStudySection((d.scene + by + d.study.sections.length) % d.study.sections.length);
    else this.selectRecipe((d.recipe + by + d.world.recipes.length) % d.world.recipes.length);
  }
  /** What the lock screen says is playing. */
  private caption(): [string, string] {
    const d = this.director;
    if (this.route) {
      const near = Object.entries(this.getPlace()!.mix).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => studyOf(id).title);
      return [near.length > 1 ? `Between ${near[0]} and ${near[1]}` : `Near ${near[0]}`, this.getProgression()[0]?.key ?? ''];
    }
    return d.study ? [`Near ${d.study.title}`, d.study.sections[d.scene]?.name ?? ''] : [d.world.recipes[d.recipe].name, d.world.name];
  }

  // ---- worlds and studies

  selectWorld(worldId: string, recipe = 0): SynthParams {
    this.leave();
    this.director.selectWorld(worldId, recipe);
    this.touched = { ...this.director.world.recipes[this.director.recipe].with };
    this.aim(1, true);
    return this.getParams();
  }
  selectRecipe(recipe: number): SynthParams {
    this.leave();
    this.director.selectWorld(this.director.world.id, recipe);
    this.touched = { ...this.director.world.recipes[this.director.recipe].with };
    this.aim(2.5);
    return this.getParams();
  }
  selectSongStudy(id: string | null): SynthParams {
    this.leave();
    this.director.selectStudy(id);
    this.touched = id ? {} : { ...this.director.world.recipes[this.director.recipe].with };
    this.aim(0.8, true);
    return this.getParams();
  }
  /** Leans the current song toward another one: 0 = this song, 1 = the other. */
  leanToward(id: string | null, amount: number): void {
    this.leave();
    const had = this.director.toward?.study.id;
    this.director.lean(id, amount);
    this.aim(had === id ? 0.4 : 1.3);
  }
  jumpToStudySection(i: number): void { this.leave(); this.director.jumpScene(i); this.aim(1.3); this.send({ k: 'replan' }); }
  jumpToSessionChapter(i: number): SynthParams | null {
    if (!this.director.jumpChapter(i)) return null;
    this.leave();
    this.touched = {};
    this.aim(2);
    return this.getParams();
  }
  setSessionScope(scope: SessionScope): void { this.director.scope = scope; this.director.plan(); this.emit(); }
  setInstrumentDrift(on: boolean): void { this.director.drift = on; this.emit(); }
  setDriftSpeed(speed: number): void { this.director.speed = speed; this.emit(); }
  refreshSessionArc(): void { this.director.plan(); this.emit(); }
  /** Other harmonies: on a journey for the stop we are at, by giving it a new seed (see getRoute). */
  regenerateProgression(): void {
    if (this.route) {
      const p = this.getPlace()!;
      const stops = this.getRoute();
      stops[p.stop].seed = (Math.random() * 2 ** 31) | 0;
      this.setOff(stops, { from: p, sec: 1 }, true);
      return;
    }
    if (this.node) this.send({ k: 'replan' });
    else { this.preview(); this.emit(); }
  }
  jumpToPlannedStep(index: number): void {
    const c = this.visible()[index];
    if (!c) return;
    const e = c.tag && this.route ? this.written.find((w) => w.tag === c.tag) : undefined;
    if (e) { const p = this.route!.place(e.t + 0.01); this.setOff(this.getRoute(), { from: { stop: p.stop, sec: p.sec }, sec: 1 }, true); }
    else this.send({ k: 'skip', id: c.id });
  }

  // ---- the listener's sliders

  /** On a journey, `where` says whether a change holds at every stop or only at this one. */
  setParams(next: SynthParams, where: 'everywhere' | 'here' = 'everywhere'): void {
    const prev = this.params;
    const stop = this.route && this.stopInCharge();
    const t: Touched = { ...(stop && where === 'here' ? stop.with : this.touched) };
    let moved = false;
    for (const k of Object.keys(next) as Array<keyof SynthParams>) {
      if (GLOBAL.has(k) || next[k] === prev[k]) continue;
      Object.assign(t, { [k]: next[k] });
      if (this.route && where === 'everywhere') for (const s of this.route.stops) if (s.with) delete s.with[k];
      moved = true;
    }
    if (stop && where === 'here') stop.with = t;
    else this.touched = t;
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
    if (moved || mood || lock) this.aim(moved ? 0.15 : 1.5);
  }
  /** Forgets changes: the ones made here, or all of them. */
  resetParams(where: 'everywhere' | 'here' = 'everywhere'): SynthParams {
    if (this.route) for (const s of where === 'here' ? [this.stopInCharge()] : this.route.stops) delete s.with;
    if (where === 'everywhere' || !this.route) this.touched = {};
    this.aim(0.4);
    return this.getParams();
  }
  /** The stop a change made now belongs to: the nearer one while crossing. */
  private stopInCharge(): RouteStop {
    const p = this.route!.place(this.routeTime());
    return this.route!.stops[p.crossing > 0.5 ? p.stop + 1 : p.stop];
  }
  getParams(): SynthParams { return { ...this.params }; }
  /** A key to stay in, `stay` for the one sounding now, or `auto` to follow the music. */
  setKey(key: ScaleKey | 'stay' | 'auto'): SynthParams {
    if (key === 'auto') this.keyLock = null;
    else if (key === 'stay') { const c = this.visible()[0]; if (c) this.keyLock = { tonic: c.tonic, scale: c.scale }; }
    else { const s = SCALES[key]; this.keyLock = { tonic: s.tonic, scale: s.intervals.map((n) => (n + s.tonic) % 12) }; this.params.scaleKey = key; }
    this.params.evolveKeys = key === 'auto';
    this.aim(1.5);
    return this.getParams();
  }
  private volume(): number { return Math.pow(this.params.master, 1.6) * 2.4; }

  // ---- playing

  async toggleAutoCompose(on = !this.playing): Promise<boolean> {
    if (on) {
      this.background.start();
      await this.ensureStarted();
      window.clearTimeout(this.sleep);
      await this.ctx!.resume();
      this.send({ k: 'gate', open: true, sec: 0.4 });
      this.playing = true;
      this.lastTick = performance.now();
      window.clearInterval(this.timer);
      this.timer = window.setInterval(() => this.tick(), 500);
    } else {
      this.playing = false;
      this.background.stop();
      window.clearInterval(this.timer);
      this.send({ k: 'gate', open: false, sec: 0.25 });
      this.sleep = window.setTimeout(() => { if (!this.playing) void this.ctx?.suspend(); }, 450);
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
    if (this.route) { this.mark.core = this.coreNow(); this.loader.want(this.routeInstruments(), false); this.sendRoute(); }
    document.addEventListener('visibilitychange', this.onVisible);
    this.onVisible();
  }

  private send(m: ToAudio): void { this.node?.port.postMessage(m); }

  private hear(m: FromAudio): void {
    if ('now' in m) this.sync(m.now);
    switch (m.k) {
      case 'levels':
        for (const [i, v] of this.levels) this.levels.set(i, v * 0.8);
        for (const [i, v] of Object.entries(m.levels) as Array<[Instrument, number]>) this.levels.set(i, Math.max(v, this.levels.get(i) ?? 0));
        break;
      case 'notes': {
        const list = m.notes.map(({ t, ...n }) => ({ ...n, at: this.zero + t * 1000 }));
        const now = performance.now();
        this.sounding = (m.all ? [] : this.sounding.filter((n) => n.at + n.sec * 1000 > now)).concat(list);
        if (list.length) this.onNotes?.(list);
        break;
      }
      case 'place':
        this.mark = { t: m.t, core: m.now };
        if (!this.route) break;
        this.settle();
        this.loader?.want(this.routeInstruments(), false);
        this.onParamsDrift?.(this.getParams());
        this.emit();
        break;
      case 'over':
        void this.toggleAutoCompose(false);
        if (this.route) this.setOff(this.getRoute(), { sec: 0 }, false);
        break;
      case 'plan':
        this.plan = m.plan;
        this.emit();
        break;
    }
  }
  /** Keeps the page's idea of audio time steady: messages arrive with a little jitter. */
  private sync(core: number): void {
    this.lastCore = core;
    const heard = (this.ctx?.outputLatency || this.ctx?.baseLatency || 0) * 1000;
    const zero = performance.now() - core * 1000 + heard;
    this.zero = !this.zero || Math.abs(zero - this.zero) > 120 ? zero : this.zero + (zero - this.zero) * 0.04;
  }

  private tick(): void {
    const now = performance.now();
    const sec = Math.min(5, (now - this.lastTick) / 1000);
    this.lastTick = now;
    const glide = this.route ? 0 : this.director.tick(sec);
    const place = this.getPlace();
    const crossing = (place?.crossing ?? 0) > 0;
    // the last stop goes on for as long as anyone listens, so write some more in time
    const last = this.written[this.written.length - 1];
    if (place && last && place.time > last.t - 600) { this.extra += 3600; this.sendRoute(); }
    if (glide > 0) this.aim(glide);
    else if (crossing || this.crossed) { this.settle(); this.onParamsDrift?.(this.getParams()); this.emit(); }
    else if (this.visible()[0]?.id.toString() !== this.shown) this.emit();
    this.crossed = crossing;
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
  /** The pitched notes held or ringing at this instant, lowest first, each once per layer. */
  getSounding(): SoundingNote[] {
    if (!this.playing) return [];
    const now = performance.now();
    const out = new Map<string, SoundingNote>();
    for (const n of this.sounding) if (n.role !== 'hits' && n.role !== 'roll' && n.at <= now && n.at + n.sec * 1000 > now) out.set(`${n.id}:${n.midi}`, n);
    return [...out.values()].sort((a, b) => a.midi - b.midi);
  }
  /** Every strand of the music, loudest first. `level` moves with the sound, `loud` is where it sits in the mix. */
  getLayers(): LayerInfo[] {
    const layers = this.current.layers.filter((l) => l.role !== 'air');
    const top = Math.max(-60, ...layers.map((l) => l.level));
    return layers.map((l) => ({
      id: l.id, inst: l.inst, role: l.role, voice: FAMILY[l.inst], lo: l.lo, hi: l.hi, loud: Math.min(1, Math.pow(10, (l.level - top) / 20)),
      level: this.playing ? Math.min(1, Math.sqrt((this.levels.get(l.inst) ?? 0) * 7)) : 0,
    })).sort((a, b) => b.loud - a.loud);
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
    this.background.show(...this.caption());
    this.onStateChange?.({
      autoComposing: this.playing, keyLabel: steps[0]?.key ?? '', sampleState: this.getSampleState(), progression: steps,
      stepStartedAt: this.zero && head ? this.zero + head.t * 1000 : 0, stepDurationMs: (head?.dur ?? 8) * 1000,
      activeWorldId: d.world.id, activeRecipeIdx: d.recipe, targetRecipeIdx: d.nextRecipe, recipeProgress: d.progress, chapterElapsedSec: d.chapterAge,
      sessionScope: d.scope, instrumentDrift: d.drift, driftSpeed: d.speed, sessionArc: d.arc, activeStudyId: d.study?.id ?? null, activeSectionIdx: d.scene,
      activeSectionName: d.study?.sections[d.scene]?.name ?? '', toward: d.toward ? { studyId: d.toward.study.id, amount: d.toward.amount } : null,
      manualOverrides: Object.keys(this.inForce), place: this.getPlace(), evening: this.evening.version,
    });
  }

  dispose(): void {
    window.clearInterval(this.timer);
    window.clearTimeout(this.sleep);
    window.clearTimeout(this.resend);
    document.removeEventListener('visibilitychange', this.onVisible);
    this.background.dispose();
    this.loader?.dispose();
    this.node?.disconnect();
    void this.ctx?.close();
    this.node = null;
    this.ctx = null;
  }
}
