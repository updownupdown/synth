/**
 * The evening as it runs: one object the screens read and press, and the only place that tells the engine where to go.
 */
import { SynthEngine, type EngineStateInfo, type RouteStop, type SoundingNote } from '../audio/engine';
import type { Role } from '../audio/core/model';
import { DEFAULT_PARAMS } from '../audio/params';
import type { SynthParams } from '../audio/types';
import { biomeAt, blendAt, keyAt, nameAt, OWN_SPOTS, placeAt, setOwn, spotOf, type OwnWorld, type Point } from '../land/places';
import layout from '../land/layout.json';
import { Land, type Part } from '../land/land';
import { playOf } from '../land/players';
import type { ScoredChord } from '../land/score';
import { setPlaying } from '../pwa/updates';
import { arrival, endless, ENDLESS, firstRoute, legsOf, lengthOf, MAX_STAY, MAX_STRAY, MIN_STAY, newStop, onSong, planRoute, quickStop, readRoute, spotAt, starts, stopAt, writeRoute, type Leg, type Quick, type Route, type Settings, type Spot, type Stop } from './route';
import { soundOf, spotFor } from './sound';

export interface SavedEvening { id: string; name: string; savedAt: number; route: Route }
/** Preferences of this device. */
export interface Prefs { fade: boolean; awake: boolean; hide: boolean; notes: boolean; volume: number; muted: boolean }

const KEY = 'synth.evening.v1', SAVED = 'synth.evenings.v1', PREFS = 'synth.prefs.v1', OWN = 'synth.own.v1', ASIDE = 'synth.aside.v1', OLD = 'synth.patches.v3';
const PREFS0: Prefs = { fade: true, awake: true, hide: true, notes: true, volume: 0.74, muted: false };
const read = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const write = (k: string, v: unknown): void => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is full or blocked: the evening still plays */ } };
const readPrefs = (): Prefs => { const p = read(PREFS) as Record<string, unknown> | null, out: Record<string, unknown> = { ...PREFS0 }; for (const k of Object.keys(PREFS0)) if (typeof p?.[k] === typeof out[k]) out[k] = p![k]; return out as unknown as Prefs; };

/** Sliders that belong to the device or the engine, never to a world. */
const GLOBAL = new Set<string>(['master', 'toneMood', 'scaleKey', 'evolveKeys']);
const clean = (p: Settings): Settings => Object.fromEntries(Object.entries(p).filter(([k, v]) => !GLOBAL.has(k) && k in DEFAULT_PARAMS && typeof v === typeof DEFAULT_PARAMS[k as keyof SynthParams]));
const STRUCK = new Set<Role>(['pulse', 'run', 'line', 'chords', 'hand']);
export const MAX_OWN = 30;
/** Changes when the map is laid out anew, so the listener's worlds find their places again. */
const LAYOUT = 1 + JSON.stringify(layout).length + Object.values(layout.songs).reduce((a, p, i) => a + p[0] * (i + 1) + p[1] * (i + 3), 0);

/** The seed of the k-th place of a stop. */
const seedOf = (q: Stop, k: number): number => q.seed * 37 + k;

export class Session {
  route: Route;
  prefs: Prefs = readPrefs();
  saved: SavedEvening[] = [];
  /** The journey that was set aside to stay in one place. */
  aside: Route | null = null;
  /** Seconds into the evening. */
  time = 0;
  playing = false;
  /** Waiting for the first instruments after play was pressed. */
  starting = false;
  info: EngineStateInfo | null = null;
  params: SynthParams;
  /** The land of this evening, whole from the start. A new one takes its place only when the evening itself changes. */
  land!: Land;
  /** How much later the spot we are at lies in this land than in the one before. */
  moved = 0;
  private laid = '';
  private read = -1;
  private leaving = false;
  lights: Array<{ at: number; midi: number; loud: number }> = [];
  /** When something was last struck, in seconds of the land. */
  struck = -99;
  readonly engine: SynthEngine;
  version = 0;

  private readonly listeners = new Set<() => void>();
  private timer = 0;
  private legs: Leg[] = [];
  private lastLight = 0;
  private later = 0;

  constructor(baseUrl: string) {
    this.engine = new SynthEngine(this.gain(), baseUrl, 'cathedral-strings');
    this.params = this.engine.getParams();
    this.engine.onStateChange = (i) => this.hear(i);
    this.engine.onParamsDrift = (p) => { this.params = p; };
    this.engine.onNotes = (n) => this.notes(n);
    this.recall();
    const mine = (name: string, at: Point, set: Settings): Point => { const o = this.adopt(name, blendAt(...at).mix, { ...blendAt(...at).with, ...set }); return o ? [o.x, o.y] : at; };
    this.route = readRoute(read(KEY), mine) ?? firstRoute();
    this.aside = readRoute(read(ASIDE));
    const list = read(SAVED);
    this.saved = Array.isArray(list) ? (list as SavedEvening[]).flatMap((e) => { const route = readRoute(e?.route, mine); return route ? [{ id: String(e.id), name: String(e.name), savedAt: Number(e.savedAt) || 0, route }] : []; }) : [];
    this.engine.setParams({ ...this.engine.getParams(), toneMood: 'auto', master: this.gain() });
    this.params = this.engine.setKey('auto');
    this.travel(0, 0);
    // what older versions stored is written back in today's form, once and for all
    this.keep();
    this.keepSaved();
    this.keepOwn();
  }

  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  snapshot = (): number => this.version;
  private changed(): void { this.version++; for (const fn of this.listeners) fn(); }
  private keep(): void { write(KEY, writeRoute(this.route)); }
  private keepSaved(): void { write(SAVED, this.saved.map((e) => ({ ...e, route: writeRoute(e.route) }))); }
  private setAside(r: Route | null): void { this.aside = r; write(ASIDE, r && writeRoute(r)); }
  /** One place, for as long as the listener likes. */
  get endless(): boolean { return endless(this.route); }

  // ---- the land

  /** Where we are on the land, in real seconds from its beginning. Cheap enough for every frame. */
  clock(): number {
    const p = this.engine.getPlace(), l = p && this.legs[p.stop];
    return l ? Math.min(this.total, l.at + p.sec) : this.time;
  }
  /** Lays out the land again if the evening is another one now. `moved` as above. */
  private lay(moved: number): void {
    const seen = new Map<number, number>();
    const parts: Part[] = this.legs.map((l) => {
      const q = this.route.stops[l.stop], k = seen.get(l.stop) ?? 0;
      seen.set(l.stop, k + 1);
      return { group: `${q.id}.${k}`, seed: seedOf(q, k), at: l.at, leave: l.leave, cross: l.cross };
    });
    const { version, chords } = this.engine.getEvening(), played = this.engine.getRoute(), mark = JSON.stringify([parts, this.route.stops.map((q) => [q.x, q.y]), played.map((q) => [q.mix, q.with])]);
    if (mark === this.laid && version === this.read) return;
    this.moved = moved;
    const same = mark === this.laid;
    this.read = version;
    this.laid = mark;
    if (same) { this.land = this.land.over(chords); return; }
    const { route, legs } = this, play = playOf(played);
    this.land = new Land(parts, (t) => { const p = spotAt(route, legs, t); return biomeAt(p.x, p.y); }, play, chords);
    this.lights = [];
  }
  /** The harmony now, and the ones after it. */
  chord(): ScoredChord | null { return this.land.score.at(this.clock()); }
  coming(n: number): ScoredChord[] { const { score } = this.land, i = score.indexAt(this.clock()); return score.chords.slice(i + 1, i + 1 + n); }
  /** Moves to a moment of the land. */
  visit(t: number): void { this.seek(t); }
  /** Other harmonies for the stop we are at. */
  reseed(): void { const id = this.route.stops[this.stop].id; this.edit((l) => l.map((q) => (q.id === id ? { ...q, seed: 1 + Math.floor(Math.random() * 1e6) } : q))); }

  private hear(i: EngineStateInfo): void {
    this.info = i;
    setPlaying(i.autoComposing); // an app update waits while anything sounds (docs/PWA.md)
    if (i.autoComposing !== this.playing) { if (i.autoComposing) this.begin(); else this.end(); } // also pressed on the lock screen
    this.where();
    if (this.land && !this.leaving && i.evening !== this.read) this.lay(0); // another mood or key, or the evening went on
    this.changed();
  }
  private notes(list: SoundingNote[]): void {
    const zero = this.clock() - performance.now() / 1000;
    for (const n of list) {
      if (!STRUCK.has(n.role)) continue;
      const at = n.at / 1000 + zero;
      this.struck = Math.max(this.struck, at);
      // few enough to follow with the eye: a melody shows every note, a pattern only some
      if (at - this.lastLight < (n.role === 'line' ? 0.45 : 1.3) || n.vel < 0.35) continue;
      this.lastLight = at;
      this.lights.push({ at, midi: n.midi, loud: n.vel });
    }
    if (this.lights.length > 24) this.lights = this.lights.slice(-16);
  }

  // ---- where we are

  /** Reads the evening's time from the engine, which keeps it even with the screen off. */
  private where(): void {
    const p = this.engine.getPlace(), l = p && this.legs[p.stop];
    if (l) this.time = Math.min(this.total, l.at + p.sec);
  }
  spot(): Spot { return spotAt(this.route, this.legs, this.time); }
  /** The stop we are at, or closest to. */
  get stop(): number { return stopAt(this.route, this.time); }
  get total(): number { return lengthOf(this.route); }

  /** Gives the engine the evening from `time` on. `sec` is the glide to whatever that changes now. */
  private travel(time: number, sec: number): void {
    window.clearTimeout(this.later);
    const was = this.land ? this.clock() : 0;
    this.legs = legsOf(this.route);
    const nth = new Map<number, number>();
    const stops: RouteStop[] = this.legs.map((l) => {
      const k = nth.get(l.stop) ?? 0;
      nth.set(l.stop, k + 1);
      const q = this.route.stops[l.stop], b = this.heard(q, l.x, l.y);
      return { mix: b.mix, minutes: (l.leave - l.at) / 60, cross: l.cross, seed: seedOf(q, k), with: b.with };
    });
    const k = Math.max(0, this.legs.findLastIndex((l) => l.at <= time + 0.001));
    this.leaving = true;
    this.params = this.engine.travel(stops, { from: { stop: k, sec: Math.max(0, time - this.legs[k].at) }, sec, end: this.prefs.fade && !this.endless ? 'fade' : 'loop' });
    this.leaving = false;
    this.time = time;
    this.lay(time - was);
  }
  /** What sounds at a place of a stop. A world of one's own keeps its character where it strays to. */
  private heard(q: Stop, x: number, y: number): { mix: Record<string, number>; with: Settings } {
    const b = blendAt(x, y), o = placeAt(q.x, q.y).own;
    if (!o || (x === q.x && y === q.y)) return b;
    const mix: Record<string, number> = {};
    for (const [id, w] of Object.entries(o.mix)) mix[id] = 0.6 * w;
    for (const [id, w] of Object.entries(b.mix)) mix[id] = (mix[id] ?? 0) + 0.4 * w;
    return { mix, with: o.set };
  }
  private tick = (): void => {
    this.where();
    this.changed();
  };

  // ---- playing

  toggle(): void { if (this.playing || this.starting) void this.pause(); else void this.play(); }
  async play(): Promise<void> {
    if (this.playing || this.starting) return;
    this.starting = true;
    this.volume();
    this.changed();
    try {
      await this.engine.toggleAutoCompose(true);
      this.buttons();
    } catch { this.failed = true; } finally { this.starting = false; this.changed(); }
  }
  /** The sound could not start at the last try. */
  failed = false;
  async pause(): Promise<void> { await this.engine.toggleAutoCompose(false); this.changed(); }
  private begin(): void {
    this.playing = true;
    this.failed = false;
    window.clearInterval(this.timer);
    this.timer = window.setInterval(this.tick, 500);
  }
  private end(): void {
    this.playing = false;
    window.clearInterval(this.timer);
  }
  /** Next and previous on the lock screen go by the evening's stops, not by the strolls between them. */
  private buttons(): void {
    if (!('mediaSession' in navigator)) return;
    const on = (a: MediaSessionAction, by: number) => { try { navigator.mediaSession.setActionHandler(a, () => { this.where(); const i = this.stop + by; if (this.route.stops[i]) this.go(i); }); } catch { /* not offered here */ } };
    on('nexttrack', 1); on('previoustrack', -1);
  }

  /** Travels straight to a stop. */
  go(i: number, start = true): void { this.seek(arrival(this.route, i) + 0.01); if (start && !this.playing) void this.play(); }
  /** Moves to any moment of the evening. */
  seek(sec: number): void {
    this.lights = [];
    this.struck = -99;
    this.travel(Math.max(0, Math.min(this.total - 1, sec)), this.playing ? 1.75 : 0);
    this.changed();
  }
  /** Which part of a song's own form is playing, at a stop that is a song. */
  part(i: number, sections: Array<{ sec: number }>): number {
    let t = this.time - arrival(this.route, i), k = 0;
    for (let n = 0; n < 400 && t >= sections[k].sec && sections.length > 1; n++) { t -= sections[k].sec; k = k + 1 < sections.length ? k + 1 : 1; }
    return k;
  }
  goPart(i: number, sections: Array<{ sec: number }>, k: number): void {
    const into = sections.slice(0, k).reduce((s, q) => s + q.sec, 0) + 0.1, need = Math.ceil((into + sections[k].sec) / 60) + 2, q = this.route.stops[i];
    if (q.min < need) this.setMinutes(q.id, need); // stay long enough to hear it
    this.seek(arrival(this.route, i) + into);
    if (!this.playing) void this.play();
  }

  // ---- building the evening

  /** Changes the route but stays where we are: at the same stop, the same time after it began. */
  private edit(f: (stops: Route['stops']) => Route['stops']): void {
    this.where();
    const i0 = this.stop, id = this.route.stops[i0].id, into = this.time - starts(this.route)[i0];
    const alone = this.endless;
    this.route = { stops: f(this.route.stops) };
    const kept = this.route.stops.findIndex((q) => q.id === id), i = kept < 0 ? Math.min(i0, this.route.stops.length - 1) : kept;
    // where the stop itself was taken out, the next one begins
    this.travel(kept < 0 ? arrival(this.route, i) + 0.01 : starts(this.route)[i] + (alone && !this.endless ? Math.min(into, 60) : Math.min(into, (this.endless ? ENDLESS : this.route.stops[i].min * 60) - 5)), this.playing ? 1.25 : 0);
    this.keep();
    this.changed();
  }
  /** While a finger drags: the map and the preview follow, the music waits for the end. */
  dragStop(id: string, x: number, y: number): void {
    this.route = { stops: this.route.stops.map((s) => (s.id === id ? { ...s, x, y } : s)) };
    this.changed();
  }
  moveStop(id: string, x: number, y: number): void {
    const p = { x: Math.round(x), y: Math.round(y) };
    this.edit((l) => l.map((s) => (s.id === id ? { ...s, ...p, at: nameAt(p.x, p.y) } : s)));
  }
  /** The ring around a stop. `done` when the finger lets go. */
  setStray(id: string, stray: number, done = true): void {
    const v = Math.round(Math.max(0, Math.min(MAX_STRAY, stray))), f = (l: Stop[]) => l.map((s) => (s.id === id ? { ...s, stray: v < 10 ? 0 : v } : s));
    if (done) this.edit(f); else { this.route = { stops: f(this.route.stops) }; this.changed(); }
  }
  /** Plays one place and nothing else, until something else is chosen. */
  stay(x: number, y: number): string {
    const s = newStop(x, y);
    if (!this.endless) { this.where(); this.left = this.time; this.setAside(this.route); }
    this.replace({ stops: [s] });
    if (!this.playing) void this.play();
    return s.id;
  }
  /** Back to the journey that was set aside, where it was left. */
  resume(): void { const r = this.aside; if (!r) return; this.setAside(null); this.replace(r, Math.min(this.left, lengthOf(r) - 1)); this.left = 0; }
  private left = 0;
  addStop(x: number, y: number, after = this.route.stops.length - 1): string {
    const s = newStop(x, y, onSong({ x, y }) ? 8 : 12);
    this.edit((l) => [...l.slice(0, after + 1), s, ...l.slice(after + 1)]);
    return s.id;
  }
  quick(kind: Quick): string { const s = quickStop(this.route, kind); this.edit((l) => [...l, s]); return s.id; }
  /** The stop taken out last, for a while, so it can come back. */
  removed: { stop: Stop; at: number } | null = null;
  private forgetting = 0;
  removeStop(id: string): void {
    const at = this.route.stops.findIndex((s) => s.id === id);
    if (at < 0 || this.route.stops.length < 2) return;
    this.removed = { stop: this.route.stops[at], at };
    window.clearTimeout(this.forgetting);
    this.forgetting = window.setTimeout(() => { this.removed = null; this.changed(); }, 12_000);
    this.edit((l) => l.filter((s) => s.id !== id));
  }
  putBack(): void {
    const r = this.removed;
    if (!r) return;
    this.removed = null;
    this.edit((l) => [...l.slice(0, r.at), r.stop, ...l.slice(r.at)]);
  }
  setMinutes(id: string, min: number): void { this.edit((l) => l.map((s) => (s.id === id ? { ...s, min: Math.max(MIN_STAY, Math.min(MAX_STAY, min)) } : s))); }
  reorder(from: number, to: number): void { this.edit((l) => { const n = [...l], [s] = n.splice(from, 1); n.splice(to, 0, s); return n; }); }
  newEvening(close: boolean): void {
    this.setAside(null);
    this.replace(planRoute(close, close ? this.route.stops[this.stop] : null));
  }
  private replace(r: Route, from = 0): void {
    this.removed = null;
    this.route = r;
    this.travel(from, this.playing ? 1.75 : 0);
    this.keep();
    this.changed();
  }
  save(name: string): void {
    this.saved = [{ id: Date.now().toString(36), name, savedAt: Date.now(), route: structuredClone(this.route) }, ...this.saved].slice(0, 50);
    this.keepSaved();
    this.changed();
  }
  load(id: string): void { const e = this.saved.find((q) => q.id === id), r = e && readRoute(writeRoute(structuredClone(e.route))); if (r) { this.setAside(null); this.replace(r); } }
  forget(id: string): void { this.saved = this.saved.filter((q) => q.id !== id); this.keepSaved(); this.changed(); }

  // ---- worlds of one's own

  get own(): readonly OwnWorld[] { return OWN_SPOTS; }
  private keepOwn(): void { write(OWN, { layout: LAYOUT, old: true, list: OWN_SPOTS }); }
  /** Reads the listener's worlds. Mixes from before the map become worlds too. */
  private recall(): void {
    const r = read(OWN) as { layout?: number; old?: boolean; list?: OwnWorld[] } | null;
    setOwn((Array.isArray(r?.list) ? r!.list : []).filter((o) => o?.id && o.mix && Object.keys(o.mix).length && Number.isFinite(o.x) && Number.isFinite(o.y)).slice(0, MAX_OWN).map((o) => ({ ...o, name: String(o.name), set: clean(o.set ?? {}) })));
    if (r && r.layout !== LAYOUT) for (const o of OWN_SPOTS) this.place(o.id);
    const old = r?.old ? null : read(OLD);
    if (Array.isArray(old)) for (const e of old) if (e?.params && e?.name) { const set = clean(e.params as Settings), [x, y] = spotFor({ ...DEFAULT_PARAMS, ...set }); this.adopt(String(e.name), blendAt(x, y).mix, set); }
  }
  /** Puts a world where the map sounds most like it, so it also looks the part. */
  private place(id: string): void {
    const o = OWN_SPOTS.find((q) => q.id === id)!, [x, y] = spotFor({ ...soundOf(o.mix), ...o.set }, id);
    setOwn(OWN_SPOTS.map((q) => (q.id === id ? { ...q, x, y } : q)));
  }
  private adopt(name: string, mix: Record<string, number>, set: Settings): OwnWorld | null {
    const same = OWN_SPOTS.find((o) => o.name === name && JSON.stringify([o.mix, o.set]) === JSON.stringify([mix, clean(set)]));
    if (same || OWN_SPOTS.length >= MAX_OWN) return same ?? null;
    const id = `w${Date.now().toString(36)}${OWN_SPOTS.length}`;
    let title = name, n = 2;
    while (OWN_SPOTS.some((o) => o.name === title)) title = `${name} ${n++}`;
    setOwn([...OWN_SPOTS, { id, name: title, mix, set: clean(set), x: 0, y: 0 }]);
    this.place(id);
    return OWN_SPOTS.find((o) => o.id === id)!;
  }
  /** A new world that begins as a copy of a spot. A stop given here becomes that world. */
  makeOwn(x: number, y: number, stop?: string): OwnWorld | null {
    const b = blendAt(x, y), p = placeAt(x, y), o = this.adopt(p.own ? p.own.name : `My ${p.title}`, b.mix, b.with);
    if (!o) return null;
    this.keepOwn();
    if (stop) this.moveStop(stop, o.x, o.y); else this.changed();
    return o;
  }
  /** Stops at a world follow it when it finds a new place. */
  private follow(id: string): void { const p = spotOf(`own:${id}`); if (p) for (const r of [this.route, this.aside, ...this.saved.map((e) => e.route)]) r?.stops.forEach((q) => { if (q.at === `own:${id}`) { q.x = p[0]; q.y = p[1]; } }); }
  isHere(id: string): boolean { return this.route.stops[this.stop].at === `own:${id}`; }
  soundOfOwn(o: OwnWorld): SynthParams { return { ...soundOf(o.mix), ...o.set }; }
  /** One slider of a world. It is heard at once when the music is there; the map learns of it when the finger rests. */
  tune<K extends keyof SynthParams>(id: string, k: K, v: SynthParams[K]): void {
    setOwn(OWN_SPOTS.map((o) => (o.id === id ? { ...o, set: { ...o.set, [k]: v } } : o)));
    if (this.isHere(id)) { this.engine.setParams({ ...this.engine.getParams(), [k]: v }, 'here'); this.params = this.engine.getParams(); }
    window.clearTimeout(this.later);
    this.later = window.setTimeout(() => this.settle(id), 700);
    this.changed();
  }
  private settle(id: string): void {
    this.place(id); this.follow(id); this.keepOwn(); this.keep(); this.keepSaved();
    if (this.aside) this.setAside(this.aside);
    this.where(); this.travel(this.time, 0.5); this.changed();
  }
  renameOwn(id: string, name: string): void { setOwn(OWN_SPOTS.map((o) => (o.id === id ? { ...o, name: name.slice(0, 40) } : o))); this.keepOwn(); this.changed(); }
  /** Its stops stay where they are and sound like the map there. */
  removeOwn(id: string): void {
    setOwn(OWN_SPOTS.filter((o) => o.id !== id));
    for (const r of [this.route, this.aside, ...this.saved.map((e) => e.route)]) r?.stops.forEach((q) => { if (q.at === `own:${id}`) delete q.at; });
    this.keepOwn(); this.keep(); this.keepSaved();
    this.where(); this.travel(this.time, this.playing ? 1.25 : 0); this.changed();
  }

  // ---- settings

  setPrefs(p: Partial<Prefs>): void {
    this.where();
    this.prefs = { ...this.prefs, ...p };
    write(PREFS, this.prefs);
    if ('volume' in p || 'muted' in p) this.volume();
    if ('fade' in p) this.travel(this.time, this.playing ? 1.25 : 0);
    this.changed();
  }
  private gain(): number { return this.prefs.muted ? 0 : this.prefs.volume; }
  private volume(): void {
    this.engine.setParams({ ...this.engine.getParams(), master: this.gain() });
    this.params = this.engine.getParams();
  }
  keyLabel(): string { const s = this.spot(); return this.chord()?.key ?? keyAt(s.x, s.y).label; }

  dispose(): void { window.clearInterval(this.timer); window.clearTimeout(this.later); window.clearTimeout(this.forgetting); this.engine.dispose(); setPlaying(false); }
}
