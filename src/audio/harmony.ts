import type { ChordDef, ScaleKey } from './types';

export interface ScaleSpec {
  id: ScaleKey;
  label: string;
  rootMidi: number; // MIDI note for tonic around octave 3 (e.g., 48 = C3)
  intervals: number[]; // 7-note scale degrees
  chords: ChordDef[];
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export function midiToNoteName(midi: number): string {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

function buildMinorPalette(root: number, id: ScaleKey, label: string): ScaleSpec {
  // Natural minor (Aeolian) with evocative neo-classical voicings (add9, sus2, maj7)
  return {
    id,
    label,
    rootMidi: root,
    intervals: [0, 2, 3, 5, 7, 8, 10],
    chords: [
      { id: 'i', roman: 'i', label: 'Tonic (add9)', midi: [root - 12, root, root + 7, root + 14, root + 15] },
      { id: 'VI', roman: '♭VI', label: 'Lydian lift', midi: [root - 4, root + 8, root + 12, root + 15, root + 19] },
      { id: 'III', roman: '♭III', label: 'Open horizon', midi: [root - 9, root + 3, root + 10, root + 14, root + 19] },
      { id: 'VII', roman: '♭VII', label: 'Suspended drift', midi: [root - 2, root + 5, root + 10, root + 14, root + 17] },
      { id: 'iv', roman: 'iv', label: 'Deep sorrow', midi: [root - 7, root + 5, root + 8, root + 12, root + 15] },
      { id: 'v', roman: 'v', label: 'Quiet shadow', midi: [root - 5, root + 2, root + 7, root + 10, root + 14] },
      { id: 'sus2', roman: 'i(sus2)', label: 'Still air', midi: [root - 12, root - 5, root + 2, root + 7, root + 12] },
      { id: 'maj7', roman: '♭VI(M7)', label: 'Cathedral bloom', midi: [root - 4, root + 3, root + 7, root + 12, root + 14] },
    ],
  };
}

function buildDorianPalette(root: number, id: ScaleKey, label: string): ScaleSpec {
  return {
    id,
    label,
    rootMidi: root,
    intervals: [0, 2, 3, 5, 7, 9, 10],
    chords: [
      { id: 'i', roman: 'i', label: 'Dorian home', midi: [root - 12, root, root + 7, root + 14, root + 15] },
      { id: 'IV', roman: 'IV', label: 'Warm light', midi: [root - 7, root + 5, root + 9, root + 12, root + 16] },
      { id: 'VII', roman: '♭VII', label: 'Soft breath', midi: [root - 2, root + 5, root + 10, root + 14, root + 17] },
      { id: 'III', roman: '♭III', label: 'Wide sky', midi: [root - 9, root + 3, root + 10, root + 14, root + 19] },
      { id: 'v', roman: 'v', label: 'Dusk pedal', midi: [root - 5, root + 2, root + 7, root + 10, root + 14] },
      { id: 'ii', roman: 'ii', label: 'Suspended ache', midi: [root - 10, root + 2, root + 5, root + 9, root + 12] },
      { id: 'sus4', roman: 'i(sus4)', label: 'Hanging note', midi: [root - 12, root - 5, root + 5, root + 7, root + 14] },
      { id: 'IVadd9', roman: 'IV(9)', label: 'Amber glow', midi: [root - 7, root, root + 5, root + 9, root + 14] },
    ],
  };
}

function buildLydianPalette(root: number, id: ScaleKey, label: string): ScaleSpec {
  return {
    id,
    label,
    rootMidi: root,
    intervals: [0, 2, 4, 6, 7, 9, 11],
    chords: [
      { id: 'I', roman: 'I(M7)', label: 'Lydian cloud', midi: [root - 12, root, root + 7, root + 11, root + 16] },
      { id: 'II', roman: 'II', label: 'Lifted horizon', midi: [root - 10, root + 2, root + 6, root + 9, root + 14] },
      { id: 'vi', roman: 'vi(9)', label: 'Tender drift', midi: [root - 3, root + 4, root + 9, root + 11, root + 16] },
      { id: 'iii', roman: 'iii(7)', label: 'Weightless', midi: [root - 8, root + 4, root + 7, root + 11, root + 14] },
      { id: 'V', roman: 'V(add9)', label: 'Silver shimmer', midi: [root - 5, root + 2, root + 7, root + 9, root + 14] },
      { id: 'I5', roman: 'I(5)', label: 'Pure drone', midi: [root - 12, root - 5, root, root + 7, root + 12] },
      { id: 'IVdim', roman: '♯iv(ø)', label: 'Mist veil', midi: [root - 6, root + 6, root + 9, root + 12, root + 16] },
      { id: 'Isus2', roman: 'I(sus2)', label: 'Quiet open', midi: [root - 12, root + 2, root + 7, root + 11, root + 14] },
    ],
  };
}

export const SCALES: Record<ScaleKey, ScaleSpec> = {
  Bb_minor: buildMinorPalette(46, 'Bb_minor', 'B♭ Minor'),
  A_minor: buildMinorPalette(45, 'A_minor', 'A Minor'),
  F_minor: buildMinorPalette(41, 'F_minor', 'F Minor'),
  D_dorian: buildDorianPalette(50, 'D_dorian', 'D Dorian'),
  Eb_lydian: buildLydianPalette(51, 'Eb_lydian', 'E♭ Lydian'),
  C_minor: buildMinorPalette(48, 'C_minor', 'C Minor'),
  G_aeolian: buildMinorPalette(43, 'G_aeolian', 'G Minor'),
  Fs_minor: buildMinorPalette(42, 'Fs_minor', 'F♯ Minor'),
};

export const SCALE_LIST: ScaleSpec[] = Object.values(SCALES);

/**
 * Smooth neo-classical voice leading:
 * Keeps the lowest bass note anchored cleanly, while shifting upper chord tones
 * by octaves to minimize total semitone leap from the previous voicing.
 */
export function voiceLeadChord(prevNotes: number[] | null, nextTarget: number[]): number[] {
  if (!prevNotes || prevNotes.length === 0) return [...nextTarget];

  const sortedTarget = [...nextTarget].sort((a, b) => a - b);
  const bass = sortedTarget[0];
  const prevUpper = prevNotes.slice(1);
  const result: number[] = [bass];

  for (let i = 1; i < sortedTarget.length; i++) {
    const pitchClass = ((sortedTarget[i] % 12) + 12) % 12;
    const ref = prevUpper[Math.min(i - 1, prevUpper.length - 1)] ?? sortedTarget[i];

    // Search closest octave candidate inside warm register [48..79] (C3..G5)
    let bestNote = sortedTarget[i];
    let bestDist = Infinity;
    for (let oct = 3; oct <= 6; oct++) {
      const cand = oct * 12 + pitchClass;
      if (cand <= bass + 3 || cand > 81) continue;
      const dist = Math.abs(cand - ref);
      if (dist < bestDist) {
        bestDist = dist;
        bestNote = cand;
      }
    }
    result.push(bestNote);
  }

  return Array.from(new Set(result)).sort((a, b) => a - b);
}

/** Picks the next evocative chord index based on aesthetic space (drone stillness vs Richter cycles). */
export function chooseNextChordIndex(
  currentIdx: number,
  step: number,
  droneBias: number,
  rng: () => number = Math.random
): number {
  // Structured 4-chord ground-bass cycle when closer to Richter / Beving
  const cycle = [0, 1, 2, 3, 0, 4, 1, 5];
  if (droneBias < 0.55) {
    if (rng() < 0.72) return cycle[step % cycle.length];
    return Math.floor(rng() * 6);
  }
  // Glacial drone: linger longer on tonic/fifth/suspended colors
  if (rng() < 0.35) return currentIdx;
  const preferred = [0, 6, 1, 2, 7, 3];
  return preferred[Math.floor(rng() * preferred.length)];
}

/** Picks a sparse melodic felt-piano note belonging to the current chord or scale upper register. */
export function pickMelodicNote(chordNotes: number[], scale: ScaleSpec, rng: () => number = Math.random): number {
  if (rng() < 0.65 && chordNotes.length >= 2) {
    const pick = chordNotes[1 + Math.floor(rng() * (chordNotes.length - 1))];
    // Lift into singing felt register (C4..E6)
    let note = pick;
    while (note < 60) note += 12;
    while (note > 84) note -= 12;
    return note;
  }
  const deg = scale.intervals[Math.floor(rng() * scale.intervals.length)];
  const base = scale.rootMidi + 12 + deg;
  return base < 60 ? base + 12 : base > 82 ? base - 12 : base;
}

/** Builds a 1.5-octave playable keyboard layout anchored on the active scale root. */
export function buildKeyboardNotes(startMidi = 48, count = 18): Array<{ midi: number; name: string; isSharp: boolean }> {
  const keys: Array<{ midi: number; name: string; isSharp: boolean }> = [];
  const sharpSet = new Set([1, 3, 6, 8, 10]);
  for (let i = 0; i < count; i++) {
    const midi = startMidi + i;
    keys.push({
      midi,
      name: midiToNoteName(midi),
      isSharp: sharpSet.has(midi % 12),
    });
  }
  return keys;
}
