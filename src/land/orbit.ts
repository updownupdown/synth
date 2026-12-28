/**
 * The notes of the harmony as small worlds around the moon. Three seats on the inner circle belong to the
 * home chord. A note that belongs there sits on that circle; any other is as far out as it is from home,
 * counted along the circle of fifths. So a chord at home is close and round, and one far away is scattered.
 */
import type { ScoredChord } from './score';

/** `on` and `seat` are 0..1. Distances are in moon radii. */
export interface Star { angle: number; far: number; on: number; seat: number; home: boolean; bass: boolean }

const TAU = Math.PI * 2, mod = (n: number, m = 12): number => ((n % m) + m) % m;
const FIFTH = TAU / 12;
export const INNER = 1.9;
/** Steps of a fifth from the home note, -5..6. */
const fifths = (pc: number, tonic: number): number => { const f = mod((pc - tonic) * 7); return f > 6 ? f - 12 : f; };
const apart = (a: number, b: number): number => { const d = mod(a - b); return Math.min(d, 12 - d); };

/** Where a note sits for a harmony: its angle, and how many steps it is from the nearest home note. */
export function seatOf(pc: number, tonic: number, home: number[]): { angle: number; steps: number } {
  const f = fifths(pc, tonic);
  return { angle: f * FIFTH - Math.PI / 2, steps: Math.min(...home.map((h) => apart(f, fifths(h, tonic)))) };
}

export class Orbit {
  readonly stars: Star[] = Array.from({ length: 12 }, () => ({ angle: 0, far: INNER, on: 0, seat: 0, home: false, bass: false }));
  /** Lets the notes drift to where the harmony wants them. */
  step(chord: ScoredChord | null, dt: number): void {
    if (!chord) return;
    const k = 1 - Math.exp(-dt * 2.6);
    this.stars.forEach((s, pc) => {
      const { angle, steps } = seatOf(pc, chord.tonic, chord.home), far = INNER + 0.52 * steps, on = chord.step.notes.some((n) => mod(n) === pc) ? 1 : 0, seat = steps === 0 ? 1 : 0;
      if (s.on < 0.02 && s.seat < 0.02) { s.angle = angle; s.far = far; } // unseen, so it may start in its place
      let turn = mod(angle - s.angle, TAU);
      if (turn > Math.PI) turn -= TAU;
      s.angle += turn * k; s.far += (far - s.far) * k; s.on += (on - s.on) * k; s.seat += (seat - s.seat) * k;
      s.home = steps === 0;
      if (on) s.bass = mod(chord.step.notes[0]) === pc;
    });
  }
}
