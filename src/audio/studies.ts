/**
 * All 32 Whole-Song Multi-Section Reference Studies (v9) + Human Micro-Rubato Engine.
 *
 * Every study models the FULL multi-section arc of its reference track (Intro → Layer Entry / Verse →
 * Build / Chorus → Climax → Resolve) with evolving instrument mixes, registers, and arrangements —
 * eliminating static 1-loop phrasing! Built from quantitative section-by-section whole-song analysis
 * and direct ear auditioning, using 100% original progressions & our 103 CC0/Public Domain samples.
 *
 * Strictly framework-free and unit-testable in Node via Vitest.
 */
import type { ScheduledNoteEvent } from './composer';
import type { ScaleKey, SynthParams } from './types';

export interface StudyChordStep {
  symbol: string;
  roman: string;
  scaleKey: ScaleKey;
  scaleLabel: string;
  midi: number[];
  elevation: number; // 10..92 fixed visual height
  durationMs: number;
}

export type StudyArrangementStyle =
  // First Sleep exact 5-section arc
  | 'fs-intro'
  | 'fs-glock'
  | 'fs-strings'
  | 'fs-climax'
  | 'fs-cadence'
  // Solaris family
  | 'solaris-dont-blow-it'
  | 'solaris-dark-pulse'
  | 'solaris-glass-drone'
  | 'solaris-strings-pulse'
  | 'solaris-seatbelt'
  // AWVFTS / Harmonium & Strings family
  | 'atomos-quiet'
  | 'atomos-harmonium-whine'
  | 'atomos-peak'
  | 'awvfts-chamber'
  | 'awvfts-elegy'
  | 'sotl-glacial'
  | 'haines-organ'
  | 'wiltzie-ache'
  | 'richter-chorale'
  // Felt Piano / Salon family
  | 'beving-ripple'
  | 'beving-ripple-crest'
  | 'beving-ostinato'
  | 'beving-expansive'
  | 'beving-noumenon'
  | 'beving-dervish'
  | 'midwayer-prelude'
  | 'midwayer-melody'
  | 'midwayer-flow'
  | 'midwayer-resolve'
  | 'goldmund-intimate'
  | 'dead-texan-salon'
  // Riven & Hammock
  | 'riven-cavern'
  | 'riven-moiety-intro'
  | 'riven-moiety-xylo'
  | 'riven-moiety-ritual'
  | 'riven-atrus'
  | 'riven-ritual'
  | 'hammock-swells';

export interface StudySection {
  name: string;
  arrangement: StudyArrangementStyle;
  /** Live mix & acoustics shift applied smoothly upon entering this section. */
  paramsPatch: Partial<SynthParams>;
  chords: StudyChordStep[];
}

export interface FlattenedStudyBar {
  barIndex: number;
  sectionIndex: number;
  sectionName: string;
  arrangement: StudyArrangementStyle;
  paramsPatch: Partial<SynthParams>;
  chord: StudyChordStep;
}

export interface SongStudyDef {
  id: string;
  title: string;
  artist: string;
  album: string;
  accent: string;
  summary: string;
  howItWorks: string;
  bpm: number;
  rubato: number;
  params: SynthParams;
  sections: StudySection[];
  /** Convenience flat list of all chords across sections (preserved for compatibility & lookahead). */
  chords: StudyChordStep[];
}

const STUDY_BASE: SynthParams = {
  source: 'hybrid',
  droneMix: 0.5,
  pianoMix: 0.0,
  malletMix: 0.0,
  clarinetMix: 0.0,
  pluckMix: 0.0,
  subMix: 0.5,
  airMix: 0.12,
  attack: 3.0,
  release: 6.8,
  brightness: 0.36,
  detune: 10,
  formant: 0.45,
  motion: 0.5,
  felt: 0.25,
  hammer: 0.28,
  foley: 0.25,
  reverbSpace: 'cathedral',
  reverbMix: 0.64,
  shimmer: 0.2,
  tapeWow: 0.26,
  echoMix: 0.26,
  warmth: 0.54,
  toneMood: 'auto',
  scaleKey: 'D_dorian',
  evolveKeys: false,
  allowedChords: [],
  pace: 7.5,
  silence: 0,
  master: 0.78,
};

function studyParams(overrides: Partial<SynthParams>): SynthParams {
  return { ...STUDY_BASE, ...overrides, allowedChords: [] };
}

function makeStudy(def: Omit<SongStudyDef, 'chords'>): SongStudyDef {
  const chords = def.sections.flatMap((sec) => sec.chords);
  return { ...def, chords };
}

/** Expands a multi-section Song Study into an ordered sequence of bars with section metadata. */
export function flattenStudyBars(study: SongStudyDef): FlattenedStudyBar[] {
  const out: FlattenedStudyBar[] = [];
  let barIndex = 0;
  study.sections.forEach((sec, sectionIndex) => {
    for (const chord of sec.chords) {
      out.push({
        barIndex: barIndex++,
        sectionIndex,
        sectionName: sec.name,
        arrangement: sec.arrangement,
        paramsPatch: sec.paramsPatch,
        chord,
      });
    }
  });
  return out;
}

function seededJitter(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

/**
 * Applies musical human rubato, phrase-arch acceleration/ritardando, and hand-weight velocity breathing
 * to a bar of scheduled note events so performances feel alive rather than robotic MIDI grids.
 */
export function applyHumanRubato(
  events: ScheduledNoteEvent[],
  durationMs: number,
  barIndex: number,
  amount: number
): ScheduledNoteEvent[] {
  if (amount <= 0.02 || events.length === 0) return events;
  const clamped = Math.max(0, Math.min(1, amount));

  return events.map((ev, idx) => {
    const pos = Math.max(0, Math.min(1, ev.timeMs / Math.max(1, durationMs)));
    const phraseBend = (Math.sin(pos * Math.PI * 2 - 0.35) * -14 + Math.pow(pos, 3) * 30) * clamped;
    const microShift = seededJitter(barIndex * 97 + idx * 17 + ev.midi) * 12 * clamped;
    const nextTime = Math.max(12, Math.min(durationMs - 40, Math.round(ev.timeMs + phraseBend + microShift)));

    const velArch = 0.92 + 0.14 * Math.sin(pos * Math.PI);
    const velMicro = 1 + seededJitter(barIndex * 131 + idx * 29 + ev.midi * 3) * 0.1 * clamped;
    const nextVel = Math.max(0.14, Math.min(0.94, Number((ev.velocity * velArch * velMicro).toFixed(3))));

    return { ...ev, timeMs: nextTime, velocity: nextVel };
  });
}

/** Compact chord factory for concise, exact whole-song section definitions. */
function ch(
  symbol: string,
  roman: string,
  scaleKey: ScaleKey,
  scaleLabel: string,
  midi: number[],
  elevation: number,
  durationMs: number
): StudyChordStep {
  return { symbol, roman, scaleKey, scaleLabel, midi, elevation, durationMs };
}

/** Builds a natural 4-section whole-song arc (Intro → Verse/Build → Climax/Chorus → Resolve) from curated bar palettes. */
function buildArcSections(opts: {
  introName?: string;
  buildName?: string;
  peakName?: string;
  outroName?: string;
  introArr: StudyArrangementStyle;
  buildArr: StudyArrangementStyle;
  peakArr: StudyArrangementStyle;
  outroArr: StudyArrangementStyle;
  introPatch: Partial<SynthParams>;
  buildPatch: Partial<SynthParams>;
  peakPatch: Partial<SynthParams>;
  outroPatch: Partial<SynthParams>;
  chordsA: StudyChordStep[];
  chordsB: StudyChordStep[];
}): StudySection[] {
  return [
    { name: opts.introName ?? 'Intro', arrangement: opts.introArr, paramsPatch: opts.introPatch, chords: opts.chordsA },
    { name: opts.buildName ?? 'Build', arrangement: opts.buildArr, paramsPatch: opts.buildPatch, chords: opts.chordsB },
    { name: opts.peakName ?? 'Climax', arrangement: opts.peakArr, paramsPatch: opts.peakPatch, chords: opts.chordsA.map((c) => ({ ...c, elevation: Math.min(90, c.elevation + 10) })) },
    { name: opts.outroName ?? 'Resolve', arrangement: opts.outroArr, paramsPatch: opts.outroPatch, chords: opts.chordsB.slice(0, 3) },
  ];
}

export const SONG_STUDIES: SongStudyDef[] = [
  // =========================================================================
  // 1. CLIFF MARTINEZ — FIRST SLEEP (Exact 5-section whole-track architecture!)
  // =========================================================================
  makeStudy({
    id: 'study-first-sleep',
    title: 'First Sleep',
    artist: 'Cliff Martinez',
    album: 'Solaris',
    accent: '#7fc8d6',
    summary: 'Full 5-section arc: crisp dry 124 BPM steelpan intro → 0:30 warm-distorted metallic bar → 1:30 clear mid strings → 2:02 soaring violins → 2:10 cadence.',
    howItWorks: 'Matches First Sleep end-to-end: pure 124 BPM mid-range rubber-mallet steelpan (reverb ~32%), warm low-passed distorted Vibraphone bar entering at 0:30, clear viola/cello swell at 1:30, and high Chamber Violins climbing at 2:02.',
    bpm: 124,
    rubato: 0.14,
    params: studyParams({
      droneMix: 0.0, pianoMix: 0.0, malletMix: 0.96, clarinetMix: 0.0, pluckMix: 0.0, subMix: 0.14,
      airMix: 0.05, attack: 2.2, release: 5.4, brightness: 0.5, detune: 7, formant: 0.52, felt: 0.25, foley: 0.0,
      reverbSpace: 'hall', reverbMix: 0.32, shimmer: 0.1, tapeWow: 0.08, echoMix: 0.2, warmth: 0.46,
      scaleKey: 'A_minor', pace: 3.87,
    }),
    sections: [
      {
        // 0:00–0:28: Dry, intimate, tight 124 BPM steelpan ostinato with delicate opening crystal bell
        name: '0:00 Dry Steelpan Intro',
        arrangement: 'fs-intro',
        paramsPatch: { droneMix: 0.0, subMix: 0.12, malletMix: 0.96, reverbSpace: 'hall', reverbMix: 0.3, echoMix: 0.18, shimmer: 0.08, brightness: 0.48 },
        chords: [
          ch('Em(add9)', 'v(add9)', 'A_minor', 'E Minor', [40, 52, 59, 66], 42, 3870),
          ch('Em7', 'v7', 'A_minor', 'E Minor', [40, 52, 59, 62], 46, 3870),
          ch('Cmaj7', 'IIImaj7', 'A_minor', 'E Minor', [36, 48, 55, 64], 56, 3870),
          ch('Em(add9)', 'v(add9)', 'A_minor', 'E Minor', [40, 52, 59, 66], 44, 3870),
        ],
      },
      {
        // 0:30–1:20: Warm-distorted midrange metallic Vibraphone bar weaves into the dry 124 BPM steelpan!
        name: '0:30 Distorted Metal Bar',
        arrangement: 'fs-glock',
        paramsPatch: { droneMix: 0.18, subMix: 0.28, malletMix: 0.96, reverbSpace: 'hall', reverbMix: 0.34, echoMix: 0.22, shimmer: 0.12, brightness: 0.52 },
        chords: [
          ch('Em(add9)', 'v(add9)', 'A_minor', 'E Minor', [40, 52, 59, 66], 52, 3870),
          ch('Cmaj7', 'IIImaj7', 'A_minor', 'E Minor', [36, 48, 55, 64], 66, 3870),
          ch('B7sus4', 'IIsus4', 'A_minor', 'E Minor', [35, 47, 54, 64], 58, 3870),
          ch('Am9', 'i9', 'A_minor', 'E Minor', [33, 48, 55, 64], 44, 3870),
        ],
      },
      {
        // 1:30–2:00: Clear, rich mid-register strings bloom unmistakably while steelpan + metallic bar continue!
        name: '1:30 Mid Strings Bloom',
        arrangement: 'fs-strings',
        paramsPatch: { droneMix: 0.72, subMix: 0.46, malletMix: 0.9, formant: 0.58, reverbSpace: 'hall', reverbMix: 0.42, echoMix: 0.24, shimmer: 0.16, brightness: 0.54 },
        chords: [
          ch('Em9', 'v9', 'A_minor', 'E Minor', [40, 52, 59, 67], 62, 3870),
          ch('Cmaj9', 'IIImaj9', 'A_minor', 'E Minor', [36, 52, 59, 67], 74, 3870),
          ch('Gadd9', 'VII(add9)', 'A_minor', 'E Minor', [43, 55, 59, 69], 78, 3870),
          ch('B7sus4', 'IIsus4', 'A_minor', 'E Minor', [35, 52, 59, 66], 66, 3870),
        ],
      },
      {
        // 2:02–2:12: High soaring Chamber Violins climb to the top emotional climax!
        name: '2:02 High Violin Climax',
        arrangement: 'fs-climax',
        paramsPatch: { droneMix: 0.9, subMix: 0.52, malletMix: 0.86, formant: 0.86, reverbSpace: 'hall', reverbMix: 0.48, echoMix: 0.24, shimmer: 0.22, brightness: 0.58 },
        chords: [
          ch('Cmaj7', 'IIImaj7', 'A_minor', 'E Minor', [36, 55, 64, 71], 84, 3870),
          ch('Fmaj7', 'VImaj7', 'A_minor', 'E Minor', [41, 57, 64, 72], 90, 3870),
          ch('Em(add9)', 'v(add9)', 'A_minor', 'E Minor', [40, 59, 66, 76], 82, 3870),
        ],
      },
      {
        // 2:10–2:50: Strings recede, echoing metallic bar + sparse dry steelpan cadence
        name: '2:10 Metallic Cadence',
        arrangement: 'fs-cadence',
        paramsPatch: { droneMix: 0.24, subMix: 0.2, malletMix: 0.92, formant: 0.52, reverbSpace: 'hall', reverbMix: 0.38, echoMix: 0.24, shimmer: 0.14, brightness: 0.52 },
        chords: [
          ch('Em(add9)', 'v(add9)', 'A_minor', 'E Minor', [40, 52, 59, 66], 54, 4200),
          ch('Cmaj7', 'IIImaj7', 'A_minor', 'E Minor', [36, 48, 55, 64], 48, 4200),
          ch('Em5', 'v5', 'A_minor', 'E Minor', [40, 52, 59, 64], 36, 4600),
        ],
      },
    ],
  }),

  // =========================================================================
  // 2. AWVFTS — ATOMOS I (Full 4-section Re-Amped Harmonium Oomph & Whine!)
  // =========================================================================
  makeStudy({
    id: 'study-atomos',
    title: 'Atomos I',
    artist: 'A Winged Victory for the Sullen',
    album: 'Atomos',
    accent: '#d6b376',
    summary: 'Monumental 4-section re-amped Harmonium whine & bellows oomph swelling into soaring cathedral violins & French horn.',
    howItWorks: 'Unfiltered Full-Stop Organ + real CC0 Free-Reed metallic buzz/whine + soft amp saturation (`brightness 0.52`, `warmth 0.78`) building from quiet -25dB bellows into a massive -12dB church peak.',
    bpm: 48,
    rubato: 0.28,
    params: studyParams({
      droneMix: 0.88, pianoMix: 0.1, malletMix: 0.0, clarinetMix: 0.12, pluckMix: 0.0, subMix: 0.96,
      airMix: 0.14, attack: 4.8, release: 10.6, brightness: 0.52, detune: 10, formant: 0.4, felt: 0.24, foley: 0.08,
      reverbSpace: 'cathedral', reverbMix: 0.76, shimmer: 0.16, tapeWow: 0.24, echoMix: 0.16, warmth: 0.78,
      scaleKey: 'D_dorian', pace: 10.4,
    }),
    sections: [
      {
        name: '0:00 Quiet Bellows Inhale',
        arrangement: 'atomos-quiet',
        paramsPatch: { droneMix: 0.68, subMix: 0.88, brightness: 0.42, formant: 0.34, warmth: 0.7, reverbMix: 0.74 },
        chords: [
          ch('Dm(add9)', 'i(add9)', 'D_dorian', 'D Minor', [38, 50, 57, 64], 34, 10200),
          ch('Cadd9', 'VII(add9)', 'D_dorian', 'D Minor', [36, 48, 55, 62], 48, 10200),
          ch('Gm9', 'iv9', 'D_dorian', 'D Minor', [43, 50, 58, 65], 40, 10200),
        ],
      },
      {
        name: '1:45 Reedy Harmonium Surge',
        arrangement: 'atomos-harmonium-whine',
        paramsPatch: { droneMix: 0.96, subMix: 1.0, brightness: 0.58, formant: 0.48, warmth: 0.84, reverbMix: 0.76 },
        chords: [
          ch('Dm(add9)', 'i(add9)', 'D_dorian', 'D Minor', [38, 50, 57, 64], 58, 9800),
          ch('B♭maj7', 'VImaj7', 'D_dorian', 'D Minor', [34, 50, 57, 65], 72, 9800),
          ch('Fadd9', 'III(add9)', 'D_dorian', 'D Minor', [41, 53, 60, 67], 78, 9800),
          ch('Asus4', 'Vsus4', 'D_dorian', 'D Minor', [33, 45, 52, 62], 62, 9800),
        ],
      },
      {
        name: '4:45 Cathedral Brass & Violin Wall',
        arrangement: 'atomos-peak',
        paramsPatch: { droneMix: 1.0, subMix: 1.0, brightness: 0.66, formant: 0.68, warmth: 0.88, reverbMix: 0.82 },
        chords: [
          ch('Dm9', 'i9', 'D_dorian', 'D Minor', [38, 50, 57, 69], 82, 10400),
          ch('B♭maj9', 'VImaj9', 'D_dorian', 'D Minor', [34, 50, 58, 69], 88, 10400),
          ch('Cadd9', 'VII(add9)', 'D_dorian', 'D Minor', [36, 52, 60, 71], 84, 10400),
        ],
      },
      {
        name: '7:30 Deep Sub Resolve',
        arrangement: 'atomos-quiet',
        paramsPatch: { droneMix: 0.62, subMix: 0.84, brightness: 0.36, formant: 0.28, warmth: 0.68, reverbMix: 0.8 },
        chords: [
          ch('Gm7', 'iv7', 'D_dorian', 'D Minor', [43, 50, 58, 62], 38, 10800),
          ch('Dm5', 'i5', 'D_dorian', 'D Minor', [38, 50, 57, 62], 26, 11400),
        ],
      },
    ],
  }),

  // =========================================================================
  // 3. AWVFTS — ATOMOS V (NEW! Measured Eb/Ab/Cm, -20dB -> -10.6dB huge crescendo!)
  // =========================================================================
  makeStudy({
    id: 'study-atomos-v',
    title: 'Atomos V',
    artist: 'A Winged Victory for the Sullen',
    album: 'Atomos',
    accent: '#dfb97e',
    summary: 'Warm E♭ / A♭ re-amped harmonium & cello opening swelling into an ecstatic, shimmering full-string peak.',
    howItWorks: 'Measured E♭ major / C minor arc climbing +10 dB from hushed reed organ to soaring violins & subtle harp/piano drops.',
    bpm: 56,
    rubato: 0.34,
    params: studyParams({
      droneMix: 0.9, pianoMix: 0.22, subMix: 0.9, brightness: 0.48, formant: 0.46, warmth: 0.72,
      reverbSpace: 'cathedral', reverbMix: 0.78, shimmer: 0.24, tapeWow: 0.26, echoMix: 0.2, scaleKey: 'Eb_lydian', pace: 8.4,
    }),
    sections: buildArcSections({
      introName: '0:00 Reed & Cello Opening',
      buildName: '1:05 Harmonic Bloom',
      peakName: '2:50 Ecstatic String Crest',
      outroName: '3:40 Quiet Afterglow',
      introArr: 'atomos-quiet',
      buildArr: 'atomos-harmonium-whine',
      peakArr: 'atomos-peak',
      outroArr: 'awvfts-elegy',
      introPatch: { droneMix: 0.74, subMix: 0.82, brightness: 0.38, formant: 0.36 },
      buildPatch: { droneMix: 0.92, subMix: 0.94, brightness: 0.54, formant: 0.52 },
      peakPatch: { droneMix: 1.0, subMix: 0.96, brightness: 0.66, formant: 0.74, shimmer: 0.34 },
      outroPatch: { droneMix: 0.62, subMix: 0.72, brightness: 0.34, formant: 0.38 },
      chordsA: [
        ch('E♭maj7', 'Imaj7', 'Eb_lydian', 'E♭ / C Minor', [39, 51, 58, 62], 46, 8400),
        ch('A♭maj7', 'IVmaj7', 'Eb_lydian', 'E♭ / C Minor', [44, 51, 56, 63], 62, 8400),
        ch('Cm9', 'vi9', 'Eb_lydian', 'E♭ / C Minor', [36, 48, 55, 62], 38, 8400),
        ch('B♭add9', 'V(add9)', 'Eb_lydian', 'E♭ / C Minor', [34, 46, 53, 60], 56, 8400),
      ],
      chordsB: [
        ch('A♭maj9', 'IVmaj9', 'Eb_lydian', 'E♭ / C Minor', [44, 51, 58, 63], 68, 8400),
        ch('Gm7', 'iii7', 'Eb_lydian', 'E♭ / C Minor', [43, 50, 58, 62], 52, 8400),
        ch('Fm9', 'ii9', 'Eb_lydian', 'E♭ / C Minor', [41, 48, 56, 63], 42, 8400),
        ch('E♭add9', 'I(add9)', 'Eb_lydian', 'E♭ / C Minor', [39, 51, 55, 65], 58, 8400),
      ],
    }),
  }),

  // =========================================================================
  // 4. AWVFTS — ALL FAREWELLS ARE SUDDEN (NEW! Measured C#/Bbm/F#, -23dB -> -14.5dB)
  // =========================================================================
  makeStudy({
    id: 'study-all-farewells',
    title: 'All Farewells Are Sudden',
    artist: 'A Winged Victory for the Sullen',
    album: 'A Winged Victory for the Sullen',
    accent: '#c9a977',
    summary: 'Slow B♭m / D♭ piano-and-cello elegy rising into a sweeping, weeping string-quartet chorus.',
    howItWorks: 'Measured B♭m / F♯ center: fragile felt upright phrases opening into rich harmonium, horn, and high violin harmonies.',
    bpm: 56,
    rubato: 0.58,
    params: studyParams({
      droneMix: 0.86, pianoMix: 0.62, subMix: 0.76, brightness: 0.4, formant: 0.46, warmth: 0.62, felt: 0.24, foley: 0.34,
      reverbSpace: 'cathedral', reverbMix: 0.76, shimmer: 0.2, tapeWow: 0.28, echoMix: 0.22, scaleKey: 'Bb_minor', pace: 8.4,
    }),
    sections: buildArcSections({
      introName: '0:00 Fragile Piano & Cello',
      buildName: '2:00 Quartet Entry',
      peakName: '5:20 Soaring Elegy',
      outroName: '6:40 Quiet Farewell',
      introArr: 'awvfts-chamber',
      buildArr: 'awvfts-elegy',
      peakArr: 'atomos-peak',
      outroArr: 'awvfts-chamber',
      introPatch: { droneMix: 0.58, pianoMix: 0.74, subMix: 0.54, brightness: 0.32, formant: 0.34 },
      buildPatch: { droneMix: 0.86, pianoMix: 0.52, subMix: 0.78, brightness: 0.44, formant: 0.52 },
      peakPatch: { droneMix: 0.98, pianoMix: 0.34, subMix: 0.88, brightness: 0.56, formant: 0.72 },
      outroPatch: { droneMix: 0.52, pianoMix: 0.68, subMix: 0.48, brightness: 0.28, formant: 0.32 },
      chordsA: [
        ch('B♭m(add9)', 'i(add9)', 'Bb_minor', 'B♭ Minor', [34, 46, 53, 60], 38, 8400),
        ch('G♭maj7', 'VImaj7', 'Bb_minor', 'B♭ Minor', [42, 49, 53, 61], 62, 8400),
        ch('D♭add9', 'III(add9)', 'Bb_minor', 'B♭ Minor', [37, 49, 56, 63], 72, 8400),
        ch('A♭sus2', 'VIIsus2', 'Bb_minor', 'B♭ Minor', [44, 51, 56, 58], 56, 8400),
      ],
      chordsB: [
        ch('E♭m9', 'iv9', 'Bb_minor', 'B♭ Minor', [39, 46, 54, 61], 42, 8400),
        ch('G♭add9', 'VI(add9)', 'Bb_minor', 'B♭ Minor', [42, 49, 58, 63], 66, 8400),
        ch('Fm7', 'v7', 'Bb_minor', 'B♭ Minor', [41, 48, 53, 60], 48, 8400),
        ch('B♭m9', 'i9', 'Bb_minor', 'B♭ Minor', [34, 46, 53, 60], 34, 8400),
      ],
    }),
  }),

  // =========================================================================
  // 5. AWVFTS — OUR LORD DEBUSSY
  // =========================================================================
  makeStudy({
    id: 'study-lord-debussy',
    title: 'Our Lord Debussy',
    artist: 'A Winged Victory for the Sullen',
    album: 'The Undivided Five',
    accent: '#d8be89',
    summary: 'Impressionistic D minor piano dialogue opening into sweeping church string & harmonium peaks (-24dB → -11.7dB).',
    howItWorks: 'Starts with sparse questioning upright piano & cello, expanding into full Debussy-like lush string-violin swells.',
    bpm: 64,
    rubato: 0.64,
    params: studyParams({
      droneMix: 0.82, pianoMix: 0.68, subMix: 0.7, brightness: 0.38, formant: 0.48, felt: 0.28, foley: 0.34,
      reverbSpace: 'cathedral', reverbMix: 0.74, shimmer: 0.22, tapeWow: 0.26, echoMix: 0.24, warmth: 0.58, scaleKey: 'D_dorian', pace: 7.8,
    }),
    sections: buildArcSections({
      introName: '0:00 Piano Question',
      buildName: '2:25 Chamber Strings',
      peakName: '4:55 Full Vault Swell',
      outroName: '8:30 Tender Coda',
      introArr: 'awvfts-chamber',
      buildArr: 'awvfts-chamber',
      peakArr: 'atomos-peak',
      outroArr: 'awvfts-elegy',
      introPatch: { droneMix: 0.52, pianoMix: 0.78, subMix: 0.48, brightness: 0.32, formant: 0.38 },
      buildPatch: { droneMix: 0.82, pianoMix: 0.64, subMix: 0.72, brightness: 0.42, formant: 0.54 },
      peakPatch: { droneMix: 0.98, pianoMix: 0.46, subMix: 0.88, brightness: 0.56, formant: 0.74 },
      outroPatch: { droneMix: 0.56, pianoMix: 0.7, subMix: 0.5, brightness: 0.3, formant: 0.4 },
      chordsA: [
        ch('Dm9', 'i9', 'D_dorian', 'D Dorian', [38, 50, 57, 64], 40, 7800),
        ch('Gadd9', 'IV(add9)', 'D_dorian', 'D Dorian', [43, 50, 59, 69], 68, 7800),
        ch('Fmaj7', 'IIImaj7', 'D_dorian', 'D Dorian', [41, 53, 57, 64], 74, 7800),
        ch('Csus2', 'VIIsus2', 'D_dorian', 'D Dorian', [36, 48, 55, 62], 56, 7800),
      ],
      chordsB: [
        ch('B♭maj7', 'VImaj7', 'D_dorian', 'D Dorian', [34, 50, 57, 65], 64, 7800),
        ch('Am7', 'v7', 'D_dorian', 'D Dorian', [33, 48, 55, 60], 46, 7800),
        ch('Gm9', 'iv9', 'D_dorian', 'D Dorian', [43, 50, 58, 65], 42, 7800),
        ch('Dm(add9)', 'i(add9)', 'D_dorian', 'D Dorian', [38, 50, 57, 64], 38, 7800),
      ],
    }),
  }),

  // =========================================================================
  // 6. AWVFTS — A SYMPHONIE PATHETIQUE
  // =========================================================================
  makeStudy({
    id: 'study-symphonie-pathetique',
    title: 'A Symphonie Pathetique',
    artist: 'A Winged Victory for the Sullen',
    album: 'A Winged Victory for the Sullen',
    accent: '#c9ad78',
    summary: 'Hushed E♭/Gm cathedral opening blooming into a late-track soaring brass, harmonium & violin elegy.',
    howItWorks: 'Follows the real 12-minute -29dB → -17.8dB late-blooming arc with French horn, reedy harmonium, and high violins.',
    bpm: 52,
    rubato: 0.44,
    params: studyParams({
      droneMix: 0.92, pianoMix: 0.28, subMix: 0.78, brightness: 0.4, formant: 0.48, felt: 0.28, foley: 0.14,
      reverbSpace: 'cathedral', reverbMix: 0.8, shimmer: 0.24, tapeWow: 0.26, echoMix: 0.22, warmth: 0.62, scaleKey: 'Eb_lydian', pace: 9.6,
    }),
    sections: buildArcSections({
      introName: '0:00 Hushed Horn & Cello',
      buildName: '3:10 Vault Expansion',
      peakName: '10:30 Elegiac Climax',
      outroName: '11:45 Distant Echo',
      introArr: 'awvfts-elegy',
      buildArr: 'atomos-harmonium-whine',
      peakArr: 'atomos-peak',
      outroArr: 'awvfts-elegy',
      introPatch: { droneMix: 0.72, subMix: 0.64, brightness: 0.3, formant: 0.34 },
      buildPatch: { droneMix: 0.88, subMix: 0.8, brightness: 0.44, formant: 0.5 },
      peakPatch: { droneMix: 1.0, subMix: 0.92, brightness: 0.58, formant: 0.74 },
      outroPatch: { droneMix: 0.64, subMix: 0.58, brightness: 0.28, formant: 0.36 },
      chordsA: [
        ch('E♭maj7', 'Imaj7', 'Eb_lydian', 'E♭ / G Minor', [39, 51, 58, 62], 52, 9600),
        ch('Gm(add9)', 'iii(add9)', 'Eb_lydian', 'E♭ / G Minor', [43, 50, 58, 69], 42, 9600),
        ch('Cm9', 'vi9', 'Eb_lydian', 'E♭ / G Minor', [36, 48, 55, 62], 34, 9600),
        ch('B♭add9', 'V(add9)', 'Eb_lydian', 'E♭ / G Minor', [34, 46, 53, 60], 66, 9600),
      ],
      chordsB: [
        ch('Fadd9', 'II(add9)', 'Eb_lydian', 'E♭ / G Minor', [41, 53, 57, 67], 74, 9600),
        ch('E♭maj9', 'Imaj9', 'Eb_lydian', 'E♭ / G Minor', [39, 51, 58, 65], 58, 9600),
        ch('Gm7', 'iii7', 'Eb_lydian', 'E♭ / G Minor', [43, 50, 58, 62], 46, 9600),
        ch('E♭5', 'I5', 'Eb_lydian', 'E♭ / G Minor', [39, 51, 58, 63], 36, 9600),
      ],
    }),
  }),

  // =========================================================================
  // 7. STARS OF THE LID — DON'T BOTHER THEY'RE HERE
  // =========================================================================
  makeStudy({
    id: 'study-dont-bother',
    title: "Don't Bother They're Here",
    artist: 'Stars of the Lid',
    album: 'And Their Refinement of the Decline',
    accent: '#c8a66a',
    summary: 'Pure unbroken glacial F♯m/C♯ French horn, cello & warm harmonium swells building slowly across 4 tides.',
    howItWorks: 'Zero percussive attacks across all 4 tides — swells organically from low dark brass to rich mid-register tape-saturated string walls.',
    bpm: 44,
    rubato: 0.2,
    params: studyParams({
      droneMix: 0.96, subMix: 0.84, clarinetMix: 0.12, airMix: 0.2, attack: 6.2, release: 12.2, brightness: 0.3,
      detune: 14, formant: 0.26, reverbSpace: 'infinite', reverbMix: 0.84, shimmer: 0.18, tapeWow: 0.44, echoMix: 0.24, warmth: 0.72,
      scaleKey: 'Fs_minor', pace: 12.0,
    }),
    sections: buildArcSections({
      introName: '0:00 Glacial Horn Horizon',
      buildName: '2:30 Harmonium & Cello Tide',
      peakName: '5:00 Full Brass/String Swell',
      outroName: '8:50 Endless Fade',
      introArr: 'sotl-glacial',
      buildArr: 'sotl-glacial',
      peakArr: 'sotl-glacial',
      outroArr: 'sotl-glacial',
      introPatch: { droneMix: 0.76, subMix: 0.72, brightness: 0.22, formant: 0.22 },
      buildPatch: { droneMix: 0.94, subMix: 0.88, brightness: 0.34, formant: 0.34 },
      peakPatch: { droneMix: 1.0, subMix: 0.94, brightness: 0.44, formant: 0.54 },
      outroPatch: { droneMix: 0.72, subMix: 0.76, brightness: 0.22, formant: 0.22 },
      chordsA: [
        ch('F♯5', 'i5', 'Fs_minor', 'F♯ Minor', [42, 49, 54, 61], 28, 12000),
        ch('Dmaj7', 'VImaj7', 'Fs_minor', 'F♯ Minor', [38, 49, 54, 61], 52, 12000),
        ch('Aadd9', 'III(add9)', 'Fs_minor', 'F♯ Minor', [45, 52, 57, 64], 66, 12000),
        ch('C♯m7', 'v7', 'Fs_minor', 'F♯ Minor', [37, 49, 56, 61], 42, 12000),
      ],
      chordsB: [
        ch('Bm9', 'iv9', 'Fs_minor', 'F♯ Minor', [35, 47, 54, 61], 34, 12000),
        ch('E6', 'VII6', 'Fs_minor', 'F♯ Minor', [40, 47, 52, 61], 58, 12000),
        ch('Dadd9', 'VI(add9)', 'Fs_minor', 'F♯ Minor', [38, 50, 57, 64], 62, 12000),
        ch('F♯m(add9)', 'i(add9)', 'Fs_minor', 'F♯ Minor', [42, 49, 54, 56], 30, 12000),
      ],
    }),
  }),

  // =========================================================================
  // 8. STARS OF THE LID — BROKEN HARBORS (NEW! Measured F/Bb/Dm, 19m deep tape drone -> late -16dB bloom)
  // =========================================================================
  makeStudy({
    id: 'study-broken-harbors',
    title: 'Broken Harbors',
    artist: 'Stars of the Lid',
    album: 'The Tired Sounds of Stars of the Lid',
    accent: '#bfa06b',
    summary: 'Vast F / B♭ nocturnal tape-saturated cello, horn & glowing bowed-guitar fog building to a late luminous horizon.',
    howItWorks: 'Measured B♭ / F center across 4 slow ocean tides: deep tape wow/flutter, zero percussion, blooming into warm upper strings & guitar haze.',
    bpm: 42,
    rubato: 0.22,
    params: studyParams({
      droneMix: 0.94, pluckMix: 0.36, subMix: 0.86, airMix: 0.24, attack: 6.8, release: 13.0, brightness: 0.28,
      detune: 15, formant: 0.3, reverbSpace: 'infinite', reverbMix: 0.86, shimmer: 0.26, tapeWow: 0.5, echoMix: 0.34, warmth: 0.74,
      scaleKey: 'Bb_minor', pace: 12.6,
    }),
    sections: buildArcSections({
      introName: '0:00 Harbor Fog',
      buildName: '5:00 Tape Guitar Swells',
      peakName: '14:00 Luminous Horizon',
      outroName: '17:30 Quiet Tide',
      introArr: 'sotl-glacial',
      buildArr: 'hammock-swells',
      peakArr: 'atomos-peak',
      outroArr: 'sotl-glacial',
      introPatch: { droneMix: 0.82, pluckMix: 0.14, subMix: 0.8, brightness: 0.22, formant: 0.24 },
      buildPatch: { droneMix: 0.88, pluckMix: 0.46, subMix: 0.84, brightness: 0.32, formant: 0.36 },
      peakPatch: { droneMix: 0.98, pluckMix: 0.42, subMix: 0.92, brightness: 0.46, formant: 0.58, shimmer: 0.34 },
      outroPatch: { droneMix: 0.72, pluckMix: 0.18, subMix: 0.78, brightness: 0.22, formant: 0.24 },
      chordsA: [
        ch('B♭add9', 'I(add9)', 'Bb_minor', 'B♭ / F', [34, 46, 53, 60], 44, 12600),
        ch('Fm9', 'v9', 'Bb_minor', 'B♭ / F', [41, 48, 56, 63], 36, 12600),
        ch('E♭maj7', 'IVmaj7', 'Bb_minor', 'B♭ / F', [39, 51, 58, 62], 62, 12600),
        ch('Gm7', 'vi7', 'Bb_minor', 'B♭ / F', [43, 50, 58, 62], 48, 12600),
      ],
      chordsB: [
        ch('Fadd9', 'V(add9)', 'Bb_minor', 'B♭ / F', [41, 53, 57, 67], 68, 12600),
        ch('Dm7', 'iii7', 'Bb_minor', 'B♭ / F', [38, 50, 57, 60], 42, 12600),
        ch('E♭add9', 'IV(add9)', 'Bb_minor', 'B♭ / F', [39, 51, 55, 65], 58, 12600),
        ch('B♭5', 'I5', 'Bb_minor', 'B♭ / F', [34, 46, 53, 58], 32, 12600),
      ],
    }),
  }),

  // =========================================================================
  // 9. CLIFF MARTINEZ — DON'T BLOW IT (Measured Am/Em, -34.9dB hushed start -> -9.9dB steelpan + soaring strings!)
  // =========================================================================
  makeStudy({
    id: 'study-dont-blow-it',
    title: "Don't Blow It",
    artist: 'Cliff Martinez',
    album: 'Solaris',
    accent: '#6cc8dc',
    summary: 'Hushed orbital opening building into a crisp, bright Em/Am 3-note steelpan & distorted bell ostinato with soaring strings.',
    howItWorks: 'Follows the full -35dB → -10dB crescendo: minimal steelpan pulse + bass marimba anchor → sharp glockenspiel accents → full high violins.',
    bpm: 108,
    rubato: 0.16,
    params: studyParams({
      droneMix: 0.42, malletMix: 0.96, subMix: 0.44, brightness: 0.58, formant: 0.64,
      reverbSpace: 'hall', reverbMix: 0.46, shimmer: 0.28, tapeWow: 0.12, echoMix: 0.32, warmth: 0.42, scaleKey: 'A_minor', pace: 4.44,
    }),
    sections: buildArcSections({
      introName: '0:00 Quiet Pulse',
      buildName: '0:50 Steelpan & Glock Cell',
      peakName: '1:45 Full String Surge',
      outroName: '3:05 Orbit Drift',
      introArr: 'solaris-dark-pulse',
      buildArr: 'solaris-dont-blow-it',
      peakArr: 'fs-climax',
      outroArr: 'fs-cadence',
      introPatch: { droneMix: 0.24, malletMix: 0.78, subMix: 0.34, reverbMix: 0.44, brightness: 0.46 },
      buildPatch: { droneMix: 0.48, malletMix: 0.96, subMix: 0.48, reverbMix: 0.42, brightness: 0.62 },
      peakPatch: { droneMix: 0.92, malletMix: 0.94, subMix: 0.62, formant: 0.82, reverbMix: 0.54, brightness: 0.68 },
      outroPatch: { droneMix: 0.36, malletMix: 0.82, subMix: 0.32, reverbMix: 0.52, brightness: 0.5 },
      chordsA: [
        ch('Am9', 'i9', 'A_minor', 'A / E Minor', [33, 48, 55, 64], 42, 4440),
        ch('Em7', 'v7', 'A_minor', 'A / E Minor', [40, 52, 59, 64], 54, 4440),
        ch('Cmaj9', 'IIImaj9', 'A_minor', 'A / E Minor', [36, 48, 55, 62], 70, 4440),
        ch('Gadd9', 'VII(add9)', 'A_minor', 'A / E Minor', [43, 55, 59, 69], 76, 4440),
      ],
      chordsB: [
        ch('Fmaj7', 'VImaj7', 'A_minor', 'A / E Minor', [41, 52, 57, 64], 78, 4440),
        ch('Em(add9)', 'v(add9)', 'A_minor', 'A / E Minor', [40, 52, 59, 66], 56, 4440),
        ch('Dm9', 'iv9', 'A_minor', 'A / E Minor', [38, 50, 57, 64], 44, 4440),
        ch('Am(add9)', 'i(add9)', 'A_minor', 'A / E Minor', [33, 45, 52, 59], 40, 4440),
      ],
    }),
  }),

  // =========================================================================
  // 10. CLIFF MARTINEZ — MAYBE YOU'RE MY PUPPET (Measured Em/Bm/D, deep sub + sharp metallic pulse)
  // =========================================================================
  makeStudy({
    id: 'study-everybody-wants',
    title: "Maybe You're My Puppet",
    artist: 'Cliff Martinez',
    album: 'Solaris',
    accent: '#6fa9c4',
    summary: 'Deep shadowy orbital sub-bass & bowed glass evolving into crisp metallic chimes and tense dark strings.',
    howItWorks: 'Measured B/E/D dark center climbing from -20dB quiet drone to -13dB pulsing metallic tension & dark cello/viola.',
    bpm: 84,
    rubato: 0.24,
    params: studyParams({
      droneMix: 0.72, malletMix: 0.72, clarinetMix: 0.14, subMix: 0.9, brightness: 0.36, formant: 0.36,
      reverbSpace: 'infinite', reverbMix: 0.72, shimmer: 0.34, tapeWow: 0.22, echoMix: 0.44, warmth: 0.56, scaleKey: 'A_minor', pace: 6.4,
    }),
    sections: buildArcSections({
      introName: '0:00 Deep Orbit Drone',
      buildName: '0:55 Glass & Bell Pulse',
      peakName: '2:40 Dark String Tension',
      outroName: '3:25 Sub Drift',
      introArr: 'solaris-dark-pulse',
      buildArr: 'fs-glock',
      peakArr: 'solaris-strings-pulse',
      outroArr: 'solaris-dark-pulse',
      introPatch: { droneMix: 0.58, malletMix: 0.54, subMix: 0.88, brightness: 0.28 },
      buildPatch: { droneMix: 0.68, malletMix: 0.82, subMix: 0.88, brightness: 0.46 },
      peakPatch: { droneMix: 0.92, malletMix: 0.84, subMix: 0.94, formant: 0.56, brightness: 0.52 },
      outroPatch: { droneMix: 0.54, malletMix: 0.48, subMix: 0.84, brightness: 0.26 },
      chordsA: [
        ch('Em(add9)', 'v(add9)', 'A_minor', 'E / B Minor', [40, 52, 59, 66], 34, 6400),
        ch('Bm7', 'ii7', 'A_minor', 'E / B Minor', [35, 47, 54, 62], 46, 6400),
        ch('Dadd9', 'IV(add9)', 'A_minor', 'E / B Minor', [38, 50, 57, 64], 58, 6400),
        ch('Fmaj7', 'VImaj7', 'A_minor', 'E / B Minor', [41, 52, 57, 64], 64, 6400),
      ],
      chordsB: [
        ch('Em7', 'v7', 'A_minor', 'E / B Minor', [40, 52, 59, 62], 38, 6400),
        ch('Cmaj7', 'IIImaj7', 'A_minor', 'E / B Minor', [36, 48, 55, 64], 54, 6400),
        ch('B7sus4', 'IIsus4', 'A_minor', 'E / B Minor', [35, 47, 54, 64], 44, 6400),
        ch('Em5', 'v5', 'A_minor', 'E / B Minor', [40, 52, 59, 64], 30, 6400),
      ],
    }),
  }),

  // =========================================================================
  // 11. CLIFF MARTINEZ — DEATH SHALL HAVE NO DOMINION (NEW! Measured Cm/Dm/F, intense soaring strings + metallic burst at 1:05!)
  // =========================================================================
  makeStudy({
    id: 'study-death-dominion',
    title: 'Death Shall Have No Dominion',
    artist: 'Cliff Martinez',
    album: 'Solaris',
    accent: '#73b2cc',
    summary: 'Sweeping, dramatic Solaris string elegy punctuated by stark metallic chimes & soaring high violins.',
    howItWorks: 'Measured C/D/F minor dramatic arc: dark orchestral cello/viola surge → glistening high metallic sparkle at 1:05 → peak violin lament.',
    bpm: 66,
    rubato: 0.34,
    params: studyParams({
      droneMix: 0.94, malletMix: 0.62, subMix: 0.82, brightness: 0.5, formant: 0.62,
      reverbSpace: 'cathedral', reverbMix: 0.72, shimmer: 0.32, tapeWow: 0.18, echoMix: 0.32, warmth: 0.54, scaleKey: 'C_minor', pace: 7.2,
    }),
    sections: buildArcSections({
      introName: '0:00 Dramatic Cello Surge',
      buildName: '0:35 High String Lament',
      peakName: '1:05 Metallic Starlight Peak',
      outroName: '1:50 Quiet Fade',
      introArr: 'solaris-strings-pulse',
      buildArr: 'atomos-peak',
      peakArr: 'fs-climax',
      outroArr: 'solaris-dark-pulse',
      introPatch: { droneMix: 0.88, malletMix: 0.24, subMix: 0.8, formant: 0.44, brightness: 0.42 },
      buildPatch: { droneMix: 0.96, malletMix: 0.48, subMix: 0.84, formant: 0.7, brightness: 0.54 },
      peakPatch: { droneMix: 0.98, malletMix: 0.86, subMix: 0.86, formant: 0.84, brightness: 0.66, shimmer: 0.42 },
      outroPatch: { droneMix: 0.58, malletMix: 0.32, subMix: 0.68, formant: 0.38, brightness: 0.3 },
      chordsA: [
        ch('Cm(add9)', 'i(add9)', 'C_minor', 'C Minor', [36, 48, 55, 62], 44, 7200),
        ch('Fm9', 'iv9', 'C_minor', 'C Minor', [41, 48, 56, 63], 56, 7200),
        ch('Dø7', 'iiø7', 'C_minor', 'C Minor', [38, 48, 56, 62], 48, 7200),
        ch('Gm7', 'v7', 'C_minor', 'C Minor', [43, 50, 58, 62], 66, 7200),
      ],
      chordsB: [
        ch('A♭maj7', 'VImaj7', 'C_minor', 'C Minor', [44, 51, 56, 63], 74, 7200),
        ch('D♭maj7', '♭IImaj7', 'C_minor', 'C Minor', [37, 48, 56, 61], 62, 7200),
        ch('Csus4', 'isus4', 'C_minor', 'C Minor', [36, 48, 53, 60], 50, 7200),
        ch('Cm5', 'i5', 'C_minor', 'C Minor', [36, 48, 55, 60], 34, 7200),
      ],
    }),
  }),

  // =========================================================================
  // 12. CLIFF MARTINEZ — HI ENERGY PROTON ACCELERATOR
  // =========================================================================
  makeStudy({
    id: 'study-proton-accel',
    title: 'Hi Energy Proton Accelerator',
    artist: 'Cliff Martinez',
    album: 'Solaris',
    accent: '#8cd6e6',
    summary: 'Weightless A minor bowed wine-glass, high violin harmonics & radiant air cloud rising from silence (-32dB → -18.8dB).',
    howItWorks: 'Starts as a whisper of bowed glass & high harmonics, swelling into a gleaming celestial violin & vibraphone plateau.',
    bpm: 50,
    rubato: 0.28,
    params: studyParams({
      droneMix: 0.78, malletMix: 0.58, clarinetMix: 0.08, subMix: 0.44, airMix: 0.26, attack: 6.4, release: 11.4,
      brightness: 0.64, detune: 12, formant: 0.82, reverbSpace: 'infinite', reverbMix: 0.86, shimmer: 0.64, tapeWow: 0.22, echoMix: 0.44, warmth: 0.38,
      scaleKey: 'A_minor', pace: 10.6,
    }),
    sections: buildArcSections({
      introName: '0:00 Glass Whisper',
      buildName: '2:40 Bowed Harmonic Swell',
      peakName: '5:25 Celestial Plateau',
      outroName: '9:30 Evaporation',
      introArr: 'solaris-glass-drone',
      buildArr: 'solaris-glass-drone',
      peakArr: 'atomos-peak',
      outroArr: 'solaris-glass-drone',
      introPatch: { droneMix: 0.56, malletMix: 0.48, shimmer: 0.54, brightness: 0.58, formant: 0.76 },
      buildPatch: { droneMix: 0.78, malletMix: 0.6, shimmer: 0.66, brightness: 0.66, formant: 0.84 },
      peakPatch: { droneMix: 0.94, malletMix: 0.68, shimmer: 0.74, brightness: 0.74, formant: 0.92 },
      outroPatch: { droneMix: 0.48, malletMix: 0.42, shimmer: 0.48, brightness: 0.52, formant: 0.72 },
      chordsA: [
        ch('Am(add9)', 'i(add9)', 'A_minor', 'A Minor', [45, 52, 60, 71], 56, 10600),
        ch('Cadd9', 'III(add9)', 'A_minor', 'A Minor', [48, 55, 62, 72], 76, 10600),
        ch('Dm9', 'iv9', 'A_minor', 'A Minor', [38, 50, 57, 69], 48, 10600),
        ch('G6', 'VII6', 'A_minor', 'A Minor', [43, 55, 62, 71], 72, 10600),
      ],
      chordsB: [
        ch('Fmaj7', 'VImaj7', 'A_minor', 'A Minor', [41, 52, 60, 72], 82, 10600),
        ch('Em7', 'v7', 'A_minor', 'A Minor', [40, 52, 59, 71], 62, 10600),
        ch('B♭maj7', '♭IImaj7', 'A_minor', 'A Minor', [46, 53, 62, 69], 66, 10600),
        ch('Am9', 'i9', 'A_minor', 'A Minor', [45, 52, 59, 72], 52, 10600),
      ],
    }),
  }),

  // =========================================================================
  // 13. CLIFF MARTINEZ — WEAR YOUR SEATBELT (NEW! Measured Ab/C#/E, intense -14dB -> -9.4dB propulsion!)
  // =========================================================================
  makeStudy({
    id: 'study-wear-seatbelt',
    title: 'Wear Your Seatbelt',
    artist: 'Cliff Martinez',
    album: 'Solaris',
    accent: '#64bed4',
    summary: 'Driving, propulsive Solaris steelpan, bright distorted bell pulse & soaring high string crescendo (-14dB → -9.4dB).',
    howItWorks: 'Measured C♯m / A♭m intense kinetic arc: fast dry steelpan + saturated metallic accents building into huge climactic string power.',
    bpm: 118,
    rubato: 0.14,
    params: studyParams({
      droneMix: 0.62, malletMix: 0.96, subMix: 0.68, brightness: 0.56, formant: 0.64,
      reverbSpace: 'hall', reverbMix: 0.42, shimmer: 0.24, tapeWow: 0.14, echoMix: 0.28, warmth: 0.5, scaleKey: 'Fs_minor', pace: 4.06,
    }),
    sections: buildArcSections({
      introName: '0:00 Ignition Pulse',
      buildName: '0:45 Distorted Metallic Drive',
      peakName: '1:35 Full Orbital Acceleration',
      outroName: '2:45 Re-Entry Drift',
      introArr: 'solaris-seatbelt',
      buildArr: 'fs-glock',
      peakArr: 'fs-climax',
      outroArr: 'fs-cadence',
      introPatch: { droneMix: 0.34, malletMix: 0.94, subMix: 0.54, reverbMix: 0.34, brightness: 0.52 },
      buildPatch: { droneMix: 0.66, malletMix: 0.98, subMix: 0.72, reverbMix: 0.42, brightness: 0.62 },
      peakPatch: { droneMix: 0.96, malletMix: 0.96, subMix: 0.84, formant: 0.84, reverbMix: 0.5, brightness: 0.7 },
      outroPatch: { droneMix: 0.44, malletMix: 0.78, subMix: 0.48, reverbMix: 0.48, brightness: 0.48 },
      chordsA: [
        ch('C♯m(add9)', 'v(add9)', 'Fs_minor', 'C♯ / F♯ Minor', [37, 49, 56, 63], 48, 4060),
        ch('Aadd9', 'III(add9)', 'Fs_minor', 'C♯ / F♯ Minor', [45, 52, 57, 64], 68, 4060),
        ch('Dmaj7', 'VImaj7', 'Fs_minor', 'C♯ / F♯ Minor', [38, 50, 57, 66], 74, 4060),
        ch('E6', 'VII6', 'Fs_minor', 'C♯ / F♯ Minor', [40, 52, 59, 64], 62, 4060),
      ],
      chordsB: [
        ch('F♯m9', 'i9', 'Fs_minor', 'C♯ / F♯ Minor', [42, 49, 57, 64], 44, 4060),
        ch('Dadd9', 'VI(add9)', 'Fs_minor', 'C♯ / F♯ Minor', [38, 50, 57, 64], 66, 4060),
        ch('C♯sus4', 'vsus4', 'Fs_minor', 'C♯ / F♯ Minor', [37, 49, 54, 61], 54, 4060),
        ch('C♯m7', 'v7', 'Fs_minor', 'C♯ / F♯ Minor', [37, 49, 56, 61], 46, 4060),
      ],
    }),
  }),

  // =========================================================================
  // 14. JOEP BEVING — IMPERMANENCE (4-section dynamic arc: -31dB whispered intro -> -17dB passionate crest!)
  // =========================================================================
  makeStudy({
    id: 'study-impermanence',
    title: 'Impermanence',
    artist: 'Joep Beving',
    album: 'Prehension',
    accent: '#e6d5b8',
    summary: 'Intimate A minor felt upright building from a whispered intro (-31dB) into surging two-hand ripples with human rubato.',
    howItWorks: '4 dynamic chapters matching the whole track: soft solo ripples → warm bass octaves → passionate upper-register singing crest → hushed return.',
    bpm: 90,
    rubato: 0.78,
    params: studyParams({
      droneMix: 0.04, pianoMix: 0.96, subMix: 0.18, airMix: 0.14, attack: 1.2, release: 4.4, brightness: 0.26,
      detune: 5, formant: 0.28, felt: 0.2, hammer: 0.64, foley: 0.74, reverbSpace: 'hall', reverbMix: 0.44,
      shimmer: 0.02, tapeWow: 0.12, echoMix: 0.08, warmth: 0.56, scaleKey: 'A_minor', pace: 4.1,
    }),
    sections: buildArcSections({
      introName: '0:00 Whispered Ripples',
      buildName: '1:10 Deep Bass Entry',
      peakName: '3:15 Passionate Crest',
      outroName: '4:15 Quiet Dissolution',
      introArr: 'beving-ripple',
      buildArr: 'beving-ripple',
      peakArr: 'beving-ripple-crest',
      outroArr: 'goldmund-intimate',
      introPatch: { pianoMix: 0.86, felt: 0.14, brightness: 0.2, reverbMix: 0.38 },
      buildPatch: { pianoMix: 0.96, felt: 0.2, brightness: 0.26, reverbMix: 0.44 },
      peakPatch: { pianoMix: 1.0, felt: 0.32, brightness: 0.36, subMix: 0.28, reverbMix: 0.5 },
      outroPatch: { pianoMix: 0.82, felt: 0.14, brightness: 0.18, subMix: 0.12, reverbMix: 0.42 },
      chordsA: [
        ch('Am(add9)', 'i(add9)', 'A_minor', 'A Minor', [33, 45, 52, 59], 40, 4100),
        ch('Fmaj7', 'VImaj7', 'A_minor', 'A Minor', [41, 48, 52, 57], 62, 4100),
        ch('Cadd9', 'III(add9)', 'A_minor', 'A Minor', [36, 48, 55, 62], 74, 4100),
        ch('G6', 'VII6', 'A_minor', 'A Minor', [43, 50, 55, 59], 66, 4100),
      ],
      chordsB: [
        ch('Dm9', 'iv9', 'A_minor', 'A Minor', [38, 45, 52, 57], 34, 4100),
        ch('Am9', 'i9', 'A_minor', 'A Minor', [33, 45, 52, 60], 44, 4100),
        ch('Fmaj9', 'VImaj9', 'A_minor', 'A Minor', [41, 48, 55, 64], 70, 4100),
        ch('Em7', 'v7', 'A_minor', 'A Minor', [40, 47, 55, 59], 48, 4100),
      ],
    }),
  }),

  // =========================================================================
  // 15. JOEP BEVING — MIDWAYER (Faithful 4-section close-miked felt piano arc — zero drone mud, zero jarring jumps!)
  // =========================================================================
  makeStudy({
    id: 'study-midwayer',
    title: 'Midwayer',
    artist: 'Joep Beving',
    album: 'Solipsism',
    accent: '#e2cfb0',
    summary: 'Intimate D/Am/C felt piano unfolding from wide broken 10ths → singing right-hand melody → hypnotic continuous 16th-note ostinato.',
    howItWorks: 'Pure solo close-miked felt upright piano (zero synth drone) with smooth dynamic growth across 4 connected sections: rising broken arpeggios, lyrical upper melody, rolling 16th-note ostinato, and soft return.',
    bpm: 86,
    rubato: 0.62,
    params: studyParams({
      droneMix: 0.0, pianoMix: 0.96, subMix: 0.0, airMix: 0.1, attack: 1.0, release: 4.8, brightness: 0.3,
      detune: 4, formant: 0.3, felt: 0.24, hammer: 0.56, foley: 0.72, reverbSpace: 'hall', reverbMix: 0.44,
      shimmer: 0.0, tapeWow: 0.1, echoMix: 0.06, warmth: 0.54, scaleKey: 'A_minor', pace: 4.2,
    }),
    sections: [
      {
        name: '0:00 Intimate Arpeggios',
        arrangement: 'midwayer-prelude',
        paramsPatch: { droneMix: 0.0, subMix: 0.0, pianoMix: 0.92, felt: 0.22, brightness: 0.28, reverbSpace: 'hall', reverbMix: 0.44 },
        chords: [
          ch('Dm9', 'iv9', 'A_minor', 'A Minor / C', [38, 45, 53, 60], 46, 4200),
          ch('Am9', 'i9', 'A_minor', 'A Minor / C', [33, 45, 52, 59], 42, 4200),
          ch('Cadd9', 'III(add9)', 'A_minor', 'A Minor / C', [36, 48, 55, 62], 58, 4200),
          ch('Gadd9', 'VII(add9)', 'A_minor', 'A Minor / C', [43, 50, 55, 62], 62, 4200),
        ],
      },
      {
        name: '1:00 Singing Theme',
        arrangement: 'midwayer-melody',
        paramsPatch: { droneMix: 0.0, subMix: 0.0, pianoMix: 0.96, felt: 0.25, brightness: 0.31, reverbSpace: 'hall', reverbMix: 0.45 },
        chords: [
          ch('Dm9', 'iv9', 'A_minor', 'A Minor / C', [38, 45, 53, 60], 54, 4200),
          ch('Am9', 'i9', 'A_minor', 'A Minor / C', [33, 45, 52, 59], 50, 4200),
          ch('Fmaj9', 'VImaj9', 'A_minor', 'A Minor / C', [41, 48, 55, 64], 66, 4200),
          ch('Cadd9', 'III(add9)', 'A_minor', 'A Minor / C', [36, 48, 55, 62], 60, 4200),
        ],
      },
      {
        name: '2:10 Hypnotic Ostinato',
        arrangement: 'midwayer-flow',
        paramsPatch: { droneMix: 0.0, subMix: 0.0, pianoMix: 1.0, felt: 0.3, brightness: 0.35, reverbSpace: 'hall', reverbMix: 0.48 },
        chords: [
          ch('Dm9', 'iv9', 'A_minor', 'A Minor / C', [38, 45, 53, 60], 68, 4200),
          ch('Cadd9', 'III(add9)', 'A_minor', 'A Minor / C', [36, 48, 55, 62], 74, 4200),
          ch('Am9', 'i9', 'A_minor', 'A Minor / C', [33, 45, 52, 59], 70, 4200),
          ch('Fmaj7', 'VImaj7', 'A_minor', 'A Minor / C', [41, 48, 52, 60], 78, 4200),
        ],
      },
      {
        name: '3:30 Quiet Return',
        arrangement: 'midwayer-resolve',
        paramsPatch: { droneMix: 0.0, subMix: 0.0, pianoMix: 0.9, felt: 0.22, brightness: 0.27, reverbSpace: 'hall', reverbMix: 0.44 },
        chords: [
          ch('Dm9', 'iv9', 'A_minor', 'A Minor / C', [38, 45, 53, 60], 48, 4400),
          ch('Am9', 'i9', 'A_minor', 'A Minor / C', [33, 45, 52, 59], 40, 4400),
          ch('Cadd9', 'III(add9)', 'A_minor', 'A Minor / C', [36, 48, 55, 62], 52, 4800),
        ],
      },
    ],
  }),

  // =========================================================================
  // 16. JOEP BEVING — PARIS S'ENFLAMME
  // =========================================================================
  makeStudy({
    id: 'study-paris',
    title: "Paris s'enflamme",
    artist: 'Joep Beving',
    album: 'Henosis',
    accent: '#d8bc9b',
    summary: 'Deep F minor / C minor felt piano waves rising from a hushed -30dB embers intro to a glowing -16dB cathedral crest.',
    howItWorks: 'Starts sparse and hushed, builds into rolling resonant F minor pedal waves backed by subtle low cello/harmonium warmth, then dissolves to silence.',
    bpm: 78,
    rubato: 0.72,
    params: studyParams({
      droneMix: 0.24, pianoMix: 0.94, subMix: 0.44, airMix: 0.16, attack: 2.0, release: 5.8, brightness: 0.26,
      detune: 6, formant: 0.3, felt: 0.2, hammer: 0.62, foley: 0.68, reverbSpace: 'cathedral', reverbMix: 0.56,
      shimmer: 0.06, tapeWow: 0.14, echoMix: 0.14, warmth: 0.6, scaleKey: 'F_minor', pace: 5.2,
    }),
    sections: buildArcSections({
      introName: '0:00 Quiet Embers',
      buildName: '1:55 Rolling Waves',
      peakName: '5:20 Flame Crest',
      outroName: '6:45 Ash & Silence',
      introArr: 'goldmund-intimate',
      buildArr: 'beving-expansive',
      peakArr: 'beving-ripple-crest',
      outroArr: 'goldmund-intimate',
      introPatch: { droneMix: 0.12, pianoMix: 0.86, felt: 0.14, brightness: 0.2, subMix: 0.26 },
      buildPatch: { droneMix: 0.28, pianoMix: 0.96, felt: 0.22, brightness: 0.28, subMix: 0.46 },
      peakPatch: { droneMix: 0.48, pianoMix: 1.0, felt: 0.34, brightness: 0.38, subMix: 0.62, reverbMix: 0.64 },
      outroPatch: { droneMix: 0.14, pianoMix: 0.76, felt: 0.14, brightness: 0.18, subMix: 0.22 },
      chordsA: [
        ch('Fm(add9)', 'i(add9)', 'F_minor', 'F Minor', [41, 48, 56, 60], 36, 5200),
        ch('D♭maj7', 'VImaj7', 'F_minor', 'F Minor', [37, 48, 56, 61], 62, 5200),
        ch('A♭add9', 'III(add9)', 'F_minor', 'F Minor', [44, 51, 58, 63], 74, 5200),
        ch('E♭sus2', 'VIIsus2', 'F_minor', 'F Minor', [39, 46, 53, 58], 56, 5200),
      ],
      chordsB: [
        ch('B♭m9', 'iv9', 'F_minor', 'F Minor', [34, 46, 53, 60], 32, 5200),
        ch('Cm7', 'v7', 'F_minor', 'F Minor', [36, 48, 55, 58], 46, 5200),
        ch('D♭maj9', 'VImaj9', 'F_minor', 'F Minor', [37, 48, 56, 63], 66, 5200),
        ch('C7sus4', 'Vsus4', 'F_minor', 'F Minor', [36, 48, 53, 58], 48, 5200),
      ],
    }),
  }),

  // =========================================================================
  // 17. JOEP BEVING — NOUMENON (G minor harmonium & felt piano pulse!)
  // =========================================================================
  makeStudy({
    id: 'study-noumenon',
    title: 'Noumenon',
    artist: 'Joep Beving',
    album: 'Hermetism',
    accent: '#c2b0d8',
    summary: 'Solemn G minor felt upright woven with breathing reedy harmonium & church organ oomph (-24dB → -14dB).',
    howItWorks: 'Starts with quiet felt upright pulse, blossoms as the reedy G minor bellows harmonium swells underneath, then recedes gently.',
    bpm: 78,
    rubato: 0.62,
    params: studyParams({
      droneMix: 0.6, pianoMix: 0.86, subMix: 0.74, airMix: 0.14, attack: 2.6, release: 6.4, brightness: 0.34,
      detune: 7, formant: 0.34, felt: 0.2, hammer: 0.56, foley: 0.62, reverbSpace: 'hall', reverbMix: 0.54,
      shimmer: 0.08, tapeWow: 0.16, echoMix: 0.12, warmth: 0.66, scaleKey: 'G_aeolian', pace: 5.8,
    }),
    sections: buildArcSections({
      introName: '0:00 Quiet Felt & Pedal',
      buildName: '1:20 Harmonium Bloom',
      peakName: '3:55 Organ & Piano Peak',
      outroName: '4:55 Hushed Aftermath',
      introArr: 'beving-noumenon',
      buildArr: 'beving-noumenon',
      peakArr: 'beving-expansive',
      outroArr: 'goldmund-intimate',
      introPatch: { droneMix: 0.34, subMix: 0.52, pianoMix: 0.86, brightness: 0.24 },
      buildPatch: { droneMix: 0.68, subMix: 0.82, pianoMix: 0.88, brightness: 0.38 },
      peakPatch: { droneMix: 0.84, subMix: 0.94, pianoMix: 0.94, brightness: 0.46 },
      outroPatch: { droneMix: 0.3, subMix: 0.48, pianoMix: 0.78, brightness: 0.22 },
      chordsA: [
        ch('Gm(add9)', 'i(add9)', 'G_aeolian', 'G Minor', [43, 50, 58, 69], 38, 5800),
        ch('E♭maj7', 'VImaj7', 'G_aeolian', 'G Minor', [39, 46, 55, 62], 62, 5800),
        ch('Cm9', 'iv9', 'G_aeolian', 'G Minor', [36, 48, 55, 62], 34, 5800),
        ch('D7sus4', 'Vsus4', 'G_aeolian', 'G Minor', [38, 45, 55, 60], 48, 5800),
      ],
      chordsB: [
        ch('B♭add9', 'III(add9)', 'G_aeolian', 'G Minor', [34, 46, 53, 60], 68, 5800),
        ch('F6', 'VII6', 'G_aeolian', 'G Minor', [41, 48, 53, 57], 56, 5800),
        ch('E♭maj9', 'VImaj9', 'G_aeolian', 'G Minor', [39, 46, 55, 65], 66, 5800),
        ch('Gm7', 'i7', 'G_aeolian', 'G Minor', [43, 50, 58, 62], 36, 5800),
      ],
    }),
  }),

  // =========================================================================
  // 18. JOEP BEVING — DERVISH (NEW! Measured Dm/A/Bb, sparse hypnotic swirling felt piano)
  // =========================================================================
  makeStudy({
    id: 'study-dervish',
    title: 'Dervish',
    artist: 'Joep Beving',
    album: 'Hermetism',
    accent: '#e0c9a3',
    summary: 'Sparse, hypnotic D minor / A Phrygian solo felt piano opening into swirling whirling-dervish arpeggios.',
    howItWorks: 'Starts with quiet solitary modal notes (-31dB), gathers hypnotic circular momentum across 4 evolving piano chapters.',
    bpm: 88,
    rubato: 0.7,
    params: studyParams({
      droneMix: 0.04, pianoMix: 0.96, subMix: 0.16, airMix: 0.14, attack: 1.0, release: 4.8, brightness: 0.28,
      detune: 4, formant: 0.28, felt: 0.22, hammer: 0.6, foley: 0.76, reverbSpace: 'hall', reverbMix: 0.48,
      shimmer: 0.02, tapeWow: 0.1, echoMix: 0.08, warmth: 0.56, scaleKey: 'D_dorian', pace: 4.8,
    }),
    sections: buildArcSections({
      introName: '0:00 Solitary Modal Call',
      buildName: '2:10 Circular Pulse',
      peakName: '4:20 Swirling Dervish',
      outroName: '7:40 Stillness',
      introArr: 'goldmund-intimate',
      buildArr: 'beving-dervish',
      peakArr: 'beving-ripple-crest',
      outroArr: 'goldmund-intimate',
      introPatch: { pianoMix: 0.86, felt: 0.16, brightness: 0.22 },
      buildPatch: { pianoMix: 0.96, felt: 0.24, brightness: 0.3 },
      peakPatch: { pianoMix: 1.0, felt: 0.34, brightness: 0.38, reverbMix: 0.52 },
      outroPatch: { pianoMix: 0.8, felt: 0.14, brightness: 0.2 },
      chordsA: [
        ch('Dm(add9)', 'i(add9)', 'D_dorian', 'D Minor / A', [38, 45, 52, 57], 38, 4800),
        ch('B♭maj7', 'VImaj7', 'D_dorian', 'D Minor / A', [34, 46, 53, 62], 60, 4800),
        ch('Am7', 'v7', 'D_dorian', 'D Minor / A', [33, 45, 52, 58], 46, 4800),
        ch('Gm9', 'iv9', 'D_dorian', 'D Minor / A', [43, 50, 58, 65], 42, 4800),
      ],
      chordsB: [
        ch('Asus4', 'Vsus4', 'D_dorian', 'D Minor / A', [33, 45, 52, 62], 54, 4800),
        ch('B♭add9', 'VI(add9)', 'D_dorian', 'D Minor / A', [34, 46, 57, 60], 66, 4800),
        ch('Cadd9', 'VII(add9)', 'D_dorian', 'D Minor / A', [36, 48, 55, 62], 70, 4800),
        ch('Dm9', 'i9', 'D_dorian', 'D Minor / A', [38, 45, 52, 60], 36, 4800),
      ],
    }),
  }),

  // =========================================================================
  // 19. JOEP BEVING — FOR STEVEN (NEW! Measured Cm/Gm/D, rich warm intimate upright -19dB -> -14dB)
  // =========================================================================
  makeStudy({
    id: 'study-for-steven',
    title: 'For Steven',
    artist: 'Joep Beving',
    album: 'Hermetism',
    accent: '#dec59e',
    summary: 'Deeply tender C minor / G minor ballad-style felt piano with warm rubato chords and singing upper melody.',
    howItWorks: 'Measured C/G/D/Eb center: open left-hand fifths supporting an intimate, heartfelt rubato melody cresting warmly mid-track.',
    bpm: 72,
    rubato: 0.8,
    params: studyParams({
      droneMix: 0.06, pianoMix: 0.96, subMix: 0.22, airMix: 0.14, attack: 1.0, release: 4.8, brightness: 0.26,
      detune: 5, formant: 0.28, felt: 0.2, hammer: 0.6, foley: 0.78, reverbSpace: 'room', reverbMix: 0.42,
      shimmer: 0.0, tapeWow: 0.12, echoMix: 0.06, warmth: 0.6, scaleKey: 'C_minor', pace: 5.6,
    }),
    sections: buildArcSections({
      introName: '0:00 Tender Theme',
      buildName: '1:10 Warm Development',
      peakName: '3:20 Heartfelt Peak',
      outroName: '4:10 Gentle Farewell',
      introArr: 'goldmund-intimate',
      buildArr: 'beving-ostinato',
      peakArr: 'beving-expansive',
      outroArr: 'goldmund-intimate',
      introPatch: { pianoMix: 0.9, felt: 0.18, brightness: 0.22 },
      buildPatch: { pianoMix: 0.96, felt: 0.24, brightness: 0.28 },
      peakPatch: { pianoMix: 1.0, felt: 0.32, brightness: 0.36, reverbMix: 0.48 },
      outroPatch: { pianoMix: 0.82, felt: 0.14, brightness: 0.2 },
      chordsA: [
        ch('Cm(add9)', 'i(add9)', 'C_minor', 'C Minor', [36, 48, 55, 62], 40, 5600),
        ch('E♭maj7', 'IIImaj7', 'C_minor', 'C Minor', [39, 51, 58, 62], 64, 5600),
        ch('Gm7', 'v7', 'C_minor', 'C Minor', [43, 50, 58, 62], 54, 5600),
        ch('A♭maj7', 'VImaj7', 'C_minor', 'C Minor', [44, 51, 56, 63], 68, 5600),
      ],
      chordsB: [
        ch('Fm9', 'iv9', 'C_minor', 'C Minor', [41, 48, 56, 63], 38, 5600),
        ch('Cm9', 'i9', 'C_minor', 'C Minor', [36, 48, 55, 62], 44, 5600),
        ch('Dø7', 'iiø7', 'C_minor', 'C Minor', [38, 48, 56, 62], 42, 5600),
        ch('Gsus4', 'Vsus4', 'C_minor', 'C Minor', [43, 50, 55, 60], 50, 5600),
      ],
    }),
  }),

  // =========================================================================
  // 20. ROBYN MILLER — CATHERINE'S THEME (Gm, massive 85% sub cavern!)
  // =========================================================================
  makeStudy({
    id: 'study-catherine',
    title: "Catherine's Theme",
    artist: 'Robyn Miller',
    album: 'Riven Soundtrack',
    accent: '#8c9fc4',
    summary: 'Cavernous G minor subterranean organ/harmonium drone, dark vocal choir, echoing hand chimes & solo clarinet lament.',
    howItWorks: 'Exact measured G minor center (85% sub!): deep pedal organ + parallel vowel choir + haunting woodwind sighs fading into silence.',
    bpm: 52,
    rubato: 0.45,
    params: studyParams({
      droneMix: 0.72, malletMix: 0.46, clarinetMix: 0.56, subMix: 0.96, airMix: 0.22, attack: 5.0, release: 10.2,
      brightness: 0.22, detune: 14, formant: 0.2, reverbSpace: 'cathedral', reverbMix: 0.82, shimmer: 0.28, tapeWow: 0.34, echoMix: 0.44, warmth: 0.72,
      scaleKey: 'G_aeolian', pace: 9.2,
    }),
    sections: buildArcSections({
      introName: '0:00 Cavern Pedal & Choir',
      buildName: '0:18 Clarinet Lament',
      peakName: '0:34 Chime & Organ Resonance',
      outroName: '0:50 Dissolve',
      introArr: 'riven-cavern',
      buildArr: 'riven-cavern',
      peakArr: 'riven-atrus',
      outroArr: 'riven-cavern',
      introPatch: { droneMix: 0.68, subMix: 0.96, clarinetMix: 0.44, brightness: 0.18 },
      buildPatch: { droneMix: 0.76, subMix: 0.96, clarinetMix: 0.64, brightness: 0.24 },
      peakPatch: { droneMix: 0.84, subMix: 0.98, clarinetMix: 0.6, malletMix: 0.56, brightness: 0.28 },
      outroPatch: { droneMix: 0.54, subMix: 0.86, clarinetMix: 0.36, brightness: 0.16 },
      chordsA: [
        ch('Gm', 'i', 'G_aeolian', 'G Minor', [31, 43, 50, 58], 26, 9200),
        ch('E♭maj7', 'VImaj7', 'G_aeolian', 'G Minor', [39, 46, 51, 58], 52, 9200),
        ch('Dsus4', 'Vsus4', 'G_aeolian', 'G Minor', [38, 45, 50, 55], 44, 9200),
        ch('Cm9', 'iv9', 'G_aeolian', 'G Minor', [36, 48, 55, 62], 36, 9200),
      ],
      chordsB: [
        ch('F6', 'VII6', 'G_aeolian', 'G Minor', [41, 48, 53, 57], 58, 9200),
        ch('E♭maj7', 'VImaj7', 'G_aeolian', 'G Minor', [39, 46, 51, 58], 48, 9200),
        ch('Gm(add9)', 'i(add9)', 'G_aeolian', 'G Minor', [31, 43, 50, 57], 28, 9200),
      ],
    }),
  }),

  // =========================================================================
  // 21. ROBYN MILLER — ATRUS' THEME (NEW! Measured D/G/F#/Bb, deep mythic synth-choir & muted tribal pulse!)
  // =========================================================================
  makeStudy({
    id: 'study-atrus-theme',
    title: "Atrus' Theme",
    artist: 'Robyn Miller',
    album: 'Riven Soundtrack',
    accent: '#7a94bd',
    summary: 'Mythic G minor / D harmonic-minor synth-choir, deep organ pedal & slow echoing cavern percussion.',
    howItWorks: 'Measured D/G/F♯/B♭ mysterious harmonic-minor palette with velvety vowel choir, French horn, and deep muffled drum heartbeat.',
    bpm: 58,
    rubato: 0.36,
    params: studyParams({
      droneMix: 0.84, malletMix: 0.42, clarinetMix: 0.62, subMix: 0.92, airMix: 0.22, attack: 4.4, release: 9.4,
      brightness: 0.28, detune: 13, formant: 0.28, reverbSpace: 'cathedral', reverbMix: 0.8, shimmer: 0.3, tapeWow: 0.26, echoMix: 0.44, warmth: 0.66,
      scaleKey: 'G_aeolian', pace: 8.6,
    }),
    sections: buildArcSections({
      introName: '0:00 Ancient Vault Choir',
      buildName: '1:00 Horn & Clarinet Theme',
      peakName: '2:45 Mythic Pulse & Chimes',
      outroName: '3:35 Quiet Mist',
      introArr: 'riven-cavern',
      buildArr: 'riven-atrus',
      peakArr: 'riven-ritual',
      outroArr: 'riven-cavern',
      introPatch: { droneMix: 0.76, subMix: 0.9, clarinetMix: 0.54, brightness: 0.24 },
      buildPatch: { droneMix: 0.88, subMix: 0.94, clarinetMix: 0.68, brightness: 0.32 },
      peakPatch: { droneMix: 0.94, subMix: 0.96, malletMix: 0.58, clarinetMix: 0.62, brightness: 0.38 },
      outroPatch: { droneMix: 0.64, subMix: 0.84, clarinetMix: 0.42, brightness: 0.2 },
      chordsA: [
        ch('Gm', 'i', 'G_aeolian', 'G / D Minor', [31, 43, 50, 58], 30, 8600),
        ch('D(add9)', 'V(add9)', 'G_aeolian', 'G / D Minor', [38, 50, 54, 62], 54, 8600),
        ch('E♭maj7', 'VImaj7', 'G_aeolian', 'G / D Minor', [39, 46, 55, 62], 62, 8600),
        ch('Cm9', 'iv9', 'G_aeolian', 'G / D Minor', [36, 48, 55, 62], 38, 8600),
      ],
      chordsB: [
        ch('Dsus4', 'Vsus4', 'G_aeolian', 'G / D Minor', [38, 45, 50, 55], 46, 8600),
        ch('Gm(add9)', 'i(add9)', 'G_aeolian', 'G / D Minor', [31, 43, 50, 57], 34, 8600),
        ch('Cm7', 'iv7', 'G_aeolian', 'G / D Minor', [36, 48, 55, 58], 42, 8600),
        ch('D5', 'V5', 'G_aeolian', 'G / D Minor', [38, 45, 50, 57], 36, 8600),
      ],
    }),
  }),

  // =========================================================================
  // 22. ROBYN MILLER — GATEROOM (NEW! Measured Gm/Eb/F#, -13.4dB dense mysterious stone-chamber tension!)
  // =========================================================================
  makeStudy({
    id: 'study-gateroom',
    title: 'Gateroom',
    artist: 'Robyn Miller',
    album: 'Riven Soundtrack',
    accent: '#7189b5',
    summary: 'Enigmatic G minor rotating stone-chamber drone, shadowed reed choir & distant metallic mechanism chimes.',
    howItWorks: 'Measured G/B♭/E♭/F♯ haunting tension with steady subterranean pedal, muted chime ticks, and brooding horn swells.',
    bpm: 64,
    rubato: 0.3,
    params: studyParams({
      droneMix: 0.82, malletMix: 0.56, clarinetMix: 0.52, subMix: 0.94, airMix: 0.24, attack: 4.2, release: 9.2,
      brightness: 0.26, detune: 14, formant: 0.26, reverbSpace: 'cathedral', reverbMix: 0.82, shimmer: 0.32, tapeWow: 0.28, echoMix: 0.48, warmth: 0.66,
      scaleKey: 'G_aeolian', pace: 7.8,
    }),
    sections: buildArcSections({
      introName: '0:00 Stone Dome Entry',
      buildName: '0:55 Mechanism Chimes',
      peakName: '1:55 Shadow Choir Swell',
      outroName: '3:15 Deep Echo',
      introArr: 'riven-cavern',
      buildArr: 'riven-ritual',
      peakArr: 'riven-atrus',
      outroArr: 'riven-cavern',
      introPatch: { droneMix: 0.76, malletMix: 0.48, subMix: 0.92, brightness: 0.24 },
      buildPatch: { droneMix: 0.84, malletMix: 0.66, subMix: 0.94, brightness: 0.3 },
      peakPatch: { droneMix: 0.92, malletMix: 0.62, clarinetMix: 0.66, subMix: 0.96, brightness: 0.34 },
      outroPatch: { droneMix: 0.72, malletMix: 0.44, subMix: 0.9, brightness: 0.22 },
      chordsA: [
        ch('Gm', 'i', 'G_aeolian', 'G Minor', [31, 43, 50, 58], 30, 7800),
        ch('E♭maj7', 'VImaj7', 'G_aeolian', 'G Minor', [39, 46, 51, 58], 52, 7800),
        ch('D7sus4', 'Vsus4', 'G_aeolian', 'G Minor', [38, 45, 55, 60], 44, 7800),
        ch('Aø7', 'iiø7', 'G_aeolian', 'G Minor', [33, 45, 51, 55], 36, 7800),
      ],
      chordsB: [
        ch('Cm9', 'iv9', 'G_aeolian', 'G Minor', [36, 48, 55, 62], 40, 7800),
        ch('E♭maj9', 'VImaj9', 'G_aeolian', 'G Minor', [39, 46, 55, 65], 58, 7800),
        ch('Dsus2', 'Vsus2', 'G_aeolian', 'G Minor', [38, 45, 52, 57], 46, 7800),
        ch('Gm5', 'i5', 'G_aeolian', 'G Minor', [31, 43, 50, 55], 26, 7800),
      ],
    }),
  }),

  // =========================================================================
  // 23. ROBYN MILLER — MOIETY CAVES (Hollow glassy breath-synth pad + dry Rosewood Xylophone + cavern drums!)
  // =========================================================================
  makeStudy({
    id: 'study-moiety-caves',
    title: 'Moiety Caves',
    artist: 'Robyn Miller',
    album: 'Riven Soundtrack',
    accent: '#6c92a8',
    summary: 'Eerie hollow breath-synth cavern pad with dry ping-pong Rosewood Xylophone bursts and subterranean stone drums.',
    howItWorks: 'Uses our dedicated hollow glassy breath-synth pad (zero buzzing organ) layered with dry VCSL Rosewood Xylophone staccato bursts echoing through cavernous stereo delay and deep ritual tom thuds.',
    bpm: 72,
    rubato: 0.24,
    params: studyParams({
      droneMix: 0.72, malletMix: 0.84, clarinetMix: 0.14, subMix: 0.74, airMix: 0.26, attack: 3.8, release: 8.6,
      brightness: 0.36, detune: 12, formant: 0.26, reverbSpace: 'infinite', reverbMix: 0.78, shimmer: 0.22, tapeWow: 0.18, echoMix: 0.56, warmth: 0.52,
      scaleKey: 'D_dorian', pace: 7.4,
    }),
    sections: [
      {
        name: '0:00 Hollow Cavern Breath',
        arrangement: 'riven-moiety-intro',
        paramsPatch: { droneMix: 0.64, malletMix: 0.78, subMix: 0.68, reverbSpace: 'infinite', reverbMix: 0.76, echoMix: 0.54 },
        chords: [
          ch('Dm5', 'i5', 'D_dorian', 'D Cavern', [38, 50, 57, 62], 32, 7400),
          ch('Dm(add9)', 'i(add9)', 'D_dorian', 'D Cavern', [38, 50, 57, 64], 38, 7400),
          ch('Csus2', 'VIIsus2', 'D_dorian', 'D Cavern', [36, 48, 55, 62], 46, 7400),
          ch('Dm5', 'i5', 'D_dorian', 'D Cavern', [38, 50, 57, 62], 34, 7400),
        ],
      },
      {
        name: '0:45 Echoing Wood Xylophone',
        arrangement: 'riven-moiety-xylo',
        paramsPatch: { droneMix: 0.72, malletMix: 0.88, subMix: 0.74, reverbSpace: 'infinite', reverbMix: 0.78, echoMix: 0.6 },
        chords: [
          ch('Dm9', 'i9', 'D_dorian', 'D Cavern', [38, 50, 57, 64], 44, 7200),
          ch('Gm7', 'iv7', 'D_dorian', 'D Cavern', [31, 46, 53, 62], 52, 7200),
          ch('Am7', 'v7', 'D_dorian', 'D Cavern', [33, 48, 55, 64], 56, 7200),
          ch('Dm5', 'i5', 'D_dorian', 'D Cavern', [38, 50, 57, 62], 38, 7200),
        ],
      },
      {
        name: '1:40 Cavern Drums & Wood',
        arrangement: 'riven-moiety-ritual',
        paramsPatch: { droneMix: 0.82, malletMix: 0.9, subMix: 0.82, reverbSpace: 'infinite', reverbMix: 0.82, echoMix: 0.62, brightness: 0.42 },
        chords: [
          ch('Dm9', 'i9', 'D_dorian', 'D Cavern', [38, 50, 57, 65], 58, 7000),
          ch('B♭maj7', 'VImaj7', 'D_dorian', 'D Cavern', [34, 46, 53, 62], 66, 7000),
          ch('Am9', 'v9', 'D_dorian', 'D Cavern', [33, 48, 55, 64], 62, 7000),
          ch('Dm5', 'i5', 'D_dorian', 'D Cavern', [38, 50, 57, 62], 46, 7000),
        ],
      },
      {
        name: '2:30 Stone Silence',
        arrangement: 'riven-moiety-intro',
        paramsPatch: { droneMix: 0.56, malletMix: 0.72, subMix: 0.64, reverbSpace: 'infinite', reverbMix: 0.78, echoMix: 0.54 },
        chords: [
          ch('Dm5', 'i5', 'D_dorian', 'D Cavern', [38, 50, 57, 62], 32, 7800),
          ch('Csus2', 'VIIsus2', 'D_dorian', 'D Cavern', [36, 48, 55, 62], 36, 7800),
          ch('Dm5', 'i5', 'D_dorian', 'D Cavern', [38, 50, 57, 62], 26, 8200),
        ],
      },
    ],
  }),

  // =========================================================================
  // 24. ROBYN MILLER — GEHN SPEAKS (NEW! Measured Gm/D/F#/Ab, ominous Phrygian/harmonic-minor dark brass & choir!)
  // =========================================================================
  makeStudy({
    id: 'study-gehn-speaks',
    title: 'Gehn Speaks',
    artist: 'Robyn Miller',
    album: 'Riven Soundtrack',
    accent: '#8d85a8',
    summary: 'Ominous, regal G minor / A♭ dark pipe organ, brooding French horn & shadowy metallic chimes.',
    howItWorks: 'Measured G/D/B♭/F♯/A♭ brooding theme: heavy bellows organ pedal & dark brass building toward stark metallic punctuation at 2:10.',
    bpm: 54,
    rubato: 0.34,
    params: studyParams({
      droneMix: 0.88, malletMix: 0.36, clarinetMix: 0.44, subMix: 0.96, airMix: 0.22, attack: 4.8, release: 10.0,
      brightness: 0.24, detune: 14, formant: 0.22, reverbSpace: 'cathedral', reverbMix: 0.82, shimmer: 0.22, tapeWow: 0.28, echoMix: 0.42, warmth: 0.72,
      scaleKey: 'G_aeolian', pace: 9.2,
    }),
    sections: buildArcSections({
      introName: '0:00 Ominous Pedal',
      buildName: '1:05 Brooding Brass',
      peakName: '2:10 Regal Shadow Peak',
      outroName: '3:50 Cold Silence',
      introArr: 'riven-cavern',
      buildArr: 'riven-atrus',
      peakArr: 'riven-ritual',
      outroArr: 'riven-cavern',
      introPatch: { droneMix: 0.82, subMix: 0.94, brightness: 0.2, formant: 0.2 },
      buildPatch: { droneMix: 0.9, subMix: 0.96, brightness: 0.28, formant: 0.28 },
      peakPatch: { droneMix: 0.96, malletMix: 0.56, subMix: 0.98, brightness: 0.36, formant: 0.36 },
      outroPatch: { droneMix: 0.66, subMix: 0.86, brightness: 0.18, formant: 0.18 },
      chordsA: [
        ch('Gm', 'i', 'G_aeolian', 'G Minor', [31, 43, 50, 58], 26, 9200),
        ch('A♭maj7', '♭IImaj7', 'G_aeolian', 'G Minor', [32, 44, 51, 55], 42, 9200),
        ch('D7sus4', 'Vsus4', 'G_aeolian', 'G Minor', [38, 45, 55, 60], 48, 9200),
        ch('Gm5', 'i5', 'G_aeolian', 'G Minor', [31, 43, 50, 55], 24, 9200),
      ],
      chordsB: [
        ch('E♭maj7', 'VImaj7', 'G_aeolian', 'G Minor', [39, 46, 51, 58], 54, 9200),
        ch('Cm9', 'iv9', 'G_aeolian', 'G Minor', [36, 48, 55, 62], 36, 9200),
        ch('Aø7', 'iiø7', 'G_aeolian', 'G Minor', [33, 45, 51, 55], 32, 9200),
        ch('D5', 'V5', 'G_aeolian', 'G Minor', [38, 45, 50, 57], 38, 9200),
      ],
    }),
  }),

  // =========================================================================
  // 25. THE DEAD TEXAN — TACO DE MACQUE
  // =========================================================================
  makeStudy({
    id: 'study-taco-de-macque',
    title: 'Taco DE Macque',
    artist: 'The Dead Texan',
    album: 'The Dead Texan',
    accent: '#c99b7a',
    summary: 'Warm dusty vintage Bm/D salon piano with open fifths, deeply human rubato melody & hazy cello swell.',
    howItWorks: 'Starts as intimate solo tape piano (-25dB), brings in warm varispeed cello haze mid-track (-16.6dB), and fades softly.',
    bpm: 64,
    rubato: 0.82,
    params: studyParams({
      droneMix: 0.44, pianoMix: 0.9, clarinetMix: 0.08, subMix: 0.44, airMix: 0.24, attack: 3.4, release: 7.4,
      brightness: 0.26, detune: 12, formant: 0.32, felt: 0.2, hammer: 0.46, foley: 0.56, reverbSpace: 'hall', reverbMix: 0.58,
      shimmer: 0.12, tapeWow: 0.48, echoMix: 0.24, warmth: 0.7, scaleKey: 'D_dorian', pace: 7.4,
    }),
    sections: buildArcSections({
      introName: '0:00 Dusty Salon Piano',
      buildName: '0:40 Tape Cello Haze',
      peakName: '1:18 Warm Melodic Crest',
      outroName: '2:15 Vinyl Fade',
      introArr: 'dead-texan-salon',
      buildArr: 'dead-texan-salon',
      peakArr: 'awvfts-chamber',
      outroArr: 'goldmund-intimate',
      introPatch: { droneMix: 0.22, pianoMix: 0.9, subMix: 0.28, brightness: 0.22 },
      buildPatch: { droneMix: 0.52, pianoMix: 0.92, subMix: 0.5, brightness: 0.28 },
      peakPatch: { droneMix: 0.66, pianoMix: 0.94, subMix: 0.56, brightness: 0.34, formant: 0.44 },
      outroPatch: { droneMix: 0.26, pianoMix: 0.8, subMix: 0.28, brightness: 0.2 },
      chordsA: [
        ch('Bm(add9)', 'vi(add9)', 'D_dorian', 'B Minor / D', [35, 47, 54, 61], 38, 7400),
        ch('Dmaj7', 'Imaj7', 'D_dorian', 'B Minor / D', [38, 50, 57, 61], 66, 7400),
        ch('Gadd9', 'IV(add9)', 'D_dorian', 'B Minor / D', [43, 50, 59, 66], 72, 7400),
        ch('Asus2', 'Vsus2', 'D_dorian', 'B Minor / D', [45, 52, 57, 59], 54, 7400),
      ],
      chordsB: [
        ch('Em9', 'ii9', 'D_dorian', 'B Minor / D', [40, 52, 59, 66], 36, 7400),
        ch('F♯m7', 'iii7', 'D_dorian', 'B Minor / D', [42, 49, 54, 61], 44, 7400),
        ch('Gmaj7', 'IVmaj7', 'D_dorian', 'B Minor / D', [43, 50, 55, 66], 62, 7400),
        ch('Dadd9', 'I(add9)', 'D_dorian', 'B Minor / D', [38, 50, 57, 64], 56, 7400),
      ],
    }),
  }),

  // =========================================================================
  // 26. THE DEAD TEXAN — AEGINA AIRLINES (NEW! Measured F#m/A/C#, warm soaring tape strings + shimmering guitar!)
  // =========================================================================
  makeStudy({
    id: 'study-aegina-airlines',
    title: 'Aegina Airlines',
    artist: 'The Dead Texan',
    album: 'The Dead Texan',
    accent: '#d49d7d',
    summary: 'Sun-faded F♯m / A major analog-tape strings, warm chorused guitar swells & nostalgic piano droplets.',
    howItWorks: 'Measured C♯/A/F♯/E nostalgic aerial arc: warm tape-warped strings + volume-swelled guitar floating effortlessly into silence.',
    bpm: 66,
    rubato: 0.56,
    params: studyParams({
      droneMix: 0.84, pianoMix: 0.36, pluckMix: 0.72, subMix: 0.68, airMix: 0.22, attack: 3.8, release: 8.6,
      brightness: 0.38, detune: 13, formant: 0.48, felt: 0.26, foley: 0.2, reverbSpace: 'cathedral', reverbMix: 0.76,
      shimmer: 0.3, tapeWow: 0.48, echoMix: 0.38, warmth: 0.68, scaleKey: 'Fs_minor', pace: 7.8,
    }),
    sections: buildArcSections({
      introName: '0:00 Warm Tape Takeoff',
      buildName: '0:42 Guitar & String Clouds',
      peakName: '1:25 Sunlit Horizon',
      outroName: '2:25 Long Descent',
      introArr: 'hammock-swells',
      buildArr: 'hammock-swells',
      peakArr: 'atomos-peak',
      outroArr: 'awvfts-elegy',
      introPatch: { droneMix: 0.78, pluckMix: 0.68, subMix: 0.64, brightness: 0.34 },
      buildPatch: { droneMix: 0.86, pluckMix: 0.78, subMix: 0.72, brightness: 0.42 },
      peakPatch: { droneMix: 0.94, pluckMix: 0.7, subMix: 0.76, formant: 0.66, brightness: 0.48, shimmer: 0.36 },
      outroPatch: { droneMix: 0.56, pluckMix: 0.44, subMix: 0.48, brightness: 0.26 },
      chordsA: [
        ch('Aadd9', 'III(add9)', 'Fs_minor', 'A / F♯ Minor', [45, 52, 57, 64], 66, 7800),
        ch('F♯m9', 'i9', 'Fs_minor', 'A / F♯ Minor', [42, 49, 57, 64], 42, 7800),
        ch('Dmaj7', 'VImaj7', 'Fs_minor', 'A / F♯ Minor', [38, 50, 57, 61], 72, 7800),
        ch('E6', 'VII6', 'Fs_minor', 'A / F♯ Minor', [40, 52, 59, 64], 58, 7800),
      ],
      chordsB: [
        ch('C♯m7', 'v7', 'Fs_minor', 'A / F♯ Minor', [37, 49, 56, 61], 46, 7800),
        ch('Bm9', 'iv9', 'Fs_minor', 'A / F♯ Minor', [35, 47, 54, 61], 38, 7800),
        ch('Dadd9', 'VI(add9)', 'Fs_minor', 'A / F♯ Minor', [38, 50, 57, 64], 68, 7800),
        ch('Aadd9', 'III(add9)', 'Fs_minor', 'A / F♯ Minor', [45, 52, 57, 64], 60, 7800),
      ],
    }),
  }),

  // =========================================================================
  // 27. THE DEAD TEXAN — LA BALLADE D'ALAIN GEORGES (NEW! Measured F#/B/Ebm, vintage tape ballad + weeping strings!)
  // =========================================================================
  makeStudy({
    id: 'study-ballade-alain',
    title: "La Ballade D'alain Georges",
    artist: 'The Dead Texan',
    album: 'The Dead Texan',
    accent: '#c48d7a',
    summary: 'Nostalgic F♯ / B / E♭m tape-warped salon piano & weeping strings rising from quiet memory to warm swell.',
    howItWorks: 'Measured F♯/B/E♭/C♯ nostalgic progression: dusty felt piano ballad joined by sweeping low strings and breathy clarinet.',
    bpm: 62,
    rubato: 0.74,
    params: studyParams({
      droneMix: 0.74, pianoMix: 0.76, clarinetMix: 0.24, subMix: 0.64, airMix: 0.24, attack: 3.4, release: 8.2,
      brightness: 0.3, detune: 13, formant: 0.38, felt: 0.22, foley: 0.46, reverbSpace: 'cathedral', reverbMix: 0.68,
      shimmer: 0.16, tapeWow: 0.5, echoMix: 0.3, warmth: 0.72, scaleKey: 'Fs_minor', pace: 7.8,
    }),
    sections: buildArcSections({
      introName: '0:00 Vintage Tape Intro',
      buildName: '1:35 Ballad & Clarinet',
      peakName: '3:15 Weeping String Swell',
      outroName: '5:35 Fading Memory',
      introArr: 'dead-texan-salon',
      buildArr: 'awvfts-chamber',
      peakArr: 'atomos-peak',
      outroArr: 'dead-texan-salon',
      introPatch: { droneMix: 0.44, pianoMix: 0.84, clarinetMix: 0.12, brightness: 0.24 },
      buildPatch: { droneMix: 0.74, pianoMix: 0.76, clarinetMix: 0.34, brightness: 0.32 },
      peakPatch: { droneMix: 0.92, pianoMix: 0.62, clarinetMix: 0.28, formant: 0.58, brightness: 0.42 },
      outroPatch: { droneMix: 0.42, pianoMix: 0.72, clarinetMix: 0.16, brightness: 0.22 },
      chordsA: [
        ch('F♯m(add9)', 'i(add9)', 'Fs_minor', 'F♯ / B Minor', [42, 49, 54, 56], 40, 7800),
        ch('Bm9', 'iv9', 'Fs_minor', 'F♯ / B Minor', [35, 47, 54, 61], 54, 7800),
        ch('Dmaj7', 'VImaj7', 'Fs_minor', 'F♯ / B Minor', [38, 50, 57, 61], 68, 7800),
        ch('C♯m7', 'v7', 'Fs_minor', 'F♯ / B Minor', [37, 49, 56, 61], 46, 7800),
      ],
      chordsB: [
        ch('E6', 'VII6', 'Fs_minor', 'F♯ / B Minor', [40, 47, 52, 61], 62, 7800),
        ch('Aadd9', 'III(add9)', 'Fs_minor', 'F♯ / B Minor', [45, 52, 57, 64], 72, 7800),
        ch('Bm7', 'iv7', 'Fs_minor', 'F♯ / B Minor', [35, 47, 54, 57], 44, 7800),
        ch('F♯m7', 'i7', 'Fs_minor', 'F♯ / B Minor', [42, 49, 54, 57], 36, 7800),
      ],
    }),
  }),

  // =========================================================================
  // 28. GOLDMUND — SOMETIMES
  // =========================================================================
  makeStudy({
    id: 'study-sometimes',
    title: 'Sometimes',
    artist: 'Goldmund',
    album: 'Sometimes',
    accent: '#e2cba5',
    summary: 'Ultra-intimate, wool-muffled solo felt upright (83% warm low-mid) rising tenderly mid-piece (-26dB → -17dB).',
    howItWorks: 'Pure close-miked Knight upright with audible wood & damper breath, blossoming gently in the middle bridge before returning to hush.',
    bpm: 64,
    rubato: 0.85,
    params: studyParams({
      droneMix: 0.02, pianoMix: 0.98, subMix: 0.12, airMix: 0.16, attack: 0.9, release: 4.2, brightness: 0.22,
      detune: 4, formant: 0.28, felt: 0.14, hammer: 0.64, foley: 0.82, reverbSpace: 'room', reverbMix: 0.34,
      shimmer: 0.0, tapeWow: 0.14, echoMix: 0.05, warmth: 0.62, scaleKey: 'D_dorian', pace: 7.0,
    }),
    sections: buildArcSections({
      introName: '0:00 Quiet Room Intro',
      buildName: '0:42 Warm Lyricism',
      peakName: '1:24 Middle Bloom',
      outroName: '2:25 Whispered Close',
      introArr: 'goldmund-intimate',
      buildArr: 'dead-texan-salon',
      peakArr: 'beving-ostinato',
      outroArr: 'goldmund-intimate',
      introPatch: { pianoMix: 0.9, felt: 0.12, brightness: 0.18 },
      buildPatch: { pianoMix: 0.96, felt: 0.18, brightness: 0.24 },
      peakPatch: { pianoMix: 1.0, felt: 0.26, brightness: 0.3, reverbMix: 0.4 },
      outroPatch: { pianoMix: 0.84, felt: 0.12, brightness: 0.16 },
      chordsA: [
        ch('Bm7', 'vi7', 'D_dorian', 'B Minor / D', [35, 47, 54, 59], 36, 7000),
        ch('Gmaj7', 'IVmaj7', 'D_dorian', 'B Minor / D', [43, 50, 55, 62], 62, 7000),
        ch('Dadd9', 'I(add9)', 'D_dorian', 'B Minor / D', [38, 50, 57, 64], 72, 7000),
        ch('A6', 'V6', 'D_dorian', 'B Minor / D', [45, 52, 57, 61], 58, 7000),
      ],
      chordsB: [
        ch('Em9', 'ii9', 'D_dorian', 'B Minor / D', [40, 52, 59, 64], 42, 7000),
        ch('F♯m7', 'iii7', 'D_dorian', 'B Minor / D', [42, 49, 54, 61], 48, 7000),
        ch('Gadd9', 'IV(add9)', 'D_dorian', 'B Minor / D', [43, 50, 59, 66], 66, 7000),
        ch('Bm(add9)', 'vi(add9)', 'D_dorian', 'B Minor / D', [35, 47, 54, 61], 38, 7000),
      ],
    }),
  }),

  // =========================================================================
  // 29. GREG HAINES — CADEN COTARD
  // =========================================================================
  makeStudy({
    id: 'study-caden-cotard',
    title: 'Caden Cotard',
    artist: 'Greg Haines',
    album: 'Where We Were',
    accent: '#b6a3d1',
    summary: 'Deep D minor church harmonium & pipe organ pedals crowned by weeping cello, violin & fragile piano drops.',
    howItWorks: 'Follows the 13-minute church-organ arc (-19dB → -15dB peak → -25dB fade) with authentic reedy bellows whine and cello.',
    bpm: 60,
    rubato: 0.45,
    params: studyParams({
      droneMix: 0.88, pianoMix: 0.34, clarinetMix: 0.14, subMix: 0.94, airMix: 0.16, attack: 4.4, release: 9.4,
      brightness: 0.42, detune: 11, formant: 0.38, felt: 0.24, foley: 0.22, reverbSpace: 'cathedral', reverbMix: 0.78,
      shimmer: 0.18, tapeWow: 0.24, echoMix: 0.2, warmth: 0.68, scaleKey: 'D_dorian', pace: 8.6,
    }),
    sections: buildArcSections({
      introName: '0:00 Church Pedal Intro',
      buildName: '3:15 Cello & Piano Drops',
      peakName: '6:30 Full Organ & Strings',
      outroName: '11:20 Nave Decay',
      introArr: 'haines-organ',
      buildArr: 'atomos-harmonium-whine',
      peakArr: 'atomos-peak',
      outroArr: 'haines-organ',
      introPatch: { droneMix: 0.72, subMix: 0.88, pianoMix: 0.36, brightness: 0.34 },
      buildPatch: { droneMix: 0.88, subMix: 0.94, pianoMix: 0.3, brightness: 0.46 },
      peakPatch: { droneMix: 0.98, subMix: 0.98, pianoMix: 0.22, formant: 0.66, brightness: 0.58 },
      outroPatch: { droneMix: 0.6, subMix: 0.8, pianoMix: 0.28, brightness: 0.28 },
      chordsA: [
        ch('Dm', 'i', 'D_dorian', 'D Minor', [38, 50, 57, 62], 32, 8600),
        ch('Cadd9', 'VII(add9)', 'D_dorian', 'D Minor', [36, 48, 55, 62], 54, 8600),
        ch('Fmaj7', 'IIImaj7', 'D_dorian', 'D Minor', [41, 53, 57, 64], 68, 8600),
        ch('Am7', 'v7', 'D_dorian', 'D Minor', [33, 48, 55, 60], 44, 8600),
      ],
      chordsB: [
        ch('Gm9', 'iv9', 'D_dorian', 'D Minor', [43, 50, 58, 65], 38, 8600),
        ch('B♭maj7', 'VImaj7', 'D_dorian', 'D Minor', [34, 50, 57, 65], 62, 8600),
        ch('Asus4', 'Vsus4', 'D_dorian', 'D Minor', [33, 45, 52, 62], 48, 8600),
        ch('Dm(add9)', 'i(add9)', 'D_dorian', 'D Minor', [38, 50, 57, 64], 34, 8600),
      ],
    }),
  }),

  // =========================================================================
  // 30. ADAM WILTZIE — BRIDGET'S THEME
  // =========================================================================
  makeStudy({
    id: 'study-bridgets-theme',
    title: "Bridget's Theme",
    artist: 'Adam Wiltzie',
    album: 'Salero / Travels in Constants',
    accent: '#c9a68a',
    summary: 'Warm, aching E♭ / A♭ / Cm cello-viola tape haze rising from -29dB whisper to -17.5dB emotional peak.',
    howItWorks: 'Low-mid-rich bowed strings & subtle harmonium drenched in warm analog tape sag with tender delayed piano.',
    bpm: 58,
    rubato: 0.62,
    params: studyParams({
      droneMix: 0.86, pianoMix: 0.44, clarinetMix: 0.16, subMix: 0.68, airMix: 0.22, attack: 4.2, release: 9.0,
      brightness: 0.3, detune: 13, formant: 0.34, felt: 0.22, foley: 0.24, reverbSpace: 'cathedral', reverbMix: 0.76,
      shimmer: 0.2, tapeWow: 0.44, echoMix: 0.28, warmth: 0.68, scaleKey: 'C_minor', pace: 8.6,
    }),
    sections: buildArcSections({
      introName: '0:00 Tape Whisper',
      buildName: '0:33 Aching Cello Swell',
      peakName: '1:07 Emotional Crest',
      outroName: '1:55 Soft Dissolve',
      introArr: 'wiltzie-ache',
      buildArr: 'wiltzie-ache',
      peakArr: 'atomos-peak',
      outroArr: 'wiltzie-ache',
      introPatch: { droneMix: 0.66, pianoMix: 0.48, subMix: 0.54, brightness: 0.24 },
      buildPatch: { droneMix: 0.86, pianoMix: 0.44, subMix: 0.7, brightness: 0.32 },
      peakPatch: { droneMix: 0.96, pianoMix: 0.36, subMix: 0.8, formant: 0.58, brightness: 0.44 },
      outroPatch: { droneMix: 0.52, pianoMix: 0.4, subMix: 0.46, brightness: 0.22 },
      chordsA: [
        ch('Cm(add9)', 'i(add9)', 'C_minor', 'C / A♭', [36, 48, 55, 62], 36, 8600),
        ch('A♭maj7', 'VImaj7', 'C_minor', 'C / A♭', [44, 51, 56, 63], 62, 8600),
        ch('E♭add9', 'III(add9)', 'C_minor', 'C / A♭', [39, 51, 58, 65], 72, 8600),
        ch('Fm9', 'iv9', 'C_minor', 'C / A♭', [41, 48, 56, 63], 44, 8600),
      ],
      chordsB: [
        ch('Gm7', 'v7', 'C_minor', 'C / A♭', [43, 50, 58, 62], 50, 8600),
        ch('A♭maj9', 'VImaj9', 'C_minor', 'C / A♭', [44, 51, 58, 63], 64, 8600),
        ch('E♭maj7', 'IIImaj7', 'C_minor', 'C / A♭', [39, 51, 58, 62], 58, 8600),
        ch('Cm7', 'i7', 'C_minor', 'C / A♭', [36, 48, 55, 58], 34, 8600),
      ],
    }),
  }),

  // =========================================================================
  // 31. MAX RICHTER — THEY WILL SHADE US WITH THEIR WINGS
  // =========================================================================
  makeStudy({
    id: 'study-shade-wings',
    title: 'They Will Shade Us With Their Wings',
    artist: 'Max Richter',
    album: 'Songs from Before',
    accent: '#a9b6cf',
    summary: 'Solemn C minor concert-hall string quintet & pipe organ rising through dignified harmonic arches.',
    howItWorks: 'Focused cello/viola/violin chorale with steady low piano downbeats, swelling to full soaring violins at mid-piece.',
    bpm: 62,
    rubato: 0.38,
    params: studyParams({
      droneMix: 0.92, pianoMix: 0.34, clarinetMix: 0.12, subMix: 0.74, airMix: 0.14, attack: 2.8, release: 6.4,
      brightness: 0.44, detune: 8, formant: 0.58, felt: 0.32, foley: 0.16, reverbSpace: 'hall', reverbMix: 0.6,
      shimmer: 0.1, tapeWow: 0.16, echoMix: 0.12, warmth: 0.52, scaleKey: 'C_minor', pace: 7.6,
    }),
    sections: buildArcSections({
      introName: '0:00 Hall Chorale',
      buildName: '2:05 String Quintet',
      peakName: '4:15 Soaring Violin Arch',
      outroName: '7:30 Quiet Benediction',
      introArr: 'richter-chorale',
      buildArr: 'richter-chorale',
      peakArr: 'atomos-peak',
      outroArr: 'richter-chorale',
      introPatch: { droneMix: 0.84, subMix: 0.68, formant: 0.46, brightness: 0.38 },
      buildPatch: { droneMix: 0.92, subMix: 0.76, formant: 0.6, brightness: 0.46 },
      peakPatch: { droneMix: 1.0, subMix: 0.84, formant: 0.78, brightness: 0.56 },
      outroPatch: { droneMix: 0.68, subMix: 0.6, formant: 0.4, brightness: 0.32 },
      chordsA: [
        ch('Cm', 'i', 'C_minor', 'C Minor', [36, 48, 55, 63], 36, 7600),
        ch('A♭maj7', 'VImaj7', 'C_minor', 'C Minor', [44, 51, 56, 63], 62, 7600),
        ch('Fm9', 'iv9', 'C_minor', 'C Minor', [41, 48, 56, 63], 44, 7600),
        ch('Gsus4', 'Vsus4', 'C_minor', 'C Minor', [43, 50, 55, 60], 52, 7600),
      ],
      chordsB: [
        ch('E♭maj7', 'IIImaj7', 'C_minor', 'C Minor', [39, 51, 58, 62], 70, 7600),
        ch('Dø7', 'iiø7', 'C_minor', 'C Minor', [38, 48, 56, 62], 40, 7600),
        ch('Gm7', 'v7', 'C_minor', 'C Minor', [43, 50, 58, 62], 54, 7600),
        ch('Cm9', 'i9', 'C_minor', 'C Minor', [36, 48, 55, 62], 38, 7600),
      ],
    }),
  }),

  // =========================================================================
  // 32. HAMMOCK — PEI (Columbus OST: G/Em guitar volume swells building -25.6dB -> -13.6dB!)
  // =========================================================================
  makeStudy({
    id: 'study-pei',
    title: 'Pei',
    artist: 'Hammock',
    album: 'Columbus',
    accent: '#9dbbd4',
    summary: 'Zero-attack chorused G/Em ambient electric guitar volume swells building from hush (-26dB) into a vast glowing peak (-13.6dB).',
    howItWorks: 'Volume-pedal guitar clouds & deep sub organ blooming steadily across 4 chapters into high violin & octave shimmer euphoria.',
    bpm: 58,
    rubato: 0.42,
    params: studyParams({
      droneMix: 0.62, pluckMix: 0.9, clarinetMix: 0.1, subMix: 0.78, airMix: 0.14, attack: 4.8, release: 10.4,
      brightness: 0.42, detune: 12, formant: 0.52, reverbSpace: 'infinite', reverbMix: 0.84, shimmer: 0.48, tapeWow: 0.26, echoMix: 0.46, warmth: 0.56,
      scaleKey: 'G_aeolian', pace: 8.6,
    }),
    sections: buildArcSections({
      introName: '0:00 Quiet Guitar Fog',
      buildName: '1:00 Chorused Swells',
      peakName: '2:50 Shimmer Cathedral Peak',
      outroName: '3:30 Weightless Cloud',
      introArr: 'hammock-swells',
      buildArr: 'hammock-swells',
      peakArr: 'hammock-swells',
      outroArr: 'hammock-swells',
      introPatch: { droneMix: 0.44, pluckMix: 0.78, subMix: 0.62, shimmer: 0.34, brightness: 0.34 },
      buildPatch: { droneMix: 0.64, pluckMix: 0.92, subMix: 0.78, shimmer: 0.48, brightness: 0.44 },
      peakPatch: { droneMix: 0.88, pluckMix: 0.96, subMix: 0.88, formant: 0.74, shimmer: 0.62, brightness: 0.54 },
      outroPatch: { droneMix: 0.52, pluckMix: 0.82, subMix: 0.66, shimmer: 0.44, brightness: 0.38 },
      chordsA: [
        ch('Gadd9', 'I(add9)', 'G_aeolian', 'G / E Minor', [43, 50, 59, 66], 62, 8600),
        ch('Em9', 'vi9', 'G_aeolian', 'G / E Minor', [40, 52, 59, 66], 40, 8600),
        ch('Cmaj7', 'IVmaj7', 'G_aeolian', 'G / E Minor', [36, 48, 55, 64], 72, 8600),
        ch('Dsus2', 'Vsus2', 'G_aeolian', 'G / E Minor', [38, 50, 57, 64], 56, 8600),
      ],
      chordsB: [
        ch('Am9', 'ii9', 'G_aeolian', 'G / E Minor', [33, 48, 55, 64], 46, 8600),
        ch('Gmaj7', 'Imaj7', 'G_aeolian', 'G / E Minor', [43, 50, 55, 66], 66, 8600),
        ch('Cmaj9', 'IVmaj9', 'G_aeolian', 'G / E Minor', [36, 48, 55, 62], 76, 8600),
        ch('Em7', 'vi7', 'G_aeolian', 'G / E Minor', [40, 52, 59, 62], 44, 8600),
      ],
    }),
  }),
];

export function getSongStudyById(id: string): SongStudyDef | null {
  return SONG_STUDIES.find((s) => s.id === id) ?? null;
}

/**
 * Groove-accurate, multi-section note arrangement for any bar of any Song Study.
 * Supports dry 124 BPM Solaris steelpan, bright distorted metallic Glockenspiel (`glock`),
 * soaring high Chamber Violins (`violin`), and expressive human rubato piano phrasing.
 */
export function arrangeStudyBar(
  study: SongStudyDef,
  barIndex: number,
  chord: StudyChordStep,
  overrideArrangement?: StudyArrangementStyle
): ScheduledNoteEvent[] {
  const ev: ScheduledNoteEvent[] = [];
  const dur = chord.durationMs;
  const m = chord.midi;
  const at = (i: number) => m[i % m.length];

  const flat = flattenStudyBars(study);
  const barInfo = flat[barIndex % flat.length];
  const arrangement = overrideArrangement ?? barInfo?.arrangement ?? 'sotl-glacial';

  // Helper for First Sleep's exact tight 124 BPM dry steelpan ostinato
  const pushFirstSleepSteelpan = (velScale = 1.0) => {
    const sixteenth = (60 / study.bpm / 4) * 1000; // ~121ms at 124 BPM!
    const clampPan = (p: number) => (p > 74 ? p - 12 : p < 60 ? p + 12 : p);
    const p1 = clampPan(at(1) + 12); // E4 / C4
    const p2 = clampPan(at(2) + 12); // B4 / G4
    const p3 = clampPan(at(3));      // F#4 / E4 — keep inside resonant steelpan tenor range!
    const pLow = clampPan(at(0) + 24);

    // Syncopated 16th-note dry hypnotic steelpan cell (pure resonant steelpan character!)
    const hits: Array<[number, number, number]> = [
      [0, p2, 0.62],
      [2, p1, 0.52],
      [3, p3, 0.48],
      [6, p2, 0.56],
      [8, p1, 0.56],
      [10, p3, 0.5],
      [12, p2, 0.56],
      [14, pLow, 0.46],
      [16, p2, 0.6],
      [18, p1, 0.5],
      [19, p3, 0.48],
      [22, p2, 0.54],
      [24, p1, 0.54],
      [26, p3, 0.48],
      [28, p2, 0.52],
      [30, p1, 0.44],
    ];
    for (const [slot, midi, vel] of hits) {
      const t = Math.round(slot * sixteenth + 30);
      if (t < dur - 120) {
        ev.push({ timeMs: t, voice: 'mallet', midi, velocity: vel * velScale });
      }
    }
  };

  // Helper for First Sleep's 0:30 warm-distorted midrange metallic Vibraphone bar (MIDI 64..76, NEVER piercing C6-G6!)
  const pushFirstSleepGlock = (drive = 0.58, velScale = 1.0) => {
    const clampMid = (m: number) => {
      let x = m;
      while (x > 76) x -= 12;
      while (x < 64) x += 12;
      return x;
    };
    const m1 = clampMid(at(3) + 12); // ~E5 / D5 / B4 warm metallic midrange
    const m2 = clampMid(at(2) + 12);
    const m3 = clampMid(at(1) + 12);
    if (barIndex % 2 === 0) {
      ev.push({ timeMs: 140, voice: 'glock', midi: m1, velocity: 0.62 * velScale, drive });
      ev.push({ timeMs: Math.round(dur * 0.46), voice: 'glock', midi: m2, velocity: 0.56 * velScale, drive });
    } else {
      ev.push({ timeMs: 280, voice: 'glock', midi: m2, velocity: 0.6 * velScale, drive });
      ev.push({ timeMs: Math.round(dur * 0.38), voice: 'glock', midi: m1, velocity: 0.54 * velScale, drive });
      ev.push({ timeMs: Math.round(dur * 0.72), voice: 'glock', midi: m3, velocity: 0.48 * velScale, drive });
    }
  };

  switch (arrangement) {
    case 'fs-intro': {
      // 0:00 delicate clean opening crystal ping on bar 0 + tight dry 124 BPM steelpan ostinato
      if (barIndex === 0) {
        ev.push({ timeMs: 40, voice: 'glock', midi: 78, velocity: 0.44, drive: 0.0 });
        ev.push({ timeMs: 920, voice: 'glock', midi: 83, velocity: 0.38, drive: 0.0 });
      }
      pushFirstSleepSteelpan(1.0);
      break;
    }

    case 'fs-glock': {
      // 0:30: Dry 124 BPM steelpan + warm-distorted midrange metallic Vibraphone bar counter-melody!
      pushFirstSleepSteelpan(0.96);
      pushFirstSleepGlock(0.6, 0.96);
      break;
    }

    case 'fs-strings': {
      // 1:30: Clear mid-register strings bloom + steelpan + warm metallic bar
      pushFirstSleepSteelpan(0.92);
      pushFirstSleepGlock(0.56, 0.84);
      ev.push({ timeMs: 80, voice: 'violin', midi: Math.min(79, at(3) + 12), velocity: 0.58, durSec: dur / 1000 });
      break;
    }

    case 'fs-climax': {
      // 2:02: High soaring Chamber Violins climbing into the upper register + warm metallic bar + steelpan!
      pushFirstSleepSteelpan(0.88);
      pushFirstSleepGlock(0.62, 0.88);
      const vHi = at(3) < 72 ? at(3) + 12 : at(3);
      ev.push({ timeMs: 60, voice: 'violin', midi: Math.min(86, vHi), velocity: 0.82, durSec: (dur / 1000) * 1.05 });
      ev.push({ timeMs: Math.round(dur * 0.48), voice: 'violin', midi: Math.min(86, vHi + 2), velocity: 0.78, durSec: (dur / 1000) * 0.65 });
      break;
    }

    case 'fs-cadence': {
      // 2:10: Echoing warm metallic bar cadence + sparse dry steelpan
      pushFirstSleepGlock(0.54, 0.82);
      const eighth = (60 / study.bpm / 2) * 1000;
      const p1 = at(2) + 12 > 76 ? at(2) : at(2) + 12;
      const p2 = at(3) + 12 > 76 ? at(3) : at(3) + 12;
      ev.push({ timeMs: 60, voice: 'mallet', midi: p1, velocity: 0.52 });
      ev.push({ timeMs: Math.round(eighth * 3), voice: 'mallet', midi: p2, velocity: 0.46 });
      ev.push({ timeMs: Math.round(eighth * 6), voice: 'mallet', midi: p1, velocity: 0.4 });
      break;
    }

    case 'solaris-dont-blow-it':
    case 'solaris-seatbelt': {
      const eighth = (60 / study.bpm / 2) * 1000;
      const bass = at(0) < 48 ? at(0) + 12 : at(0);
      const cell = [at(2) + 12, at(3) + 12, at(1) + 12].map((p) => (p > 76 ? p - 12 : p < 60 ? p + 12 : p));
      for (let slot = 0; slot < 16; slot++) {
        const t = Math.round(slot * eighth + 35);
        if (t >= dur - 160) break;
        if (slot % 4 === 0) ev.push({ timeMs: t, voice: 'mallet', midi: bass, velocity: 0.48 });
        if (slot % 2 === 0 || slot % 8 === 3) {
          ev.push({ timeMs: t, voice: 'mallet', midi: cell[(slot + barIndex) % cell.length], velocity: slot % 4 === 0 ? 0.64 : 0.48 });
        }
      }
      if (arrangement === 'solaris-seatbelt' || barIndex % 2 === 1) {
        const midBar = at(3) + 12 > 76 ? at(3) : at(3) + 12;
        ev.push({ timeMs: Math.round(dur * 0.25), voice: 'glock', midi: Math.max(64, midBar), velocity: 0.52, drive: 0.58 });
      }
      break;
    }

    case 'solaris-strings-pulse': {
      // Dramatic Solaris strings (Death Shall Have No Dominion / Puppet) + calibrated warm metallic bar accents
      const vNote = at(3) < 68 ? at(3) + 12 : at(3);
      ev.push({ timeMs: 80, voice: 'violin', midi: Math.min(84, vNote), velocity: 0.74, durSec: dur / 1000 });
      ev.push({ timeMs: Math.round(dur * 0.32), voice: 'glock', midi: Math.max(64, Math.min(76, at(3) + 12)), velocity: 0.5, drive: 0.52 });
      ev.push({ timeMs: Math.round(dur * 0.72), voice: 'mallet', midi: Math.min(76, at(2) + 12), velocity: 0.46 });
      break;
    }

    case 'solaris-dark-pulse': {
      const hi1 = at(3) + 12 > 79 ? at(3) : at(3) + 12;
      const hi2 = at(2) + 12 > 79 ? at(2) : at(2) + 12;
      ev.push({ timeMs: 650, voice: 'mallet', midi: hi1, velocity: 0.48 });
      ev.push({ timeMs: Math.round(dur * 0.44), voice: 'chime', midi: hi2, velocity: 0.36 });
      break;
    }

    case 'solaris-glass-drone': {
      if (barIndex % 2 === 0) ev.push({ timeMs: 1800, voice: 'chime', midi: at(3), velocity: 0.34 });
      else ev.push({ timeMs: 4200, voice: 'glock', midi: Math.min(91, at(3) + 12), velocity: 0.3, drive: 0.2 });
      break;
    }

    case 'atomos-quiet': {
      if (barIndex % 2 === 1) ev.push({ timeMs: Math.round(dur * 0.48), voice: 'piano', midi: at(3) + 12, velocity: 0.26 });
      break;
    }

    case 'atomos-harmonium-whine': {
      // Re-amped harmonium surge + subtle soaring high violin harmonic overtone
      ev.push({ timeMs: 450, voice: 'violin', midi: Math.min(81, at(3) + 12), velocity: 0.48, durSec: (dur / 1000) * 0.92 });
      break;
    }

    case 'atomos-peak': {
      // Full cathedral climax: soaring high Chamber Violins singing clearly above the harmonium/brass wall!
      const vHi = at(3) < 70 ? at(3) + 12 : at(3);
      ev.push({ timeMs: 200, voice: 'violin', midi: Math.min(85, vHi), velocity: 0.78, durSec: (dur / 1000) * 1.05 });
      if (barIndex % 2 === 0) {
        ev.push({ timeMs: Math.round(dur * 0.52), voice: 'violin', midi: Math.min(86, vHi + 2), velocity: 0.7, durSec: (dur / 1000) * 0.58 });
      }
      break;
    }

    case 'hammock-swells': {
      const swellNotes = [at(1) + 12, at(2) + 12, at(3) + 12].map((p) => (p > 72 ? p - 12 : p < 48 ? p + 12 : p));
      ev.push({ timeMs: 140, voice: 'pluck', midi: swellNotes[0], velocity: 0.62, swelled: true });
      ev.push({ timeMs: Math.round(dur * 0.26), voice: 'pluck', midi: swellNotes[1], velocity: 0.56, swelled: true });
      ev.push({ timeMs: Math.round(dur * 0.56), voice: 'pluck', midi: swellNotes[2], velocity: 0.52, swelled: true });
      if (barIndex % 2 === 1) ev.push({ timeMs: Math.round(dur * 0.78), voice: 'pluck', midi: swellNotes[0], velocity: 0.44, swelled: true });
      break;
    }

    case 'beving-ripple':
    case 'beving-ripple-crest': {
      const isCrest = arrangement === 'beving-ripple-crest';
      const stepMs = (60 / study.bpm / 4) * 1000;
      const bass = at(0) < 36 ? at(0) + 12 : at(0);
      ev.push({ timeMs: 25, voice: 'piano', midi: bass, velocity: isCrest ? 0.68 : 0.56 });
      ev.push({ timeMs: 62, voice: 'piano', midi: bass + 12, velocity: isCrest ? 0.52 : 0.42 });

      const ripple = [at(1) + 12, at(2) + 12, at(3) + 12, at(2) + 12, at(3) + 12, at(1) + 12].map((p) =>
        p > 74 ? p - 12 : p < 50 ? p + 12 : p
      );
      let t = 90;
      let i = 0;
      while (t < dur - 140) {
        const wave = 0.7 + 0.3 * Math.sin((i / 6) * Math.PI);
        const accent = i % 6 === 0 ? 1.15 : i % 6 === 2 ? 1.04 : 0.84;
        const octaveLift = isCrest && i % 6 === 2 ? 12 : 0;
        const note = Math.min(82, ripple[i % ripple.length] + octaveLift);
        ev.push({ timeMs: Math.round(t), voice: 'piano', midi: note, velocity: Math.min(0.76, (isCrest ? 0.44 : 0.35) * wave * accent) });
        t += stepMs;
        i++;
      }
      break;
    }

    case 'beving-dervish': {
      // Swirling hypnotic 3-against-4 circular modal arpeggio (Dervish)
      const eighth = (60 / study.bpm / 2) * 1000;
      const cycle = [at(0) + 12, at(2), at(3), at(2) + 12, at(1) + 12, at(3)].map((p) => (p > 76 ? p - 12 : p < 46 ? p + 12 : p));
      let t = 50;
      let step = 0;
      while (t < dur - 180) {
        ev.push({ timeMs: Math.round(t), voice: 'piano', midi: cycle[(step + barIndex) % cycle.length], velocity: step % 3 === 0 ? 0.56 : 0.38 });
        step++;
        t += eighth * 0.88;
      }
      break;
    }

    case 'beving-ostinato': {
      const eighth = (60 / study.bpm / 2) * 1000;
      const lh = [at(0) < 36 ? at(0) + 12 : at(0), at(1), at(2), at(1)];
      let t = 40;
      let step = 0;
      while (t < dur - 180) {
        ev.push({ timeMs: Math.round(t), voice: 'piano', midi: lh[step % lh.length], velocity: step % 4 === 0 ? 0.52 : 0.34 });
        step++;
        t += eighth;
      }
      const melHi = at(3) + 12 > 76 ? at(3) : at(3) + 12;
      ev.push({ timeMs: Math.round(eighth * 2.1), voice: 'piano', midi: melHi, velocity: 0.54 });
      ev.push({ timeMs: Math.round(eighth * 6.2), voice: 'piano', midi: melHi - (barIndex % 2 === 0 ? 2 : 0), velocity: 0.48 });
      break;
    }

    case 'beving-expansive': {
      const eighth = (60 / study.bpm / 2) * 1000;
      ev.push({ timeMs: 30, voice: 'piano', midi: at(0), velocity: 0.62 });
      const waveNotes = [at(1), at(2), at(3), at(2) + 12, at(3), at(2)].map((p) => (p > 74 ? p - 12 : p));
      let t = 180;
      let idx = 0;
      while (t < dur - 220) {
        ev.push({ timeMs: Math.round(t), voice: 'piano', midi: waveNotes[idx % waveNotes.length], velocity: idx === 3 ? 0.54 : 0.38 });
        idx++;
        t += eighth * 0.92;
      }
      break;
    }

    case 'beving-noumenon': {
      const quarter = (60 / study.bpm) * 1000;
      const hi = at(3) > 74 ? at(3) - 12 : at(3);
      ev.push({ timeMs: 40, voice: 'piano', midi: at(0), velocity: 0.56 });
      ev.push({ timeMs: 110, voice: 'piano', midi: at(2), velocity: 0.44 });
      for (let b = 1; b < 7; b++) {
        const t = Math.round(b * quarter);
        if (t >= dur - 220) break;
        ev.push({ timeMs: t, voice: 'piano', midi: b % 2 === 1 ? hi : at(2), velocity: b % 2 === 1 ? 0.44 : 0.34 });
      }
      break;
    }

    case 'goldmund-intimate': {
      const lh = at(0) < 40 ? at(0) + 12 : at(0);
      const hi = at(3) + 12 > 75 ? at(3) : at(3) + 12;
      ev.push({ timeMs: 50, voice: 'piano', midi: lh, velocity: 0.5 });
      ev.push({ timeMs: 240, voice: 'piano', midi: at(2), velocity: 0.38 });
      ev.push({ timeMs: Math.round(dur * 0.28), voice: 'piano', midi: hi, velocity: 0.46 });
      ev.push({ timeMs: Math.round(dur * 0.56), voice: 'piano', midi: hi - 2, velocity: 0.38 });
      if (barIndex % 2 === 0) ev.push({ timeMs: Math.round(dur * 0.78), voice: 'piano', midi: at(2), velocity: 0.3 });
      break;
    }

    case 'dead-texan-salon': {
      const lhRoot = at(0) < 40 ? at(0) + 12 : at(0);
      ev.push({ timeMs: 40, voice: 'piano', midi: lhRoot, velocity: 0.56 });
      ev.push({ timeMs: 200, voice: 'piano', midi: at(1), velocity: 0.42 });
      const melHi = at(3) + 12 > 76 ? at(3) : at(3) + 12;
      const melMid = at(2) + 12 > 76 ? at(2) : at(2) + 12;
      if (barIndex % 2 === 0) {
        ev.push({ timeMs: 1550, voice: 'piano', midi: melHi, velocity: 0.48 });
        ev.push({ timeMs: 3250, voice: 'piano', midi: melMid, velocity: 0.42 });
        ev.push({ timeMs: 5150, voice: 'piano', midi: melHi - 2, velocity: 0.36 });
      } else {
        ev.push({ timeMs: 2100, voice: 'piano', midi: melMid, velocity: 0.45 });
        ev.push({ timeMs: 4650, voice: 'piano', midi: melHi, velocity: 0.38 });
      }
      break;
    }

    case 'sotl-glacial': {
      break;
    }

    case 'awvfts-chamber': {
      const hi = at(3) + 12 > 77 ? at(3) : at(3) + 12;
      const mid = at(2) + 12 > 76 ? at(2) : at(2) + 12;
      ev.push({ timeMs: 420, voice: 'piano', midi: at(1), velocity: 0.44 });
      ev.push({ timeMs: 1850, voice: 'piano', midi: hi, velocity: 0.48 });
      ev.push({ timeMs: 3650, voice: 'piano', midi: mid, velocity: 0.4 });
      if (barIndex % 2 === 0) ev.push({ timeMs: 5600, voice: 'piano', midi: hi - 2, velocity: 0.34 });
      break;
    }

    case 'awvfts-elegy': {
      if (barIndex % 2 === 0) ev.push({ timeMs: 2200, voice: 'piano', midi: at(3) + 12, velocity: 0.38 });
      else ev.push({ timeMs: 4400, voice: 'piano', midi: at(2) + 12, velocity: 0.34 });
      break;
    }

    case 'haines-organ': {
      ev.push({ timeMs: 900, voice: 'piano', midi: at(2) + 12, velocity: 0.38 });
      if (barIndex % 2 === 0) ev.push({ timeMs: 4600, voice: 'piano', midi: at(3) + 12, velocity: 0.32 });
      break;
    }

    case 'wiltzie-ache': {
      ev.push({ timeMs: 1100, voice: 'piano', midi: at(2), velocity: 0.4 });
      ev.push({ timeMs: 4200, voice: 'piano', midi: at(3), velocity: 0.34 });
      break;
    }

    case 'richter-chorale': {
      ev.push({ timeMs: 50, voice: 'piano', midi: at(0) < 36 ? at(0) + 12 : at(0), velocity: 0.46 });
      ev.push({ timeMs: Math.round(dur * 0.5), voice: 'piano', midi: at(2), velocity: 0.34 });
      break;
    }

    case 'midwayer-prelude':
    case 'midwayer-resolve': {
      // 0:00 Midwayer: warm wide-open rising broken 10th arpeggios (D2 -> A2 -> F3 -> C4) + singing upper echo (8-10 notes/bar!)
      const eighth = (60 / study.bpm / 2) * 1000;
      const root = at(0) < 36 ? at(0) + 12 : at(0);
      const fifth = at(1);
      const tenth = at(2);
      const top = at(3);
      const highMel = top + 12 > 76 ? top : top + 12;
      const arp = [root, fifth, tenth, top, tenth, fifth, top, tenth];
      let t = 35;
      let step = 0;
      while (t < dur - 140) {
        const isDownbeat = step % 4 === 0;
        ev.push({
          timeMs: Math.round(t),
          voice: 'piano',
          midi: arp[step % arp.length],
          velocity: isDownbeat ? 0.54 : step % 4 === 3 ? 0.44 : 0.34,
        });
        step++;
        t += eighth * 1.08;
      }
      // Gentle lyrical upper-hand answering notes
      ev.push({ timeMs: Math.round(dur * 0.42), voice: 'piano', midi: highMel, velocity: 0.46 });
      if (arrangement === 'midwayer-prelude') {
        ev.push({ timeMs: Math.round(dur * 0.72), voice: 'piano', midi: highMel - 2, velocity: 0.38 });
      }
      break;
    }

    case 'midwayer-melody': {
      // 1:00 Midwayer: continuous rolling 8th-note left hand + singing right-hand melody with grace notes (13-15 notes/bar!)
      const eighth = (60 / study.bpm / 2) * 1000;
      const root = at(0) < 36 ? at(0) + 12 : at(0);
      const lh = [root, at(1), at(2), at(3), at(2), at(1), at(2), at(3)];
      let t = 30;
      let step = 0;
      while (t < dur - 120) {
        ev.push({
          timeMs: Math.round(t),
          voice: 'piano',
          midi: lh[step % lh.length],
          velocity: step % 4 === 0 ? 0.56 : 0.36,
        });
        step++;
        t += eighth * 0.96;
      }
      // Singing expressive right-hand theme (E5 -> D5 -> C5 -> B4 -> A4 contour with grace note!)
      const melTop = at(3) + 12 > 77 ? at(3) : at(3) + 12;
      const phrase =
        barIndex % 2 === 0
          ? [
              [0.08, melTop, 0.58],
              [0.24, melTop - 2, 0.5],
              [0.4, melTop - 4, 0.52],
              [0.54, melTop - 2, 0.46],
              [0.68, melTop, 0.54],
              [0.82, melTop - 5, 0.44],
            ]
          : [
              [0.06, melTop - 2, 0.54],
              [0.14, melTop, 0.48], // delicate grace-note turn
              [0.32, melTop - 4, 0.52],
              [0.52, melTop - 5, 0.48],
              [0.72, melTop - 2, 0.5],
            ];
      for (const [frac, note, vel] of phrase) {
        ev.push({ timeMs: Math.round(dur * frac), voice: 'piano', midi: note, velocity: vel });
      }
      break;
    }

    case 'midwayer-flow': {
      // 2:10 Midwayer Climax: hypnotic continuous rolling 16th-note felt-piano ostinato over deep bass octaves (18-20 notes/bar!)
      const sixteenth = (60 / study.bpm / 4) * 1000;
      const bass = at(0) < 36 ? at(0) + 12 : at(0);
      ev.push({ timeMs: 25, voice: 'piano', midi: bass, velocity: 0.68 });
      ev.push({ timeMs: Math.round(dur * 0.5), voice: 'piano', midi: bass, velocity: 0.58 });
      const inner = [at(1) + 12, at(2) + 12, at(3), at(2) + 12, at(3) + 12, at(2) + 12].map((p) =>
        p > 74 ? p - 12 : p < 52 ? p + 12 : p
      );
      let t = 65;
      let idx = 0;
      while (t < dur - 110) {
        const wave = 0.74 + 0.26 * Math.sin((idx / 6) * Math.PI);
        const accent = idx % 4 === 0 ? 1.14 : 0.88;
        ev.push({
          timeMs: Math.round(t),
          voice: 'piano',
          midi: inner[idx % inner.length],
          velocity: Math.min(0.68, 0.42 * wave * accent),
        });
        idx++;
        t += sixteenth * 1.12;
      }
      // Floating singing top bell-register counter-notes
      const topBell = Math.min(81, at(3) + 12);
      ev.push({ timeMs: Math.round(dur * 0.25), voice: 'piano', midi: topBell, velocity: 0.56 });
      ev.push({ timeMs: Math.round(dur * 0.75), voice: 'piano', midi: topBell - 2, velocity: 0.52 });
      break;
    }

    case 'riven-moiety-intro': {
      // 0:00 Moiety Caves: eerie hollow cavern pad + sparse dry echoing Rosewood Xylophone knocks!
      const w1 = at(2) + 12 > 74 ? at(2) : at(2) + 12; // ~A4 / G4
      const w2 = at(3) > 74 ? at(3) - 12 : at(3) < 62 ? at(3) + 12 : at(3); // ~D4 / E4 / C5
      const w3 = at(1) + 12 > 72 ? at(1) : at(1) + 12; // ~D4 / F4
      ev.push({ timeMs: Math.round(dur * 0.22), voice: 'xylo', midi: w1, velocity: 0.62 });
      ev.push({ timeMs: Math.round(dur * 0.29), voice: 'xylo', midi: w2, velocity: 0.54 });
      ev.push({ timeMs: Math.round(dur * 0.36), voice: 'xylo', midi: w3, velocity: 0.48 });
      if (barIndex % 2 === 1) {
        ev.push({ timeMs: Math.round(dur * 0.74), voice: 'xylo', midi: w1, velocity: 0.5 });
      }
      break;
    }

    case 'riven-moiety-xylo': {
      // 0:45 Moiety Caves: unmistakable crisp syncopated Rosewood Xylophone ping-pong phrases echoing in the cave!
      const eighth = (60 / study.bpm / 2) * 1000;
      const notes = [at(1) + 12, at(2) + 12, at(3), at(2) + 12, at(1) + 12].map((p) =>
        p > 75 ? p - 12 : p < 62 ? p + 12 : p
      );
      const bursts = [
        [2, 0, 0.7],
        [3.5, 1, 0.62],
        [5, 2, 0.58],
        [6.5, 1, 0.52],
        [10, 0, 0.66],
        [11.5, 2, 0.56],
        [13, 3, 0.5],
        [15, 4, 0.46],
      ];
      for (const [slot, idx, vel] of bursts) {
        const t = Math.round(slot * eighth + 80);
        if (t < dur - 180) {
          ev.push({ timeMs: t, voice: 'xylo', midi: notes[(idx + barIndex) % notes.length], velocity: vel });
        }
      }
      break;
    }

    case 'riven-moiety-ritual': {
      // 1:40 Moiety Caves peak: deep resonant cavern tom/taiko thuds + echoing Rosewood Xylophone bursts!
      const eighth = (60 / study.bpm / 2) * 1000;
      // Deep stone cavern drums
      ev.push({ timeMs: 120, voice: 'pulse', midi: 38, velocity: 0.54 });
      ev.push({ timeMs: Math.round(eighth * 2.5), voice: 'pulse', midi: 36, velocity: 0.42 });
      ev.push({ timeMs: Math.round(dur * 0.54), voice: 'pulse', midi: 38, velocity: 0.5 });
      // Echoing wooden xylophone phrases weaving between cavern drums
      const notes = [at(1) + 12, at(2) + 12, at(3), at(2) + 12, at(3)].map((p) =>
        p > 75 ? p - 12 : p < 62 ? p + 12 : p
      );
      for (const [slot, idx, vel] of [
        [4, 0, 0.72],
        [5.2, 1, 0.64],
        [6.5, 2, 0.6],
        [10.5, 1, 0.68],
        [12, 2, 0.62],
        [13.5, 3, 0.54],
      ]) {
        const t = Math.round(slot * eighth + 60);
        if (t < dur - 160) {
          ev.push({ timeMs: t, voice: 'xylo', midi: notes[(idx + barIndex) % notes.length], velocity: vel });
        }
      }
      break;
    }

    case 'riven-cavern':
    case 'riven-atrus':
    case 'riven-ritual': {
      const hi1 = at(3) + 12 > 76 ? at(3) : at(3) + 12;
      const hi2 = at(2) + 12 > 76 ? at(2) : at(2) + 12;
      ev.push({ timeMs: 800, voice: 'chime', midi: hi1, velocity: 0.44 });
      ev.push({ timeMs: Math.round(dur * 0.56), voice: 'chime', midi: hi2, velocity: 0.36 });
      if (arrangement === 'riven-ritual') {
        // Deep hollow cavern heartbeat pulse + dry wooden xylophone knock (Atrus' Theme / Gateroom!)
        ev.push({ timeMs: 120, voice: 'pulse', midi: 36, velocity: 0.42 });
        ev.push({ timeMs: Math.round(dur * 0.5), voice: 'pulse', midi: 36, velocity: 0.32 });
        ev.push({ timeMs: Math.round(dur * 0.28), voice: 'xylo', midi: Math.max(64, hi2), velocity: 0.56 });
        ev.push({ timeMs: Math.round(dur * 0.36), voice: 'xylo', midi: Math.max(64, hi1), velocity: 0.48 });
      }
      if (barIndex % 2 === 0) {
        ev.push({ timeMs: 2200, voice: 'clarinet', midi: at(3), velocity: 0.56 });
      } else {
        ev.push({ timeMs: 3100, voice: 'clarinet', midi: at(2), velocity: 0.5 });
      }
      break;
    }
  }

  return applyHumanRubato(ev, dur, barIndex, study.rubato);
}
