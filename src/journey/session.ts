/**
 * The evening as it runs: one object the screens read and press, and the only place that tells the engine where to go.
 */
import { SynthEngine, type EngineStateInfo, type RouteStop, type SoundingNote } from '../audio/engine';
import type { Role } from '../audio/core/model';
import { DEFAULT_PARAMS } from '../audio/params';
import type { SynthParams } from '../audio/types';
import { biomeAt, blendAt, CHANGES, changeAt, heardAt, keyAt, MAP, movedSpot, nameAt, OWN_SPOTS, placeAt, placeKey, pointOf, setChanges, setOwn, spotOf, WORLD_SPOTS, type Change, type OwnWorld, type Point } from '../land/places';
import layout from '../land/layout.json';
import { Land, type Part } from '../land/land';
import { playOf } from '../land/players';
import type { ScoredChord } from '../land/score';
import { setPlaying } from '../pwa/updates';
import { arrival, endless, farOf, firstRoute, legsOf, lengthOf, newStop, radiusOf, readRoute, spotAt, starts, STILL, stopAt, swapped, wander, writeRoute, type Leg, type Route, type Settings, type Spot, type Stop } from './route';
import { shown } from '../audio/shape';
import { madeAt, soundOf, spotFor } from './sound';

/** An evening of stops, from when the app still had them. */
export interface SavedEvening { id: string; name: string; savedAt: number; route: Route }
/** Preferences of this device. */
export interface Prefs { fade: boolean; awake: boolean; hide: boolean; notes: boolean; volume: number; muted: boolean }

const KEY = 'synth.evening.v1', SAVED = 'synth.evenings.v1', PREFS = 'synth.prefs.v1', OWN = 'synth.own.v1', ASIDE = 'synth.aside.v1', OLD = 'synth.patches.v3', CHANGED = 'synth.changes.v1';
/** What is stored of where the music is. */
interface Stored { v: number; /** The layout of the map its places are on. */ map?: number; home: Stop; far: number; dice: number; kept: string | null }
const PREFS0: Prefs = { fade: true, awake: true, hide: true, notes: true, volume: 0.74, muted: false };
const read = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
/** Says whether it worked: storage can be full or blocked, and the music plays all the same. */
const write = (k: string, v: unknown): boolean => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const readPrefs = (): Prefs => { const p = read(PREFS) as Record<string, unknown> | null, out: Record<string, unknown> = { ...PREFS0 }; for (const k of Object.keys(PREFS0)) if (typeof p?.[k] === typeof out[k]) out[k] = p![k]; return out as unknown as Prefs; };

/** Sliders that belong to the device or the engine, never to a world. */
const GLOBAL = new Set<string>(['master', 'toneMood', 'scaleKey', 'evolveKeys']);
const clean = (p: Settings): Settings => Object.fromEntries(Object.entries(p).filter(([k, v]) => !GLOBAL.has(k) && k in DEFAULT_PARAMS && typeof v === typeof DEFAULT_PARAMS[k as keyof SynthParams]));
const STRUCK = new Set<Role>(['pulse', 'run', 'line', 'chords', 'hand']);
export const MAX_OWN = 30;
/** Changed places kept at once; past it the one left alone longest goes. */
const MAX_CHANGES = 60;
/** Changes when the map is laid out anew, so the listener's worlds find their places again. */
const LAYOUT = 1 + JSON.stringify(layout).length + Object.values(layout.songs).reduce((a, p, i) => a + p[0] * (i + 1) + p[1] * (i + 3), 0);

/** The seed of the k-th place of a stop. */
const seedOf = (q: Stop, k: number): number => q.seed * 37 + k;

export class Session {
  /** What the engine follows. It comes from `home` and `far`, or from a saved evening. */
  route: Route;
  /** Where the music lives. */
  home: Stop;
  /** The slider: how far the music may wander from home, 0..1. */
  far = 0;
  /** The saved evening that is playing in place of home. */
  kept: SavedEvening | null = null;
  /** While the slider moves: the route it would give. The music waits until the finger lifts. */
  private planned: Route | null = null;
  /** Decides which places lie on the way. */
  private dice = 1 + Math.floor(Math.random() * 1e6);
  prefs: Prefs = readPrefs();
  saved: SavedEvening[] = [];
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
    this.recallChanges();
    const mine = (name: string, at: Point, set: Settings): Point => { const o = this.adopt(name, blendAt(...at).mix, { ...blendAt(...at).with, ...set }); return o ? [o.x, o.y] : at; };
    const list = read(SAVED);
    this.saved = Array.isArray(list) ? (list as SavedEvening[]).flatMap((e) => { const route = readRoute(e?.route, mine); return route ? [{ id: String(e.id), name: String(e.name), savedAt: Number(e.savedAt) || 0, route }] : []; }) : [];
    const now = read(KEY) as Stored | null, route = readRoute(now, mine), home = (now?.v ?? 0) >= 3 && now ? readRoute({ v: 2, map: now.map, stops: [now.home] })?.stops[0] : undefined;
    if (home) {
      this.home = home;
      this.far = Number.isFinite(now!.far) ? Math.max(0, Math.min(1, now!.far)) : 0;
      this.dice = Number.isFinite(now!.dice) ? now!.dice : this.dice;
      if (now!.v === 3) this.far = farOf(this.far < STILL ? 0 : 24 + 760 * this.far ** 1.6); // the slider was spread differently before build 65
      this.kept = this.saved.find((e) => e.id === now!.kept) ?? null;
      // a way with places swapped by hand is kept as it is
      this.route = this.kept ? this.kept.route : route && !endless(route) && radiusOf(this.far) ? route : wander(home, this.far, this.dice);
    } else {
      // an evening of stops from an older version: it joins the saved ones, and its first stop is home
      const q = route?.stops[0], w = WORLD_SPOTS.find((k) => k.world.id === 'cathedral-strings')!;
      this.home = q ?? newStop(w.x, w.y);
      if (route && endless(route)) this.far = farOf(q!.stray);
      this.keepOld([route, readRoute(read(ASIDE), mine)]);
      this.route = wander(this.home, this.far, this.dice);
    }
    this.engine.setParams({ ...this.engine.getParams(), toneMood: 'auto', master: this.gain() });
    this.params = this.engine.setKey('auto');
    this.travel(0, 0);
    // what older versions stored is written back in today's form, once and for all
    this.keep();
    if (this.keepSaved()) try { localStorage.removeItem(ASIDE); } catch { /* it stays, and does no harm */ }
    this.keepOwn();
  }
  /** Evenings of stops from an older version, put with the saved ones unless they are there already or nobody made them. */
  private keepOld(list: Array<Route | null>): void {
    const mark = (r: Route) => r.stops.map((q) => `${q.at ?? `${q.x},${q.y}`} ${q.min} ${q.stray}`).join(), seen = new Set([firstRoute(), ...this.saved.map((e) => e.route)].map(mark));
    const day = new Date().toLocaleDateString([], { month: 'short', day: 'numeric' });
    for (const [i, r] of list.entries()) {
      if (!r || endless(r) || seen.has(mark(r))) continue;
      seen.add(mark(r));
      this.saved = [{ id: `${Date.now().toString(36)}${i}`, name: `Your stops until ${day}`, savedAt: Date.now(), route: r }, ...this.saved];
    }
  }

  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  snapshot = (): number => this.version;
  private changed(): void { this.version++; for (const fn of this.listeners) fn(); }
  private keep(): void { write(KEY, { ...(writeRoute(this.route) as object), v: 4, home: this.home, far: this.far, dice: this.dice, kept: this.kept?.id ?? null } satisfies Stored); }
  private keepSaved(): boolean { return write(SAVED, this.saved.map((e) => ({ ...e, route: writeRoute(e.route) }))); }
  /** One place, for as long as the listener likes. */
  get endless(): boolean { return endless(this.route); }

  /** Only a saved evening can have an end. */
  get fades(): boolean { return this.prefs.fade && !!this.kept && !this.endless; }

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
  /** Other harmonies for the place we are at. */
  reseed(): void {
    const id = this.route.stops[this.stop].id, seed = 1 + Math.floor(Math.random() * 1e6), f = (q: Stop) => (q.id === id ? { ...q, seed } : q);
    this.home = f(this.home);
    this.edit({ stops: this.route.stops.map(f) });
  }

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
      return { mix: b.mix, minutes: (l.leave - l.at) / 60, cross: l.cross, seed: seedOf(q, k), ...(k ? { near: true } : {}), with: b.with };
    });
    const k = Math.max(0, this.legs.findLastIndex((l) => l.at <= time + 0.001));
    this.leaving = true;
    this.params = this.engine.travel(stops, { from: { stop: k, sec: Math.max(0, time - this.legs[k].at) }, sec, end: this.fades ? 'fade' : 'loop' });
    this.leaving = false;
    this.time = time;
    this.lay(time - was);
  }
  /** What sounds at a place of a stop. A world of one's own keeps its character where it strays to, and so do unsaved changes. */
  private heard(q: Stop, x: number, y: number): { mix: Record<string, number>; with: Settings } {
    const b = heardAt(x, y), o = placeAt(q.x, q.y).own, c = changeAt(q.x, q.y);
    if ((!o && !c) || (x === q.x && y === q.y)) return b;
    if (!o) return { mix: b.mix, with: { ...b.with, ...c!.set } };
    const mix: Record<string, number> = {};
    for (const [id, w] of Object.entries(o.mix)) mix[id] = 0.6 * w;
    for (const [id, w] of Object.entries(b.mix)) mix[id] = (mix[id] ?? 0) + 0.4 * w;
    return { mix, with: { ...o.set, ...c?.set } };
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
  /** Next and previous on the lock screen go by the places on the way, not by the strolls between them. */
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
  part(i: number, sections: Array<{ sec: number }>): number { return this.partIn(i, this.time - arrival(this.route, i), sections); }
  private partIn(i: number, sec: number, sections: Array<{ sec: number }>): number {
    let t = sec, k = this.engine.partAt(i, t);
    if (k >= 0) return Math.min(k, sections.length - 1);
    k = 0;
    for (let n = 0; n < 400 && t >= sections[k].sec && sections.length > 1; n++) { t -= sections[k].sec; k = k + 1 < sections.length ? k + 1 : 1; }
    return k;
  }
  /** Goes to where a part begins in the round that is playing, or else to the next time it comes. */
  goPart(i: number, sections: Array<{ sec: number }>, k: number): void {
    const from = arrival(this.route, i), at = (t: number) => this.partIn(i, t, sections), long = 2.5 * sections.reduce((s, q) => s + q.sec, 0);
    let t = Math.max(0, this.time - from);
    while (t > 0 && at(Math.max(0, t - 0.5)) <= at(t)) t = Math.max(0, t - 0.5); // back to where this round began
    const end = t + long;
    while (t < end && at(t) !== k) t += 0.5;
    if (t >= end) t = sections.slice(0, k).reduce((s, q) => s + q.sec, 0);
    this.seek(from + t + 0.1);
    if (!this.playing) void this.play();
  }

  // ---- home, and how far from it

  /** The distance the slider allows, on the map. */
  get radius(): number { return radiusOf(this.far); }
  /** What the slider gives while it moves, and otherwise what plays. */
  get plan(): Route { return this.planned ?? this.route; }
  /** The places after this one, and in how many seconds each begins. */
  next(n: number): Array<{ stop: Stop; i: number; sec: number }> {
    const { stops } = this.plan, all = stops.length, k = Math.max(0, stops.findIndex((q) => q.id === this.route.stops[this.stop].id)), out = [];
    if (all < 2) return [];
    let sec = this.planned ? stops[k].min * 60 : starts(this.route)[k + 1] - this.time;
    for (let j = 1; j <= Math.min(n, this.fades ? all - 1 - k : all - 1); j++) { const i = (k + j) % all; out.push({ stop: stops[i], i, sec }); sec += stops[i].min * 60; }
    return out;
  }

  /** Changes the route but stays where we are: at the same place, the same time after it began. Where that place is gone, home begins. */
  private edit(route: Route): void {
    this.where();
    const id = this.route.stops[this.stop].id, into = this.time - starts(this.route)[this.stop];
    this.route = route;
    const i = route.stops.findIndex((q) => q.id === id), st = starts(route), long = i < 0 ? 0 : st[i + 1] - st[i];
    this.travel(i < 0 ? 0.01 : st[i] + (into < long - 60 ? into : 60), this.playing ? 1.25 : 0);
    this.keep();
    this.changed();
  }
  private replace(r: Route): void {
    this.planned = null;
    this.route = r;
    this.travel(0, this.playing ? 1.75 : 0);
    this.keep();
    this.changed();
  }
  /** Makes a spot home and goes there. The slider keeps its place. */
  setHome(x: number, y: number): void {
    if (this.kept || Math.hypot(x - this.home.x, y - this.home.y) > 1 || this.home.at !== nameAt(x, y)) { this.settleAt(newStop(x, y)); return; }
    if (this.stop) this.go(0); else if (!this.playing) void this.play();
  }
  private settleAt(q: Stop): void {
    this.kept = null;
    this.home = q;
    this.replace(wander(q, this.far, this.dice));
    if (!this.playing) void this.play();
  }
  /** The slider. Until `done` only the picture follows, and the music goes on as it was. */
  setFar(v: number, done = true): void {
    const far = v < STILL ? 0 : Math.min(1, v);
    if (far === this.far && !(done && this.planned)) return;
    this.far = far;
    const r = wander(this.home, far, this.dice);
    if (!done) { this.planned = r; this.changed(); return; }
    this.planned = null;
    this.edit(r);
  }
  /** Something else for one place on the way. */
  swap(i: number): void { if (i !== this.stop) this.edit(swapped(this.route, i, this.home, this.far)); }
  /** Another way through other places. */
  another(): void { this.dice = 1 + Math.floor(Math.random() * 1e6); this.edit(wander(this.home, this.far, this.dice)); }

  // ---- evenings from when the app had stops

  load(id: string): void {
    const e = this.saved.find((q) => q.id === id);
    if (!e) return;
    const q = e.route.stops[0];
    if (endless(e.route)) { this.far = farOf(q.stray); this.settleAt({ ...q }); return; }
    this.kept = e;
    this.replace(e.route);
    if (!this.playing) void this.play();
  }
  forget(id: string): void {
    this.saved = this.saved.filter((q) => q.id !== id);
    this.keepSaved();
    if (this.kept?.id === id) this.settleAt(this.home); else this.changed();
  }

  // ---- worlds of one's own

  get own(): readonly OwnWorld[] { return OWN_SPOTS; }
  private keepOwn(): void { write(OWN, { layout: LAYOUT, old: true, list: OWN_SPOTS }); }
  /** Reads the listener's worlds. Mixes from before the map become worlds too. */
  private recall(): void {
    const r = read(OWN) as { layout?: number; old?: boolean; list?: OwnWorld[] } | null;
    setOwn((Array.isArray(r?.list) ? r!.list : []).filter((o) => o?.id && o.mix && Object.keys(o.mix).length && Number.isFinite(o.x) && Number.isFinite(o.y)).slice(0, MAX_OWN).map((o) => ({ ...o, name: String(o.name), set: clean(o.set ?? {}) })));
    if (r && r.layout !== LAYOUT) for (const o of OWN_SPOTS) this.place(o.id);
    const old = r?.old ? null : read(OLD);
    if (Array.isArray(old)) for (const e of old) if (e?.params && e?.name) { const set = clean(e.params as Settings), [x, y] = spotFor(shown(DEFAULT_PARAMS, set)); this.adopt(String(e.name), blendAt(x, y).mix, set); }
  }
  /** Puts a world where the map sounds most like it, so it also looks the part. */
  private place(id: string): void {
    const o = OWN_SPOTS.find((q) => q.id === id)!, [x, y] = spotFor(shown(soundOf(o.mix), o.set), id);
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
  /** Everything that remembers a place: the way, home and the saved evenings. */
  private stopsAt(id: string): Stop[] { return [...this.route.stops, this.home, ...this.saved.flatMap((e) => e.route.stops)].filter((q) => q.at === `own:${id}`); }
  /** They follow a world when it finds a new place. */
  private follow(id: string): void { const p = spotOf(`own:${id}`); if (p) for (const q of this.stopsAt(id)) { q.x = p[0]; q.y = p[1]; } }

  // ---- changing what plays

  private recallChanges(): void {
    const r = read(CHANGED) as { map?: number; list?: Change[] } | null, map = r?.map ?? MAP;
    setChanges((Array.isArray(r?.list) ? r!.list : []).flatMap((c) => {
      const p = typeof c?.at === 'string' && c.set && typeof c.set === 'object' ? pointOf(c.at) : null, set = p ? clean(c.set) : {};
      if (!p || !Object.keys(set).length) return [];
      return [{ at: c.at.includes(':') ? c.at : placeKey(...movedSpot(...p, map)), set }];
    }));
  }
  private keepChanges(): void { write(CHANGED, { map: MAP, list: CHANGES }); }
  /** The place of a stop, as changes know it. */
  keyOf(i: number): string { const q = this.route.stops[i]; return placeKey(q.x, q.y); }
  /** The place that plays. */
  get here(): string { return this.keyOf(this.stop); }
  isHere(at: string): boolean { return this.here === at; }
  isChanged(at: string): boolean { return CHANGES.some((c) => c.at === at); }
  get changes(): readonly Change[] { return CHANGES; }
  /** What the last press on Original took away, until something else is changed. */
  private dropped: Change | null = null;
  canBringBack(at: string): boolean { return this.dropped?.at === at && !this.isChanged(at); }

  /** Moves one slider of a place. Nothing is saved: the place keeps the change until it is saved as a world or put back. */
  tune<K extends keyof SynthParams>(at: string, k: K, v: SynthParams[K]): void {
    const p = pointOf(at);
    if (!p) return;
    const set: Settings = { ...CHANGES.find((c) => c.at === at)?.set, [k]: v };
    if (madeAt(...p)[k] === v) delete set[k];
    this.dropped = null;
    this.change(at, set);
    if (this.isHere(at)) { this.engine.setParams({ ...this.engine.getParams(), [k]: v }, 'here'); this.params = this.engine.getParams(); }
    window.clearTimeout(this.later);
    this.later = window.setTimeout(() => this.settle(0.5), 700); // the land learns of it when the finger rests
    this.changed();
  }
  private change(at: string, set: Settings): void {
    const rest = CHANGES.filter((c) => c.at !== at);
    setChanges(Object.keys(set).length ? [...rest, { at, set }].slice(-MAX_CHANGES) : rest);
    this.keepChanges();
  }
  /** The place as it was made. */
  putBack(at: string): void {
    const c = CHANGES.find((q) => q.at === at);
    if (!c) return;
    this.dropped = c;
    this.change(at, {});
    this.settle(0.6);
  }
  bringBack(): void {
    const c = this.dropped;
    if (!c) return;
    this.dropped = null;
    this.change(c.at, c.set);
    this.settle(0.6);
  }
  /**
   * Saves a place as it is heard now as a world of the listener's own, and the place is as it was made again. The music
   * goes on in the new world without a break. Returns null when there is no room.
   */
  saveAs(at: string, name: string): OwnWorld | null {
    const p = pointOf(at);
    if (!p || OWN_SPOTS.length >= MAX_OWN) return null;
    const on = new Set([...this.route.stops, this.home].filter((q) => placeKey(q.x, q.y) === at).map((q) => q.id)), here = this.isHere(at);
    const b = heardAt(...p), o = this.adopt(name.trim().slice(0, 40) || `My ${placeAt(...p).title}`, b.mix, b.with);
    if (!o) return null;
    this.change(at, {});
    this.keepOwn();
    if (this.kept) { if (here) this.settleAt(newStop(o.x, o.y)); else this.settle(0.5); return o; } // an old evening stays as it is
    const move = (q: Stop): Stop => (on.has(q.id) ? { ...q, x: o.x, y: o.y, at: `own:${o.id}` } : q);
    this.route = { stops: this.route.stops.map(move) };
    this.home = move(this.home);
    this.settle(0.5);
    return o;
  }
  /** Puts the changes to a world of the listener's own into that world. */
  update(id: string, name?: string): void {
    const at = `own:${id}`, set = CHANGES.find((c) => c.at === at)?.set;
    if (name?.trim()) setOwn(OWN_SPOTS.map((o) => (o.id === id ? { ...o, name: name.trim().slice(0, 40) } : o)));
    if (set) {
      setOwn(OWN_SPOTS.map((o) => (o.id === id ? { ...o, set: clean({ ...o.set, ...set }) } : o)));
      this.change(at, {});
      this.place(id); this.follow(id); this.keepSaved();
    }
    this.keepOwn();
    if (set) this.settle(0.5); else this.changed();
  }
  /** Gives the engine and the land what the places sound like now. */
  private settle(sec: number): void { this.keep(); this.where(); this.travel(this.time, sec); this.changed(); }
  /** What was at it stays where it is and sounds like the map there. */
  removeOwn(id: string): void {
    this.change(`own:${id}`, {});
    setOwn(OWN_SPOTS.filter((o) => o.id !== id));
    for (const q of this.stopsAt(id)) delete q.at;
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

  dispose(): void { window.clearInterval(this.timer); window.clearTimeout(this.later); this.engine.dispose(); setPlaying(false); }
}
