/**
 * An evening: stops on the map, how long to stay at each, and what was changed there.
 * Everything here is arithmetic on time, so the map, the landscape and the sound always agree on where we are.
 */
import type { SynthParams } from '../audio/types';
import { BOX, MOVE_SPOTS, movedSpot, nameAt, placeAt, SONG_SPOTS, spotOf, WORLD_SPOTS, type Point } from '../land/places';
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
/** Several stops are a journey. A single one has no end: the music stays there. */
export interface Route { stops: Stop[] }
export const MAX_STRAY = 150;
/** Seconds of land laid out for a single stop, before it comes round again. */
export const ENDLESS = 5400;
export const endless = (r: Route): boolean => r.stops.length === 1;

export const MIN_STAY = 2, MAX_STAY = 90, MAX_STOPS = 12;
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
export const smooth = (t: number): number => { const u = clamp(t); return u * u * (3 - 2 * u); };

let count = 0;
export function newStop(x: number, y: number, min = 12): Stop {
  const at = nameAt(x, y);
  return { id: `s${Date.now().toString(36)}${(count++).toString(36)}`, x: Math.round(x), y: Math.round(y), ...(at ? { at } : {}), min, stray: /^(song|own):/.test(at ?? '') ? 0 : 40, seed: 1 + Math.floor(Math.random() * 1e6) };
}
const at = (id: string, min: number): Stop => { const w = WORLD_SPOTS.find((s) => s.world.id === id)!; return newStop(w.x, w.y, min); };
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

const near = (s: { x: number; y: number }, p: { x: number; y: number }): boolean => Math.hypot(s.x - p.x, s.y - p.y) < 9;
export const onSong = (s: { x: number; y: number }): boolean => SONG_SPOTS.some((p) => near(s, p));

const STAY = 150, GLIDE = 18;
/** Where the music has strayed to at the k-th place of a stop. Every third time it is home again. */
export function strayed(s: Stop, k: number): Point {
  if (k % 3 === 0 || s.stray < 10) return [s.x, s.y];
  const h = (n: number) => hash(s.seed % 9973 + k * 3.7, n);
  // it likes to visit what has a name, and otherwise wanders
  const known = [...SONG_SPOTS, ...MOVE_SPOTS].filter((p) => { const d = Math.hypot(p.x - s.x, p.y - s.y); return d > 9 && d <= s.stray; });
  if (known.length && h(1) < 0.6) { const p = known[Math.floor(h(2) * known.length)]; return [p.x, p.y]; }
  const a = h(3) * Math.PI * 2, d = s.stray * Math.sqrt(0.2 + 0.8 * h(4));
  return [Math.round(clamp(s.x + Math.cos(a) * d, BOX.x0, BOX.x1)), Math.round(clamp(s.y + Math.sin(a) * d, BOX.y0, BOX.y1))];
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

/** A new evening of five stops. `close` keeps each stop near the one before. */
export function planRoute(close: boolean, from: { x: number; y: number } | null, rnd: () => number = Math.random): Route {
  const pool = [...MOVE_SPOTS.map((m) => ({ x: m.x, y: m.y })), ...SONG_SPOTS.map((s) => ({ x: s.x, y: s.y }))];
  const stops: Stop[] = [];
  let cur = from ?? pool[Math.floor(rnd() * pool.length)];
  const len = () => 11 + Math.floor(rnd() * 9);
  stops.push(newStop(cur.x, cur.y, len()));
  while (stops.length < 5) {
    const far = (p: Point | { x: number; y: number }) => { const q = Array.isArray(p) ? { x: p[0], y: p[1] } : p; return Math.min(...stops.map((s) => Math.hypot(s.x - q.x, s.y - q.y))); };
    const ok = pool.filter((p) => { const d = Math.hypot(p.x - cur.x, p.y - cur.y); return far(p) > 60 && (close ? d < 230 : d > 190); });
    const list = ok.length ? ok : pool.filter((p) => far(p) > 40);
    cur = list[Math.floor(rnd() * list.length)];
    stops.push(newStop(cur.x, cur.y, len()));
  }
  return { stops };
}

export type Quick = 'near' | 'far' | 'mix';
/** One more stop without looking for it: close to the last one, somewhere not visited yet, or between the last one and a song beside it. */
export function quickStop(r: Route, kind: Quick, rnd: () => number = Math.random): Stop {
  const last = r.stops[r.stops.length - 1], pool = [...MOVE_SPOTS.map((m) => ({ x: m.x, y: m.y })), ...SONG_SPOTS.map((s) => ({ x: s.x, y: s.y }))];
  const gap = (p: { x: number; y: number }) => Math.min(...r.stops.map((s) => Math.hypot(s.x - p.x, s.y - p.y))), free = pool.filter((p) => gap(p) > 30);
  const byLast = [...free].sort((a, b) => Math.hypot(a.x - last.x, a.y - last.y) - Math.hypot(b.x - last.x, b.y - last.y));
  const list = kind === 'far' ? [...free].sort((a, b) => gap(b) - gap(a)).slice(0, 9) : byLast.slice(0, 7), p = list[Math.floor(rnd() * list.length)] ?? pool[0];
  return kind === 'mix' ? newStop((last.x + p.x) / 2, (last.y + p.y) / 2) : newStop(p.x, p.y, onSong(p) ? 8 : 12);
}

/** Reads a stored route, or null when it isn't one. `mine` turns sliders changed at a stop, which older versions allowed, into a world of its own. */
export function readRoute(raw: unknown, mine?: (name: string, at: Point, set: Settings) => Point): Route | null {
  const r = raw as { v?: number; stops?: Array<Partial<Stop> & { set?: Settings }>; all?: Settings } | null;
  if (!r || !Array.isArray(r.stops)) return null;
  const isMap = (o: unknown): o is Settings => !!o && typeof o === 'object';
  const stops = r.stops.filter((s) => Number.isFinite(s?.x) && Number.isFinite(s?.y) && Number.isFinite(s?.min)).slice(0, MAX_STOPS).map((s) => {
    let [x, y]: Point = r.v === 2 ? (s.at && spotOf(s.at)) || [s.x!, s.y!] : movedSpot(s.x!, s.y!);
    const set = { ...(isMap(r.all) ? r.all : {}), ...(isMap(s.set) ? s.set : {}) };
    if (mine && Object.keys(set).length) [x, y] = mine(`My ${placeAt(x, y).title}`, [x, y], set);
    const q = newStop(x, y, clamp(Math.round(s.min!), MIN_STAY, MAX_STAY));
    return { ...q, ...(Number.isFinite(s.seed) ? { seed: s.seed! } : {}), ...(Number.isFinite(s.stray) ? { stray: clamp(s.stray!, 0, MAX_STRAY) } : {}) };
  });
  return stops.length ? { stops } : null;
}
export const writeRoute = (r: Route): unknown => ({ v: 2, ...r });
