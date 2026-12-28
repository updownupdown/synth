/**
 * An evening: stops on the map, how long to stay at each, and what was changed there.
 * Everything here is arithmetic on time, so the map, the landscape and the sound always agree on where we are.
 */
import type { SynthParams } from '../audio/types';
import { biomeAt, MOVE_SPOTS, SONG_SPOTS, WORLD_SPOTS, type Point } from '../land/places';

export type Settings = Partial<SynthParams>;
export interface Stop {
  id: string;
  x: number;
  y: number;
  min: number;
  /** Sliders changed for this stop only. */
  set: Settings;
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
export const newStop = (x: number, y: number, min = 12): Stop => ({ id: `s${Date.now().toString(36)}${(count++).toString(36)}`, x: Math.round(x), y: Math.round(y), min, set: {} });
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
export const crossing = (r: Route, i: number): number => Math.min(90, 0.5 * Math.min(r.stops[i].min, r.stops[i + 1].min) * 60);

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

const near = (s: { x: number; y: number }, p: { x: number; y: number }): boolean => Math.hypot(s.x - p.x, s.y - p.y) < 9;
export const onSong = (s: { x: number; y: number }): boolean => SONG_SPOTS.some((p) => near(s, p));

/** Where the music strolls while it stays: round a world's movements, or in a small loop. A song stays put. */
function stroll(s: Stop, t: number): Point {
  if (onSong(s)) return [0, 0];
  const home = WORLD_SPOTS.find((w) => near(s, w));
  if (home) {
    const m = MOVE_SPOTS.filter((q) => q.world.id === home.world.id), k = Math.floor(t / 210), a = m[k % m.length], b = m[(k + 1) % m.length], u = smooth((t / 210 - k - 0.64) / 0.36);
    return [a.x + (b.x - a.x) * u - home.x, a.y + (b.y - a.y) * u - home.y];
  }
  return [20 * Math.sin(t / 97), 14 * Math.sin(t / 61)];
}

/** Where we are after `sec` seconds of the evening. */
export function spotAt(r: Route, sec: number, drift: boolean): Spot {
  const st = starts(r), n = r.stops.length, t = clamp(sec, 0, st[n] - 0.001);
  let i = 0;
  while (i < n - 1 && t >= st[i + 1]) i++;
  if (i < n - 1) { const c = crossing(r, i), from = st[i + 1] - c / 2; if (t > from) { const u = (t - from) / c, [x, y] = wayPoint(r.stops, i, smooth(u)); return { x, y, i, to: i + 1, u }; } }
  if (i > 0) { const c = crossing(r, i - 1), from = st[i] - c / 2; if (t < from + c) { const u = (t - from) / c, [x, y] = wayPoint(r.stops, i - 1, smooth(u)); return { x, y, i, to: i, u }; } }
  const s = r.stops[i];
  if (!drift) return { x: s.x, y: s.y, i, to: -1, u: 0 };
  const since = t - st[i] - (i ? crossing(r, i - 1) / 2 : 0), left = i < n - 1 ? st[i + 1] - crossing(r, i) / 2 - t : 1e9;
  const [dx, dy] = stroll(s, since), e = smooth(Math.min(since, left) / 45);
  return { x: s.x + dx * e, y: s.y + dy * e, i, to: -1, u: 0 };
}
/** When a stop has been reached, counted from the start of the evening. */
export const arrival = (r: Route, i: number): number => starts(r)[i] + (i ? crossing(r, i - 1) / 2 : 0);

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

/** Reads a stored route, or null when it isn't one. */
export function readRoute(raw: unknown): Route | null {
  const r = raw as Route | null;
  if (!r || !Array.isArray(r.stops)) return null;
  const stops = r.stops.filter((s) => Number.isFinite(s?.x) && Number.isFinite(s?.y) && Number.isFinite(s?.min)).slice(0, MAX_STOPS)
    .map((s) => ({ ...newStop(s.x, s.y, clamp(Math.round(s.min), MIN_STAY, MAX_STAY)), set: s.set && typeof s.set === 'object' ? s.set : {} }));
  return stops.length ? { stops, all: r.all && typeof r.all === 'object' ? r.all : {} } : null;
}
export const mainWorld = (x: number, y: number): number => { const b = biomeAt(x, y); return b.indexOf(Math.max(...b)); };
