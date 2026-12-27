export type ReverbSpace = 'room' | 'hall' | 'cathedral' | 'infinite';

export type EngineSource = 'hybrid' | 'synth';

export type ScaleKey =
  | 'Bb_minor'
  | 'A_minor'
  | 'F_minor'
  | 'D_dorian'
  | 'Eb_lydian'
  | 'C_minor'
  | 'G_aeolian'
  | 'Fs_minor';

export interface SynthParams {
  /** Active voice source: Hybrid CC0 Micro-Samples + Synth bus, or Pure Web Audio Synthesis. */
  source: EngineSource;

  // Voices (0..1)
  droneMix: number;
  pianoMix: number;
  /** Solaris-style hammered steelpan / metallic mallet resonance (0..1). */
  malletMix: number;
  subMix: number;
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

  // Space, Shimmer & Analog Tape
  reverbSpace: ReverbSpace;
  reverbMix: number;
  /** Granular pitch-shifted octave/fifth shimmer fed into the reverb tail (0..1). */
  shimmer: number;
  /** Vintage tape wow & flutter pitch sag (0..1). */
  tapeWow: number;
  /** Stereo darkened tape echo feedback mix (0..1). */
  echoMix: number;
  /** Soft tape saturation warmth (0..1). */
  warmth: number;

  // Harmony & Generative Pacing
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

export interface ArtistPreset {
  id: string;
  name: string;
  short: string;
  /** Normalized 2D coordinates on the Soundworld X–Y pad (0..1). */
  x: number;
  y: number;
  accent: string;
  subtitle: string;
  /** Subtle musical lineage references credited in the Notes tab. */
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
  x: number;
  y: number;
  params: SynthParams;
  savedAt: number;
}

export interface ChordDef {
  id: string;
  roman: string;
  symbol: string;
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
