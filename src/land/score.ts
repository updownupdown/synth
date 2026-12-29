/** The harmonies of an evening laid out in time, each with its distance from home. */
import type { PlannedChordStep } from '../audio/types';
import { ideasOf, type Told } from './ideas';
import { partsOf, type Voice } from './parts';

/** A harmony of the evening as the engine wrote it, in real seconds from the beginning. */
export interface EveningChord { id: string; at: number; sec: number; step: PlannedChordStep }
/** The harmonies of one place carry its seed in front, so a change elsewhere never reaches them. */
export const placeOf = (id: string): string => id.slice(0, id.lastIndexOf('-'));

export interface ScoredChord {
  uid: string;
  /** Start and length in seconds of the evening. */
  at: number;
  sec: number;
  symbol: string;
  key: string;
  step: PlannedChordStep;
  /** Steps along the circle of fifths from the home chord, 0..6. */
  away: number;
  /** The home note of the key, and the three notes of its home chord. */
  tonic: number;
  home: number[];
}

const mod = (n: number): number => ((n % 12) + 12) % 12;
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

export interface Turn { t: number; much: number; home: boolean }
/** The whole evening's harmony. It never changes: another evening is another score. */
export class Score {
  readonly chords: ScoredChord[];
  constructor(list: EveningChord[]) {
    this.chords = list.map((c) => ({ uid: c.id, at: c.at, sec: c.sec, symbol: c.step.symbol, key: c.step.key, step: c.step, away: awayOf(c.step.roman), ...homeOf(c.step.key) }));
  }

  indexAt(t: number): number {
    let a = 0, b = this.chords.length - 1;
    while (a < b) { const m = (a + b + 1) >> 1; if (this.chords[m].at <= t) a = m; else b = m - 1; }
    return a;
  }
  at(t: number): ScoredChord | null { return this.chords[this.indexAt(t)] ?? null; }
  /** The changes of chord between two times: how much of it is new, 0..1, and whether it comes home. The same chord again is no change. */
  turns(a: number, b: number): Turn[] {
    const out: Turn[] = [];
    for (let i = Math.max(1, this.indexAt(a)); i < this.chords.length && this.chords[i].at <= b; i++) {
      const q = this.chords[i], was = this.chords[i - 1].step.notes.map(mod), is = q.step.notes.map(mod), fresh = is.filter((n) => !was.includes(n)).length;
      if (q.at >= a && (fresh || was[0] !== is[0])) out.push({ t: q.at, much: Math.min(1, 0.25 + (0.75 * fresh) / Math.max(1, is.length) + (was[0] !== is[0] ? 0.2 : 0)), home: q.away === 0 });
    }
    return out;
  }
  private voices: Voice[][] | null = null;
  /** The parts during each chord: which notes stay and which move. Worked out when somebody first looks. */
  get parts(): Voice[][] { return (this.voices ??= partsOf(this.chords)); }
  private readonly views = new Map<string, number>();
  /** How many seconds a picture of the chords shows at the place that plays at a time: a few changes, slow or quick. */
  view(t: number): number {
    const at = placeOf(this.chords[this.indexAt(t)]?.uid ?? '');
    let v = this.views.get(at);
    if (v === undefined) { const l = this.chords.filter((q) => placeOf(q.uid) === at).map((q) => q.sec).sort((a, b) => a - b); this.views.set(at, v = Math.max(20, Math.min(80, (l[l.length >> 1] ?? 8) * 4.6))); }
    return v;
  }
  private told: Told[] | null = null;
  /** What stands out in the harmony at a time, if anything does. */
  idea(t: number): Told | null { return (this.told ??= ideasOf(this.chords, this.parts)).find((q) => t >= q.at && t < q.until) ?? null; }
  get ideas(): Told[] { this.idea(0); return this.told!; }
}
