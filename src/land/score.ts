/** The harmonies of an evening laid out in time, each with its distance from home. */
import { namesAround } from '../audio/naming';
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
  /** What each of the twelve notes is called in this key. Everything on the screen takes its names from here. */
  names: string[];
}

const mod = (n: number): number => ((n % 12) + 12) % 12;
/** The home note of a key such as "E minor", its home chord, and what the notes are called around it. */
export function homeOf(key: string): { tonic: number; home: number[]; names: string[] } {
  const [note, ...mode] = key.split(' '), tonic = mod('C.D.EF.G.A.B'.indexOf(note[0]) + (note.includes('♯') ? 1 : 0) - (note.includes('♭') ? 1 : 0));
  return { tonic, home: [0, /minor|Dorian|Phrygian/.test(mode.join(' ')) ? 3 : 4, 7].map((n) => mod(tonic + n)), names: namesAround(note) };
}

const STEPS: Record<string, number> = { I: 0, '♭II': 1, II: 2, '♭III': 3, III: 4, IV: 5, '♯IV': 6, V: 7, '♭VI': 8, VI: 9, '♭VII': 10, VII: 11 };
export const awayOf = (roman: string): number => { const f = mod((STEPS[roman.toUpperCase()] ?? 0) * 7); return Math.min(f, 12 - f); };

/** A note of one part for as long as it stays: `band` tells the parts apart, the bass is 0. */
export interface Arc { band: number; from: number; to: number; home: boolean }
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
  private held: Arc[] | null = null;
  /** The notes of the parts as stretches of time, however many chords pass meanwhile. A part keeps its band while it plays. */
  get arcs(): Arc[] {
    if (this.held) return this.held;
    const out: Arc[] = [], bands = new Map<number, number>(), open = new Map<number, { arc: Arc; midi: number }>();
    this.parts.forEach((voices, i) => {
      const q = this.chords[i];
      for (const id of [...bands.keys()]) if (!voices.some((v) => v.id === id)) { bands.delete(id); open.delete(id); }
      for (const v of voices) {
        if (!bands.has(v.id)) { let b = v.bass ? 0 : 1; const taken = new Set(bands.values()); while (!v.bass && taken.has(b)) b++; bands.set(v.id, b); }
        const o = open.get(v.id);
        if (o && o.midi === v.midi) { o.arc.to = q.at + q.sec; continue; }
        const arc = { band: bands.get(v.id)!, from: q.at, to: q.at + q.sec, home: q.home.includes(mod(v.midi)) };
        out.push(arc); open.set(v.id, { arc, midi: v.midi });
      }
    });
    return (this.held = out);
  }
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
