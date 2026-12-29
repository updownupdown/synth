/**
 * Who plays and how loud, at any moment of the evening. The land draws it as four hills.
 * All of it is known before a note sounds: which parts take turns, and what they will play (heard.ts).
 */
import type { Moment } from '../audio/core/conductor';
import type { Instrument, Layer } from '../audio/core/model';
import { DEFAULT_PARAMS } from '../audio/params';
import { finishAt, Route, type RouteStop } from '../audio/route';
import { INSTRUMENT_ICON, type IconName } from '../ui/icons';
import { hear, type Heard } from './heard';

/** The hills from near to far: the bass, the warm held middle, what is struck or plucked, and the high held sounds. */
export const HILLS = 4;
const STRUCK = new Set<Layer['role']>(['pulse', 'run', 'chords', 'line', 'roll', 'hand']);
export function hillOf(l: Pick<Layer, 'role' | 'lo' | 'hi'>): number {
  if (l.role === 'bass' || l.role === 'hits') return 0;
  if (STRUCK.has(l.role)) return 2;
  const mid = (l.lo + l.hi) / 2;
  return mid < 42 ? 0 : mid < 66 ? 1 : 3;
}

const NAMES: Record<Instrument, string> = {
  strings: 'Strings', violins: 'Violins', horn: 'Horn', organ: 'Organ', reed: 'Harmonium', clarinet: 'Clarinet', glass: 'Glass', bowed: 'Bowed metal', choir: 'Choir', saw: 'Synth', hollow: 'Synth', warm: 'Warm synth',
  piano: 'Piano', pan: 'Steelpan', marimba: 'Marimba', wood: 'Xylophone', bar: 'Metal bars', glock: 'Glockenspiel', chime: 'Chimes', guitar: 'Guitar', harp: 'Harp', log: 'Wood rattle', sub: 'Deep bass', drum: 'Drum', air: 'Wind', synth: 'Synth',
};
const SYNTH: Record<string, string> = { pipe: 'Pipe', hum: 'Hum', bell: 'Bells', deep: 'Deep hum', reed: 'Reed', voice: 'Voice', run: 'Synth' };
/** The synth's own sounds are named and drawn after what they resemble. */
const SYNTH_ICON: Record<string, IconName> = { pipe: 'organ', hum: 'wave', bell: 'bell', deep: 'wave', reed: 'reed', voice: 'choir' };
export const iconOf = (l: Layer): IconName => (l.inst === 'synth' ? SYNTH_ICON[l.id.split('-')[1]] : undefined) ?? INSTRUMENT_ICON[l.inst];
export const nameOf = (l: Layer): string => (l.inst === 'synth' ? SYNTH[l.id.split('-')[1]] : undefined) ?? NAMES[l.inst];

/** The room the music sounds in, each 0..1: how big it is, how long it echoes, how much it shimmers, how much of it is heard. */
export interface Room { big: number; long: number; shine: number; much: number }
const unit = (v: number): number => Math.max(0, Math.min(1, v));
export const roomOf = ({ size, decay, shimmer, level }: Moment['space']): Room => ({ big: unit((size - 0.45) / 1.05), long: unit(Math.log2(decay / 1.7) / 3), shine: unit(shimmer / 0.24), much: unit(1 + level / 16) });

/** The one heard most on a hill. */
export interface Player { name: string; icon: IconName }

const GRID = 4;
/** So many steps to each side decide together who leads. */
const STAY = 3;
/** Where a hill lies when nothing plays on it, and how high it can rise. */
const BASE = [35, 44.5, 54, 62.5], RISE = [14, 13.5, 12, 11];
/** A bell curve of weights, `wide` seconds to each side of its middle. */
const bell = (wide: number): number[] => { const n = Math.ceil(wide * 2.4); return Array.from({ length: 2 * n + 1 }, (_, i) => Math.exp(-(((i - n) / wide) ** 2) / 2)); };
/** What the ear takes in as one, and how long it remembers what was usual. */
const EAR = bell(2.1), HABIT = bell(11);
const over = (w: number[], i: number, f: (i: number) => number): number => { const n = w.length >> 1; let a = 0, s = 0; w.forEach((v, k) => { a += v * f(i + k - n); s += v; }); return a / s; };

/** The written music at any time. Between two changes of part it stays the same, so each part is worked out once. */
export function musicOf(stops: RouteStop[]): (t: number) => Moment {
  const route = new Route(stops), known = new Map<string, Moment>(), as = (m: Moment) => m;
  const at = (t: number) => (stops.some((q) => q.with && Object.keys(q.with).length) ? finishAt(route, route.moment(t), t, {}, DEFAULT_PARAMS, as).moment : route.moment(t));
  return (t) => {
    const p = route.place(t);
    if (p.crossing > 0) return at(t);
    const key = `${p.stop}:${route.sceneKey(p.stop, t)}`;
    let m = known.get(key);
    if (!m) known.set(key, m = at(t));
    return m;
  };
}

/** The music of a route: what plays at a time, and how loud it will be heard. */
export interface Play { moment: (t: number) => Moment; heard: Heard }
export function playOf(stops: RouteStop[]): Play {
  const moment = musicOf(stops);
  return { moment, heard: hear(stops, moment, hillOf) };
}

export class Players {
  private readonly of = new WeakMap<Moment, Array<Player | null>>();
  constructor(private readonly play: Play) {}

  private readonly known: Array<Map<number, number>> = Array.from({ length: 4 * HILLS }, () => new Map());
  private keep(what: number, hill: number, i: number, f: () => number): number { const m = this.known[what * HILLS + hill]; let v = m.get(i); if (v === undefined) m.set(i, v = f()); return v; }
  private raw(k: number, i: number): number { return this.keep(0, k, i, () => this.play.heard.loud(k, i)); }
  private now(k: number, i: number): number { return this.keep(1, k, i, () => over(EAR, i, (j) => this.raw(k, j))); }
  private usual(k: number, i: number): number { return this.keep(2, k, i, () => over(HABIT, i, (j) => this.now(k, j))); }
  /** The hill at a whole second, 0..1. */
  private rise(k: number, i: number): number {
    return this.keep(3, k, i, () => {
      const slow = this.usual(k, i);
      if (slow < 0.004) return slow;
      // quiet swells are drawn larger than they are, so that music that hardly moves still has a shape: its own
      const step = (j: number) => 10 * Math.log2((this.now(k, j) + 0.01) / (this.usual(k, j) + 0.01)), often = Math.sqrt(over(HABIT, i, (j) => step(j) ** 2));
      const swell = Math.tanh(step(i) / Math.max(0.7, often) / 1.7) * 0.34 * Math.min(1, slow * 2.2);
      return Math.max(0, 0.72 * slow + swell + 0.45 * (this.now(k, i) - slow));
    });
  }
  /** 0 = silent, 1 = as loud as this place gets. */
  loud(hill: number, t: number): number { const i = Math.floor(t), f = t - i; return this.now(hill, i) * (1 - f) + this.now(hill, i + 1) * f; }
  /** The room at a time. It belongs to the place, so it stays the same until the music moves on. */
  room(t: number): Room { return roomOf(this.play.moment(Math.max(0, t)).space); }
  /** The same as the engine has it: seconds, dB and so on. */
  space(t: number): Moment['space'] { return this.play.moment(Math.max(0, t)).space; }
  private readonly names: Array<Map<number, Player | null>> = Array.from({ length: HILLS }, () => new Map());
  /** Who is heard most on a hill, or nobody. Someone who leads for a few seconds only isn't named, so that the names stay readable. */
  who(hill: number, t: number): Player | null {
    const i = Math.max(0, Math.round(t / GRID)), known = this.names[hill].get(i);
    if (known !== undefined) return known;
    const near = Array.from({ length: 2 * STAY + 1 }, (_, k) => this.lead(hill, i + k - STAY)), votes = near.map((a) => near.filter((b) => a?.name === b?.name).length), most = Math.max(...votes);
    const best = votes[STAY] === most ? near[STAY] : near[votes.indexOf(most)];
    this.names[hill].set(i, best);
    return best;
  }
  private lead(hill: number, i: number): Player | null {
    const m = this.play.moment(Math.max(0, i * GRID));
    let b = this.of.get(m);
    if (!b) {
      const list = m.layers.filter((l) => l.role !== 'air' && l.level > -60), top = Math.max(-60, ...list.map((l) => l.level));
      b = [0, 1, 2, 3].map((k) => {
        const lead = list.filter((l) => hillOf(l) === k).reduce<Layer | null>((x, l) => (!x || l.level > x.level ? l : x), null);
        return lead && lead.level > top - 30 ? { name: nameOf(lead), icon: iconOf(lead) } : null;
      });
      this.of.set(m, b);
    }
    return b[hill];
  }
  /** The line of a hill: as high as its instruments are heard, rising and sinking with them, and level where they are silent. */
  height(hill: number, t: number): number {
    const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
    return BASE[hill] + RISE[hill] * (this.rise(hill, i) * (1 - u) + this.rise(hill, i + 1) * u);
  }
}
