/**
 * The harmony as four lines that move as little as possible, laid out in time.
 * The landscape draws each line as the edge of a hill. Letters and names come from the notes that sound.
 */
import { pitchName } from '../audio/naming';
import type { PlannedChordStep } from '../audio/types';

/** A harmony of the evening as the engine wrote it, in real seconds from the beginning. */
export interface EveningChord { id: string; at: number; sec: number; step: PlannedChordStep }
/** The harmonies of one place carry its seed in front, so a change elsewhere never reaches them. */
const placeOf = (id: string): string => id.slice(0, id.lastIndexOf('-'));

export interface ScoredChord {
  uid: string;
  /** Start and length in seconds of the evening. */
  at: number;
  sec: number;
  symbol: string;
  key: string;
  step: PlannedChordStep;
  /** Four pitches, lowest first, and their letters. */
  midi: number[];
  letters: string[];
  /** Steps along the circle of fifths from the home chord, 0..6. */
  away: number;
  /** The home note of the key, and the three notes of its home chord. */
  tonic: number;
  home: number[];
}

const mod = (n: number): number => ((n % 12) + 12) % 12;
const RANGE: Array<[number, number]> = [[35, 48], [48, 58], [54, 65], [60, 73]];
const inRange = (pcs: number[], [lo, hi]: [number, number]): number[] => {
  const out: number[] = [];
  for (let m = lo; m <= hi; m++) if (pcs.includes(mod(m))) out.push(m);
  return out;
};

/** Four voices for a harmony, close to the four before it. Covers as many of its notes as four can. */
export function lead(prev: number[] | null, notes: number[]): number[] {
  const from = prev ?? [41, 53, 60, 67];
  const pcs = [...new Set(notes.map(mod))];
  const bass = inRange([pcs[0]], RANGE[0]).reduce((a, b) => (Math.abs(b - from[0]) < Math.abs(a - from[0]) ? b : a));
  let best: number[] = [], low = Infinity;
  for (const a of inRange(pcs, RANGE[1])) for (const b of inRange(pcs, RANGE[2])) {
    if (b - a < 2) continue;
    for (const c of inRange(pcs, RANGE[3])) {
      if (c - b < 2) continue;
      const has = new Set([pcs[0], mod(a), mod(b), mod(c)]).size;
      const cost = Math.abs(a - from[1]) + Math.abs(b - from[2]) + Math.abs(c - from[3]) + (Math.min(4, pcs.length) - has) * 40
        + 0.12 * (Math.abs(a - 53) + Math.abs(b - 60) + Math.abs(c - 67)) + (b - a < 3 ? 1 : 0) + (c - b < 3 ? 1 : 0);
      if (cost < low) { low = cost; best = [bass, a, b, c]; }
    }
  }
  return best.length ? best : [bass, bass + 12, bass + 24, bass + 36];
}

const PARENT: Record<string, number> = { major: 0, minor: 3, Dorian: 10, Lydian: 7, Mixolydian: 5, Phrygian: 8, 'harmonic minor': 3 };
/** Whether a key such as "E minor" is written with sharps. Matches usesSharps in naming.ts. */
export function keyHasSharps(key: string): boolean {
  const [note, ...mode] = key.split(' ');
  if (note.includes('♯')) return true;
  if (note.includes('♭')) return false;
  return mod((mod('C.D.EF.G.A.B'.indexOf(note[0])) + (PARENT[mode.join(' ')] ?? 0)) * 7) < 6;
}

/** The home note of a key such as "E minor", and its home chord. */
export function homeOf(key: string): { tonic: number; home: number[] } {
  const [note, ...mode] = key.split(' '), tonic = mod('C.D.EF.G.A.B'.indexOf(note[0]) + (note.includes('♯') ? 1 : 0) - (note.includes('♭') ? 1 : 0));
  return { tonic, home: [0, /minor|Dorian|Phrygian/.test(mode.join(' ')) ? 3 : 4, 7].map((n) => mod(tonic + n)) };
}

const STEPS: Record<string, number> = { I: 0, '♭II': 1, II: 2, '♭III': 3, III: 4, IV: 5, '♯IV': 6, V: 7, '♭VI': 8, VI: 9, '♭VII': 10, VII: 11 };
export const awayOf = (roman: string): number => { const f = mod((STEPS[roman.toUpperCase()] ?? 0) * 7); return Math.min(f, 12 - f); };

const smooth = (t: number): number => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
/** Upper voices follow the lower ones a little later, as separate players do. */
const LAG = [0, 0.35, 0.7, 1.05];
const SLOPE = 3.4;

/** The whole evening's harmony. It never changes: another evening is another score. */
export class Score {
  readonly chords: ScoredChord[];
  constructor(list: EveningChord[]) {
    let prev: number[] | null = null, group = '';
    this.chords = list.map((c) => {
      if (!c.id.endsWith('-in') && placeOf(c.id) !== group) { prev = null; group = placeOf(c.id); } // each place starts afresh, the way in belongs to the one before
      const midi = lead(prev, c.step.notes), sharps = keyHasSharps(c.step.key);
      prev = midi;
      return { uid: c.id, at: c.at, sec: c.sec, symbol: c.step.symbol, key: c.step.key, step: c.step, midi, letters: midi.map((m) => pitchName(m, sharps)), away: awayOf(c.step.roman), ...homeOf(c.step.key) };
    });
  }

  indexAt(t: number): number {
    let a = 0, b = this.chords.length - 1;
    while (a < b) { const m = (a + b + 1) >> 1; if (this.chords[m].at <= t) a = m; else b = m - 1; }
    return a;
  }
  at(t: number): ScoredChord | null { return this.chords[this.indexAt(t)] ?? null; }

  /** Pitch of a voice at any time: held through a harmony, sloping between two. */
  pitch(v: number, time: number): number {
    const t = time - LAG[v], i = this.indexAt(t), c = this.chords[i];
    if (!c) return [41, 53, 60, 67][v];
    const a = this.chords[i - 1], b = this.chords[i + 1];
    const half = (x: ScoredChord, y: ScoredChord) => Math.min(SLOPE, 0.48 * x.sec, 0.48 * y.sec);
    if (b) { const w = half(c, b); if (t > b.at - w) return c.midi[v] + (b.midi[v] - c.midi[v]) * smooth((t - b.at + w) / (2 * w)); }
    if (a) { const w = half(a, c); if (t < c.at + w) return a.midi[v] + (c.midi[v] - a.midi[v]) * smooth((t - c.at + w) / (2 * w)); }
    return c.midi[v];
  }
  /** The letter a voice shows at a time. It changes half way up the slope. */
  letter(v: number, time: number): string { return this.at(time - LAG[v])?.letters[v] ?? ''; }
  /** The pitch class of that letter, 0 = C. */
  class(v: number, time: number): number { return mod(this.at(time - LAG[v])?.midi[v] ?? 0); }
}
