export type ReverbSpace = 'room' | 'hall' | 'cathedral' | 'infinite';

export type EngineSource = 'hybrid' | 'synth';

export type ToneMood =
  | 'auto'
  | 'melancholic'
  | 'bittersweet'
  | 'weightless'
  | 'shadowed'
  | 'nostalgic';

export type SessionScope = 'stay' | 'nearby' | 'journey';

export type ScaleKey =
  | 'Bb_minor'
  | 'A_minor'
  | 'F_minor'
  | 'D_dorian'
  | 'Eb_lydian'
  | 'C_minor'
  | 'G_aeolian'
  | 'Fs_minor';

export type VoiceKey =
  | 'droneMix'
  | 'pianoMix'
  | 'malletMix'
  | 'xyloMix'
  | 'bellMix'
  | 'choirMix'
  | 'clarinetMix'
  | 'pluckMix'
  | 'subMix'
  | 'percMix';

export interface SynthParams {
  /** Active voice source: Hybrid CC0 Micro-Samples + Synth bus, or Pure Web Audio Synthesis. */
  source: EngineSource;

  // 10 Transparent Color-Coded Instrument Voices (0..1)
  /** Bowed Chamber Strings (Cello, Viola, High Violins & Bowed Tremolo). */
  droneMix: number;
  /** Close-miked Felt Upright Piano. */
  pianoMix: number;
  /** Solaris Mellow Rubber-Mallet Tenor Steelpan. */
  malletMix: number;
  /** Dry Hollow Rosewood Xylophone & Marimba (Moiety Caves / Riven). */
  xyloMix: number;
  /** Warm-Distorted Metallic Bar, Vibraphone & Crystalline Chimes (Solaris). */
  bellMix: number;
  /** Multi-Formant Vocal Synth Choir (Ooh/Aah Cavern & Cathedral Pad). */
  choirMix: number;
  /** Breathy Concert Clarinet (Bing & Ruth / Riven). */
  clarinetMix: number;
  /** Clean Studio Electric Guitar & Concert Harp (Hammock / Dead Texan). */
  pluckMix: number;
  /** Full-Stop Harmonium, Free-Reed Whine, Pipe Organ & Sub Bass. */
  subMix: number;
  /** Synthesized Deep Cavern Percussion & Membrane Drums (Riven). */
  percMix: number;
  /** Room Air / Tape Floor (0..1). */
  airMix: number;

  // Bowed Drone / String Ensemble Shaping
  /** Attack swell time in seconds (0.05..10). */
  attack: number;
  /** Release tail time in seconds (0.6..14). */
  release: number;
  /** 0..1 brightness (low-pass / felt cutoff). */
  brightness: number;
  /** Detune spread in cents (2..26). */
  detune: number;
  /** Formant blend: 0 = dark cello, 0.5 = viola/chamber, 1 = airy violin. */
  formant: number;
  /** Bow pressure / gentle motion modulation (0..1). */
  motion: number;

  // Felt Piano Shaping
  /** 0 = heavy soft felt, 1 = slightly open upright. */
  felt: number;
  /** Subtle mechanical hammer thump / wood presence (0..1). */
  hammer: number;
  /** Close-miked mechanical key-bed, damper release & pedal foley (0..1). */
  foley: number;

  // Wet Ingredients — Space, Shimmer & Analog Tape
  reverbSpace: ReverbSpace;
  reverbMix: number;
  /** AudioWorklet granular pitch-shifted octave/fifth shimmer fed into the reverb tail (0..1). */
  shimmer: number;
  /** Vintage tape wow & flutter pitch sag (0..1). */
  tapeWow: number;
  /** Stereo darkened tape echo feedback mix (0..1). */
  echoMix: number;
  /** Soft tape saturation warmth (0..1). */
  warmth: number;

  // Harmony, Tone & Evolution
  toneMood: ToneMood;
  scaleKey: ScaleKey;
  /** When true (default), harmony organically modulates through related keys over time. */
  evolveKeys: boolean;
  /** Optional subset of chord indices (0..7) permitted in auto-evolution; empty = all chords allowed. */
  allowedChords: number[];
  /** Average chord duration in seconds (3.2..18). */
  pace: number;
  /** 0..1 tendency to leave quiet breathing room / sparse voicings. */
  silence: number;
  /** Master output level (0..1). */
  master: number;
}

export interface RecipeDef {
  id: string;
  name: string;
  tagline: string;
  /** Recipe overrides merged into the active world's base sound. */
  params: SynthParams;
}

export interface WorldDef {
  id: string;
  name: string;
  short: string;
  accent: string;
  subtitle: string;
  lineage: string;
  blueprint: string;
  defaultTone: Exclude<ToneMood, 'auto'>;
  defaultScale: ScaleKey;
  /** Adjacent / tangential worlds the Session naturally drifts toward. */
  neighbors: string[];
  /** 3 internal movement recipes ("tracks" inside the album world). */
  recipes: RecipeDef[];
}

export interface SessionArcChapter {
  uid: string;
  worldId: string;
  worldName: string;
  worldShort: string;
  accent: string;
  metaPhase: string;
  durationMin: number;
  tone: Exclude<ToneMood, 'auto'>;
}

export interface ArtistPreset {
  id: string;
  name: string;
  short: string;
  x: number;
  y: number;
  accent: string;
  subtitle: string;
  lineage: string;
  blueprint: string;
  confidence: 'Highest' | 'High' | 'Hybrid Live';
  productionNotes: string;
  harmonicNotes: string;
  params: SynthParams;
}

export interface SavedPatch {
  id: string;
  name: string;
  worldId?: string;
  x?: number;
  y?: number;
  params: SynthParams;
  savedAt: number;
}

export interface ChordDef {
  id: string;
  roman: string;
  symbol: string;
  /** Plain-English emotional title (primary UI label). */
  feeling: string;
  /** Plain-English harmonic pull (secondary hint). */
  pull: string;
  /** Visual direction indicator (◎, ↗, ↘, ⟶, ✦). */
  dir: string;
  /** Emotional lift / openness height (0..100) for the Elevation Curve graph. */
  elevation: number;
  label: string;
  theoryRole: string;
  midi: number[];
}

export interface PlannedChordStep {
  uid: string;
  scaleKey: ScaleKey;
  scaleLabel: string;
  chordIndex: number;
  roman: string;
  symbol: string;
  feeling: string;
  pull: string;
  dir: string;
  elevation: number;
  label: string;
  theoryRole: string;
  midi: number[];
  isSilence: boolean;
  isModulation: boolean;
}

export interface VoiceAdapterInfo {
  id: string;
  name: string;
  kind: 'synthesis' | 'hybrid-sample-live' | 'hybrid-sample-planned';
  license: string;
  notes: string;
}
