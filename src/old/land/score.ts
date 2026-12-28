/**
 * The harmony as four lines that move as little as possible, laid out in time.
 * The landscape draws each line as the edge of a hill. Letters and names come from the notes that sound.
 */
import { pitchName } from '../../audio/naming';
import type { PlannedChordStep } from '../../audio/types';

export interface ScoredChord {
  uid: string;
  /** Start and length on the landscape's own clock, in seconds. */
  at: number;
  sec: number;
  symbol: string;
  key: string;
  /** Four pitches, lowest first, and their letters. */
  midi: number[];
  letters: string[];
  /** Steps along the circle of fifths from the home chord, 0..6. */
  away: number;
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

const STEPS: Record<string, number> = { I: 0, '♭II': 1, II: 2, '♭III': 3, III: 4, IV: 5, '♯IV': 6, V: 7, '♭VI': 8, VI: 9, '♭VII': 10, VII: 11 };
export const awayOf = (roman: string): number => { const f = mod((STEPS[roman.toUpperCase()] ?? 0) * 7); return Math.min(f, 12 - f); };

const smooth = (t: number): number => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
/** Upper voices follow the lower ones a little later, as separate players do. */
const LAG = [0, 0.3, 0.6, 0.9];

export class Score {
  chords: ScoredChord[] = [];
  /** Goes up whenever the chords change. */
  version = 0;

  /** `head` is when the first step began. Everything before it is kept as the land already passed. */
  update(steps: PlannedChordStep[], head: number): void {
    if (!steps.length) return;
    const known = new Map(this.chords.map((c) => [c.uid, c]));
    const past = this.chords.filter((c) => c.at < head - 0.05 && c.uid !== steps[0].uid && c.at > head - 90);
    const next: ScoredChord[] = [];
    let at = head;
    let prev = past[past.length - 1]?.midi ?? null;
    for (const s of steps) {
      const old = known.get(s.uid);
      const midi = old && old.symbol === s.symbol ? old.midi : lead(prev, s.notes);
      const sharps = keyHasSharps(s.key);
      next.push({ uid: s.uid, at, sec: s.seconds, symbol: s.symbol, key: s.key, midi, letters: midi.map((m) => pitchName(m, sharps)), away: awayOf(s.roman) });
      prev = midi;
      at += s.seconds;
    }
    const same = this.chords.length === past.length + next.length && next.every((c, i) => { const o = this.chords[past.length + i]; return o.uid === c.uid && Math.abs(o.at - c.at) < 0.04; });
    if (same) return;
    if (past.length) past[past.length - 1].sec = head - past[past.length - 1].at;
    this.chords = [...past, ...next];
    this.version++;
  }

  indexAt(t: number): number {
    let i = 0;
    while (i < this.chords.length - 1 && this.chords[i + 1].at <= t) i++;
    return i;
  }
  at(t: number): ScoredChord | null { return this.chords[this.indexAt(t)] ?? null; }

  /** Pitch of a voice at any time: held through a harmony, sloping between two. */
  pitch(v: number, time: number): number {
    const t = time - LAG[v], i = this.indexAt(t), c = this.chords[i];
    if (!c) return [41, 53, 60, 67][v];
    const a = this.chords[i - 1], b = this.chords[i + 1];
    const half = (x: ScoredChord, y: ScoredChord) => Math.min(2.2, 0.46 * x.sec, 0.46 * y.sec);
    if (b) { const w = half(c, b); if (t > b.at - w) return c.midi[v] + (b.midi[v] - c.midi[v]) * smooth((t - b.at + w) / (2 * w)); }
    if (a) { const w = half(a, c); if (t < c.at + w) return a.midi[v] + (c.midi[v] - a.midi[v]) * smooth((t - c.at + w) / (2 * w)); }
    return c.midi[v];
  }
  /** The letter a voice shows at a time. It changes half way up the slope. */
  letter(v: number, time: number): string { return this.at(time - LAG[v])?.letters[v] ?? ''; }
  /** The pitch class of that letter, 0 = C. */
  class(v: number, time: number): number { return mod(this.at(time - LAG[v])?.midi[v] ?? 0); }
}
