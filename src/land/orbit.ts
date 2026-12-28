/**
 * The twelve notes as small worlds around the moon. Each has its own direction, the home note on top and the
 * others next to the ones they sound closest to (the circle of fifths). A note of the harmony comes in close
 * and lights up; the rest wait outside. The home chord is golden, so a glance shows how much of it is in play.
 */
import { pitchName } from '../audio/naming';
import { keyHasSharps, type ScoredChord } from './score';

/** `on` and `home` are 0..1, `far` is in moon radii. */
export interface Star { angle: number; far: number; on: number; home: number; bass: boolean; letter: string }

const TAU = Math.PI * 2, mod = (n: number, m = 12): number => ((n % m) + m) % m;
export const INNER = 2.05, OUTER = 3;
/** The direction of a note, for a home note. */
export const angleOf = (pc: number, tonic: number): number => (mod((pc - tonic) * 7) / 12) * TAU - Math.PI / 2;

export class Orbit {
  readonly stars: Star[] = Array.from({ length: 12 }, () => ({ angle: 0, far: OUTER, on: 0, home: 0, bass: false, letter: '' }));
  private fresh = true;
  /** Lets the notes drift to where the harmony wants them. */
  step(chord: ScoredChord | null, dt: number): void {
    if (!chord) return;
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * 2.6), sharps = keyHasSharps(chord.key);
    this.fresh = false;
    this.stars.forEach((s, pc) => {
      const on = chord.step.notes.some((n) => mod(n) === pc) ? 1 : 0, home = chord.home.includes(pc) ? 1 : 0;
      let turn = mod(angleOf(pc, chord.tonic) - s.angle, TAU);
      if (turn > Math.PI) turn -= TAU;
      s.angle += turn * k; s.far += ((on ? INNER : OUTER) - s.far) * k; s.on += (on - s.on) * k; s.home += (home - s.home) * k;
      s.letter = pitchName(pc, sharps);
      if (on) s.bass = mod(chord.step.notes[0]) === pc;
    });
  }
}
