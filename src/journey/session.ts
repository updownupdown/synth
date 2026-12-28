/**
 * The evening as it runs: one object the screens read and press, and the only place that tells the engine where to go.
 */
import { SynthEngine, type EngineStateInfo } from '../audio/engine';
import { momentOf, blend } from '../audio/core/conductor';
import type { Instrument, Role } from '../audio/core/model';
import { DEFAULT_PARAMS } from '../audio/params';
import { paramsOf } from '../audio/shape';
import { songById } from '../audio/studies';
import type { ScaleKey, SynthParams, ToneMood } from '../audio/types';
import { blendAt, keyAt } from '../land/places';
import { Score } from '../land/score';
import { setPlaying } from '../pwa/updates';
import { arrival, firstRoute, lengthOf, MAX_STAY, MIN_STAY, newStop, onSong, planRoute, readRoute, smooth, spotAt, starts, type Route, type Settings, type Spot } from './route';

export interface SoundingNote { at: number; midi: number; sec: number; vel: number; inst: Instrument; role: Role }
export interface SavedEvening { id: string; name: string; savedAt: number; route: Route }
/** Preferences of this device. */
export interface Prefs { fade: boolean; awake: boolean; hide: boolean; notes: boolean; drift: boolean; volume: number; muted: boolean; mood: ToneMood; key: 'auto' | 'stay' | ScaleKey; speed: number }

const KEY = 'synth.evening.v1', SAVED = 'synth.evenings.v1', PREFS = 'synth.prefs.v1', OLD = 'synth.patches.v3';
const PREFS0: Prefs = { fade: true, awake: true, hide: true, notes: true, drift: true, volume: 0.74, muted: false, mood: 'auto', key: 'auto', speed: 1 };
const read = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const write = (k: string, v: unknown): void => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is full or blocked: the evening still plays */ } };

/** Sliders that belong to a place. The rest belong to the whole evening or the device. */
const GLOBAL = new Set<string>(['master', 'toneMood', 'scaleKey', 'evolveKeys']);
const STRUCK = new Set<Role>(['pulse', 'line', 'chords']);

const natural = new Map<string, SynthParams>();
/** The sliders a spot starts with, before any change. */
export function soundAt(x: number, y: number): SynthParams {
  const k = `${Math.round(x)},${Math.round(y)}`;
  let p = natural.get(k);
  if (!p) {
    const b = blendAt(x, y), ids = Object.keys(b.mix);
    p = { ...paramsOf(blend(ids.map((id) => momentOf(songById(id), songById(id).scenes.length > 1 ? 1 : 0)), ids.map((id) => b.mix[id])), DEFAULT_PARAMS), ...b.with };
    if (natural.size > 300) natural.clear();
    natural.set(k, p);
  }
  return p;
}

export class Session {
  route: Route = readRoute(read(KEY)) ?? firstRoute();
  prefs: Prefs = { ...PREFS0, ...(read(PREFS) as Partial<Prefs> | null) };
  saved: SavedEvening[] = [];
  /** Seconds into the evening. */
  time = 0;
  playing = false;
  /** Waiting for the first instruments after play was pressed. */
  starting = false;
  info: EngineStateInfo | null = null;
  params: SynthParams;
  readonly score = new Score();
  lights: Array<{ at: number; midi: number; loud: number }> = [];
  /** When something was last struck, on the landscape's clock. */
  struck = -99;
  readonly engine: SynthEngine;
  version = 0;

  private readonly listeners = new Set<() => void>();
  private clockOff = 0;
  private clockHeld = 40;
  private timer = 0;
  private last = 0;
  private hop: { x: number; y: number; at: number } | null = null;
  private aimed = { x: -1, y: -1, i: -1, at: -99 };
  private lastLight = 0;

  constructor(baseUrl: string) {
    this.engine = new SynthEngine(this.gain(), baseUrl, 'cathedral-strings');
    this.params = this.engine.getParams();
    this.engine.onStateChange = (i) => this.hear(i);
    this.engine.onParamsDrift = (p) => { this.params = p; };
    this.engine.onNotes = (n: SoundingNote[]) => this.notes(n);
    const list = read(SAVED);
    this.saved = Array.isArray(list) ? (list as SavedEvening[]).flatMap((e) => { const route = readRoute(e?.route); return route ? [{ id: String(e.id), name: String(e.name), savedAt: Number(e.savedAt) || 0, route }] : []; }) : [];
    this.globals();
    this.aim(0, true);
  }

  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  snapshot = (): number => this.version;
  private changed(): void { this.version++; for (const fn of this.listeners) fn(); }
  private keep(): void { write(KEY, this.route); }

  // ---- the landscape's clock stands still while the music does

  clock(): number { return this.playing ? performance.now() / 1000 + this.clockOff : this.clockHeld; }
  private hold(): void { this.clockHeld = performance.now() / 1000 + this.clockOff; }
  private release(): void { this.clockOff = this.clockHeld - performance.now() / 1000; }

  private hear(i: EngineStateInfo): void {
    this.info = i;
    setPlaying(i.autoComposing); // an app update waits while anything sounds (docs/PWA.md)
    const head = i.stepStartedAt && this.playing ? i.stepStartedAt / 1000 + this.clockOff : this.score.chords.find((c) => c.uid === i.progression[0]?.uid)?.at ?? this.clock() - 1.2;
    if (this.playing || !i.stepStartedAt) this.score.update(i.progression, head);
    this.changed();
  }
  private notes(list: SoundingNote[]): void {
    for (const n of list) {
      if (!STRUCK.has(n.role)) continue;
      const at = n.at / 1000 + this.clockOff;
      this.struck = Math.max(this.struck, at);
      // few enough to follow with the eye: a melody shows every note, a pattern only some
      if (at - this.lastLight < (n.role === 'line' ? 0.45 : 1.3) || n.vel < 0.35) continue;
      this.lastLight = at;
      this.lights.push({ at, midi: n.midi, loud: n.vel });
    }
    if (this.lights.length > 24) this.lights = this.lights.slice(-16);
  }

  // ---- where we are

  spot(ahead = 0): Spot {
    const s = spotAt(this.route, this.time + ahead * this.prefs.speed, this.prefs.drift);
    if (!this.hop) return s;
    const u = smooth((this.clock() + ahead - this.hop.at) / 9);
    return { ...s, x: this.hop.x + (s.x - this.hop.x) * u, y: this.hop.y + (s.y - this.hop.y) * u };
  }
  get total(): number { return lengthOf(this.route); }
  /** What is changed at a stop: its own settings over the evening's. */
  private changes(i: number): Settings { return { ...this.route.all, ...this.route.stops[i]?.set }; }

  private aim(sec: number, force = false): void {
    const s = this.spot(sec * 0.7), a = this.aimed;
    if (!force && s.i === a.i && Math.hypot(s.x - a.x, s.y - a.y) < 1.5) return;
    this.aimed = { x: s.x, y: s.y, i: s.i, at: this.clock() };
    const b = blendAt(s.x, s.y);
    this.params = this.engine.goTo(b.mix, { sec, with: { ...b.with, ...this.changes(s.i) } });
  }

  private tick = (): void => {
    const now = performance.now(), sec = Math.min(5, (now - this.last) / 1000);
    this.last = now;
    this.time += sec * this.prefs.speed;
    if (this.hop && this.clock() - this.hop.at > 9.5) this.hop = null;
    const left = this.total - this.time;
    if (left <= 0) {
      if (this.prefs.fade) { void this.pause(); this.time = 0; this.volume(1); this.aim(0, true); this.changed(); return; }
      this.go(0, false);
    } else if (this.prefs.fade) this.volume(Math.min(1, left / (45 * Math.max(1, this.prefs.speed / 4))));
    const s = this.spot();
    if (this.clock() - this.aimed.at > (s.to >= 0 || this.hop ? 4 : 15)) this.aim(s.to >= 0 || this.hop ? 5.5 : 16);
    this.changed();
  };

  // ---- playing

  async toggle(): Promise<void> { await (this.playing || this.starting ? this.pause() : this.play()); }
  async play(): Promise<void> {
    if (this.playing || this.starting) return;
    this.starting = true;
    this.changed();
    try {
      this.volume(1);
      await this.engine.toggleAutoCompose(true);
      this.release();
      this.playing = true;
      this.last = performance.now();
      window.clearInterval(this.timer);
      this.timer = window.setInterval(this.tick, 500);
      if (this.info) this.hear({ ...this.info, autoComposing: true });
    } finally { this.starting = false; this.changed(); }
  }
  async pause(): Promise<void> {
    if (this.playing) this.hold();
    this.playing = false;
    window.clearInterval(this.timer);
    await this.engine.toggleAutoCompose(false);
    this.changed();
  }
  /** Travels straight to a stop. */
  go(i: number, start = true): void {
    const s = this.spot();
    this.hop = this.playing ? { x: s.x, y: s.y, at: this.clock() } : null;
    this.time = arrival(this.route, i) + 0.01;
    this.aim(this.playing ? 6 : 0, true);
    if (start && !this.playing) void this.play();
    this.changed();
  }
  /** Moves to any moment of the evening. */
  seek(sec: number): void {
    const s = this.spot();
    this.hop = this.playing ? { x: s.x, y: s.y, at: this.clock() } : null;
    this.time = Math.max(0, Math.min(this.total - 1, sec));
    this.aim(this.playing ? 6 : 0, true);
    this.changed();
  }

  // ---- building the evening

  /** Changes the route but stays where we are: at the same stop, the same time after it began. */
  private edit(f: (stops: Route['stops']) => Route['stops']): void {
    const st = starts(this.route), s = spotAt(this.route, this.time, false), id = this.route.stops[s.i].id, into = this.time - st[s.i];
    const before = this.spot();
    this.route = { ...this.route, stops: f(this.route.stops) };
    let i = this.route.stops.findIndex((q) => q.id === id);
    if (i < 0) i = Math.min(s.i, this.route.stops.length - 1);
    this.time = starts(this.route)[i] + Math.min(into, this.route.stops[i].min * 60 - 5);
    const after = this.spot();
    if (this.playing && !this.hop && Math.hypot(after.x - before.x, after.y - before.y) > 4) this.hop = { x: before.x, y: before.y, at: this.clock() };
    this.aim(this.playing ? 5 : 0);
    this.keep();
    this.changed();
  }
  /** While a finger drags: the map and the preview follow, the music waits for the end. */
  dragStop(id: string, x: number, y: number): void {
    this.route = { ...this.route, stops: this.route.stops.map((s) => (s.id === id ? { ...s, x, y } : s)) };
    this.changed();
  }
  moveStop(id: string, x: number, y: number): void { this.edit((l) => l.map((s) => (s.id === id ? { ...s, x: Math.round(x), y: Math.round(y) } : s))); this.aim(this.playing ? 5 : 0, true); }
  addStop(x: number, y: number, after = this.route.stops.length - 1): string {
    const s = newStop(x, y, onSong({ x, y }) ? 8 : 12);
    this.edit((l) => [...l.slice(0, after + 1), s, ...l.slice(after + 1)]);
    return s.id;
  }
  removeStop(id: string): void { if (this.route.stops.length > 1) this.edit((l) => l.filter((s) => s.id !== id)); }
  setMinutes(id: string, min: number): void { this.edit((l) => l.map((s) => (s.id === id ? { ...s, min: Math.max(MIN_STAY, Math.min(MAX_STAY, min)) } : s))); }
  reorder(from: number, to: number): void { this.edit((l) => { const n = [...l], [s] = n.splice(from, 1); n.splice(to, 0, s); return n; }); }
  newEvening(close: boolean): void {
    const s = this.spot();
    this.replace(planRoute(close, close ? this.route.stops[s.i] : null, this.route.all));
  }
  private replace(r: Route): void {
    const s = this.spot();
    this.hop = this.playing ? { x: s.x, y: s.y, at: this.clock() } : null;
    this.route = r;
    this.time = 0;
    this.aim(this.playing ? 6 : 0, true);
    this.keep();
    this.changed();
  }
  save(name: string): void {
    this.saved = [{ id: Date.now().toString(36), name, savedAt: Date.now(), route: structuredClone(this.route) }, ...this.saved].slice(0, 50);
    write(SAVED, this.saved);
    this.changed();
  }
  load(id: string): void { const e = this.saved.find((q) => q.id === id), r = e && readRoute(structuredClone(e.route)); if (r) this.replace(r); }
  forget(id: string): void { this.saved = this.saved.filter((q) => q.id !== id); write(SAVED, this.saved); this.changed(); }
  /** Mixes saved before the evening had a map. */
  oldMixes(): Array<{ id: string; name: string; params: Settings }> {
    const l = read(OLD);
    return Array.isArray(l) ? l.filter((e) => e?.params && e?.name).map((e) => ({ id: String(e.id), name: String(e.name), params: e.params as Settings })) : [];
  }
  useOldMix(p: Settings): void {
    const all: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(p)) if (!GLOBAL.has(k) && k in DEFAULT_PARAMS && typeof v === typeof DEFAULT_PARAMS[k as keyof SynthParams]) all[k] = v;
    this.route = { ...this.route, all: all as Settings };
    this.aim(2, true); this.keep(); this.changed();
  }

  // ---- sound

  setSound<K extends keyof SynthParams>(k: K, v: SynthParams[K], everywhere: boolean): void {
    const i = this.spot().i;
    if (everywhere) {
      const stops = this.route.stops.map((s) => { if (!(k in s.set)) return s; const set = { ...s.set }; delete set[k]; return { ...s, set }; });
      this.route = { stops, all: { ...this.route.all, [k]: v } };
    } else this.route = { ...this.route, stops: this.route.stops.map((s, j) => (j === i ? { ...s, set: { ...s.set, [k]: v } } : s)) };
    this.params = { ...this.params, [k]: v };
    this.engine.setParams(this.params);
    this.keep();
    this.changed();
  }
  /** Goes back to how the place sounds by itself. */
  resetSound(everywhere: boolean): void {
    const i = this.spot().i;
    this.route = everywhere ? { stops: this.route.stops.map((s) => ({ ...s, set: {} })), all: {} } : { ...this.route, stops: this.route.stops.map((s, j) => (j === i ? { ...s, set: {} } : s)) };
    this.aim(1.5, true); this.keep(); this.changed();
  }
  changedAt(everywhere: boolean): Settings { return everywhere ? this.route.all : this.route.stops[this.spot().i]?.set ?? {}; }

  setPrefs(p: Partial<Prefs>): void {
    this.prefs = { ...this.prefs, ...p };
    write(PREFS, this.prefs);
    if ('volume' in p || 'muted' in p) this.volume(1);
    if ('mood' in p || 'key' in p) this.globals();
    if ('drift' in p) this.aim(6, true);
    this.changed();
  }
  private gain(): number { return this.prefs.muted ? 0 : this.prefs.volume; }
  private faded = 1;
  private volume(f: number): void {
    const v = this.gain() * f;
    if (f === this.faded && Math.abs(v - this.params.master) < 0.001) return;
    this.faded = f;
    this.params = { ...this.params, master: v };
    this.engine.setParams(this.params);
  }
  private globals(): void {
    const { mood, key } = this.prefs, now = this.engine.getParams();
    const next = { ...now, toneMood: mood, master: this.gain() };
    if (key === 'auto') next.evolveKeys = true;
    else if (key === 'stay') next.evolveKeys = false;
    else { next.scaleKey = key; next.evolveKeys = false; }
    this.engine.setParams(next);
    this.params = this.engine.getParams();
  }
  keyLabel(): string { const s = this.spot(); return this.info?.keyLabel || keyAt(s.x, s.y).label; }

  dispose(): void { window.clearInterval(this.timer); this.engine.dispose(); setPlaying(false); }
}
