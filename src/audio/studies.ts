/**
 * All 20 Measured Reference Song Studies (v8) + Human Micro-Rubato & Phrasing Engine.
 *
 * Every study below corresponds 1-to-1 with the 20 tracks in the user's reference library,
 * tuned directly from our quantitative spectral, key/chroma, and onset-density measurements
 * (sub / low-mid / mid / air balance, tonic key, register, and groove) — using 100% original
 * progressions & our 100% Public Domain / CC0-1.0 320kbps studio sample library.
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
  | 'solaris-first-sleep'
  | 'solaris-dont-blow-it'
  | 'solaris-dark-pulse'
  | 'solaris-glass-drone'
  | 'helios-morning'
  | 'hammock-swells'
  | 'beving-ripple'
  | 'beving-ostinato'
  | 'beving-expansive'
  | 'beving-noumenon'
  | 'goldmund-intimate'
  | 'dead-texan-salon'
  | 'sotl-glacial'
  | 'awvfts-harmonium'
  | 'awvfts-chamber'
  | 'awvfts-elegy'
  | 'haines-organ'
  | 'wiltzie-ache'
  | 'richter-chorale'
  | 'riven-cavern';

export interface SongStudyDef {
  id: string;
  title: string;
  artist: string;
  album: string;
  accent: string;
  summary: string;
  howItWorks: string;
  bpm: number;
  arrangement: StudyArrangementStyle;
  /** 0..1 human rubato / breath expressiveness (adds phrase-arch timing & hand-weight flair). */
  rubato: number;
  params: SynthParams;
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
  airMix: 0.14,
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
  reverbMix: 0.68,
  shimmer: 0.24,
  tapeWow: 0.28,
  echoMix: 0.32,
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

/**
 * Deterministic-yet-organic pseudo-random helper seeded per bar & note index so human micro-timing
 * feels genuinely alive across bars while remaining clean, bounded, and unit-testable.
 */
function seededJitter(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1; // -1..+1
}

/**
 * Applies musical human rubato, phrase-arch acceleration/ritardando, and hand-weight velocity breathing
 * to a bar of scheduled note events so intimate piano, guitar, and steelpan parts never sound robotic.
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
    // Subtle musical phrase arch: gently leans forward mid-bar, tenderly breathes/ritards near bar end
    const phraseBend = (Math.sin(pos * Math.PI * 2 - 0.35) * -14 + Math.pow(pos, 3) * 32) * clamped;
    // Small organic finger-to-finger micro-timing variance (±12ms at amount=1)
    const microShift = seededJitter(barIndex * 97 + idx * 17 + ev.midi) * 13 * clamped;
    const nextTime = Math.max(12, Math.min(durationMs - 40, Math.round(ev.timeMs + phraseBend + microShift)));

    // Organic hand-weight breathing: gentle crest near 45% of bar + subtle per-finger touch nuance
    const velArch = 0.92 + 0.14 * Math.sin(pos * Math.PI);
    const velMicro = 1 + seededJitter(barIndex * 131 + idx * 29 + ev.midi * 3) * 0.1 * clamped;
    const nextVel = Math.max(0.14, Math.min(0.92, Number((ev.velocity * velArch * velMicro).toFixed(3))));

    return {
      ...ev,
      timeMs: nextTime,
      velocity: nextVel,
    };
  });
}

export const SONG_STUDIES: SongStudyDef[] = [
  // 1. Stars of the Lid — Don't Bother They're Here (Measured: F#m/C#, sub 22%, lowMid 47%, mid 29%, 0.87 onsets/s)
  {
    id: 'study-dont-bother',
    title: "Don't Bother They're Here",
    artist: 'Stars of the Lid',
    album: 'And Their Refinement of the Decline',
    accent: '#c8a66a',
    summary: 'Pure unbroken glacial F♯ minor French horn, cello & bellows harmonium swells — zero percussion.',
    howItWorks: 'Measured F♯m / C♯ center with rich low-mid brass/cello/harmonium unison swells blooming slowly across 12-second vaults.',
    bpm: 44,
    arrangement: 'sotl-glacial',
    rubato: 0.25,
    params: studyParams({
      droneMix: 0.96, pianoMix: 0.0, malletMix: 0.0, clarinetMix: 0.12, pluckMix: 0.0, subMix: 0.78,
      airMix: 0.2, attack: 6.2, release: 12.2, brightness: 0.26, detune: 14, formant: 0.24, felt: 0.15, foley: 0.0,
      reverbSpace: 'infinite', reverbMix: 0.84, shimmer: 0.18, tapeWow: 0.44, echoMix: 0.26, warmth: 0.7,
      scaleKey: 'Fs_minor', pace: 12.0,
    }),
    chords: [
      { symbol: 'F♯5', roman: 'i5', scaleKey: 'Fs_minor', scaleLabel: 'F♯ Minor', midi: [42, 49, 54, 61], elevation: 26, durationMs: 12000 },
      { symbol: 'Dmaj7', roman: 'VImaj7', scaleKey: 'Fs_minor', scaleLabel: 'F♯ Minor', midi: [38, 49, 54, 61], elevation: 52, durationMs: 12000 },
      { symbol: 'Aadd9', roman: 'III(add9)', scaleKey: 'Fs_minor', scaleLabel: 'F♯ Minor', midi: [45, 52, 57, 64], elevation: 66, durationMs: 12000 },
      { symbol: 'C♯m7', roman: 'v7', scaleKey: 'Fs_minor', scaleLabel: 'F♯ Minor', midi: [37, 49, 56, 61], elevation: 42, durationMs: 12000 },
      { symbol: 'Bm9', roman: 'iv9', scaleKey: 'Fs_minor', scaleLabel: 'F♯ Minor', midi: [35, 47, 54, 61], elevation: 34, durationMs: 12000 },
      { symbol: 'F♯m(add9)', roman: 'i(add9)', scaleKey: 'Fs_minor', scaleLabel: 'F♯ Minor', midi: [42, 49, 54, 56], elevation: 30, durationMs: 12000 },
    ],
  },

  // 2. Greg Haines — Caden Cotard (Measured: Dm, sub 48.1%, lowMid 24.2%, mid 24.4%, 1.71 onsets/s)
  {
    id: 'study-caden-cotard',
    title: 'Caden Cotard',
    artist: 'Greg Haines',
    album: 'Where We Were',
    accent: '#b6a3d1',
    summary: 'Deep D minor church harmonium & pipe organ pedals crowned by weeping cello and fragile piano drops.',
    howItWorks: 'Heavy 48% sub pedal foundation (bellows harmonium + pipe organ) with sweeping cello swells and sparse contemplative felt piano notes.',
    bpm: 60,
    arrangement: 'haines-organ',
    rubato: 0.45,
    params: studyParams({
      droneMix: 0.88, pianoMix: 0.36, malletMix: 0.0, clarinetMix: 0.16, pluckMix: 0.0, subMix: 0.9,
      airMix: 0.18, attack: 4.4, release: 9.4, brightness: 0.32, detune: 11, formant: 0.34, felt: 0.24, foley: 0.24,
      reverbSpace: 'cathedral', reverbMix: 0.78, shimmer: 0.2, tapeWow: 0.26, echoMix: 0.22, warmth: 0.6,
      scaleKey: 'D_dorian', pace: 8.6,
    }),
    chords: [
      { symbol: 'Dm', roman: 'i', scaleKey: 'D_dorian', scaleLabel: 'D Minor', midi: [38, 50, 57, 62], elevation: 32, durationMs: 8600 },
      { symbol: 'Cadd9', roman: 'VII(add9)', scaleKey: 'D_dorian', scaleLabel: 'D Minor', midi: [36, 48, 55, 62], elevation: 54, durationMs: 8600 },
      { symbol: 'Fmaj7', roman: 'IIImaj7', scaleKey: 'D_dorian', scaleLabel: 'D Minor', midi: [41, 53, 57, 64], elevation: 68, durationMs: 8600 },
      { symbol: 'Am7', roman: 'v7', scaleKey: 'D_dorian', scaleLabel: 'D Minor', midi: [33, 48, 55, 60], elevation: 44, durationMs: 8600 },
      { symbol: 'Gm9', roman: 'iv9', scaleKey: 'D_dorian', scaleLabel: 'D Minor', midi: [43, 50, 58, 65], elevation: 38, durationMs: 8600 },
      { symbol: 'Dm(add9)', roman: 'i(add9)', scaleKey: 'D_dorian', scaleLabel: 'D Minor', midi: [38, 50, 57, 64], elevation: 34, durationMs: 8600 },
    ],
  },

  // 3. Adam Wiltzie — Bridget's Theme (Measured: Cm/Ab, sub 23.5%, lowMid 59.5%, mid 14.3%, 1.33 onsets/s)
  {
    id: 'study-bridgets-theme',
    title: "Bridget's Theme",
    artist: 'Adam Wiltzie',
    album: 'Salero / Travels in Constants',
    accent: '#c9a68a',
    summary: 'Warm, aching C minor / A♭ cello-viola tape haze cradling slow, tender upright piano tones.',
    howItWorks: 'Low-mid-rich (60%) bowed strings drenched in warm analog tape sag with fragile, spaciously delayed upright piano voicings.',
    bpm: 58,
    arrangement: 'wiltzie-ache',
    rubato: 0.62,
    params: studyParams({
      droneMix: 0.86, pianoMix: 0.44, malletMix: 0.0, clarinetMix: 0.18, pluckMix: 0.0, subMix: 0.66,
      airMix: 0.24, attack: 4.2, release: 9.0, brightness: 0.26, detune: 13, formant: 0.3, felt: 0.22, foley: 0.26,
      reverbSpace: 'cathedral', reverbMix: 0.76, shimmer: 0.22, tapeWow: 0.44, echoMix: 0.3, warmth: 0.68,
      scaleKey: 'C_minor', pace: 8.8,
    }),
    chords: [
      { symbol: 'Cm(add9)', roman: 'i(add9)', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [36, 48, 55, 62], elevation: 36, durationMs: 8800 },
      { symbol: 'A♭maj7', roman: 'VImaj7', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [44, 51, 56, 63], elevation: 62, durationMs: 8800 },
      { symbol: 'E♭add9', roman: 'III(add9)', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [39, 51, 58, 65], elevation: 72, durationMs: 8800 },
      { symbol: 'Fm9', roman: 'iv9', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [41, 48, 56, 63], elevation: 44, durationMs: 8800 },
      { symbol: 'Gm7', roman: 'v7', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [43, 50, 58, 62], elevation: 50, durationMs: 8800 },
      { symbol: 'A♭maj9', roman: 'VImaj9', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [44, 51, 58, 63], elevation: 58, durationMs: 8800 },
    ],
  },

  // 4. Cliff Martinez — First Sleep (Measured: Em/C, sub 10.6%, lowMid 54.1%, mid 33.2%, 2.91 onsets/s)
  {
    id: 'study-first-sleep',
    title: 'First Sleep',
    artist: 'Cliff Martinez',
    album: 'Solaris',
    accent: '#7fc8d6',
    summary: 'Unmistakable mellow rubber-mallet tenor steelpan ostinato floating over slow dark Em/C string swells.',
    howItWorks: 'Real studio mid-side rubber-mallet steelpan (520–1500Hz singing presence, 0ms attack intact) in a hypnotic Em/Cmaj7 syncopated pulse with dotted stereo echo.',
    bpm: 102,
    arrangement: 'solaris-first-sleep',
    rubato: 0.28,
    params: studyParams({
      droneMix: 0.52, pianoMix: 0.0, malletMix: 0.94, clarinetMix: 0.0, pluckMix: 0.0, subMix: 0.48,
      airMix: 0.1, attack: 4.4, release: 8.6, brightness: 0.4, detune: 10, formant: 0.46, felt: 0.22, foley: 0.0,
      reverbSpace: 'infinite', reverbMix: 0.72, shimmer: 0.28, tapeWow: 0.2, echoMix: 0.56, warmth: 0.5,
      scaleKey: 'A_minor', pace: 4.7,
    }),
    chords: [
      { symbol: 'Em(add9)', roman: 'v(add9)', scaleKey: 'A_minor', scaleLabel: 'E Minor / C', midi: [40, 52, 59, 66], elevation: 44, durationMs: 4705 },
      { symbol: 'Cmaj7', roman: 'IIImaj7', scaleKey: 'A_minor', scaleLabel: 'E Minor / C', midi: [36, 48, 55, 64], elevation: 64, durationMs: 4705 },
      { symbol: 'Am9', roman: 'i9', scaleKey: 'A_minor', scaleLabel: 'E Minor / C', midi: [33, 48, 55, 64], elevation: 38, durationMs: 4705 },
      { symbol: 'B7sus4', roman: 'IIsus4', scaleKey: 'A_minor', scaleLabel: 'E Minor / C', midi: [35, 47, 54, 64], elevation: 56, durationMs: 4705 },
      { symbol: 'Fmaj7', roman: 'VImaj7', scaleKey: 'A_minor', scaleLabel: 'E Minor / C', midi: [41, 52, 57, 64], elevation: 72, durationMs: 4705 },
      { symbol: 'Em7', roman: 'v7', scaleKey: 'A_minor', scaleLabel: 'E Minor / C', midi: [40, 52, 59, 62], elevation: 48, durationMs: 4705 },
    ],
  },

  // 5. Cliff Martinez — Is That What Everybody Wants (Measured: Cm/dark, sub 55.7%, lowMid 18.6%, mid 24.7%, 0.89 onsets/s)
  {
    id: 'study-everybody-wants',
    title: 'Is That What Everybody Wants',
    artist: 'Cliff Martinez',
    album: 'Solaris',
    accent: '#6fa9c4',
    summary: 'Deep 56% sub-bass orbital drone & shadowy metallic pan echoes suspended in zero gravity.',
    howItWorks: 'Massive low C minor pedal + bowed glass sustain with sparse, haunting single rubber-mallet droplets and echoing tails.',
    bpm: 68,
    arrangement: 'solaris-dark-pulse',
    rubato: 0.34,
    params: studyParams({
      droneMix: 0.72, pianoMix: 0.0, malletMix: 0.64, clarinetMix: 0.14, pluckMix: 0.0, subMix: 0.92,
      airMix: 0.16, attack: 5.0, release: 9.8, brightness: 0.3, detune: 13, formant: 0.32, felt: 0.2, foley: 0.0,
      reverbSpace: 'infinite', reverbMix: 0.82, shimmer: 0.38, tapeWow: 0.26, echoMix: 0.54, warmth: 0.58,
      scaleKey: 'C_minor', pace: 8.2,
    }),
    chords: [
      { symbol: 'Cm', roman: 'i', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [36, 48, 55, 63], elevation: 28, durationMs: 8200 },
      { symbol: 'D♭maj7', roman: '♭IImaj7', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [37, 48, 56, 61], elevation: 46, durationMs: 8200 },
      { symbol: 'Csus2', roman: 'isus2', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [36, 48, 55, 62], elevation: 38, durationMs: 8200 },
      { symbol: 'Gm7', roman: 'v7', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [43, 50, 58, 62], elevation: 54, durationMs: 8200 },
      { symbol: 'A♭maj7', roman: 'VImaj7', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [44, 51, 56, 63], elevation: 62, durationMs: 8200 },
      { symbol: 'Cm9', roman: 'i9', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [36, 48, 55, 62], elevation: 32, durationMs: 8200 },
    ],
  },

  // 6. Goldmund — Sometimes (Measured: Bm/D, sub 9.1%, lowMid 83.1%, mid 5.2%, 1.33 onsets/s)
  {
    id: 'study-sometimes',
    title: 'Sometimes',
    artist: 'Goldmund',
    album: 'Sometimes',
    accent: '#e2cba5',
    summary: 'Ultra-intimate, wool-muffled solo felt upright piano (83% warm low-mid wood) with deeply human rubato.',
    howItWorks: 'Near-zero synth bed — pure close-miked felt piano with audible pedal/key-bed foley, tender slow rubato pauses, and quiet room air.',
    bpm: 64,
    arrangement: 'goldmund-intimate',
    rubato: 0.85,
    params: studyParams({
      droneMix: 0.04, pianoMix: 0.98, malletMix: 0.0, clarinetMix: 0.0, pluckMix: 0.0, subMix: 0.14,
      airMix: 0.18, attack: 0.9, release: 4.2, brightness: 0.2, detune: 4, formant: 0.28, felt: 0.14, hammer: 0.64, foley: 0.82,
      reverbSpace: 'room', reverbMix: 0.34, shimmer: 0.0, tapeWow: 0.16, echoMix: 0.06, warmth: 0.62,
      scaleKey: 'D_dorian', pace: 7.0,
    }),
    chords: [
      { symbol: 'Bm7', roman: 'vi7', scaleKey: 'D_dorian', scaleLabel: 'B Minor / D', midi: [35, 47, 54, 59], elevation: 36, durationMs: 7000 },
      { symbol: 'Gmaj7', roman: 'IVmaj7', scaleKey: 'D_dorian', scaleLabel: 'B Minor / D', midi: [43, 50, 55, 62], elevation: 62, durationMs: 7000 },
      { symbol: 'Dadd9', roman: 'I(add9)', scaleKey: 'D_dorian', scaleLabel: 'B Minor / D', midi: [38, 50, 57, 64], elevation: 72, durationMs: 7000 },
      { symbol: 'A6', roman: 'V6', scaleKey: 'D_dorian', scaleLabel: 'B Minor / D', midi: [45, 52, 57, 61], elevation: 58, durationMs: 7000 },
      { symbol: 'Em9', roman: 'ii9', scaleKey: 'D_dorian', scaleLabel: 'B Minor / D', midi: [40, 52, 59, 64], elevation: 42, durationMs: 7000 },
      { symbol: 'F♯m7', roman: 'iii7', scaleKey: 'D_dorian', scaleLabel: 'B Minor / D', midi: [42, 49, 54, 61], elevation: 48, durationMs: 7000 },
    ],
  },

  // 7. Hammock — Pei (Measured: G/Em, sub 48.9%, lowMid 17.5%, mid 31.8%, 2.29 onsets/s)
  {
    id: 'study-pei',
    title: 'Pei',
    artist: 'Hammock',
    album: 'Columbus',
    accent: '#9dbbd4',
    summary: 'Zero-attack chorused G/Em ambient electric guitar volume swells over a massive 49% sub cathedral cloud.',
    howItWorks: 'Slow volume-pedal swelled clean electric guitar harmonies blooming through stereo chorus, octave shimmer, and deep low G/Em pedal.',
    bpm: 58,
    arrangement: 'hammock-swells',
    rubato: 0.42,
    params: studyParams({
      droneMix: 0.62, pianoMix: 0.0, malletMix: 0.0, clarinetMix: 0.1, pluckMix: 0.9, subMix: 0.78,
      airMix: 0.14, attack: 4.8, release: 10.4, brightness: 0.42, detune: 12, formant: 0.52, felt: 0.3, foley: 0.0,
      reverbSpace: 'infinite', reverbMix: 0.84, shimmer: 0.48, tapeWow: 0.28, echoMix: 0.48, warmth: 0.56,
      scaleKey: 'G_aeolian', pace: 8.6,
    }),
    chords: [
      { symbol: 'Gadd9', roman: 'I(add9)', scaleKey: 'G_aeolian', scaleLabel: 'G / E Minor', midi: [43, 50, 59, 66], elevation: 62, durationMs: 8600 },
      { symbol: 'Em9', roman: 'vi9', scaleKey: 'G_aeolian', scaleLabel: 'G / E Minor', midi: [40, 52, 59, 66], elevation: 40, durationMs: 8600 },
      { symbol: 'Cmaj7', roman: 'IVmaj7', scaleKey: 'G_aeolian', scaleLabel: 'G / E Minor', midi: [36, 48, 55, 64], elevation: 72, durationMs: 8600 },
      { symbol: 'Dsus2', roman: 'Vsus2', scaleKey: 'G_aeolian', scaleLabel: 'G / E Minor', midi: [38, 50, 57, 64], elevation: 56, durationMs: 8600 },
      { symbol: 'Am9', roman: 'ii9', scaleKey: 'G_aeolian', scaleLabel: 'G / E Minor', midi: [33, 48, 55, 64], elevation: 46, durationMs: 8600 },
      { symbol: 'Gmaj7', roman: 'Imaj7', scaleKey: 'G_aeolian', scaleLabel: 'G / E Minor', midi: [43, 50, 55, 66], elevation: 66, durationMs: 8600 },
    ],
  },

  // 8. Helios — Bless This Morning Year (Measured: Ebm/B, sub 32.5%, lowMid 60.7%, mid 5.3%, 1.24 onsets/s!)
  {
    id: 'study-bless-morning',
    title: 'Bless This Morning Year',
    artist: 'Helios',
    album: 'Eingya',
    accent: '#d99270',
    summary: 'Deeply melancholic, warm E♭m / G♭ slide guitar & muted piano chords over dusty 70 BPM tape pulse.',
    howItWorks: 'Retuned from bright arpeggios to measured E♭ minor / B (61% warm low-mid, 1.2 onsets/s): slow dreamy guitar swells, warm bass, and muffled lo-fi heartbeat.',
    bpm: 70,
    arrangement: 'helios-morning',
    rubato: 0.52,
    params: studyParams({
      droneMix: 0.56, pianoMix: 0.46, malletMix: 0.0, clarinetMix: 0.0, pluckMix: 0.92, subMix: 0.66,
      airMix: 0.24, attack: 3.0, release: 7.4, brightness: 0.24, detune: 11, formant: 0.34, felt: 0.22, foley: 0.22,
      reverbSpace: 'cathedral', reverbMix: 0.72, shimmer: 0.16, tapeWow: 0.46, echoMix: 0.44, warmth: 0.74,
      scaleKey: 'Bb_minor', pace: 6.8,
    }),
    chords: [
      { symbol: 'E♭m9', roman: 'iv9', scaleKey: 'Bb_minor', scaleLabel: 'E♭ Minor / G♭', midi: [39, 46, 54, 61], elevation: 38, durationMs: 6850 },
      { symbol: 'Bmaj7', roman: '♭VImaj7', scaleKey: 'Bb_minor', scaleLabel: 'E♭ Minor / G♭', midi: [35, 46, 54, 63], elevation: 64, durationMs: 6850 },
      { symbol: 'G♭add9', roman: 'II(add9)', scaleKey: 'Bb_minor', scaleLabel: 'E♭ Minor / G♭', midi: [42, 49, 58, 63], elevation: 72, durationMs: 6850 },
      { symbol: 'D♭sus2', roman: 'VIIsus2', scaleKey: 'Bb_minor', scaleLabel: 'E♭ Minor / G♭', midi: [37, 49, 56, 63], elevation: 54, durationMs: 6850 },
      { symbol: 'B♭m7', roman: 'i7', scaleKey: 'Bb_minor', scaleLabel: 'E♭ Minor / G♭', midi: [34, 46, 53, 61], elevation: 42, durationMs: 6850 },
      { symbol: 'E♭m(add9)', roman: 'iv(add9)', scaleKey: 'Bb_minor', scaleLabel: 'E♭ Minor / G♭', midi: [39, 46, 54, 58], elevation: 34, durationMs: 6850 },
    ],
  },

  // 9. Max Richter — They Will Shade Us With Their Wings (Measured: Cm, sub 36.4%, lowMid 36.5%, mid 26.4%, 1.36 onsets/s)
  {
    id: 'study-shade-wings',
    title: 'They Will Shade Us With Their Wings',
    artist: 'Max Richter',
    album: 'Songs from Before',
    accent: '#a9b6cf',
    summary: 'Solemn C minor chamber string chorale & subtle church organ rising in dignified harmonic arches.',
    howItWorks: 'Focused concert-hall string quintet + quiet pipe organ pedal + measured low felt piano chords on phrase boundaries.',
    bpm: 62,
    arrangement: 'richter-chorale',
    rubato: 0.4,
    params: studyParams({
      droneMix: 0.92, pianoMix: 0.34, malletMix: 0.0, clarinetMix: 0.14, pluckMix: 0.0, subMix: 0.72,
      airMix: 0.14, attack: 2.8, release: 6.4, brightness: 0.42, detune: 8, formant: 0.56, felt: 0.32, foley: 0.16,
      reverbSpace: 'hall', reverbMix: 0.62, shimmer: 0.12, tapeWow: 0.18, echoMix: 0.14, warmth: 0.5,
      scaleKey: 'C_minor', pace: 7.6,
    }),
    chords: [
      { symbol: 'Cm', roman: 'i', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [36, 48, 55, 63], elevation: 36, durationMs: 7600 },
      { symbol: 'A♭maj7', roman: 'VImaj7', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [44, 51, 56, 63], elevation: 62, durationMs: 7600 },
      { symbol: 'Fm9', roman: 'iv9', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [41, 48, 56, 63], elevation: 44, durationMs: 7600 },
      { symbol: 'Gsus4', roman: 'Vsus4', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [43, 50, 55, 60], elevation: 52, durationMs: 7600 },
      { symbol: 'E♭maj7', roman: 'IIImaj7', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [39, 51, 58, 62], elevation: 70, durationMs: 7600 },
      { symbol: 'Dø7', roman: 'iiø7', scaleKey: 'C_minor', scaleLabel: 'C Minor', midi: [38, 48, 56, 62], elevation: 40, durationMs: 7600 },
    ],
  },

  // 10. Robyn Miller — Catherine's Theme (Measured: Gm, sub 85.0%!! lowMid 13.3%, mid 1.3%, 0.87 onsets/s)
  {
    id: 'study-catherine',
    title: "Catherine's Theme",
    artist: 'Robyn Miller',
    album: 'Riven Soundtrack',
    accent: '#8c9fc4',
    summary: 'Cavernous G minor subterranean organ/harmonium drone (85% sub!), dark vocal choir & sparse cavern chimes.',
    howItWorks: 'Exact measured G minor center with huge sub-pedal gravity, velvety parallel vowel choir, distant stone-hall chimes, and haunting clarinet sighs.',
    bpm: 52,
    arrangement: 'riven-cavern',
    rubato: 0.45,
    params: studyParams({
      droneMix: 0.72, pianoMix: 0.0, malletMix: 0.46, clarinetMix: 0.54, pluckMix: 0.0, subMix: 0.96,
      airMix: 0.24, attack: 5.0, release: 10.2, brightness: 0.18, detune: 14, formant: 0.18, felt: 0.16, foley: 0.0,
      reverbSpace: 'cathedral', reverbMix: 0.84, shimmer: 0.3, tapeWow: 0.34, echoMix: 0.48, warmth: 0.72,
      scaleKey: 'G_aeolian', pace: 9.8,
    }),
    chords: [
      { symbol: 'Gm', roman: 'i', scaleKey: 'G_aeolian', scaleLabel: 'G Minor', midi: [31, 43, 50, 58], elevation: 24, durationMs: 9800 },
      { symbol: 'E♭maj7', roman: 'VImaj7', scaleKey: 'G_aeolian', scaleLabel: 'G Minor', midi: [39, 46, 51, 58], elevation: 52, durationMs: 9800 },
      { symbol: 'Dsus4', roman: 'Vsus4', scaleKey: 'G_aeolian', scaleLabel: 'G Minor', midi: [38, 45, 50, 55], elevation: 44, durationMs: 9800 },
      { symbol: 'Cm9', roman: 'iv9', scaleKey: 'G_aeolian', scaleLabel: 'G Minor', midi: [36, 48, 55, 62], elevation: 36, durationMs: 9800 },
      { symbol: 'F6', roman: 'VII6', scaleKey: 'G_aeolian', scaleLabel: 'G Minor', midi: [41, 48, 53, 57], elevation: 60, durationMs: 9800 },
      { symbol: 'Gm(add9)', roman: 'i(add9)', scaleKey: 'G_aeolian', scaleLabel: 'G Minor', midi: [31, 43, 50, 57], elevation: 28, durationMs: 9800 },
    ],
  },

  // 11. AWVFTS — Atomos I (Measured: Dm, sub 71.7%!! lowMid 16.8%, mid 10.5%, 0.07 onsets/s!!)
  {
    id: 'study-atomos',
    title: 'Atomos I',
    artist: 'A Winged Victory for the Sullen',
    album: 'Atomos',
    accent: '#d6b376',
    summary: 'Massive breathing D minor Harmonium / Bellows Organ heft (72% sub!), deep cello & French horn vault swells.',
    howItWorks: 'Zero rhythmic clutter (0.07 onsets/s) — newly added CC0 Renaissance 8’ bellows harmonium + open church pedal + cello/horn choir in long cathedral breaths.',
    bpm: 48,
    arrangement: 'awvfts-harmonium',
    rubato: 0.3,
    params: studyParams({
      droneMix: 0.94, pianoMix: 0.14, malletMix: 0.0, clarinetMix: 0.12, pluckMix: 0.0, subMix: 0.96,
      airMix: 0.18, attack: 5.4, release: 11.2, brightness: 0.28, detune: 11, formant: 0.28, felt: 0.24, foley: 0.12,
      reverbSpace: 'cathedral', reverbMix: 0.82, shimmer: 0.22, tapeWow: 0.28, echoMix: 0.22, warmth: 0.68,
      scaleKey: 'D_dorian', pace: 11.4,
    }),
    chords: [
      { symbol: 'Dm(add9)', roman: 'i(add9)', scaleKey: 'D_dorian', scaleLabel: 'D Minor', midi: [38, 50, 57, 64], elevation: 32, durationMs: 11400 },
      { symbol: 'Cadd9', roman: 'VII(add9)', scaleKey: 'D_dorian', scaleLabel: 'D Minor', midi: [36, 48, 55, 62], elevation: 54, durationMs: 11400 },
      { symbol: 'B♭maj7', roman: 'VImaj7', scaleKey: 'D_dorian', scaleLabel: 'D Minor', midi: [34, 50, 57, 65], elevation: 66, durationMs: 11400 },
      { symbol: 'Fmaj7', roman: 'IIImaj7', scaleKey: 'D_dorian', scaleLabel: 'D Minor', midi: [41, 53, 57, 64], elevation: 74, durationMs: 11400 },
      { symbol: 'Asus4', roman: 'Vsus4', scaleKey: 'D_dorian', scaleLabel: 'D Minor', midi: [33, 45, 52, 62], elevation: 48, durationMs: 11400 },
      { symbol: 'Dm5', roman: 'i5', scaleKey: 'D_dorian', scaleLabel: 'D Minor', midi: [38, 50, 57, 62], elevation: 28, durationMs: 11400 },
    ],
  },

  // 12. AWVFTS — Our Lord Debussy (Measured: Dm, sub 43.0%, lowMid 35.6%, mid 18.5%, 1.58 onsets/s)
  {
    id: 'study-lord-debussy',
    title: 'Our Lord Debussy',
    artist: 'A Winged Victory for the Sullen',
    album: 'The Undivided Five',
    accent: '#d8be89',
    summary: 'Impressionistic D minor chamber string swells interlaced with delicate, rubato felt-piano phrases.',
    howItWorks: 'Warm cello/viola/harmonium church bed supporting questioning, tender Debussy-like piano voicings and quiet air.',
    bpm: 64,
    arrangement: 'awvfts-chamber',
    rubato: 0.68,
    params: studyParams({
      droneMix: 0.84, pianoMix: 0.66, malletMix: 0.0, clarinetMix: 0.14, pluckMix: 0.0, subMix: 0.7,
      airMix: 0.18, attack: 3.6, release: 8.2, brightness: 0.36, detune: 10, formant: 0.48, felt: 0.28, foley: 0.34,
      reverbSpace: 'cathedral', reverbMix: 0.74, shimmer: 0.22, tapeWow: 0.28, echoMix: 0.26, warmth: 0.58,
      scaleKey: 'D_dorian', pace: 7.8,
    }),
    chords: [
      { symbol: 'Dm9', roman: 'i9', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [38, 50, 57, 64], elevation: 40, durationMs: 7800 },
      { symbol: 'Gadd9', roman: 'IV(add9)', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [43, 50, 59, 69], elevation: 68, durationMs: 7800 },
      { symbol: 'Fmaj7', roman: 'IIImaj7', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [41, 53, 57, 64], elevation: 74, durationMs: 7800 },
      { symbol: 'Csus2', roman: 'VIIsus2', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [36, 48, 55, 62], elevation: 56, durationMs: 7800 },
      { symbol: 'Am7', roman: 'v7', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [33, 48, 55, 60], elevation: 46, durationMs: 7800 },
      { symbol: 'Dm(add9)', roman: 'i(add9)', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [38, 50, 57, 64], elevation: 38, durationMs: 7800 },
    ],
  },

  // 13. AWVFTS — A Symphonie Pathetique (Measured: Eb/Gm, sub 30.1%, lowMid 49.9%, mid 16.1%, 0.80 onsets/s)
  {
    id: 'study-symphonie-pathetique',
    title: 'A Symphonie Pathetique',
    artist: 'A Winged Victory for the Sullen',
    album: 'A Winged Victory for the Sullen',
    accent: '#c9ad78',
    summary: 'Soaring elegiac E♭ / G minor French horn, cello & viola cathedral waves with poignant high piano.',
    howItWorks: 'Deep low-mid (50%) brass & string vault swell with glacial 10-second harmonic breathing and rare solitary piano bells.',
    bpm: 52,
    arrangement: 'awvfts-elegy',
    rubato: 0.45,
    params: studyParams({
      droneMix: 0.94, pianoMix: 0.3, malletMix: 0.0, clarinetMix: 0.14, pluckMix: 0.0, subMix: 0.74,
      airMix: 0.16, attack: 4.8, release: 9.8, brightness: 0.36, detune: 11, formant: 0.46, felt: 0.28, foley: 0.16,
      reverbSpace: 'cathedral', reverbMix: 0.8, shimmer: 0.26, tapeWow: 0.28, echoMix: 0.24, warmth: 0.6,
      scaleKey: 'Eb_lydian', pace: 9.6,
    }),
    chords: [
      { symbol: 'E♭maj7', roman: 'Imaj7', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ / G Minor', midi: [39, 51, 58, 62], elevation: 54, durationMs: 9600 },
      { symbol: 'Gm(add9)', roman: 'iii(add9)', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ / G Minor', midi: [43, 50, 58, 69], elevation: 42, durationMs: 9600 },
      { symbol: 'Cm9', roman: 'vi9', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ / G Minor', midi: [36, 48, 55, 62], elevation: 34, durationMs: 9600 },
      { symbol: 'B♭add9', roman: 'V(add9)', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ / G Minor', midi: [34, 46, 53, 60], elevation: 68, durationMs: 9600 },
      { symbol: 'Fadd9', roman: 'II(add9)', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ / G Minor', midi: [41, 53, 57, 67], elevation: 74, durationMs: 9600 },
      { symbol: 'E♭maj9', roman: 'Imaj9', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ / G Minor', midi: [39, 51, 58, 65], elevation: 58, durationMs: 9600 },
    ],
  },

  // 14. Joep Beving — Noumenon (Measured: Gm, sub 11.9%, lowMid 78.0%!! mid 7.7%, 2.07 onsets/s)
  {
    id: 'study-noumenon',
    title: 'Noumenon',
    artist: 'Joep Beving',
    album: 'Hermetism',
    accent: '#c2b0d8',
    summary: 'Hypnotic G minor felt upright piano anchored by warm bellows harmonium & church reed weight (78% low-mid!).',
    howItWorks: 'Dark muffled piano pulse over breathing G minor harmonium/organ sustain with human phrase rubato and intimate pedal foley.',
    bpm: 78,
    arrangement: 'beving-noumenon',
    rubato: 0.65,
    params: studyParams({
      droneMix: 0.56, pianoMix: 0.86, malletMix: 0.0, clarinetMix: 0.08, pluckMix: 0.0, subMix: 0.68,
      airMix: 0.16, attack: 2.8, release: 6.4, brightness: 0.24, detune: 7, formant: 0.28, felt: 0.18, hammer: 0.58, foley: 0.64,
      reverbSpace: 'hall', reverbMix: 0.54, shimmer: 0.08, tapeWow: 0.18, echoMix: 0.12, warmth: 0.64,
      scaleKey: 'G_aeolian', pace: 5.8,
    }),
    chords: [
      { symbol: 'Gm(add9)', roman: 'i(add9)', scaleKey: 'G_aeolian', scaleLabel: 'G Minor', midi: [43, 50, 58, 69], elevation: 38, durationMs: 5800 },
      { symbol: 'E♭maj7', roman: 'VImaj7', scaleKey: 'G_aeolian', scaleLabel: 'G Minor', midi: [39, 46, 55, 62], elevation: 62, durationMs: 5800 },
      { symbol: 'Cm9', roman: 'iv9', scaleKey: 'G_aeolian', scaleLabel: 'G Minor', midi: [36, 48, 55, 62], elevation: 34, durationMs: 5800 },
      { symbol: 'D7sus4', roman: 'Vsus4', scaleKey: 'G_aeolian', scaleLabel: 'G Minor', midi: [38, 45, 55, 60], elevation: 48, durationMs: 5800 },
      { symbol: 'B♭add9', roman: 'III(add9)', scaleKey: 'G_aeolian', scaleLabel: 'G Minor', midi: [34, 46, 53, 60], elevation: 68, durationMs: 5800 },
      { symbol: 'F6', roman: 'VII6', scaleKey: 'G_aeolian', scaleLabel: 'G Minor', midi: [41, 48, 53, 57], elevation: 56, durationMs: 5800 },
    ],
  },

  // 15. Joep Beving — Impermanence (Measured: Am, sub 14.6%, lowMid 63.8%, mid 20.6%, 3.04 onsets/s)
  {
    id: 'study-impermanence',
    title: 'Impermanence',
    artist: 'Joep Beving',
    album: 'Prehension',
    accent: '#e6d5b8',
    summary: 'Intimate A minor felt upright playing liquid 16th-note ripples with human rubato breath & hand-weight flair.',
    howItWorks: 'Close-miked Knight Upright piano (key-bed foley, 225Hz wood warmth) with human micro-rubato — gently leaning forward mid-phrase and breathing at bar ends.',
    bpm: 90,
    arrangement: 'beving-ripple',
    rubato: 0.78,
    params: studyParams({
      droneMix: 0.06, pianoMix: 0.96, malletMix: 0.0, clarinetMix: 0.0, pluckMix: 0.0, subMix: 0.2,
      airMix: 0.16, attack: 1.4, release: 4.4, brightness: 0.24, detune: 5, formant: 0.28, felt: 0.18, hammer: 0.66, foley: 0.76,
      reverbSpace: 'hall', reverbMix: 0.44, shimmer: 0.02, tapeWow: 0.14, echoMix: 0.1, warmth: 0.56,
      scaleKey: 'A_minor', pace: 4.1,
    }),
    chords: [
      { symbol: 'Am(add9)', roman: 'i(add9)', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [33, 45, 52, 59], elevation: 40, durationMs: 4100 },
      { symbol: 'Fmaj7', roman: 'VImaj7', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [41, 48, 52, 57], elevation: 62, durationMs: 4100 },
      { symbol: 'Cadd9', roman: 'III(add9)', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [36, 48, 55, 62], elevation: 74, durationMs: 4100 },
      { symbol: 'G6', roman: 'VII6', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [43, 50, 55, 59], elevation: 66, durationMs: 4100 },
      { symbol: 'Dm9', roman: 'iv9', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [38, 45, 52, 57], elevation: 32, durationMs: 4100 },
      { symbol: 'Em7', roman: 'v7', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [40, 47, 55, 59], elevation: 48, durationMs: 4100 },
    ],
  },

  // 16. Joep Beving — Midwayer (Measured: Am/C, sub 21.1%, lowMid 51.4%, mid 27.0%, 2.71 onsets/s)
  {
    id: 'study-midwayer',
    title: 'Midwayer',
    artist: 'Joep Beving',
    album: 'Solipsism',
    accent: '#e2cfb0',
    summary: 'Flowing A minor / C intimate felt piano ostinato with singing upper melody and gentle rubato pulse.',
    howItWorks: 'Rolling left-hand 8th-note felt pattern carrying a lyrical, slightly delayed right-hand melody with audible wooden damper release.',
    bpm: 84,
    arrangement: 'beving-ostinato',
    rubato: 0.74,
    params: studyParams({
      droneMix: 0.08, pianoMix: 0.96, malletMix: 0.0, clarinetMix: 0.0, pluckMix: 0.0, subMix: 0.24,
      airMix: 0.14, attack: 1.2, release: 4.6, brightness: 0.28, detune: 5, formant: 0.3, felt: 0.22, hammer: 0.62, foley: 0.74,
      reverbSpace: 'hall', reverbMix: 0.46, shimmer: 0.02, tapeWow: 0.14, echoMix: 0.1, warmth: 0.56,
      scaleKey: 'A_minor', pace: 4.5,
    }),
    chords: [
      { symbol: 'Cadd9', roman: 'III(add9)', scaleKey: 'A_minor', scaleLabel: 'A Minor / C', midi: [36, 48, 55, 62], elevation: 66, durationMs: 4500 },
      { symbol: 'Am9', roman: 'i9', scaleKey: 'A_minor', scaleLabel: 'A Minor / C', midi: [33, 45, 52, 59], elevation: 42, durationMs: 4500 },
      { symbol: 'Gadd9', roman: 'VII(add9)', scaleKey: 'A_minor', scaleLabel: 'A Minor / C', midi: [43, 50, 55, 62], elevation: 72, durationMs: 4500 },
      { symbol: 'Fmaj7', roman: 'VImaj7', scaleKey: 'A_minor', scaleLabel: 'A Minor / C', midi: [41, 48, 52, 60], elevation: 58, durationMs: 4500 },
      { symbol: 'Dm9', roman: 'iv9', scaleKey: 'A_minor', scaleLabel: 'A Minor / C', midi: [38, 45, 52, 60], elevation: 34, durationMs: 4500 },
      { symbol: 'Em(add9)', roman: 'v(add9)', scaleKey: 'A_minor', scaleLabel: 'A Minor / C', midi: [40, 47, 54, 59], elevation: 48, durationMs: 4500 },
    ],
  },

  // 17. Joep Beving — Paris s'enflamme (Measured: Fm, sub 30.1%, lowMid 56.6%, mid 12.0%, 2.49 onsets/s)
  {
    id: 'study-paris',
    title: "Paris s'enflamme",
    artist: 'Joep Beving',
    album: 'Henosis',
    accent: '#d8bc9b',
    summary: 'Deep, warm F minor felt piano waves over resonant bass octaves and shadowy low cello warmth.',
    howItWorks: 'Expansive F minor arpeggiated waves with dramatic human dynamic swells, dark 30% low-end piano resonance, and warm cathedral decay.',
    bpm: 78,
    arrangement: 'beving-expansive',
    rubato: 0.72,
    params: studyParams({
      droneMix: 0.24, pianoMix: 0.94, malletMix: 0.0, clarinetMix: 0.0, pluckMix: 0.0, subMix: 0.44,
      airMix: 0.16, attack: 2.0, release: 5.8, brightness: 0.24, detune: 6, formant: 0.3, felt: 0.18, hammer: 0.62, foley: 0.68,
      reverbSpace: 'cathedral', reverbMix: 0.56, shimmer: 0.06, tapeWow: 0.16, echoMix: 0.14, warmth: 0.6,
      scaleKey: 'F_minor', pace: 5.2,
    }),
    chords: [
      { symbol: 'Fm(add9)', roman: 'i(add9)', scaleKey: 'F_minor', scaleLabel: 'F Minor', midi: [41, 48, 56, 60], elevation: 36, durationMs: 5200 },
      { symbol: 'D♭maj7', roman: 'VImaj7', scaleKey: 'F_minor', scaleLabel: 'F Minor', midi: [37, 48, 56, 61], elevation: 62, durationMs: 5200 },
      { symbol: 'A♭add9', roman: 'III(add9)', scaleKey: 'F_minor', scaleLabel: 'F Minor', midi: [44, 51, 58, 63], elevation: 74, durationMs: 5200 },
      { symbol: 'E♭sus2', roman: 'VIIsus2', scaleKey: 'F_minor', scaleLabel: 'F Minor', midi: [39, 46, 53, 58], elevation: 56, durationMs: 5200 },
      { symbol: 'B♭m9', roman: 'iv9', scaleKey: 'F_minor', scaleLabel: 'F Minor', midi: [34, 46, 53, 60], elevation: 32, durationMs: 5200 },
      { symbol: 'C7sus4', roman: 'Vsus4', scaleKey: 'F_minor', scaleLabel: 'F Minor', midi: [36, 48, 53, 58], elevation: 48, durationMs: 5200 },
    ],
  },

  // 18. Cliff Martinez — Don't Blow It (Measured: Em/C, sub 16.1%, lowMid 14.6%, mid 63.1%!! 1.40 onsets/s)
  {
    id: 'study-dont-blow-it',
    title: "Don't Blow It",
    artist: 'Cliff Martinez',
    album: 'Solaris',
    accent: '#6cc8dc',
    summary: 'Crystalline, mid-forward (63%!) Em/C 3-note Solaris steelpan cell with muted low bass pulse & late strings.',
    howItWorks: 'Brighter, clearer rubber-mallet tenor steelpan in a crisp 3-note minimalist pulse over muted bass-marimba anchor and soaring high bowed glass.',
    bpm: 96,
    arrangement: 'solaris-dont-blow-it',
    rubato: 0.22,
    params: studyParams({
      droneMix: 0.36, pianoMix: 0.0, malletMix: 0.96, clarinetMix: 0.0, pluckMix: 0.0, subMix: 0.4,
      airMix: 0.08, attack: 3.8, release: 7.8, brightness: 0.56, detune: 8, formant: 0.62, felt: 0.28, foley: 0.0,
      reverbSpace: 'infinite', reverbMix: 0.66, shimmer: 0.36, tapeWow: 0.16, echoMix: 0.5, warmth: 0.42,
      scaleKey: 'A_minor', pace: 5.0,
    }),
    chords: [
      { symbol: 'Em7', roman: 'v7', scaleKey: 'A_minor', scaleLabel: 'E Minor / C', midi: [40, 52, 59, 64], elevation: 50, durationMs: 5000 },
      { symbol: 'Cmaj9', roman: 'IIImaj9', scaleKey: 'A_minor', scaleLabel: 'E Minor / C', midi: [36, 48, 55, 62], elevation: 70, durationMs: 5000 },
      { symbol: 'Fmaj7', roman: 'VImaj7', scaleKey: 'A_minor', scaleLabel: 'E Minor / C', midi: [41, 52, 57, 64], elevation: 78, durationMs: 5000 },
      { symbol: 'Em(add9)', roman: 'v(add9)', scaleKey: 'A_minor', scaleLabel: 'E Minor / C', midi: [40, 52, 59, 66], elevation: 54, durationMs: 5000 },
      { symbol: 'Am9', roman: 'i9', scaleKey: 'A_minor', scaleLabel: 'E Minor / C', midi: [33, 48, 55, 64], elevation: 40, durationMs: 5000 },
      { symbol: 'Bm7', roman: 'ii7', scaleKey: 'A_minor', scaleLabel: 'E Minor / C', midi: [35, 47, 54, 62], elevation: 60, durationMs: 5000 },
    ],
  },

  // 19. Cliff Martinez — Hi Energy Proton Accelerator (Measured: Am, mid 49.2%, air 8.7%!! 0.80 onsets/s)
  {
    id: 'study-proton-accel',
    title: 'Hi Energy Proton Accelerator',
    artist: 'Cliff Martinez',
    album: 'Solaris',
    accent: '#8cd6e6',
    summary: 'Unbroken ethereal A minor bowed wine-glass, high string harmonics & glowing 9% air shimmer cloud.',
    howItWorks: 'Radiant high-register bowed glass, vibraphone & airy viola harmonics hovering weightlessly with occasional distant pan pings.',
    bpm: 50,
    arrangement: 'solaris-glass-drone',
    rubato: 0.3,
    params: studyParams({
      droneMix: 0.78, pianoMix: 0.0, malletMix: 0.56, clarinetMix: 0.08, pluckMix: 0.0, subMix: 0.44,
      airMix: 0.26, attack: 6.4, release: 11.4, brightness: 0.64, detune: 12, formant: 0.78, felt: 0.36, foley: 0.0,
      reverbSpace: 'infinite', reverbMix: 0.86, shimmer: 0.64, tapeWow: 0.24, echoMix: 0.44, warmth: 0.38,
      scaleKey: 'A_minor', pace: 11.0,
    }),
    chords: [
      { symbol: 'Am(add9)', roman: 'i(add9)', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [45, 52, 60, 71], elevation: 54, durationMs: 11000 },
      { symbol: 'Cadd9', roman: 'III(add9)', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [48, 55, 62, 72], elevation: 76, durationMs: 11000 },
      { symbol: 'Dm9', roman: 'iv9', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [38, 50, 57, 69], elevation: 46, durationMs: 11000 },
      { symbol: 'G6', roman: 'VII6', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [43, 55, 62, 71], elevation: 72, durationMs: 11000 },
      { symbol: 'Em7', roman: 'v7', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [40, 52, 59, 71], elevation: 60, durationMs: 11000 },
      { symbol: 'Am9', roman: 'i9', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [45, 52, 59, 72], elevation: 50, durationMs: 11000 },
    ],
  },

  // 20. The Dead Texan — Taco DE Macque (Measured: Bm/D, sub 19.2%, lowMid 77.3%!! mid 2.3%, 1.13 onsets/s)
  {
    id: 'study-taco-de-macque',
    title: 'Taco DE Macque',
    artist: 'The Dead Texan',
    album: 'The Dead Texan',
    accent: '#c99b7a',
    summary: 'Warm dusty vintage B minor / D salon piano (77% low-mid!) with open fifths, rubato melody & hazy cello.',
    howItWorks: 'Exact measured Bm/D center — slow, deeply human rubato upright piano with 2-note open left hand & tender lyrical melody inside warm tape wobble.',
    bpm: 64,
    arrangement: 'dead-texan-salon',
    rubato: 0.82,
    params: studyParams({
      droneMix: 0.44, pianoMix: 0.9, malletMix: 0.0, clarinetMix: 0.08, pluckMix: 0.0, subMix: 0.44,
      airMix: 0.26, attack: 3.4, release: 7.4, brightness: 0.24, detune: 12, formant: 0.3, felt: 0.18, hammer: 0.46, foley: 0.56,
      reverbSpace: 'hall', reverbMix: 0.6, shimmer: 0.12, tapeWow: 0.5, echoMix: 0.24, warmth: 0.7,
      scaleKey: 'D_dorian', pace: 7.4,
    }),
    chords: [
      { symbol: 'Bm(add9)', roman: 'vi(add9)', scaleKey: 'D_dorian', scaleLabel: 'B Minor / D', midi: [35, 47, 54, 61], elevation: 38, durationMs: 7400 },
      { symbol: 'Dmaj7', roman: 'Imaj7', scaleKey: 'D_dorian', scaleLabel: 'B Minor / D', midi: [38, 50, 57, 61], elevation: 66, durationMs: 7400 },
      { symbol: 'Gadd9', roman: 'IV(add9)', scaleKey: 'D_dorian', scaleLabel: 'B Minor / D', midi: [43, 50, 59, 66], elevation: 72, durationMs: 7400 },
      { symbol: 'Asus2', roman: 'Vsus2', scaleKey: 'D_dorian', scaleLabel: 'B Minor / D', midi: [45, 52, 57, 59], elevation: 54, durationMs: 7400 },
      { symbol: 'Em9', roman: 'ii9', scaleKey: 'D_dorian', scaleLabel: 'B Minor / D', midi: [40, 52, 59, 66], elevation: 36, durationMs: 7400 },
      { symbol: 'F♯m7', roman: 'iii7', scaleKey: 'D_dorian', scaleLabel: 'B Minor / D', midi: [42, 49, 54, 61], elevation: 44, durationMs: 7400 },
    ],
  },
];

export function getSongStudyById(id: string): SongStudyDef | null {
  return SONG_STUDIES.find((s) => s.id === id) ?? null;
}

/**
 * Groove-accurate, human-rubato note arrangement for each of the 20 Song Studies.
 * Every arrangement uses the track's measured tempo, onset density, register, and musical phrasing,
 * passed through `applyHumanRubato()` so performances breathe like human players rather than MIDI grids.
 */
export function arrangeStudyBar(
  study: SongStudyDef,
  barIndex: number,
  chord: StudyChordStep
): ScheduledNoteEvent[] {
  const ev: ScheduledNoteEvent[] = [];
  const dur = chord.durationMs;
  const m = chord.midi;
  const at = (i: number) => m[i % m.length];

  switch (study.arrangement) {
    case 'solaris-first-sleep': {
      // Unmistakable mellow 102 BPM Solaris rubber-mallet tenor steelpan syncopation
      const eighth = (60 / study.bpm / 2) * 1000;
      const lowPulse = at(0) + 12;
      const rootHi = at(1) + 12;
      const mid = at(2) + 12;
      const top = at(3) + 12;
      const clampPan = (p: number) => (p > 79 ? p - 12 : p < 58 ? p + 12 : p);

      const pattern: Array<{ slot: number; midi: number; vel: number }> = [
        { slot: 0, midi: lowPulse, vel: 0.42 },
        { slot: 0, midi: clampPan(mid), vel: 0.56 },
        { slot: 1.5, midi: clampPan(top), vel: 0.48 },
        { slot: 3, midi: clampPan(rootHi), vel: 0.52 },
        { slot: 4.5, midi: clampPan(mid), vel: 0.4 },
        { slot: 6, midi: clampPan(top), vel: 0.5 },
        { slot: 8, midi: lowPulse, vel: 0.4 },
        { slot: 8, midi: clampPan(rootHi), vel: 0.54 },
        { slot: 9.5, midi: clampPan(top), vel: 0.46 },
        { slot: 11, midi: clampPan(mid), vel: 0.5 },
        { slot: 12.5, midi: clampPan(rootHi), vel: 0.38 },
        { slot: 14, midi: clampPan(barIndex % 2 === 0 ? mid : top), vel: 0.44 },
      ];
      for (const hit of pattern) {
        const t = Math.round(hit.slot * eighth + 45);
        if (t < dur - 160) {
          ev.push({ timeMs: t, voice: 'mallet', midi: hit.midi, velocity: hit.vel });
        }
      }
      break;
    }

    case 'solaris-dont-blow-it': {
      // Crystalline 3-note Solaris steelpan minimalist pulse + muted bass-marimba anchor
      const eighth = (60 / study.bpm / 2) * 1000;
      const bass = at(0) < 48 ? at(0) + 12 : at(0);
      const cell = [at(2) + 12, at(3) + 12, at(1) + 12].map((p) => (p > 80 ? p - 12 : p < 60 ? p + 12 : p));
      for (let slot = 0; slot < 16; slot++) {
        const t = Math.round(slot * eighth + 40);
        if (t >= dur - 180) break;
        if (slot % 4 === 0) {
          ev.push({ timeMs: t, voice: 'mallet', midi: bass, velocity: 0.46 });
        }
        if (slot % 2 === 0 || slot % 8 === 3) {
          ev.push({
            timeMs: t,
            voice: 'mallet',
            midi: cell[(slot + barIndex) % cell.length],
            velocity: slot % 4 === 0 ? 0.62 : 0.48,
          });
        }
      }
      break;
    }

    case 'solaris-dark-pulse': {
      // Deep orbital sub drone + sparse echoing steelpan/chime droplets
      const hi1 = at(3) + 12 > 79 ? at(3) : at(3) + 12;
      const hi2 = at(2) + 12 > 79 ? at(2) : at(2) + 12;
      ev.push({ timeMs: 650, voice: 'mallet', midi: hi1, velocity: 0.48 });
      ev.push({ timeMs: Math.round(dur * 0.42), voice: 'chime', midi: hi2, velocity: 0.36 });
      if (barIndex % 2 === 0) {
        ev.push({ timeMs: Math.round(dur * 0.72), voice: 'mallet', midi: hi1 - 2, velocity: 0.4 });
      }
      break;
    }

    case 'solaris-glass-drone': {
      // Weightless high bowed glass & rare glassy pan pings
      if (barIndex % 2 === 0) {
        ev.push({ timeMs: 1800, voice: 'chime', midi: at(3), velocity: 0.34 });
      } else {
        ev.push({ timeMs: 4200, voice: 'mallet', midi: Math.min(80, at(2) + 12), velocity: 0.36 });
      }
      break;
    }

    case 'helios-morning': {
      // Measured Bless This Morning Year: slow 70 BPM warm melancholic Ebm/Gb chords, dreamy slide guitar melody & soft muffled pulse!
      const beat = (60 / study.bpm) * 1000; // ~857ms
      const bass = at(0) < 40 ? at(0) + 12 : at(0);
      const mid1 = at(1);
      const mid2 = at(2);
      const lead = Math.min(70, Math.max(54, at(3)));

      // 1. Warm muted piano chord anchoring the bar + gentle half-bar breath (low onset density ~1.2/s!)
      ev.push({ timeMs: 40, voice: 'piano', midi: bass, velocity: 0.46 });
      ev.push({ timeMs: 90, voice: 'piano', midi: mid2, velocity: 0.38 });
      ev.push({ timeMs: Math.round(beat * 4), voice: 'piano', midi: mid1, velocity: 0.34 });

      // 2. Gentle warm clean electric guitar plucked harmonic cushion
      ev.push({ timeMs: Math.round(beat * 0.5), voice: 'pluck', midi: mid1, velocity: 0.44, swelled: false });
      ev.push({ timeMs: Math.round(beat * 2.5), voice: 'pluck', midi: mid2, velocity: 0.4, swelled: false });
      ev.push({ timeMs: Math.round(beat * 5.0), voice: 'pluck', midi: mid1, velocity: 0.38, swelled: false });

      // 3. Mournful singing Helios slide/swelled electric guitar melody floating slowly on top
      const contour =
        barIndex % 2 === 0
          ? [
              { b: 1.0, off: 0, bend: -2, vel: 0.68 },
              { b: 4.5, off: 2, bend: 0, vel: 0.6 },
            ]
          : [
              { b: 1.5, off: 2, bend: 0, vel: 0.64 },
              { b: 5.0, off: -1, bend: 1, vel: 0.56 },
            ];
      for (const n of contour) {
        const t = Math.round(n.b * beat);
        if (t < dur - 500) {
          ev.push({
            timeMs: t,
            voice: 'pluck',
            midi: Math.min(72, Math.max(52, lead + n.off)),
            velocity: n.vel,
            swelled: true,
            bendFromMidi: n.bend ? lead + n.off + n.bend : undefined,
          });
        }
      }

      // 4. Ultra-soft muffled dusty lo-fi heartbeat pulse (kick on 1 & 4.5, brushed whisper on 3 & 7)
      for (let b = 0; b < 8; b++) {
        const t = Math.round(b * beat + 30);
        if (t >= dur - 180) break;
        if (b === 0 || b === 4) {
          ev.push({ timeMs: t, voice: 'pulse', midi: 36, velocity: b === 0 ? 0.3 : 0.22 });
        } else if (b === 2 || b === 6) {
          ev.push({ timeMs: t, voice: 'pulse', midi: 42, velocity: 0.2 });
        }
      }
      break;
    }

    case 'hammock-swells': {
      // Hammock Columbus: pure slow zero-attack volume-pedal chorused electric guitar swells
      const swellNotes = [at(1) + 12, at(2) + 12, at(3) + 12].map((p) => (p > 72 ? p - 12 : p < 48 ? p + 12 : p));
      ev.push({ timeMs: 140, voice: 'pluck', midi: swellNotes[0], velocity: 0.62, swelled: true });
      ev.push({ timeMs: Math.round(dur * 0.26), voice: 'pluck', midi: swellNotes[1], velocity: 0.56, swelled: true });
      ev.push({ timeMs: Math.round(dur * 0.56), voice: 'pluck', midi: swellNotes[2], velocity: 0.52, swelled: true });
      if (barIndex % 2 === 1) {
        ev.push({ timeMs: Math.round(dur * 0.78), voice: 'pluck', midi: swellNotes[0], velocity: 0.44, swelled: true });
      }
      break;
    }

    case 'beving-ripple': {
      // Joep Beving Impermanence: liquid 16th-note felt ripples + singing inner-voice accents + human rubato!
      const stepMs = (60 / study.bpm / 4) * 1000;
      const bass = at(0) < 36 ? at(0) + 12 : at(0);
      ev.push({ timeMs: 25, voice: 'piano', midi: bass, velocity: 0.58 });
      ev.push({ timeMs: 62, voice: 'piano', midi: bass + 12, velocity: 0.42 });

      const ripple = [at(1) + 12, at(2) + 12, at(3) + 12, at(2) + 12, at(3) + 12, at(1) + 12].map((p) =>
        p > 74 ? p - 12 : p < 50 ? p + 12 : p
      );
      let t = 90;
      let i = 0;
      while (t < dur - 140) {
        const wave = 0.7 + 0.3 * Math.sin((i / 6) * Math.PI);
        const accent = i % 6 === 0 ? 1.15 : i % 6 === 2 ? 1.04 : 0.84;
        // Occasional tender top-note flair on bar 2/4 so it breathes like a human pianist!
        const flair = barIndex % 2 === 1 && i === 12 ? 12 : 0;
        const note = ripple[i % ripple.length] + (flair && ripple[i % ripple.length] < 66 ? flair : 0);
        ev.push({
          timeMs: Math.round(t),
          voice: 'piano',
          midi: note,
          velocity: Math.min(0.64, 0.36 * wave * accent),
        });
        t += stepMs;
        i++;
      }
      break;
    }

    case 'beving-ostinato': {
      // Joep Beving Midwayer: warm flowing 8th-note felt ostinato + tender delayed upper melody
      const eighth = (60 / study.bpm / 2) * 1000;
      const lh = [at(0) < 36 ? at(0) + 12 : at(0), at(1), at(2), at(1)];
      let t = 40;
      let step = 0;
      while (t < dur - 180) {
        ev.push({
          timeMs: Math.round(t),
          voice: 'piano',
          midi: lh[step % lh.length],
          velocity: step % 4 === 0 ? 0.52 : 0.34,
        });
        step++;
        t += eighth;
      }
      // Singing lyrical melody floating slightly behind the beat
      const melHi = at(3) + 12 > 76 ? at(3) : at(3) + 12;
      ev.push({ timeMs: Math.round(eighth * 2.1), voice: 'piano', midi: melHi, velocity: 0.54 });
      ev.push({ timeMs: Math.round(eighth * 6.2), voice: 'piano', midi: melHi - (barIndex % 2 === 0 ? 2 : 0), velocity: 0.48 });
      break;
    }

    case 'beving-expansive': {
      // Joep Beving Paris s'enflamme: rolling resonant F minor pedal waves + dramatic upper crest
      const eighth = (60 / study.bpm / 2) * 1000;
      const bass = at(0);
      ev.push({ timeMs: 30, voice: 'piano', midi: bass, velocity: 0.62 });
      const waveNotes = [at(1), at(2), at(3), at(2) + 12, at(3), at(2)].map((p) => (p > 74 ? p - 12 : p));
      let t = 180;
      let idx = 0;
      while (t < dur - 220) {
        ev.push({
          timeMs: Math.round(t),
          voice: 'piano',
          midi: waveNotes[idx % waveNotes.length],
          velocity: idx === 3 ? 0.54 : 0.38,
        });
        idx++;
        t += eighth * 0.92;
      }
      break;
    }

    case 'beving-noumenon': {
      // Joep Beving Noumenon: solemn felt upright pulse anchored by breathing G minor harmonium
      const quarter = (60 / study.bpm) * 1000;
      const bass = at(0);
      const mid = at(2);
      const hi = at(3) > 74 ? at(3) - 12 : at(3);
      ev.push({ timeMs: 40, voice: 'piano', midi: bass, velocity: 0.56 });
      ev.push({ timeMs: 110, voice: 'piano', midi: mid, velocity: 0.44 });
      for (let b = 1; b < 7; b++) {
        const t = Math.round(b * quarter);
        if (t >= dur - 220) break;
        ev.push({
          timeMs: t,
          voice: 'piano',
          midi: b % 2 === 1 ? hi : mid,
          velocity: b % 2 === 1 ? 0.44 : 0.34,
        });
      }
      break;
    }

    case 'goldmund-intimate': {
      // Goldmund Sometimes: ultra-sparse, tender, deeply human rubato solo felt upright
      const lh = at(0) < 40 ? at(0) + 12 : at(0);
      const mid = at(2);
      const hi = at(3) + 12 > 75 ? at(3) : at(3) + 12;
      ev.push({ timeMs: 50, voice: 'piano', midi: lh, velocity: 0.52 });
      ev.push({ timeMs: 240, voice: 'piano', midi: mid, velocity: 0.38 });
      ev.push({ timeMs: Math.round(dur * 0.28), voice: 'piano', midi: hi, velocity: 0.46 });
      ev.push({ timeMs: Math.round(dur * 0.56), voice: 'piano', midi: hi - 2, velocity: 0.38 });
      if (barIndex % 2 === 0) {
        ev.push({ timeMs: Math.round(dur * 0.78), voice: 'piano', midi: mid, velocity: 0.3 });
      }
      break;
    }

    case 'dead-texan-salon': {
      // The Dead Texan Taco DE Macque: open left-hand fifth + nostalgic lyrical salon melody
      const lhRoot = at(0) < 40 ? at(0) + 12 : at(0);
      const lhFifth = at(1);
      ev.push({ timeMs: 40, voice: 'piano', midi: lhRoot, velocity: 0.56 });
      ev.push({ timeMs: 200, voice: 'piano', midi: lhFifth, velocity: 0.42 });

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
      // Stars of the Lid: PURE unbroken glacial brass/cello/harmonium — zero percussive triggers!
      break;
    }

    case 'awvfts-harmonium': {
      // Atomos I: massive Harmonium + cello swells, only a rare solitary distant piano droplet every 2 bars
      if (barIndex % 2 === 1) {
        ev.push({ timeMs: Math.round(dur * 0.46), voice: 'piano', midi: at(3) + 12, velocity: 0.28 });
      }
      break;
    }

    case 'awvfts-chamber': {
      // Our Lord Debussy: impressionistic felt piano dialogue inside church string swells
      const hi = at(3) + 12 > 77 ? at(3) : at(3) + 12;
      const mid = at(2) + 12 > 76 ? at(2) : at(2) + 12;
      ev.push({ timeMs: 420, voice: 'piano', midi: at(1), velocity: 0.44 });
      ev.push({ timeMs: 1850, voice: 'piano', midi: hi, velocity: 0.48 });
      ev.push({ timeMs: 3650, voice: 'piano', midi: mid, velocity: 0.4 });
      if (barIndex % 2 === 0) {
        ev.push({ timeMs: 5600, voice: 'piano', midi: hi - 2, velocity: 0.34 });
      }
      break;
    }

    case 'awvfts-elegy': {
      // A Symphonie Pathetique: soaring elegiac strings & rare distant piano bells
      if (barIndex % 2 === 0) {
        ev.push({ timeMs: 2200, voice: 'piano', midi: at(3) + 12, velocity: 0.38 });
      } else {
        ev.push({ timeMs: 4400, voice: 'piano', midi: at(2) + 12, velocity: 0.34 });
      }
      break;
    }

    case 'haines-organ': {
      // Greg Haines Caden Cotard: deep organ/harmonium swells + quiet contemplative piano drops
      ev.push({ timeMs: 900, voice: 'piano', midi: at(2) + 12, velocity: 0.38 });
      if (barIndex % 2 === 0) {
        ev.push({ timeMs: 4600, voice: 'piano', midi: at(3) + 12, velocity: 0.32 });
      }
      break;
    }

    case 'wiltzie-ache': {
      // Adam Wiltzie Bridget's Theme: aching strings + tender delayed piano droplets
      ev.push({ timeMs: 1100, voice: 'piano', midi: at(2), velocity: 0.4 });
      ev.push({ timeMs: 4200, voice: 'piano', midi: at(3), velocity: 0.34 });
      break;
    }

    case 'richter-chorale': {
      // Max Richter They Will Shade Us: dignified low piano octave accent on downbeat + hall string choir
      ev.push({ timeMs: 50, voice: 'piano', midi: at(0) < 36 ? at(0) + 12 : at(0), velocity: 0.46 });
      ev.push({ timeMs: Math.round(dur * 0.5), voice: 'piano', midi: at(2), velocity: 0.34 });
      break;
    }

    case 'riven-cavern': {
      // Robyn Miller Catherine's Theme: cavernous G minor pedal + dark choir + echoing hand chimes + solo clarinet lament
      const hi1 = at(3) + 12 > 76 ? at(3) : at(3) + 12;
      const hi2 = at(2) + 12 > 76 ? at(2) : at(2) + 12;
      ev.push({ timeMs: 800, voice: 'chime', midi: hi1, velocity: 0.48 });
      ev.push({ timeMs: 5100, voice: 'chime', midi: hi2, velocity: 0.38 });
      if (barIndex % 2 === 0) {
        ev.push({ timeMs: 2300, voice: 'clarinet', midi: at(3), velocity: 0.58 });
      } else {
        ev.push({ timeMs: 3200, voice: 'clarinet', midi: at(2), velocity: 0.52 });
        ev.push({ timeMs: 6500, voice: 'clarinet', midi: at(3), velocity: 0.44 });
      }
      break;
    }
  }

  return applyHumanRubato(ev, dur, barIndex, study.rubato);
}
