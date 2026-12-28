/**
 * An evening: stops on the map, how long to stay at each, and what was changed there.
 * Everything here is arithmetic on time, so the map, the landscape and the sound always agree on where we are.
 */
import type { SynthParams } from '../audio/types';
import { MOVE_SPOTS, SONG_SPOTS, WORLD_SPOTS, type Point } from '../land/places';

export type Settings = Partial<SynthParams>;
export interface Stop {
  id: string;
  x: number;
  y: number;
  min: number;
  /** Sliders changed for this stop only. */
  set: Settings;
  /** Decides the harmonies here, so a stop keeps its land wherever it goes in the evening. */
  seed: number;
}
export interface Route {
  stops: Stop[];
  /** Sliders changed for the whole evening. A stop's own changes win over these. */
  all: Settings;
}

export const MIN_STAY = 2, MAX_STAY = 90, MAX_STOPS = 12;
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
export const smooth = (t: number): number => { const u = clamp(t); return u * u * (3 - 2 * u); };

let count = 0;
export const newStop = (x: number, y: number, min = 12): Stop => ({ id: `s${Date.now().toString(36)}${(count++).toString(36)}`, x: Math.round(x), y: Math.round(y), min, set: {}, seed: 1 + Math.floor(Math.random() * 1e6) });
const at = (id: string, min: number): Stop => { const w = WORLD_SPOTS.find((s) => s.world.id === id)!; return newStop(w.x, w.y, min); };
export const firstRoute = (): Route => ({ stops: [at('cathedral-strings', 17), at('midnight-felt', 12), at('tape-clarinet', 14), at('orbital-steelpan', 15), at('shadowed-vault', 19)], all: {} });

/** Seconds from the start of the evening at which each stop begins, and the whole length last. */
export function starts(r: Route): number[] {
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

/** Where the music strolls while it stays: round a world's movements, or in a small loop. A song stays put. */
function strolls(s: Stop): Point[] {
  if (onSong(s)) return [];
  const home = WORLD_SPOTS.find((w) => near(s, w));
  if (home) return MOVE_SPOTS.filter((q) => q.world.id === home.world.id).map((m) => [m.x, m.y]);
  return [[s.x, s.y], [s.x + 19, s.y - 8], [s.x + 3, s.y + 16], [s.x - 18, s.y + 2]];
}
const STAY = 160, GLIDE = 18;

/** When a stop is reached and left. */
export const arrival = (r: Route, i: number, st = starts(r)): number => st[i] + (i ? crossing(r, i - 1) / 2 : 0);
const departure = (r: Route, i: number, st: number[]): number => st[i + 1] - (i < r.stops.length - 1 ? crossing(r, i) / 2 : 0);

/** The whole evening as places in time: every stop, and the strolls around it. */
export function legsOf(r: Route, drift: boolean): Leg[] {
  const st = starts(r), out: Leg[] = [];
  let before = 0;
  r.stops.forEach((s, i) => {
    let t = arrival(r, i, st);
    const end = departure(r, i, st), walk = drift ? strolls(s) : [];
    out.push({ x: s.x, y: s.y, stop: i, at: t, leave: end, cross: before });
    for (let k = 1; walk.length && t + STAY + GLIDE + 60 < end; k++) {
      out[out.length - 1].leave = t + STAY;
      t += STAY + GLIDE;
      const [x, y] = walk[k % walk.length];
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
export function planRoute(close: boolean, from: { x: number; y: number } | null, all: Settings, rnd: () => number = Math.random): Route {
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
  return { stops, all };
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

/** Reads a stored route, or null when it isn't one. */
export function readRoute(raw: unknown): Route | null {
  const r = raw as Route | null;
  if (!r || !Array.isArray(r.stops)) return null;
  const stops = r.stops.filter((s) => Number.isFinite(s?.x) && Number.isFinite(s?.y) && Number.isFinite(s?.min)).slice(0, MAX_STOPS)
    .map((s) => ({ ...newStop(s.x, s.y, clamp(Math.round(s.min), MIN_STAY, MAX_STAY)), set: s.set && typeof s.set === 'object' ? s.set : {}, ...(Number.isFinite(s.seed) ? { seed: s.seed } : {}) }));
  return stops.length ? { stops, all: r.all && typeof r.all === 'object' ? r.all : {} } : null;
}
