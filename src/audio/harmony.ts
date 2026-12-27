import type { ChordDef, PlannedChordStep, ScaleKey, ToneMood } from './types';
import { TONE_MOODS } from './worlds';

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

export function midiToPitchClassName(midi: number): string {
  return NOTE_NAMES[((midi % 12) + 12) % 12];
}

export function midiToNoteName(midi: number): string {
  const name = midiToPitchClassName(midi);
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

function noteAt(root: number, semitones: number): string {
  return midiToPitchClassName(root + semitones);
}

function buildMinorPalette(root: number, id: ScaleKey, label: string): ScaleSpec {
  const r = (semi: number) => noteAt(root, semi);
  return {
    id,
    label,
    rootMidi: root,
    intervals: [0, 2, 3, 5, 7, 8, 10],
    chords: [
      { id: 'i', roman: 'i', symbol: `${r(0)}m(add9)`, feeling: 'Grounded Home', pull: 'Still anchor', dir: '◎', elevation: 28, label: 'Tonic home', theoryRole: 'Tonic anchor', midi: [root - 12, root, root + 7, root + 14, root + 15] },
      { id: 'VI', roman: '♭VI', symbol: `${r(8)}maj9`, feeling: 'Warm Opening', pull: 'Lifts softly', dir: '↗', elevation: 64, label: 'Lydian lift', theoryRole: 'Submediant bloom', midi: [root - 4, root + 8, root + 12, root + 15, root + 19] },
      { id: 'III', roman: '♭III', symbol: `${r(3)}add9`, feeling: 'Open Horizon', pull: 'Bittersweet glow', dir: '↗', elevation: 78, label: 'Open horizon', theoryRole: 'Relative major', midi: [root - 9, root + 3, root + 10, root + 14, root + 19] },
      { id: 'VII', roman: '♭VII', symbol: `${r(10)}sus`, feeling: 'Suspended Drift', pull: 'Floats gently', dir: '⟶', elevation: 54, label: 'Soft drift', theoryRole: 'Subtonic glide', midi: [root - 2, root + 5, root + 10, root + 14, root + 17] },
      { id: 'iv', roman: 'iv', symbol: `${r(5)}m7`, feeling: 'Tender Ache', pull: 'Pulls inward', dir: '↘', elevation: 40, label: 'Deep sorrow', theoryRole: 'Subdominant pull', midi: [root - 7, root + 5, root + 8, root + 12, root + 15] },
      { id: 'v', roman: 'v', symbol: `${r(7)}m7`, feeling: 'Quiet Shadow', pull: 'Soft dusk turn', dir: '↘', elevation: 34, label: 'Quiet shadow', theoryRole: 'Modal dominant', midi: [root - 5, root + 2, root + 7, root + 10, root + 14] },
      { id: 'sus2', roman: 'i(sus2)', symbol: `${r(0)}sus2`, feeling: 'Still Air', pull: 'Open fifth rest', dir: '◎', elevation: 46, label: 'Still air', theoryRole: 'Open fifth pedal', midi: [root - 12, root - 5, root + 2, root + 7, root + 12] },
      { id: 'maj7', roman: '♭VI(M7)', symbol: `${r(8)}maj7`, feeling: 'Vault Bloom', pull: 'Luminous sigh', dir: '↗', elevation: 72, label: 'Vault bloom', theoryRole: 'Deceptive color', midi: [root - 4, root + 3, root + 7, root + 12, root + 14] },
    ],
  };
}

function buildDorianPalette(root: number, id: ScaleKey, label: string): ScaleSpec {
  const r = (semi: number) => noteAt(root, semi);
  return {
    id,
    label,
    rootMidi: root,
    intervals: [0, 2, 3, 5, 7, 9, 10],
    chords: [
      { id: 'i', roman: 'i', symbol: `${r(0)}m(add9)`, feeling: 'Quiet Home', pull: 'Warm resting place', dir: '◎', elevation: 32, label: 'Dorian home', theoryRole: 'Tonic anchor', midi: [root - 12, root, root + 7, root + 14, root + 15] },
      { id: 'IV', roman: 'IV', symbol: `${r(5)}maj`, feeling: 'Sunlit Lift', pull: 'Unexpected warmth', dir: '↗', elevation: 74, label: 'Warm light', theoryRole: 'Dorian ♮6 lift', midi: [root - 7, root + 5, root + 9, root + 12, root + 16] },
      { id: 'VII', roman: '♭VII', symbol: `${r(10)}add9`, feeling: 'Soft Breath', pull: 'Exhales gently', dir: '↘', elevation: 54, label: 'Soft breath', theoryRole: 'Subtonic release', midi: [root - 2, root + 5, root + 10, root + 14, root + 17] },
      { id: 'III', roman: '♭III', symbol: `${r(3)}maj7`, feeling: 'Wide Sky', pull: 'Expansive light', dir: '↗', elevation: 82, label: 'Wide sky', theoryRole: 'Relative major', midi: [root - 9, root + 3, root + 10, root + 14, root + 19] },
      { id: 'v', roman: 'v', symbol: `${r(7)}m7`, feeling: 'Dusk Pedal', pull: 'Settles softly', dir: '↘', elevation: 38, label: 'Dusk pedal', theoryRole: 'Gentle dominant', midi: [root - 5, root + 2, root + 7, root + 10, root + 14] },
      { id: 'ii', roman: 'ii', symbol: `${r(2)}m7`, feeling: 'Gentle Ache', pull: 'Nostalgic tug', dir: '↘', elevation: 44, label: 'Gentle ache', theoryRole: 'Supertonic step', midi: [root - 10, root + 2, root + 5, root + 9, root + 12] },
      { id: 'sus4', roman: 'i(sus4)', symbol: `${r(0)}sus4`, feeling: 'Hanging Note', pull: 'Holds breath', dir: '⟶', elevation: 58, label: 'Hanging note', theoryRole: 'Suspended pedal', midi: [root - 12, root - 5, root + 5, root + 7, root + 14] },
      { id: 'IVadd9', roman: 'IV(9)', symbol: `${r(5)}add9`, feeling: 'Amber Glow', pull: 'Warm radiance', dir: '↗', elevation: 78, label: 'Amber glow', theoryRole: 'Bright cadence', midi: [root - 7, root, root + 5, root + 9, root + 14] },
    ],
  };
}

function buildLydianPalette(root: number, id: ScaleKey, label: string): ScaleSpec {
  const r = (semi: number) => noteAt(root, semi);
  return {
    id,
    label,
    rootMidi: root,
    intervals: [0, 2, 4, 6, 7, 9, 11],
    chords: [
      { id: 'I', roman: 'I(M7)', symbol: `${r(0)}maj7`, feeling: 'Zero Gravity', pull: 'Luminous cloud', dir: '◎', elevation: 62, label: 'Lydian cloud', theoryRole: 'Radiant tonic', midi: [root - 12, root, root + 7, root + 11, root + 16] },
      { id: 'II', roman: 'II', symbol: `${r(2)}add9`, feeling: 'Orbital Lift', pull: 'Wondrous float', dir: '↗', elevation: 88, label: 'Lifted sky', theoryRole: 'Lydian ♯4 lift', midi: [root - 10, root + 2, root + 6, root + 9, root + 14] },
      { id: 'vi', roman: 'vi(9)', symbol: `${r(9)}m9`, feeling: 'Distant Memory', pull: 'Soft minor shadow', dir: '↘', elevation: 44, label: 'Tender drift', theoryRole: 'Relative minor', midi: [root - 3, root + 4, root + 9, root + 11, root + 16] },
      { id: 'iii', roman: 'iii(7)', symbol: `${r(4)}m7`, feeling: 'Weightless', pull: 'Gentle suspension', dir: '⟶', elevation: 58, label: 'Weightless', theoryRole: 'Mediant float', midi: [root - 8, root + 4, root + 7, root + 11, root + 14] },
      { id: 'V', roman: 'V(add9)', symbol: `${r(7)}add9`, feeling: 'Silver Mist', pull: 'Open sky', dir: '↗', elevation: 76, label: 'Silver glow', theoryRole: 'Open dominant', midi: [root - 5, root + 2, root + 7, root + 9, root + 14] },
      { id: 'I5', roman: 'I(5)', symbol: `${r(0)}5`, feeling: 'Pure Stillness', pull: 'Infinite drone', dir: '◎', elevation: 52, label: 'Pure drone', theoryRole: 'Fifth anchor', midi: [root - 12, root - 5, root, root + 7, root + 12] },
      { id: 'IVdim', roman: '♯iv(ø)', symbol: `${r(6)}ø7`, feeling: 'Mist Veil', pull: 'Glass tension', dir: '⟶', elevation: 68, label: 'Mist veil', theoryRole: 'Crystalline tension', midi: [root - 6, root + 6, root + 9, root + 12, root + 16] },
      { id: 'Isus2', roman: 'I(sus2)', symbol: `${r(0)}sus2`, feeling: 'Quiet Open', pull: 'Weightless rest', dir: '◎', elevation: 64, label: 'Quiet open', theoryRole: 'Suspended rest', midi: [root - 12, root + 2, root + 7, root + 11, root + 14] },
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

/** Circle-of-fifths & modal pivot neighbors sharing 5–6 common tones for seamless key evolution. */
export const RELATED_KEYS: Record<ScaleKey, ScaleKey[]> = {
  D_dorian: ['A_minor', 'G_aeolian', 'C_minor', 'Eb_lydian'],
  A_minor: ['D_dorian', 'Fs_minor', 'G_aeolian', 'C_minor'],
  G_aeolian: ['C_minor', 'D_dorian', 'F_minor', 'Eb_lydian'],
  C_minor: ['F_minor', 'G_aeolian', 'Eb_lydian', 'Bb_minor'],
  F_minor: ['Bb_minor', 'C_minor', 'Eb_lydian', 'G_aeolian'],
  Bb_minor: ['F_minor', 'Eb_lydian', 'C_minor', 'Fs_minor'],
  Eb_lydian: ['C_minor', 'Bb_minor', 'G_aeolian', 'F_minor'],
  Fs_minor: ['A_minor', 'D_dorian', 'Bb_minor', 'G_aeolian'],
};

/** Smooth neo-classical voice leading minimizing upper-voice semitone leaps. */
export function voiceLeadChord(prevNotes: number[] | null, nextTarget: number[]): number[] {
  if (!prevNotes || prevNotes.length === 0) return [...nextTarget];

  const sortedTarget = [...nextTarget].sort((a, b) => a - b);
  const bass = sortedTarget[0];
  const prevUpper = prevNotes.slice(1);
  const result: number[] = [bass];

  for (let i = 1; i < sortedTarget.length; i++) {
    const pitchClass = ((sortedTarget[i] % 12) + 12) % 12;
    const ref = prevUpper[Math.min(i - 1, prevUpper.length - 1)] ?? sortedTarget[i];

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

/** Picks the next evocative chord index respecting optional user chord restrictions. */
export function chooseNextChordIndex(
  currentIdx: number,
  step: number,
  droneBias: number,
  rng: () => number = Math.random,
  allowedChords: number[] = []
): number {
  const valid =
    allowedChords.length > 0
      ? Array.from(new Set(allowedChords.filter((i) => i >= 0 && i < 8)))
      : [0, 1, 2, 3, 4, 5, 6, 7];

  if (valid.length === 1) return valid[0];

  const cycle = [0, 1, 2, 3, 0, 4, 1, 5];
  if (droneBias < 0.55) {
    const candidate = cycle[step % cycle.length];
    if (valid.includes(candidate) && rng() < 0.72) return candidate;
    const alt = valid.filter((c) => c !== currentIdx);
    return alt[Math.floor(rng() * alt.length)];
  }
  if (valid.includes(currentIdx) && rng() < 0.2) return currentIdx;
  const preferred = [0, 6, 1, 2, 7, 3].filter((c) => valid.includes(c));
  const pool = preferred.length > 0 ? preferred : valid;
  const nonRepeat = pool.filter((c) => c !== currentIdx);
  const pickFrom = nonRepeat.length > 0 && rng() < 0.8 ? nonRepeat : pool;
  return pickFrom[Math.floor(rng() * pickFrom.length)];
}

export interface ProgressionPlanOptions {
  droneBias: number;
  silence: number;
  evolveKeys: boolean;
  allowedChords: number[];
  toneMood?: ToneMood;
  modulateEvery?: number;
  rng?: () => number;
}

let stepUidCounter = 1;

/**
 * Generates the next planned harmonic step with plain-English emotional labels as primary
 * and chord symbols / theory roles cleanly attached as sub-labels.
 */
export function planNextProgressionStep(
  prev: PlannedChordStep | null,
  stepIndex: number,
  fallbackScaleKey: ScaleKey,
  opts: ProgressionPlanOptions
): PlannedChordStep {
  const rng = opts.rng ?? Math.random;
  const modInterval = opts.modulateEvery ?? 6;
  const toneMood = opts.toneMood ?? 'auto';

  let nextScaleKey: ScaleKey = prev ? prev.scaleKey : fallbackScaleKey;
  let isModulation = false;

  if (prev && opts.evolveKeys && stepIndex > 0 && stepIndex % modInterval === 0) {
    const neighbors = RELATED_KEYS[prev.scaleKey] ?? [];
    const toneSpec = TONE_MOODS.find((t) => t.id === toneMood);
    // Prefer keys matching the chosen Emotional Tone when a specific mood is selected
    let pool = neighbors;
    if (toneMood !== 'auto' && toneSpec) {
      const moodFiltered = toneSpec.preferredScales.filter((k) => k !== prev.scaleKey);
      if (moodFiltered.length > 0) pool = moodFiltered;
    }
    if (pool.length > 0) {
      nextScaleKey = pool[Math.floor(rng() * pool.length)];
      isModulation = nextScaleKey !== prev.scaleKey;
    }
  }

  const scale = SCALES[nextScaleKey];
  const validAllowed = opts.allowedChords.filter((i) => i >= 0 && i < scale.chords.length);

  let chordIndex: number;
  if (!prev || isModulation) {
    chordIndex = validAllowed.length > 0 ? validAllowed[0] : 0;
  } else {
    chordIndex = chooseNextChordIndex(prev.chordIndex, stepIndex, opts.droneBias, rng, validAllowed);
  }

  const chord = scale.chords[chordIndex % scale.chords.length];
  const voiced = voiceLeadChord(prev ? prev.midi : null, chord.midi);

  const isSilence =
    !isModulation && stepIndex > 1 && prev !== null && !prev.isSilence && rng() < opts.silence * 0.22;

  return {
    uid: `step-${stepUidCounter++}-${stepIndex}`,
    scaleKey: nextScaleKey,
    scaleLabel: scale.label,
    chordIndex,
    roman: isSilence ? '—' : chord.roman,
    symbol: isSilence ? 'Breath' : chord.symbol,
    feeling: isSilence ? 'Pause & Air' : isModulation ? 'New Horizon' : chord.feeling,
    pull: isSilence
      ? 'Tail dissolves'
      : isModulation
        ? `Shifts to ${scale.label}`
        : chord.pull,
    dir: isSilence ? '⋯' : isModulation ? '✦' : chord.dir,
    elevation: isSilence ? 36 : chord.elevation,
    label: isSilence ? 'Breathing room' : chord.label,
    theoryRole: isSilence
      ? 'Rest / Decay tail'
      : isModulation
        ? `Modulate → ${scale.label}`
        : chord.theoryRole,
    midi: voiced,
    isSilence,
    isModulation,
  };
}

/** Builds a lookahead progression queue of `length` chords starting from `startScaleKey`. */
export function buildProgressionQueue(
  startScaleKey: ScaleKey,
  length: number,
  opts: ProgressionPlanOptions,
  seedStep: PlannedChordStep | null = null,
  startStepIndex = 0
): PlannedChordStep[] {
  const out: PlannedChordStep[] = [];
  let prev = seedStep;
  for (let i = 0; i < length; i++) {
    const next = planNextProgressionStep(prev, startStepIndex + i, startScaleKey, opts);
    out.push(next);
    prev = next;
  }
  return out;
}

/** Picks a sparse melodic note belonging to the current chord or scale upper register. */
export function pickMelodicNote(chordNotes: number[], scale: ScaleSpec, rng: () => number = Math.random): number {
  if (rng() < 0.65 && chordNotes.length >= 2) {
    const pick = chordNotes[1 + Math.floor(rng() * (chordNotes.length - 1))];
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
