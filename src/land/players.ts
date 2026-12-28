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
const HELD = new Set<Layer['role']>(['pad', 'drone']);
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
interface Band { loud: number; who: Player | null; quick: number; wave: number; move: number }
const NONE: Band = { loud: 0, who: null, quick: 0, wave: 12, move: 0.5 };

const GRID = 4, DEEP = 32;
/** Where a hill lies when nothing plays on it, and how high it can rise. */
const BASE = [35, 44.5, 54, 62.5], RISE = [14, 14, 11.5, 11];
/** Harmonies that pass quickly share a wave, so a hill is never shorter than this many seconds. */
const SHORT = [14, 18, 9, 18];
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
  /**
   * Where the waves of each hill begin: at harmonies, counted afresh in every place so a change elsewhere
   * never moves them. The bass begins one only when its note changes, and held sounds one for each breath.
   */
  private readonly starts: number[][] = SHORT.map(() => []);
  constructor(private readonly moment: (t: number) => Moment, score: Score) {
    const last = score.chords[score.chords.length - 1], end = last ? last.at + last.sec : 20;
    this.starts.forEach((starts, hill) => {
      let place = '', bass = -1;
      for (const c of score.chords) {
        const p = placeOf(c.uid), fresh = p !== place, breath = moment(c.at).breath;
        const least = hill % 2 && breath && breath.depth >= 5 ? Math.max(SHORT[hill], breath.every * 0.8) : SHORT[hill];
        if (fresh || (c.at - starts[starts.length - 1] >= least && (hill !== 0 || c.step.bass !== bass))) { starts.push(c.at); bass = c.step.bass; }
        place = p;
      }
      starts.push(Math.max(end, (starts[starts.length - 1] ?? 0) + 1));
    });
  }
  /** The stretch of music a moment lies in, on one hill. */
  private phrase(hill: number, t: number): { at: number; sec: number } {
    const starts = this.starts[hill];
    let a = 0, b = starts.length - 2;
    while (a < b) { const m = (a + b + 1) >> 1; if (starts[m] <= t) a = m; else b = m - 1; }
    return { at: starts[a] ?? 0, sec: Math.max(1, (starts[a + 1] ?? 1) - (starts[a] ?? 0)) };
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
      const breath = m.breath && m.breath.depth >= 5 ? m.breath.every : 0;
      b = list.map((ls) => {
        if (!ls.length) return NONE;
        const amp = (l: Layer) => 10 ** (l.level / 20), sum = ls.reduce((a, l) => a + amp(l), 0), lead = ls.reduce((a, l) => (l.level > a.level ? l : a));
        const db = 10 * Math.log10(ls.reduce((a, l) => a + amp(l) ** 2, 0)), of = (f: (l: Layer) => number) => ls.reduce((a, l) => a + amp(l) * f(l), 0) / sum;
        return {
          loud: Math.max(0, Math.min(1, 1 - (full - db) / DEEP)), who: { name: nameOf(lead), icon: FAMILY[lead.inst] },
          quick: of((l) => (l.role === 'pulse' || l.role === 'run' ? 1 : l.role === 'line' ? 0.7 : l.role === 'chords' ? 0.45 : l.role === 'hits' ? 0.5 : l.role === 'roll' ? 0.25 : 0)),
          wave: of((l) => (HELD.has(l.role) ? breath || Math.max(16, Math.min(30, (l.every || 14) * 1.25)) : Math.max(8, Math.min(30, (l.every || 14) * 1.25)))),
          // a drone lies almost level; what breathes, is bowed or struck rises and falls
          move: of((l) => (HELD.has(l.role) ? (breath ? Math.min(0.7, 0.35 + m.breath!.depth / 50) : 0.4) : 0.7)),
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
   * The line of a hill. It is as high as its players are loud. The bass is struck and fades each time its
   * note changes, held sounds lie nearly level or swell as slowly as they breathe, and quick notes ripple.
   */
  height(hill: number, time: number): number {
    const t = time - LAG[hill], loud = this.loud(hill, time);
    if (loud <= 0) return BASE[hill];
    const { at, sec } = this.phrase(hill, t), u = Math.max(0, Math.min(1, (t - at) / sec)), b = this.bands(Math.round((at + sec / 2) / GRID))[hill], s0 = Math.round(at * 10) + hill * 53;
    /** Waves of about `long` seconds, some tall and some low, each leaning a little. It rests at both ends. */
    const waves = (long: number, vary: number, seed: number) => {
      const n = Math.max(1, Math.round(sec / long)), x = u * n, k = Math.min(n - 1, Math.floor(x));
      return (0.5 - 0.5 * Math.cos(2 * Math.PI * (x - k) ** (0.72 + 0.66 * hash(s0 + k * 3.1, seed + 1)))) * (1 - vary * hash(s0 + k * 3.1, seed));
    };
    let shape: number;
    if (hill === 0) {
      const up = Math.min(0.42, 3.4 / sec);
      shape = (u < up ? 0.5 - 0.5 * Math.cos((Math.PI * u) / up) : (0.5 + 0.5 * Math.cos((Math.PI * (u - up)) / (1 - up))) ** 1.25) * (1 - 0.6 * hash(s0, 7));
    } else shape = waves(b.wave, 0.62, 8);
    if (hill === 2 && b.quick > 0.05) shape = shape * (1 - 0.4 * b.quick) + 0.4 * b.quick * waves(3.6 + 2 * hash(s0, 5), 0.7, 9);
    return BASE[hill] + RISE[hill] * loud ** 1.2 * (1 - b.move + b.move * shape);
  }
}
