/**
 * Who plays, how loud and in what way, at any moment of the evening. The land draws it as four hills.
 * All of it is written before a note sounds: which parts take turns, their levels, and the harmonies.
 */
import type { Moment } from '../audio/core/conductor';
import type { Instrument, Layer } from '../audio/core/model';
import { DEFAULT_PARAMS } from '../audio/params';
import { finishAt, Route, type RouteStop } from '../audio/route';
import type { VoiceKey } from '../audio/types';
import { FAMILY } from '../audio/core/model';
import { hash } from './sow';
import { placeOf, type Score } from './score';

/** The hills from near to far: the bass, the warm held middle, what is struck or plucked, and the high held sounds. */
export const HILLS = 4;
const STRUCK = new Set<Layer['role']>(['pulse', 'run', 'chords', 'line', 'roll']);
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
const nameOf = (l: Layer): string => (l.inst === 'synth' ? SYNTH[l.id.split('-')[1]] : undefined) ?? NAMES[l.inst];

/** The one heard most on a hill. */
export interface Player { name: string; icon: VoiceKey }
interface Band { loud: number; who: Player | null; quick: number; wave: number }
const NONE: Band = { loud: 0, who: null, quick: 0, wave: 12 };

const GRID = 4, DEEP = 32;
/** Where a hill lies when nothing plays on it, and how high it can rise. */
const BASE = [35, 44.5, 54, 62.5], RISE = [14, 14, 11.5, 11];
/** Harmonies that pass quickly share a wave, so a hill is never shorter than this. */
const SHORT = 7;
/** A hill answers a new harmony a little after the one before it, so they never all dip at once. */
const LAG = [0, 2.4, 0.9, 4.2];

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

export class Players {
  private readonly seen = new Map<number, Band[]>();
  private readonly of = new WeakMap<Moment, Band[]>();
  /** Where the waves begin: at harmonies, counted afresh in every place so a change elsewhere never moves them. */
  private readonly starts: number[] = [];
  constructor(private readonly moment: (t: number) => Moment, score: Score) {
    let place = '';
    for (const c of score.chords) {
      const p = placeOf(c.uid);
      if (p !== place || c.at - this.starts[this.starts.length - 1] >= SHORT) this.starts.push(c.at);
      place = p;
    }
    this.starts.push((score.chords[score.chords.length - 1]?.at ?? 0) + 20);
  }
  /** The stretch of harmony a moment lies in. */
  private phrase(t: number): { at: number; sec: number } {
    const { starts } = this;
    let a = 0, b = starts.length - 2;
    while (a < b) { const m = (a + b + 1) >> 1; if (starts[m] <= t) a = m; else b = m - 1; }
    return { at: starts[a], sec: Math.max(1, starts[a + 1] - starts[a]) };
  }
  /** The same players over other harmonies. */
  over(score: Score): Players { return new Players(this.moment, score); }

  private bands(i: number): Band[] {
    let b = this.seen.get(i);
    if (b) return b;
    const m = this.moment(Math.max(0, i * GRID));
    b = this.of.get(m);
    if (!b) {
      const list: Array<Layer[]> = [[], [], [], []];
      let top = -60;
      for (const l of m.layers) if (l.role !== 'air' && l.level > -60) { list[hillOf(l)].push(l); top = Math.max(top, l.level); }
      const full = (top - 3) / 2; // half against what else plays, half for what it is
      b = list.map((ls) => {
        if (!ls.length) return NONE;
        const amp = (l: Layer) => 10 ** (l.level / 20), sum = ls.reduce((a, l) => a + amp(l), 0), lead = ls.reduce((a, l) => (l.level > a.level ? l : a));
        const db = 10 * Math.log10(ls.reduce((a, l) => a + amp(l) ** 2, 0)), of = (f: (l: Layer) => number) => ls.reduce((a, l) => a + amp(l) * f(l), 0) / sum;
        return {
          loud: Math.max(0, Math.min(1, 1 - (full - db) / DEEP)), who: { name: nameOf(lead), icon: FAMILY[lead.inst] },
          quick: of((l) => (l.role === 'pulse' || l.role === 'run' || l.role === 'roll' ? 1 : l.role === 'line' ? 0.7 : l.role === 'chords' ? 0.45 : l.role === 'hits' ? 0.5 : 0)),
          wave: of((l) => Math.max(5, Math.min(26, l.every || 14))),
        };
      });
      this.of.set(m, b);
    }
    this.seen.set(i, b);
    return b;
  }
  /** 0 = silent, 1 = as loud as it gets. Changes over several seconds. */
  loud(hill: number, t: number): number {
    const q = t / GRID, i = Math.floor(q);
    let a = 0, n = 0;
    for (let k = -1; k <= 2; k++) { const w = Math.max(0, 2 - Math.abs(q - i - k)); a += w * this.bands(i + k)[hill].loud; n += w; }
    return a / n;
  }
  who(hill: number, t: number): Player | null { const b = this.bands(Math.round(t / GRID))[hill]; return b.loud > 0.12 ? b.who : null; }

  /**
   * The line of a hill. It is as high as its players are loud. Each harmony is a wave of it: the bass is
   * struck and fades, held sounds swell and sink, and quick notes ripple.
   */
  height(hill: number, time: number): number {
    const t = time - LAG[hill], loud = this.loud(hill, time);
    if (loud <= 0) return BASE[hill];
    const { at, sec } = this.phrase(t), u = Math.max(0, Math.min(1, (t - at) / sec)), b = this.bands(Math.round((at + sec / 2) / GRID))[hill], s0 = Math.round(at * 10) + hill * 53;
    /** Waves of about `long` seconds, some tall and some low, each leaning a little. It rests at both ends. */
    const waves = (long: number, vary: number, seed: number) => {
      const n = Math.max(1, Math.round(sec / long)), x = u * n, k = Math.min(n - 1, Math.floor(x));
      return (0.5 - 0.5 * Math.cos(2 * Math.PI * (x - k) ** (0.72 + 0.66 * hash(s0 + k * 3.1, seed + 1)))) * (1 - vary * hash(s0 + k * 3.1, seed));
    };
    let shape: number;
    if (hill === 0) {
      const up = Math.min(0.42, 3.4 / sec);
      shape = (u < up ? 0.5 - 0.5 * Math.cos((Math.PI * u) / up) : (0.5 + 0.5 * Math.cos((Math.PI * (u - up)) / (1 - up))) ** 1.25) * (1 - 0.6 * hash(s0, 7));
    } else shape = waves(Math.max(8, b.wave * 1.25), 0.62, 8);
    if (hill === 2 && b.quick > 0.05) shape = shape * (1 - 0.4 * b.quick) + 0.4 * b.quick * waves(3.6 + 2 * hash(s0, 5), 0.7, 9);
    return BASE[hill] + RISE[hill] * loud ** 1.2 * (0.3 + 0.7 * shape);
  }
}
