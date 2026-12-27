/**
 * Faithful Track-Inspired Reference Studies (v7).
 *
 * Each Study disables random phrase auto-generation and performs a carefully crafted,
 * deterministic musical arrangement matching the timbre, tempo, spectral balance, groove,
 * and harmonic arc of key tracks in the user's reference library — using 100% original
 * progressions & our permissive CC0/CC-BY 320kbps studio samples.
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

export interface SongStudyDef {
  id: string;
  title: string;
  artist: string;
  album: string;
  accent: string;
  summary: string;
  howItWorks: string;
  bpm: number;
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

export const SONG_STUDIES: SongStudyDef[] = [
  {
    id: 'study-first-sleep',
    title: 'First Sleep',
    artist: 'Cliff Martinez',
    album: 'Solaris',
    accent: '#7fc8d6',
    summary: 'Dark, damped rubber-mallet steelpan + woody marimba syncopation over slow warm sub-string swells.',
    howItWorks: 'Heavily low-passed steelpan (~1050Hz) blended with warm marimba body in a hypnotic 104 BPM interlocking ostinato & dotted stereo echo.',
    bpm: 104,
    params: studyParams({
      droneMix: 0.52, pianoMix: 0.0, malletMix: 0.88, clarinetMix: 0.0, pluckMix: 0.0, subMix: 0.66,
      airMix: 0.12, attack: 4.2, release: 8.4, brightness: 0.3, detune: 11, formant: 0.44, felt: 0.2, foley: 0.0,
      reverbSpace: 'infinite', reverbMix: 0.72, shimmer: 0.28, tapeWow: 0.22, echoMix: 0.56, warmth: 0.56,
      scaleKey: 'Eb_lydian', pace: 4.6,
    }),
    chords: [
      { symbol: 'E♭maj7', roman: 'Imaj7', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ Lydian', midi: [39, 51, 58, 62], elevation: 52, durationMs: 4615 },
      { symbol: 'Cm9', roman: 'vi9', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ Lydian', midi: [36, 48, 55, 62], elevation: 34, durationMs: 4615 },
      { symbol: 'Fadd9', roman: 'II(add9)', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ Lydian', midi: [41, 53, 57, 67], elevation: 72, durationMs: 4615 },
      { symbol: 'E♭maj9', roman: 'Imaj9', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ Lydian', midi: [39, 51, 58, 65], elevation: 60, durationMs: 4615 },
      { symbol: 'Gm7', roman: 'iii7', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ Lydian', midi: [43, 55, 58, 62], elevation: 44, durationMs: 4615 },
      { symbol: 'B♭sus2', roman: 'Vsus2', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ Lydian', midi: [46, 53, 58, 60], elevation: 66, durationMs: 4615 },
    ],
  },
  {
    id: 'study-bless-morning',
    title: 'Bless This Morning Year',
    artist: 'Helios',
    album: 'Eingya',
    accent: '#d99270',
    summary: 'Singing reverb-soaked slide/chorus electric guitar melody over gentle guitar pulse & dusty lo-fi warmth.',
    howItWorks: 'Sustained chorus electric guitar melody with subtle pitch-glides over a steady muted fingerpicked bed and ultra-soft muffled tape pulse.',
    bpm: 82,
    params: studyParams({
      droneMix: 0.42, pianoMix: 0.24, malletMix: 0.0, clarinetMix: 0.0, pluckMix: 0.92, subMix: 0.5,
      airMix: 0.24, attack: 2.6, release: 6.4, brightness: 0.4, detune: 9, formant: 0.48, felt: 0.34, foley: 0.16,
      reverbSpace: 'cathedral', reverbMix: 0.68, shimmer: 0.2, tapeWow: 0.42, echoMix: 0.44, warmth: 0.66,
      scaleKey: 'D_dorian', pace: 5.8,
    }),
    chords: [
      { symbol: 'Dadd9', roman: 'I(add9)', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [38, 50, 57, 64], elevation: 64, durationMs: 5850 },
      { symbol: 'Bm7', roman: 'vi7', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [35, 47, 54, 62], elevation: 42, durationMs: 5850 },
      { symbol: 'Gmaj7', roman: 'IVmaj7', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [43, 50, 55, 66], elevation: 74, durationMs: 5850 },
      { symbol: 'Asus4', roman: 'Vsus4', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [45, 52, 57, 62], elevation: 56, durationMs: 5850 },
      { symbol: 'Em9', roman: 'ii9', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [40, 52, 59, 66], elevation: 38, durationMs: 5850 },
      { symbol: 'Gadd9', roman: 'IV(add9)', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [43, 50, 59, 69], elevation: 68, durationMs: 5850 },
    ],
  },
  {
    id: 'study-impermanence',
    title: 'Impermanence',
    artist: 'Joep Beving',
    album: 'Solipsism / Prehension',
    accent: '#e6d5b8',
    summary: 'Intimate, heavily muffled felt upright piano playing a continuous liquid 16th-note rippling ostinato.',
    howItWorks: 'Dark close-miked Knight Upright piano (LPF ~1150Hz, warm 225Hz wood body, key-bed foley) running unbroken 165ms ripples over slow bass octaves.',
    bpm: 92,
    params: studyParams({
      droneMix: 0.08, pianoMix: 0.96, malletMix: 0.0, clarinetMix: 0.0, pluckMix: 0.0, subMix: 0.22,
      airMix: 0.16, attack: 1.4, release: 4.4, brightness: 0.24, detune: 5, formant: 0.28, felt: 0.18, hammer: 0.66, foley: 0.72,
      reverbSpace: 'hall', reverbMix: 0.44, shimmer: 0.02, tapeWow: 0.14, echoMix: 0.1, warmth: 0.54,
      scaleKey: 'A_minor', pace: 4.0,
    }),
    chords: [
      { symbol: 'Am(add9)', roman: 'i(add9)', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [33, 45, 52, 59], elevation: 40, durationMs: 3960 },
      { symbol: 'Fmaj7', roman: 'VImaj7', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [41, 48, 52, 57], elevation: 62, durationMs: 3960 },
      { symbol: 'Cadd9', roman: 'III(add9)', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [36, 48, 55, 62], elevation: 74, durationMs: 3960 },
      { symbol: 'G6', roman: 'VII6', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [43, 50, 55, 59], elevation: 66, durationMs: 3960 },
      { symbol: 'Dm9', roman: 'iv9', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [38, 45, 52, 57], elevation: 32, durationMs: 3960 },
      { symbol: 'Em7', roman: 'v7', scaleKey: 'A_minor', scaleLabel: 'A Minor', midi: [40, 47, 55, 59], elevation: 48, durationMs: 3960 },
    ],
  },
  {
    id: 'study-pei',
    title: 'Pei',
    artist: 'Hammock',
    album: 'Columbus',
    accent: '#9dbbd4',
    summary: 'Zero-attack chorused ambient electric guitar volume swells blooming inside an endless cathedral cloud.',
    howItWorks: 'Pure 1.4s volume-pedal swelled electric guitar harmonies + octave granular shimmer + deep organ/sub swells — zero sharp attacks.',
    bpm: 56,
    params: studyParams({
      droneMix: 0.64, pianoMix: 0.0, malletMix: 0.0, clarinetMix: 0.12, pluckMix: 0.86, subMix: 0.68,
      airMix: 0.14, attack: 5.0, release: 10.4, brightness: 0.42, detune: 12, formant: 0.52, felt: 0.3, foley: 0.0,
      reverbSpace: 'infinite', reverbMix: 0.84, shimmer: 0.48, tapeWow: 0.28, echoMix: 0.46, warmth: 0.56,
      scaleKey: 'Eb_lydian', pace: 9.2,
    }),
    chords: [
      { symbol: 'E♭maj7', roman: 'Imaj7', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ Lydian', midi: [39, 51, 58, 62], elevation: 54, durationMs: 9200 },
      { symbol: 'B♭add9', roman: 'V(add9)', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ Lydian', midi: [46, 53, 58, 60], elevation: 72, durationMs: 9200 },
      { symbol: 'Cm9', roman: 'vi9', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ Lydian', midi: [36, 48, 55, 62], elevation: 38, durationMs: 9200 },
      { symbol: 'A♭maj7', roman: 'IVmaj7', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ Lydian', midi: [44, 51, 56, 63], elevation: 68, durationMs: 9200 },
      { symbol: 'Gm7', roman: 'iii7', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ Lydian', midi: [43, 55, 58, 62], elevation: 48, durationMs: 9200 },
      { symbol: 'E♭add9', roman: 'I(add9)', scaleKey: 'Eb_lydian', scaleLabel: 'E♭ Lydian', midi: [39, 51, 55, 65], elevation: 60, durationMs: 9200 },
    ],
  },
  {
    id: 'study-dont-bother',
    title: "Don't Bother They're Here",
    artist: 'Stars of the Lid',
    album: 'And Their Refinement of the Decline',
    accent: '#c8a66a',
    summary: 'Pure unbroken glacial French horn, cello & pipe organ swells — zero percussion, zero arpeggios.',
    howItWorks: 'Deep dark brass/string unison harmonics blooming slowly over 12 seconds in warm tape saturation (< 950Hz velvet roll-off).',
    bpm: 44,
    params: studyParams({
      droneMix: 0.96, pianoMix: 0.0, malletMix: 0.0, clarinetMix: 0.14, pluckMix: 0.0, subMix: 0.88,
      airMix: 0.22, attack: 6.4, release: 12.0, brightness: 0.22, detune: 15, formant: 0.2, felt: 0.15, foley: 0.0,
      reverbSpace: 'infinite', reverbMix: 0.84, shimmer: 0.18, tapeWow: 0.44, echoMix: 0.28, warmth: 0.72,
      scaleKey: 'Bb_minor', pace: 12.0,
    }),
    chords: [
      { symbol: 'B♭5', roman: 'I5', scaleKey: 'Bb_minor', scaleLabel: 'B♭ Minor', midi: [34, 46, 53, 58], elevation: 26, durationMs: 12000 },
      { symbol: 'G♭maj7', roman: 'VImaj7', scaleKey: 'Bb_minor', scaleLabel: 'B♭ Minor', midi: [42, 49, 53, 58], elevation: 52, durationMs: 12000 },
      { symbol: 'D♭add9', roman: 'III(add9)', scaleKey: 'Bb_minor', scaleLabel: 'B♭ Minor', midi: [37, 49, 56, 63], elevation: 66, durationMs: 12000 },
      { symbol: 'E♭m9', roman: 'iv9', scaleKey: 'Bb_minor', scaleLabel: 'B♭ Minor', midi: [39, 46, 54, 61], elevation: 38, durationMs: 12000 },
      { symbol: 'Fm7', roman: 'v7', scaleKey: 'Bb_minor', scaleLabel: 'B♭ Minor', midi: [41, 48, 53, 60], elevation: 46, durationMs: 12000 },
      { symbol: 'B♭m(add9)', roman: 'i(add9)', scaleKey: 'Bb_minor', scaleLabel: 'B♭ Minor', midi: [34, 46, 53, 60], elevation: 30, durationMs: 12000 },
    ],
  },
  {
    id: 'study-catherine',
    title: "Catherine's Theme",
    artist: 'Robyn Miller',
    album: 'Riven Soundtrack',
    accent: '#8c9fc4',
    summary: 'Cavernous F♯ minor pipe-organ pedal, dark vocal choir, echoing hand chimes & haunting solo clarinet.',
    howItWorks: 'Deep minor pedal foundation + velvety parallel vowel-formant choir + sparse resonant stone-hall chimes & breathy reed lament.',
    bpm: 54,
    params: studyParams({
      droneMix: 0.74, pianoMix: 0.0, malletMix: 0.56, clarinetMix: 0.62, pluckMix: 0.0, subMix: 0.84,
      airMix: 0.24, attack: 4.8, release: 9.8, brightness: 0.24, detune: 13, formant: 0.24, felt: 0.18, foley: 0.0,
      reverbSpace: 'cathedral', reverbMix: 0.82, shimmer: 0.34, tapeWow: 0.34, echoMix: 0.48, warmth: 0.64,
      scaleKey: 'Fs_minor', pace: 9.6,
    }),
    chords: [
      { symbol: 'F♯m', roman: 'i', scaleKey: 'Fs_minor', scaleLabel: 'F♯ Minor', midi: [42, 49, 54, 57], elevation: 28, durationMs: 9600 },
      { symbol: 'Dmaj7', roman: 'VImaj7', scaleKey: 'Fs_minor', scaleLabel: 'F♯ Minor', midi: [38, 49, 54, 61], elevation: 54, durationMs: 9600 },
      { symbol: 'C♯sus4', roman: 'Vsus4', scaleKey: 'Fs_minor', scaleLabel: 'F♯ Minor', midi: [37, 49, 54, 56], elevation: 44, durationMs: 9600 },
      { symbol: 'Bm9', roman: 'iv9', scaleKey: 'Fs_minor', scaleLabel: 'F♯ Minor', midi: [35, 47, 54, 61], elevation: 36, durationMs: 9600 },
      { symbol: 'E6', roman: 'VII6', scaleKey: 'Fs_minor', scaleLabel: 'F♯ Minor', midi: [40, 47, 52, 61], elevation: 62, durationMs: 9600 },
      { symbol: 'F♯m(add9)', roman: 'i(add9)', scaleKey: 'Fs_minor', scaleLabel: 'F♯ Minor', midi: [42, 49, 54, 56], elevation: 32, durationMs: 9600 },
    ],
  },
  {
    id: 'study-atomos',
    title: 'Atomos I',
    artist: 'A Winged Victory for the Sullen',
    album: 'Atomos',
    accent: '#d6b376',
    summary: 'Re-amped church chamber strings (cello, viola & French horn) weeping through slow suspensions + sparse piano drops.',
    howItWorks: 'Four-voice legato cello/viola/horn chorale swelling inside a warm church vault with occasional distant high felt-piano droplets.',
    bpm: 58,
    params: studyParams({
      droneMix: 0.92, pianoMix: 0.34, malletMix: 0.0, clarinetMix: 0.1, pluckMix: 0.0, subMix: 0.72,
      airMix: 0.16, attack: 3.8, release: 8.6, brightness: 0.42, detune: 10, formant: 0.56, felt: 0.3, foley: 0.18,
      reverbSpace: 'cathedral', reverbMix: 0.74, shimmer: 0.24, tapeWow: 0.26, echoMix: 0.22, warmth: 0.54,
      scaleKey: 'D_dorian', pace: 8.8,
    }),
    chords: [
      { symbol: 'Dm(add9)', roman: 'i(add9)', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [38, 50, 57, 64], elevation: 42, durationMs: 8800 },
      { symbol: 'B♭maj7', roman: 'VImaj7', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [34, 50, 57, 65], elevation: 64, durationMs: 8800 },
      { symbol: 'Fadd9', roman: 'III(add9)', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [41, 53, 60, 67], elevation: 76, durationMs: 8800 },
      { symbol: 'Csus2', roman: 'VIIsus2', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [36, 50, 55, 62], elevation: 58, durationMs: 8800 },
      { symbol: 'Gm9', roman: 'iv9', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [43, 50, 58, 65], elevation: 46, durationMs: 8800 },
      { symbol: 'Asus4', roman: 'Vsus4', scaleKey: 'D_dorian', scaleLabel: 'D Dorian', midi: [45, 52, 57, 62], elevation: 50, durationMs: 8800 },
    ],
  },
  {
    id: 'study-taco-de-macque',
    title: 'Taco DE Macque',
    artist: 'The Dead Texan',
    album: 'The Dead Texan',
    accent: '#c99b7a',
    summary: 'Warm dusty vintage upright piano with open left-hand fifths, tender rubato melody & hazy tape cello.',
    howItWorks: 'Slow, deeply human rubato piano phrasing — 2-note open left hand + quiet singing melody resting inside dusty analog tape wobble.',
    bpm: 64,
    params: studyParams({
      droneMix: 0.44, pianoMix: 0.88, malletMix: 0.0, clarinetMix: 0.08, pluckMix: 0.0, subMix: 0.46,
      airMix: 0.28, attack: 3.4, release: 7.4, brightness: 0.3, detune: 12, formant: 0.34, felt: 0.22, hammer: 0.44, foley: 0.48,
      reverbSpace: 'hall', reverbMix: 0.6, shimmer: 0.14, tapeWow: 0.48, echoMix: 0.24, warmth: 0.68,
      scaleKey: 'F_minor', pace: 7.4,
    }),
    chords: [
      { symbol: 'Fm(add9)', roman: 'i(add9)', scaleKey: 'F_minor', scaleLabel: 'F Minor', midi: [41, 48, 56, 60], elevation: 38, durationMs: 7400 },
      { symbol: 'D♭maj7', roman: 'VImaj7', scaleKey: 'F_minor', scaleLabel: 'F Minor', midi: [37, 48, 56, 61], elevation: 62, durationMs: 7400 },
      { symbol: 'A♭add9', roman: 'III(add9)', scaleKey: 'F_minor', scaleLabel: 'F Minor', midi: [44, 51, 58, 63], elevation: 72, durationMs: 7400 },
      { symbol: 'E♭sus2', roman: 'VIIsus2', scaleKey: 'F_minor', scaleLabel: 'F Minor', midi: [39, 46, 53, 58], elevation: 54, durationMs: 7400 },
      { symbol: 'B♭m7', roman: 'iv7', scaleKey: 'F_minor', scaleLabel: 'F Minor', midi: [34, 46, 53, 60], elevation: 34, durationMs: 7400 },
      { symbol: 'Cm7', roman: 'v7', scaleKey: 'F_minor', scaleLabel: 'F Minor', midi: [36, 48, 55, 58], elevation: 44, durationMs: 7400 },
    ],
  },
];

export function getSongStudyById(id: string): SongStudyDef | null {
  return SONG_STUDIES.find((s) => s.id === id) ?? null;
}

/**
 * Deterministic, groove-accurate note arrangement for each Song Study bar.
 * Zero random formulaic rolls — every timing and velocity is shaped specifically for that track's feel!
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

  switch (study.id) {
    case 'study-first-sleep': {
      // Spacious, hypnotic 102 BPM Solaris floating rubber-mallet steelpan + muted marimba motif
      const eighth = (60 / study.bpm / 2) * 1000; // ~288ms
      const rootHi = at(1) + 12;
      const mid = at(2) + 12;
      const top = at(3) + 12;
      const lowPulse = at(0) + 12;

      // 16 eighth-note slots = 2 bars of floating, glassy liquid droplets (no busy clatter!)
      const pattern: Array<{ slot: number; midi: number; vel: number }> = [
        { slot: 0, midi: lowPulse, vel: 0.44 },
        { slot: 0, midi: mid, vel: 0.48 },
        { slot: 1.5, midi: top, vel: 0.42 },
        { slot: 3, midi: rootHi, vel: 0.46 },
        { slot: 4.5, midi: mid, vel: 0.36 },
        { slot: 6, midi: top, vel: 0.44 },
        { slot: 8, midi: lowPulse, vel: 0.42 },
        { slot: 8, midi: rootHi, vel: 0.44 },
        { slot: 9.5, midi: top, vel: 0.4 },
        { slot: 11, midi: mid, vel: 0.45 },
        { slot: 12.5, midi: rootHi, vel: 0.35 },
        { slot: 14, midi: mid, vel: 0.4 },
      ];
      for (const hit of pattern) {
        const t = Math.round(hit.slot * eighth + 50);
        if (t < dur - 180) {
          ev.push({
            timeMs: t,
            voice: 'mallet',
            midi: hit.midi > 77 ? hit.midi - 12 : hit.midi,
            velocity: hit.vel,
          });
        }
      }
      return ev;
    }

    case 'study-bless-morning': {
      // Helios: warm singing chorus/slide electric guitar melody + gentle flowing accompaniment + soft dusty pulse
      const eighth = (60 / study.bpm / 2) * 1000; // ~365.8ms
      const bass = at(0) < 40 ? at(0) + 12 : at(0);
      const mid1 = at(1);
      const mid2 = at(2);
      const leadAnchor = at(3);

      // 1. Gentle continuous fingerpicked electric guitar accompaniment (16 eighth-note slots = 2 bars)
      const arpNotes = [bass, mid2, mid1, mid2, bass, mid1, mid2, mid1];
      for (let slot = 0; slot < 16; slot++) {
        const t = Math.round(slot * eighth + 30);
        if (t >= dur - 200) break;
        if (slot % 8 !== 7) {
          ev.push({
            timeMs: t,
            voice: 'pluck',
            midi: arpNotes[slot % arpNotes.length],
            velocity: slot % 4 === 0 ? 0.44 : 0.32,
            swelled: false,
          });
        }
        // Soft dusty muffled Helios lo-fi tape pulse on beats 1, 2.5, 3 (subtle warmth, not a loud beat)
        if (slot % 8 === 0 || slot % 8 === 3) {
          ev.push({ timeMs: t, voice: 'pulse', midi: 36, velocity: slot % 8 === 0 ? 0.34 : 0.22 });
        } else if (slot % 8 === 4) {
          ev.push({ timeMs: t, voice: 'pulse', midi: 42, velocity: 0.26 }); // soft brushed snare grain
        }
      }

      // 2. Singing nostalgic slide/chorus guitar melody (long sustained notes with expressive pitch-slide!)
      const melContours: Array<Array<{ beat: number; offset: number; bend?: number; vel: number }>> = [
        [
          { beat: 0.5, offset: 0, bend: -2, vel: 0.68 },
          { beat: 3.5, offset: 2, vel: 0.6 },
          { beat: 5.5, offset: 0, bend: 2, vel: 0.56 },
        ],
        [
          { beat: 1.0, offset: 2, bend: 0, vel: 0.64 },
          { beat: 4.0, offset: -2, vel: 0.58 },
          { beat: 6.0, offset: 0, vel: 0.52 },
        ],
      ];
      const phrase = melContours[barIndex % melContours.length];
      for (const n of phrase) {
        const t = Math.round(n.beat * eighth * 2);
        if (t < dur - 600) {
          const pitch = Math.min(72, Math.max(54, leadAnchor + n.offset));
          ev.push({
            timeMs: t,
            voice: 'pluck',
            midi: pitch,
            velocity: n.vel,
            swelled: true,
            bendFromMidi: n.bend !== undefined ? pitch + n.bend : undefined,
          });
        }
      }
      return ev;
    }

    case 'study-impermanence': {
      // Joep Beving: continuous liquid 16th-note felt upright ripples (~163ms) + deep held bass octave!
      const stepMs = (60 / study.bpm / 4) * 1000; // ~163ms
      const bass = at(0) < 36 ? at(0) + 12 : at(0);
      ev.push({ timeMs: 25, voice: 'piano', midi: bass, velocity: 0.58 });
      ev.push({ timeMs: 55, voice: 'piano', midi: bass + 12, velocity: 0.42 });

      const ripple = [at(1) + 12, at(2) + 12, at(3) + 12, at(2) + 12, at(3) + 12, at(1) + 12].map((p) =>
        p > 74 ? p - 12 : p < 50 ? p + 12 : p
      );
      let t = 80;
      let i = 0;
      while (t < dur - 140) {
        // Human wrist breathing dynamics across each 6-note wave
        const wave = 0.72 + 0.28 * Math.sin((i / 6) * Math.PI);
        const accent = i % 6 === 0 ? 1.12 : 0.88;
        ev.push({
          timeMs: Math.round(t),
          voice: 'piano',
          midi: ripple[i % ripple.length],
          velocity: Math.min(0.62, 0.36 * wave * accent),
        });
        t += stepMs;
        i++;
      }
      return ev;
    }

    case 'study-pei': {
      // Hammock Columbus: pure slow zero-attack volume-pedal guitar swells blooming into cloud!
      const swellNotes = [at(1) + 12, at(2) + 12, at(3) + 12].map((p) => (p > 72 ? p - 12 : p < 48 ? p + 12 : p));
      ev.push({ timeMs: 120, voice: 'pluck', midi: swellNotes[0], velocity: 0.62, swelled: true });
      ev.push({ timeMs: 1850, voice: 'pluck', midi: swellNotes[1], velocity: 0.56, swelled: true });
      ev.push({ timeMs: 4200, voice: 'pluck', midi: swellNotes[2], velocity: 0.52, swelled: true });
      if (barIndex % 2 === 1) {
        ev.push({ timeMs: 6400, voice: 'pluck', midi: swellNotes[0], velocity: 0.44, swelled: true });
      }
      return ev;
    }

    case 'study-dont-bother': {
      // Stars of the Lid: PURE unbroken glacial brass/string/organ ocean — ZERO percussive notes!
      return ev;
    }

    case 'study-catherine': {
      // Robyn Miller Riven: deep vocal choir + sparse echoing cavern hand chimes + solo breathy clarinet lament
      const hi1 = at(3) + 12 > 76 ? at(3) : at(3) + 12;
      const hi2 = at(2) + 12 > 76 ? at(2) : at(2) + 12;
      ev.push({ timeMs: 750, voice: 'chime', midi: hi1, velocity: 0.52 });
      ev.push({ timeMs: 4900, voice: 'chime', midi: hi2, velocity: 0.42 });
      if (barIndex % 2 === 0) {
        ev.push({ timeMs: 2200, voice: 'clarinet', midi: at(3), velocity: 0.62 });
      } else {
        ev.push({ timeMs: 3100, voice: 'clarinet', midi: at(2), velocity: 0.56 });
        ev.push({ timeMs: 6300, voice: 'clarinet', midi: at(3), velocity: 0.48 });
      }
      return ev;
    }

    case 'study-atomos': {
      // AWVFTS: lush 4-part chamber string choir + sparse distant poignant felt piano droplets
      if (barIndex % 2 === 0) {
        ev.push({ timeMs: 1600, voice: 'piano', midi: at(3) + 12, velocity: 0.42 });
        ev.push({ timeMs: 5400, voice: 'piano', midi: at(2) + 12, velocity: 0.34 });
      } else {
        ev.push({ timeMs: 2900, voice: 'piano', midi: at(3) + 12, velocity: 0.38 });
      }
      return ev;
    }

    case 'study-taco-de-macque': {
      // The Dead Texan: slow dusty rubato upright piano (2-note open LH + tender lyrical RH melody)
      const lhRoot = at(0) < 40 ? at(0) + 12 : at(0);
      const lhFifth = at(1);
      ev.push({ timeMs: 40, voice: 'piano', midi: lhRoot, velocity: 0.56 });
      ev.push({ timeMs: 190, voice: 'piano', midi: lhFifth, velocity: 0.42 });

      const melHi = at(3) + 12 > 76 ? at(3) : at(3) + 12;
      const melMid = at(2) + 12 > 76 ? at(2) : at(2) + 12;
      if (barIndex % 2 === 0) {
        ev.push({ timeMs: 1550, voice: 'piano', midi: melHi, velocity: 0.48 });
        ev.push({ timeMs: 3250, voice: 'piano', midi: melMid, velocity: 0.42 });
        ev.push({ timeMs: 5150, voice: 'piano', midi: melHi - 2, velocity: 0.36 });
      } else {
        ev.push({ timeMs: 2100, voice: 'piano', midi: melMid, velocity: 0.45 });
        ev.push({ timeMs: 4600, voice: 'piano', midi: melHi, velocity: 0.38 });
      }
      return ev;
    }
  }

  return ev;
}
