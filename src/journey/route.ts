/**
 * Where the music goes: one home, and how far it may wander from there. Out of these two comes a route, which is
 * what the engine follows. At home alone, or strolling close by, the route is a single stop without an end. From
 * WIDE on it is a round trip through places inside the ring. Evenings saved by older versions are routes as well.
 * Everything here is arithmetic on time, so the map, the landscape and the sound always agree on where we are.
 */
import type { SynthParams } from '../audio/types';
import { apartIn } from '../land/alike';
import { songById } from '../audio/studies';
import { blendAt, BOX, MAP, MOVE_SPOTS, movedSpot, nameAt, OWN_SPOTS, placeAt, SONG_SPOTS, spotOf, WORLD_SPOTS, type Point } from '../land/places';
import { hash } from '../land/sow';

export type Settings = Partial<SynthParams>;
export interface Stop {
  id: string;
  x: number;
  y: number;
  /** The name of the place, when it has one. It says where the stop is after the map was laid out anew. */
  at?: string;
  min: number;
  /** How far the music may stray from here, on the map. It always comes back. */
  stray: number;
  /** Decides the harmonies here, so a stop keeps its land wherever it goes in the evening. */
  seed: number;
}
/** Several stops are a journey. A single one has no end: the music stays there, or strolls around it. */
export interface Route { stops: Stop[] }
/** From this distance on the music travels from place to place, and strolls around home below it. */
export const WIDE = 200;
export const MAX_STRAY = WIDE;
/** Seconds of land laid out for a single stop, before it comes round again. */
export const ENDLESS = 5400;
export const endless = (r: Route): boolean => r.stops.length === 1;

export const MIN_STAY = 2, MAX_STAY = 90, MAX_STOPS = 12;
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
export const smooth = (t: number): number => { const u = clamp(t); return u * u * (3 - 2 * u); };

let count = 0;
export function newStop(x: number, y: number, min = 12): Stop {
  const at = nameAt(x, y);
  return { id: `s${Date.now().toString(36)}${(count++).toString(36)}`, x: Math.round(x), y: Math.round(y), ...(at ? { at } : {}), min, stray: /^(song|own):/.test(at ?? '') ? 0 : 60, seed: 1 + Math.floor(Math.random() * 1e6) };
}
const at = (id: string, min: number): Stop => { const w = WORLD_SPOTS.find((s) => s.world.id === id)!; return newStop(w.x, w.y, min); };
/** The evening older versions began with. */
export const firstRoute = (): Route => ({ stops: [at('cathedral-strings', 17), at('midnight-felt', 12), at('tape-clarinet', 14), at('orbital-steelpan', 15), at('shadowed-vault', 19)] });

/** Seconds from the start of the evening at which each stop begins, and the whole length last. */
export function starts(r: Route): number[] {
  if (endless(r)) return [0, ENDLESS];
  const out = [0];
  for (const s of r.stops) out.push(out[out.length - 1] + s.min * 60);
  return out;
}
export const lengthOf = (r: Route): number => starts(r)[r.stops.length];
/** Seconds the way from one stop to the next takes, half of it before the next stop begins. */
export const crossing = (r: Route, i: number): number => Math.min(22, 0.5 * Math.min(r.stops[i].min, r.stops[i + 1].min) * 60);

/** A point on the way from stop i to the next one. The way bends smoothly through every stop. */
export function wayPoint(stops: Array<{ x: number; y: number }>, i: number, u: number): Point {
  const a = stops[i - 1] ?? stops[i], b = stops[i], c = stops[i + 1] ?? b, d = stops[i + 2] ?? c, v = 1 - u;
  const f = (k: 'x' | 'y') => v * v * v * b[k] + 3 * v * v * u * (b[k] + (c[k] - a[k]) / 6) + 3 * v * u * u * (c[k] - (d[k] - b[k]) / 6) + u * u * u * c[k];
  return [f('x'), f('y')];
}

export interface Spot {
  x: number;
  y: number;
  /** The stop we are at, or closest to while travelling. */
  i: number;
  /** The stop we are heading for, or -1. */
  to: number;
  /** How far along the way, 0..1. */
  u: number;
}
/** One place the music goes to, in evening seconds. The engine is given these as its route. */
export interface Leg {
  x: number;
  y: number;
  /** The stop it belongs to. */
  stop: number;
  /** When it is reached, when it is left, and how long the way there takes. */
  at: number;
  leave: number;
  cross: number;
}


/** A stroll takes its time: minutes at every place, and a way there slow enough that no moment of it sounds like a change of piece. */
const STAY = 210, GLIDE = 48;
/** The most two places may differ in sound, by land/alike.ts, for a stroll to join them. */
const SUITS = 0.36;
const measured = new Map<string, number>();
/** How unlike two spots sound, 0..1: every song at the one against every song at the other. */
export function unlike(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const p = Object.entries(blendAt(a.x, a.y).mix), q = Object.entries(blendAt(b.x, b.y).mix), k = JSON.stringify([p, q]);
  let v = measured.get(k);
  if (v === undefined) {
    const sum = (l: Array<[string, number]>) => l.reduce((s, x) => s + x[1], 0) || 1;
    v = p.reduce((s, [i, u]) => s + q.reduce((t, [j, w]) => t + u * w * apartIn(songById(i), songById(j)), 0), 0) / (sum(p) * sum(q));
    if (measured.size > 4000) measured.clear();
    measured.set(k, v);
  }
  return v;
}
/** Where the music has strayed to at the k-th place of a stop. Every third time it is home again. It goes only where the
 * sound suits home, and rather stays than cross into another kind of piece. */
export function strayed(s: Stop, k: number): Point {
  if (k % 3 === 0 || s.stray < 10) return [s.x, s.y];
  const h = (n: number) => hash(s.seed % 9973 + k * 3.7, n);
  const base = unlike(s, s); // a blend differs a little even from itself
  const fits = (p: { x: number; y: number }): boolean => unlike(s, p) - base <= SUITS;
  // it likes to visit what has a name, the nearest in sound first, and otherwise wanders
  const known = [...SONG_SPOTS, ...MOVE_SPOTS].filter((p) => { const d = Math.hypot(p.x - s.x, p.y - s.y); return d > 9 && d <= s.stray && fits(p); }).sort((p, q) => unlike(s, p) - unlike(s, q));
  if (known.length && h(1) < 0.6) { const p = known[Math.floor(h(2) ** 1.6 * known.length)]; return [p.x, p.y]; }
  for (let n = 0; n < 8; n++) {
    const a = h(3 + 7 * n) * Math.PI * 2, d = s.stray * Math.sqrt(0.2 + 0.8 * h(4 + 7 * n)) * (1 - 0.08 * n);
    const x = Math.round(clamp(s.x + Math.cos(a) * d, BOX.x0, BOX.x1)), y = Math.round(clamp(s.y + Math.sin(a) * d, BOX.y0, BOX.y1));
    if (fits({ x, y })) return [x, y];
  }
  return [s.x, s.y];
}

/** When a stop is reached and left. */
export const arrival = (r: Route, i: number, st = starts(r)): number => st[i] + (i ? crossing(r, i - 1) / 2 : 0);
const departure = (r: Route, i: number, st: number[]): number => st[i + 1] - (i < r.stops.length - 1 ? crossing(r, i) / 2 : 0);

/** The whole evening as places in time: every stop, and where the music strays to around it. */
export function legsOf(r: Route): Leg[] {
  const st = starts(r), out: Leg[] = [];
  let before = 0;
  r.stops.forEach((s, i) => {
    let t = arrival(r, i, st);
    const end = departure(r, i, st);
    out.push({ x: s.x, y: s.y, stop: i, at: t, leave: end, cross: before });
    for (let k = 1; s.stray >= 10 && t + STAY + GLIDE + 60 < end; k++) {
      out[out.length - 1].leave = t + STAY;
      t += STAY + GLIDE;
      const [x, y] = strayed(s, k);
      out.push({ x, y, stop: i, at: t, leave: end, cross: GLIDE });
    }
    if (i === r.stops.length - 1) return;
    before = crossing(r, i);
  });
  return out;
}

/** The stop we are at, or closest to, after `sec` seconds. */
export function stopAt(r: Route, sec: number): number {
  const st = starts(r);
  let i = 0;
  while (i < r.stops.length - 1 && sec >= st[i + 1]) i++;
  return i;
}

/** Where we are after `sec` seconds of the evening. */
export function spotAt(r: Route, legs: Leg[], sec: number): Spot {
  const st = starts(r), n = r.stops.length, t = clamp(sec, 0, st[n] - 0.001), i = stopAt(r, t);
  const k = Math.max(0, legs.findLastIndex((l) => l.at - l.cross <= t && l.stop <= i));
  for (const j of [i, i - 1]) {
    if (j < 0 || j > n - 2) continue;
    const c = crossing(r, j), from = st[j + 1] - c / 2;
    if (t <= from || t >= from + c) continue;
    // along the road, from wherever the stroll had got to
    const u = (t - from) / c, e = smooth(u), [x, y] = wayPoint(r.stops, j, e), last = legs.findLast((l) => l.stop === j && l.at <= from) ?? legs[0], s = r.stops[j];
    return { x: x + (last.x - s.x) * (1 - e), y: y + (last.y - s.y) * (1 - e), i, to: j + 1, u };
  }
  const l = legs[k], a = legs[k - 1], u = a && l.cross ? smooth((t - (l.at - l.cross)) / l.cross) : 1;
  return a && u < 1 && a.stop === l.stop ? { x: a.x + (l.x - a.x) * u, y: a.y + (l.y - a.y) * u, i, to: -1, u: 0 } : { x: l.x, y: l.y, i, to: -1, u: 0 };
}

// ---- one home, and how far

/** The slider's first part, where the music stays home. */
export const STILL = 0.04;
/** Gives the middle of the slider to the strolls around home; the way begins a little past it. */
const BEND = 2.45;
/** How far the music may go from home, on the map, for a slider from 0 to 1. */
export const radiusOf = (far: number): number => (far < STILL ? 0 : 24 + 760 * Math.min(1, far) ** BEND);
/** The slider for a distance. */
export const farOf = (radius: number): number => (radius < 24 ? 0 : clamp(Math.max(STILL, ((radius - 24) / 760) ** (1 / BEND))));

interface Spotted { x: number; y: number; at: string }
/** Everything with a name inside the ring. */
function inside(home: { x: number; y: number }, r: number): Spotted[] {
  const all: Spotted[] = [
    ...SONG_SPOTS.map((q) => ({ x: q.x, y: q.y, at: `song:${q.study.song.id}` })),
    ...MOVE_SPOTS.map((m) => ({ x: m.x, y: m.y, at: `move:${m.world.id}/${m.recipe.id}` })),
    ...OWN_SPOTS.map((o) => ({ x: o.x, y: o.y, at: `own:${o.id}` })),
  ];
  return all.filter((p) => { const d = apart(p, home); return d > 12 && d <= r; });
}
const apart = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
/** Places on a round trip, home among them, and the minutes at each. */
export const ROUND = 8, LEG_MIN = 18;
const dice = (at: string, seed: number, k = 1): number => hash([...at].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, seed % 9973), k);
const visit = (p: Spotted, seed: number): Stop => ({ id: `v${seed}.${p.at}`, x: Math.round(p.x), y: Math.round(p.y), at: p.at, min: LEG_MIN, stray: p.at.startsWith('move:') ? 50 : 0, seed: 1 + Math.floor(dice(p.at, seed, 5) * 1e6) });

/** The route for a home and a distance. The same ones always give the same route, so a slider moved and moved back changes nothing. */
export function wander(home: Stop, far: number, seed: number): Route {
  const r = radiusOf(far);
  if (r < WIDE) return { stops: [{ ...home, stray: r }] };
  // it leans to the outer part of the ring, so that going farther really leads farther
  const pool = inside(home, r).map((p) => ({ p, rank: dice(p.at, seed) * (1.4 - 0.9 * (apart(p, home) / r)) })).sort((a, b) => a.rank - b.rank).map((q) => q.p);
  const picks: Spotted[] = [];
  for (const gap of [110, 70, 45, 25]) for (const p of pool) {
    if (picks.length >= ROUND - 1) break;
    if (!picks.includes(p) && apart(p, home) > Math.min(gap, 60) && picks.every((q) => apart(p, q) > gap)) picks.push(p);
  }
  return { stops: [{ ...home, stray: 0, min: LEG_MIN }, ...round(home, picks, dice('way', seed) < 0.5).map((p) => visit(p, seed))] };
}
/** Puts places in the order of a short round trip, so the way never crosses itself. */
function round(home: { x: number; y: number }, picks: Spotted[], back: boolean): Spotted[] {
  const way: Array<{ x: number; y: number }> = [home];
  for (const p of picks) {
    let best = 0, add = Infinity;
    way.forEach((a, i) => { const b = way[(i + 1) % way.length], d = apart(a, p) + apart(p, b) - apart(a, b); if (d < add) { add = d; best = i + 1; } });
    way.splice(best, 0, p);
  }
  for (let again = true, n = 0; again && n < 30; n++) {
    again = false;
    for (let i = 1; i < way.length - 1; i++) for (let j = i + 1; j < way.length; j++) {
      const a = way[i - 1], b = way[i], c = way[j], d = way[(j + 1) % way.length];
      if (apart(a, c) + apart(b, d) < apart(a, b) + apart(c, d) - 0.01) { way.splice(i, j - i + 1, ...way.slice(i, j + 1).reverse()); again = true; }
    }
  }
  const out = way.slice(1) as Spotted[];
  return back ? out.reverse() : out;
}
/** Another place for one stop of a round trip, in the same part of the way. */
export function swapped(r: Route, i: number, home: Stop, far: number, rnd: () => number = Math.random): Route {
  const left = inside(home, radiusOf(far)).filter((p) => !r.stops.some((q) => apart(p, q) < 25));
  if (i < 1 || !r.stops[i] || !left.length) return r;
  const a = r.stops[i - 1], b = r.stops[(i + 1) % r.stops.length], near = left.sort((p, q) => apart(a, p) + apart(p, b) - apart(a, q) - apart(q, b)).slice(0, 6);
  return { stops: r.stops.map((q, k) => (k === i ? visit(near[Math.floor(rnd() * near.length)], 1 + Math.floor(rnd() * 1e6)) : q)) };
}

/** Reads a stored route, or null when it isn't one. `mine` turns sliders changed at a stop, which older versions allowed, into a world of its own. */
export function readRoute(raw: unknown, mine?: (name: string, at: Point, set: Settings) => Point): Route | null {
  const r = raw as { v?: number; map?: number; stops?: Array<Partial<Stop> & { set?: Settings }>; all?: Settings } | null;
  if (!r || !Array.isArray(r.stops)) return null;
  const map = r.map ?? ((r.v ?? 0) >= 2 ? 2 : 1), isMap = (o: unknown): o is Settings => !!o && typeof o === 'object';
  const stops = r.stops.filter((s) => Number.isFinite(s?.x) && Number.isFinite(s?.y) && Number.isFinite(s?.min)).slice(0, MAX_STOPS).map((s) => {
    let [x, y]: Point = (s.at && spotOf(s.at)) || movedSpot(s.x!, s.y!, map);
    const set = { ...(isMap(r.all) ? r.all : {}), ...(isMap(s.set) ? s.set : {}) };
    if (mine && Object.keys(set).length) [x, y] = mine(`My ${placeAt(x, y).title}`, [x, y], set);
    const q = newStop(x, y, clamp(Math.round(s.min!), MIN_STAY, MAX_STAY));
    return { ...q, ...(typeof s.id === 'string' ? { id: s.id } : {}), ...(Number.isFinite(s.seed) ? { seed: s.seed! } : {}), ...(Number.isFinite(s.stray) ? { stray: clamp(s.stray!, 0, MAX_STRAY) } : {}) };
  });
  return stops.length ? { stops } : null;
}
export const writeRoute = (r: Route): unknown => ({ v: 2, map: MAP, ...r });
