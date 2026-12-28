import { keyName } from './naming';
import type { ScaleKey } from './types';

/** A key the listener can lock the music to. */
export interface ScaleSpec {
  id: ScaleKey;
  label: string;
  tonic: number;
  /** Semitones above the tonic. */
  intervals: number[];
}

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const key = (id: ScaleKey, tonic: number, intervals: number[]): ScaleSpec => ({ id, tonic, intervals, label: keyName(tonic, intervals.map((n) => (n + tonic) % 12)) });

export const SCALES: Record<ScaleKey, ScaleSpec> = {
  Bb_minor: key('Bb_minor', 10, MINOR), A_minor: key('A_minor', 9, MINOR), F_minor: key('F_minor', 5, MINOR), D_dorian: key('D_dorian', 2, DORIAN),
  Eb_lydian: key('Eb_lydian', 3, LYDIAN), C_minor: key('C_minor', 0, MINOR), G_aeolian: key('G_aeolian', 7, MINOR), Fs_minor: key('Fs_minor', 6, MINOR),
};
export const SCALE_LIST: ScaleSpec[] = Object.values(SCALES);
