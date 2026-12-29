export type ReverbSpace = 'room' | 'hall' | 'cathedral' | 'infinite';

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
  | 'percMix'
  // one instrument each: what a world of the listener's own is made with
  | 'stringMix'
  | 'hornMix'
  | 'metalMix'
  | 'glassMix'
  | 'voiceMix'
  | 'synthMix'
  | 'organMix'
  | 'reedMix'
  | 'bassMix';

/** The colour of the harmony: 'song' leaves the chords as they are, the others move them into that mode. */
export type ChordMode = 'song' | 'major' | 'lydian' | 'mixolydian' | 'dorian' | 'minor' | 'phrygian';
/** How the chords move: as in the song, about 12 seconds each, or changing over one low note that stays. */
export type ChordWalk = 'song' | 'slow' | 'pedal';

export interface SynthParams {
  // Families of instruments. Worlds saved before Dec 29 hold droneMix, bellMix, choirMix and
  // subMix; they move the whole family, as they always did. New worlds use the single ones below.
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
  stringMix: number;
  hornMix: number;
  metalMix: number;
  glassMix: number;
  voiceMix: number;
  synthMix: number;
  organMix: number;
  reedMix: number;
  bassMix: number;
  /** Room Air / Tape Floor (0..1). */
  airMix: number;

  // Bowed Drone / String Ensemble Shaping
  /** Attack swell time in seconds (0.05..10). */
  attack: number;
  /** Release tail time in seconds (0.6..14). */
  release: number;
  /** 0..1 brightness (low-pass / felt cutoff). */
  brightness: number;
  /** Bow pressure / gentle motion modulation (0..1). */
  motion: number;

  // Felt Piano Shaping
  /** 0.5 = as tuned, higher = softer and darker. */
  felt: number;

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
  mode: ChordMode;
  walk: ChordWalk;
  toneMood: ToneMood;
  scaleKey: ScaleKey;
  /** When true the key follows the music; when false it stays where it is. */
  evolveKeys: boolean;
  /** Average chord duration in seconds (3.2..18). */
  pace: number;
  /** Master output level (0..1). */
  master: number;
}

export interface RecipeDef {
  id: string;
  name: string;
  tagline: string;
  /** The songs this place lies between, and how close it is to each. */
  blend: Record<string, number>;
  /** Sliders that differ from the plain blend. */
  with?: Partial<SynthParams>;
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

export interface SavedPatch {
  id: string;
  name: string;
  worldId?: string;
  x?: number;
  y?: number;
  params: SynthParams;
  savedAt: number;
}

export interface PlannedChordStep {
  uid: string;
  /** Name of the key it belongs to, such as "A minor". */
  key: string;
  roman: string;
  /** Built from the notes that sound (naming.ts). */
  symbol: string;
  /** The same without the added colours, for small labels: Fmaj7(♯11,13) becomes Fmaj7. */
  short?: string;
  /** Pitch classes that sound, bass first, 0 = C. */
  notes: number[];
  bass: number;
  /** 0..100: how bright the harmony is, by its place on the circle of fifths around the key. */
  elevation: number;
  /** The same notes laid out from the bass up. */
  midi: number[];
  seconds: number;
  isModulation: boolean;
}

export interface VoiceAdapterInfo {
  id: string;
  name: string;
  kind: 'synthesis' | 'hybrid-sample-live' | 'hybrid-sample-planned';
  license: string;
  notes: string;
}
