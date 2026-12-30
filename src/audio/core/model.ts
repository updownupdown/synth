/**
 * The vocabulary of the sound engine: what a piece of music is made of.
 *
 * A song is not a chord loop. It is a handful of independent layers (a pulse, a stepping
 * bass, a held string bed, a sweep of air) that share a room and a tonal centre and move
 * at their own speeds. Everything here is plain numbers, so two songs can be blended and
 * a search can tune them against measurements.
 */
import type { VoiceKey } from '../types';

/** Held sounds, played from seamless spectral loops. */
export type HeldInstrument =
  | 'strings' | 'violins' | 'horn' | 'organ' | 'reed' | 'clarinet' | 'glass' | 'bowed'
  | 'choir' | 'saw' | 'hollow' | 'warm';
/** Struck and plucked sounds, played from recordings. */
export type StruckInstrument =
  | 'piano' | 'pan' | 'marimba' | 'wood' | 'bar' | 'glock' | 'chime' | 'guitar' | 'harp' | 'log';
/** Sounds made from scratch. */
export type MadeInstrument = 'sub' | 'drum' | 'air' | 'synth';
export type Instrument = HeldInstrument | StruckInstrument | MadeInstrument;

/** What one player does: a figure in `slots` even beats that takes `every` seconds to come round. */
export interface HandSpec {
  /** The beat never bends to fit a chord: a short chord gets the first part of the figure. */
  steady?: boolean;
  /** Every second beat is struck however quiet it is, and the ones between fill in evenly. */
  even?: boolean;
  every: number;
  slots: number;
  /** For every beat, how often something low, in the middle and high is struck there (0..1). */
  fill: number[][];
  /** How faithfully the figure is repeated, 0..1. */
  keep: number;
  /** How much quieter the lowest notes are struck (under D3), in dB. */
  soft?: number;
  /** How freely time bends, 0 = strictly even. */
  free: number;
  /**
   * The figure written out, for music that lives by its pattern: [beat, band 0 low / 1 middle / 2 high, height in the band 0..1, joins after this many rounds].
   * Left out, a figure is invented.
   */
  set?: Array<[number, number, number, number?]>;
  /** When the round has come home, the figure stops for its last turn and lets the harmony ring. */
  breathe?: boolean;
  /** The tune by itself: below it only a low note where the harmony turns. */
  alone?: boolean;
  /** The tune: its range, the part of the time it is heard, and how many notes an idea has. */
  /**
   * `round`, where the harmonies come in a fixed order: one tune for the whole round, and what each time round gets of it.
   * 0 = the figure alone, 1 = only the arrivals, 2 = all of it, 3 = all of it with a second voice. `bar` = seconds from one arrival to the next.
   */
  tune?: { lo: number; hi: number; share: number; notes: [number, number]; round?: number[]; bar?: number };
}

/** How a layer behaves in time. */
export type Role =
  | 'drone' // a few held notes that change one at a time
  | 'pad' // a chord held as it is: notes the next chord shares stay, the others step to the nearest
  | 'swell' // the whole layer breathes in and out together
  | 'bass' // one low note per harmony, optionally re-struck
  | 'run' // quick quiet notes that wander up and down the harmony in small steps
  | 'pulse' // short notes on a steady grid; each pitch keeps its own cycle
  | 'chords' // struck chords with loose inner notes
  | 'line' // a sparse, newly made melody
  | 'hand' // one player: bass, a figure that comes round, and a tune over it now and then
  | 'hits' // drums
  | 'roll' // now and then a run of strikes on one piece of wood, climbing a little, louder and then gone
  | 'air'; // noise that drifts

export interface Layer {
  /** For the roles 'swell' and 'drone': bows that overlap, so the part never stops and starts. */
  legato?: boolean;
  /** For the role 'bass': at most this share of the time, and at most so many seconds on end. An upper limit, taken from the song's record. */
  budget?: { share: number; stay: number };
  /** For the role 'hand'. */
  hand?: HandSpec;
  /** For the role 'hand', and for a player with `breaths`: how much is going on, 0..1. More notes, a wider reach and a firmer touch come with it. */
  press?: number;
  /** For the role 'swell': one player who has to breathe. A phrase of a few notes, then a rest of so many seconds. `press` makes phrases longer and rests shorter. */
  breaths?: { notes: number; rest: number };
  /** Its held notes may lie a semitone against each other. Without it they keep apart. */
  rub?: boolean;
  id: string;
  inst: Instrument;
  role: Role;
  /** Level in dB. */
  level: number;
  /** Lowest and highest note. */
  lo: number;
  hi: number;
  /** Notes sounding together, or pitches in the pulse. */
  voices: number;
  /** Seconds: note hold, swell period, chord spacing or time between hits. */
  every: number;
  /** Seconds per grid step, for pulses and re-struck basses (0 = none). */
  step: number;
  /** 0..1 how often optional notes happen. */
  busy: number;
  /** For pulses: steps in a bar. The pattern of a bar is then written once and every bar plays it whole. */
  bar?: number;
  /** True when the notes follow the harmony; false when they stay on the home notes. */
  follow: boolean;
  /** Seconds. */
  attack: number;
  release: number;
  /** Low-pass corner in Hz, and how far it opens with loudness (octaves). */
  cut: number;
  open: number;
  /** Amplitude movement inside each note: speed in Hz and depth 0..1. */
  waver: number;
  depth: number;
  /** Roughness 0..1: the uneven flutter of bows, breath and worn tape inside a held note. */
  grit: number;
  /** 0 = centre, 1 = fully spread. */
  width: number;
  /** Sends, 0..1.5. */
  room: number;
  echo: number;
  /** Saturation 0..1. */
  drive: number;
  /** Instrument-specific colour 0..1 (second harmonic of the sub, noise in the drum, sweep of the air). */
  colour: number;
  /** For the synth: loudness of each partial in dB, the first one 0. This is its whole tone. For a drum: the same for a drumhead struck by hand. */
  tone?: number[];
  /** For the synth: how far its oscillators are spread, in cents. The slow beating is their doing. */
  beat?: number;
  /** Every note comes in this many semitones off and settles over this many seconds, as a blown pipe does. */
  slide?: { from: number; sec: number };
  /** 0..1: noise of bow, breath or felt inside the notes. It fills the gaps between their overtones and is silent when they are. */
  bow?: number;
  /** Pumped by hand: seconds for one stroke in and out, how much the tone gives with it (0..1), and how much of the air itself is heard (dB under the notes). */
  pump?: { every: number; give: number; air: number };
}

export interface Space {
  /** Reverb time at mid frequencies, seconds. */
  decay: number;
  /** 0.4..1.6 size of the room. */
  size: number;
  /** Corner above which the tail dies faster, Hz. */
  damp: number;
  /** Low-end reverb time multiplier 0.3..1.6. */
  low: number;
  /** Return level in dB. */
  level: number;
  /** How wide the room is: 0 = mono, 1 = fully spread. */
  width: number;
  /** Octave-up glow fed back into the room, 0..1. */
  shimmer: number;
  /** Echo time in seconds and feedback 0..0.9. */
  echoTime: number;
  echoBack: number;
}

export interface Tape {
  /** Tone in dB: shelf at 95 Hz, bells at 240, 700 and 2200 Hz, shelf at 5.2 kHz, bell at 3.6 kHz. */
  eq: number[];
  /** Loudness of the difference between left and right, 1 = unchanged, up to 2 for very wide records. */
  side: number;
  /** The same by region, in dB: below 200 Hz, to 700 Hz, to 2.5 kHz, above. Keeps a bass centred under wide strings. */
  sides: number[];
  /** Pitch drift 0..1 and saturation 0..1. */
  wow: number;
  drive: number;
  /** Tape noise in dB below the music (-90 = none). */
  hiss: number;
}

export interface Chord {
  /** Bass note and upper notes, semitones above home. They need not belong to the scale. */
  bass: number;
  notes: number[];
  weight?: number;
  /** How long it usually stays. Without it, the harmony's `hold` decides. */
  sec?: number;
  /** A bass that steps under notes that hold is one harmony, not several: its notes and their seconds, going round while the chord lasts. */
  figure?: Array<{ bass: number; sec: number }>;
  /** Which chord tends to come next: a share for each chord of the list. */
  to?: number[];
}

export interface Harmony {
  /** Pitch class of the home note, 0 = C. */
  tonic: number;
  /** Semitones above the home note that melodies and passing notes use. */
  scale: number[];
  /** Notes that fixed layers sit on, as semitones above home. */
  home: number[];
  chords: Chord[];
  /** Seconds a harmony lasts, shortest to longest. */
  hold: [number, number];
  /** The chords come round in their own order and keep to the clock. */
  loop?: boolean;
}

/**
 * How the whole sound swells and falls back together, phrase by phrase. Many of the songs do
 * this far more than their single parts do, and it is what makes held notes sound played.
 */
export interface Breath {
  /** Seconds from one swell to the next. */
  every: number;
  /** How far the sound falls back between them, dB. */
  depth: number;
  /** Where in the phrase it is at its fullest, 0..1. */
  rise: number;
  /** 0 = like a clock, 1 = every phrase a different length and depth. */
  loose: number;
  /** How much of it each register takes: lows, low middle, high middle, highs. */
  share: number[];
}

/** One such phrase on the engine's clock. */
export interface Phrase { t: number; len: number; depth: number; rise: number; share: number[] }

export interface Scene {
  name: string;
  /** Seconds the scene lasts when a song plays through. */
  dur: number;
  /** Keep to `dur` even when it is short, because it is one round of the harmonies. */
  exact?: boolean;
  /** Layer ids that sound here, with a level offset in dB. */
  on: Record<string, number>;
  /** Tone of this part against the rest of the song, dB in the six tone bands. */
  eq?: number[];
  harmony?: Partial<Harmony>;
}

export interface Song {
  id: string;
  harmony: Harmony;
  layers: Layer[];
  space: Space;
  tape: Tape;
  breath?: Breath;
  scenes: Scene[];
}

/** Which slider in the app owns which instrument. */
export const FAMILY: Record<Instrument, VoiceKey> = {
  strings: 'droneMix', violins: 'droneMix', horn: 'droneMix',
  piano: 'pianoMix',
  pan: 'malletMix', marimba: 'malletMix',
  wood: 'xyloMix', log: 'xyloMix',
  bar: 'bellMix', glock: 'bellMix', chime: 'bellMix', glass: 'bellMix', bowed: 'bellMix',
  choir: 'choirMix', saw: 'choirMix', hollow: 'choirMix', warm: 'choirMix', synth: 'choirMix',
  clarinet: 'clarinetMix',
  guitar: 'pluckMix', harp: 'pluckMix',
  organ: 'subMix', reed: 'subMix', sub: 'subMix',
  drum: 'percMix', air: 'percMix',
};

/** The same, one slider for each instrument, for worlds of the listener's own. */
export const KIND: Record<Instrument, VoiceKey> = {
  ...FAMILY, strings: 'stringMix', violins: 'stringMix', horn: 'hornMix',
  bar: 'metalMix', glock: 'metalMix', chime: 'metalMix', bowed: 'metalMix', glass: 'glassMix',
  choir: 'voiceMix', saw: 'synthMix', hollow: 'synthMix', warm: 'synthMix', synth: 'synthMix',
  organ: 'organMix', reed: 'reedMix', sub: 'bassMix',
};

export const HELD: ReadonlySet<Instrument> = new Set<Instrument>([
  'strings', 'violins', 'horn', 'organ', 'reed', 'clarinet', 'glass', 'bowed', 'choir', 'saw', 'hollow', 'warm', 'synth',
]);

/** Something for the audio thread to play. Times are seconds on the engine's own clock. */
export interface Note {
  t: number;
  slot: number;
  midi: number;
  vel: number;
  /** Seconds before release begins. */
  dur: number;
  /** Overrides for this note only. */
  attack?: number;
  release?: number;
}

export const dbToGain = (db: number): number => Math.pow(10, db / 20);

export function mulberry(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
