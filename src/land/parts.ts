/**
 * The harmonies as parts that move: which notes stay when the chord changes, and which one steps. A held note
 * runs flat, however many chords pass under it; James loves the pieces where the bass walks down below one.
 * The notes are the ones that sound. Their octaves are tidied, so that every part goes to the nearest note it can.
 */
import type { ScoredChord } from './score';

/** A part during one chord. `from` is the note it came from, null when it only now begins; `stays` counts the chords it has held its note. */
export interface Voice { id: number; bass: boolean; midi: number; from: number | null; stays: number }
const mod = (n: number): number => ((n % 12) + 12) % 12;
/** The bass and the parts above it each keep to a range that never changes, so the picture never has to stretch. */
export const RANGE = { bass: [33, 46], above: [53, 75] } as const;
const [LOW, HIGH_BASS] = RANGE.bass, [FLOOR, CEILING] = RANGE.above, MIDDLE = 64;
/** The nearest pitch of a note, up or down. */
const nearest = (pc: number, to: number): number => { const d = mod(pc - to); return to + (d > 6 ? d - 12 : d); };
/** Every way to give the parts that are free the notes that are left, the shortest way first. */
function hand(parts: Voice[], notes: number[]): Map<Voice, number> {
  let best = new Map<Voice, number>(), least = Infinity;
  const go = (i: number, left: number[], sum: number, got: Array<[Voice, number]>) => {
    if (sum >= least) return;
    if (i === parts.length || !left.length) { least = sum; best = new Map(got); return; }
    const spare = parts.length - i > left.length;
    left.forEach((pc, k) => { const to = nearest(pc, parts[i].midi); go(i + 1, left.filter((_, j) => j !== k), sum + Math.abs(to - parts[i].midi) ** 1.5, [...got, [parts[i], to]]); });
    if (spare) go(i + 1, left, sum + 0.01, got);
  };
  go(0, notes, 0, []);
  return best;
}

/** The parts of every chord, one after the other. */
export function partsOf(chords: ScoredChord[]): Voice[][] {
  let id = 0, was: Voice[] = [];
  return chords.map(({ step }) => {
    const [low, ...rest] = [...new Set(step.notes.map(mod))], old = was.find((v) => v.bass), above = was.filter((v) => !v.bass);
    let b = old ? nearest(low, old.midi) : LOW + mod(low - LOW);
    if (b < LOW) b += 12; else if (b > HIGH_BASS) b -= 12;
    const now: Voice[] = [{ id: old?.id ?? id++, bass: true, midi: b, from: old?.midi ?? null, stays: old && old.midi === b ? old.stays + 1 : 1 }];
    // a note that was there stays with its part, also when the bass now plays it too
    const kept = above.filter((v) => rest.includes(mod(v.midi)) || mod(v.midi) === low);
    for (const v of kept) now.push({ ...v, from: v.midi, stays: v.stays + 1 });
    let left = rest.filter((pc) => !kept.some((v) => mod(v.midi) === pc)).slice(0, 6);
    for (const [v, midi] of hand(above.filter((q) => !kept.includes(q)).slice(0, 5), left.slice(0, 5))) {
      let to = midi;
      if (to < FLOOR) to += 12; else if (to > CEILING) to -= 12;
      now.push({ id: v.id, bass: false, midi: to, from: v.midi, stays: 1 });
      left = left.filter((pc) => pc !== mod(midi));
    }
    for (const pc of left) { // new parts find room between the others
      const free = [nearest(pc, MIDDLE), nearest(pc, MIDDLE) - 12, nearest(pc, MIDDLE) + 12].filter((m) => m >= FLOOR && m <= CEILING), room = (m: number) => Math.min(9, ...now.filter((v) => !v.bass).map((v) => Math.abs(v.midi - m)));
      const midi = free.sort((p, q) => room(q) - room(p) - (Math.abs(q - MIDDLE) - Math.abs(p - MIDDLE)) * 0.12)[0] ?? nearest(pc, MIDDLE);
      now.push({ id: id++, bass: false, midi, from: null, stays: 1 });
    }
    return (was = now);
  });
}
