import type {
  ReverbSpace,
  ScaleKey,
  SessionArcChapter,
  SessionScope,
  SynthParams,
  ToneMood,
  VoiceAdapterInfo,
  VoiceKey,
  WorldDef,
} from './types';

export interface DryVoiceMeta {
  key: VoiceKey;
  label: string;
  short: string;
  color: string;
  hint: string;
}

/** 10 transparent color-coded Instrument Voices — every background instrument exposed as a live slider! */
export const DRY_VOICES: DryVoiceMeta[] = [
  { key: 'droneMix', label: 'Strings & Tremolo', short: 'Strings', color: '#d6b376', hint: 'Cello, viola, high violins & bowed tremolo' },
  { key: 'pianoMix', label: 'Felt Piano', short: 'Piano', color: '#e6d5b8', hint: 'Close felt upright piano & key-bed foley' },
  { key: 'malletMix', label: 'Steelpan', short: 'Steelpan', color: '#7fc8d6', hint: 'Warm rubber-mallet Solaris tenor steel drum' },
  { key: 'xyloMix', label: 'Wood Xylophone', short: 'Wood Xylo', color: '#c79b6b', hint: 'Dry hollow rosewood xylophone & marimba' },
  { key: 'bellMix', label: 'Metallic Bar & Bells', short: 'Metal Bar', color: '#a8b9d9', hint: 'Warm-distorted Solaris bar, vibraphone & chimes' },
  { key: 'choirMix', label: 'Synth Choir', short: 'Choir', color: '#b49cd9', hint: 'Ethereal vocal formant Ooh/Aah cavern synth choir' },
  { key: 'clarinetMix', label: 'Tape Clarinet', short: 'Clarinet', color: '#7ab8b2', hint: 'Breathy woodwind swells & tape echo' },
  { key: 'pluckMix', label: 'Guitar & Harp', short: 'Guitar', color: '#d99270', hint: 'Clean studio guitar, volume swells & harp' },
  { key: 'subMix', label: 'Harmonium & Sub', short: 'Harmonium', color: '#8c9fc4', hint: 'Full-stop organ, free-reed whine & deep sub' },
  { key: 'percMix', label: 'Deep Percussion', short: 'Deep Perc', color: '#87c49a', hint: 'Synthesized resonant cavern drums & low tom' },
];

export interface ToneMoodSpec {
  id: ToneMood;
  label: string;
  short: string;
  description: string;
  preferredScales: ScaleKey[];
  accent: string;
}

export const TONE_MOODS: ToneMoodSpec[] = [
  {
    id: 'auto',
    label: 'Auto Evolve',
    short: 'Auto',
    description: 'Thoughtfully drifts across melancholic, bittersweet, and weightless tones as the session unfolds.',
    preferredScales: ['D_dorian', 'Bb_minor', 'A_minor', 'Eb_lydian', 'F_minor', 'G_aeolian'],
    accent: '#d6b376',
  },
  {
    id: 'melancholic',
    label: 'Deep Melancholy',
    short: 'Melancholy',
    description: 'Natural minor with open 9ths — quiet ache and emotional gravity (Richter, Beving, AWVFTS).',
    preferredScales: ['Bb_minor', 'F_minor', 'C_minor'],
    accent: '#8c9fc4',
  },
  {
    id: 'bittersweet',
    label: 'Bittersweet Glow',
    short: 'Bittersweet',
    description: 'Minor warmth opened by a sunlit lift — nostalgic tape memories (O’Halloran, Goldmund, Helios).',
    preferredScales: ['D_dorian', 'G_aeolian', 'A_minor'],
    accent: '#d6b376',
  },
  {
    id: 'weightless',
    label: 'Weightless Orbital',
    short: 'Weightless',
    description: 'Dreamlike Lydian & Maj7 clouds — floating, spacious, serene yet lonely (Solaris, Columbus, SotL).',
    preferredScales: ['Eb_lydian', 'D_dorian'],
    accent: '#7fc8d6',
  },
  {
    id: 'shadowed',
    label: 'Shadowed Mystery',
    short: 'Shadowed',
    description: 'Deep hollow fifths and slow dark minor pedals — cavernous & ancient (Riven, Wiltzie, Dead Texan).',
    preferredScales: ['Fs_minor', 'F_minor', 'C_minor'],
    accent: '#7b9da8',
  },
  {
    id: 'nostalgic',
    label: 'Warm Blanket',
    short: 'Warm',
    description: 'Soft domestic minor-9th & major-7th sway with breathing room (Bing & Ruth, Western Skies Motel).',
    preferredScales: ['A_minor', 'G_aeolian', 'D_dorian'],
    accent: '#d99270',
  },
];

const BASE_PARAMS: SynthParams = {
  source: 'hybrid',
  droneMix: 0.65,
  pianoMix: 0.45,
  malletMix: 0.0,
  xyloMix: 0.0,
  bellMix: 0.0,
  choirMix: 0.0,
  clarinetMix: 0.0,
  pluckMix: 0.0,
  subMix: 0.5,
  percMix: 0.0,
  airMix: 0.22,
  attack: 3.0,
  release: 6.8,
  brightness: 0.44,
  detune: 10,
  formant: 0.5,
  motion: 0.5,
  felt: 0.3,
  hammer: 0.28,
  foley: 0.28,
  reverbSpace: 'cathedral',
  reverbMix: 0.64,
  shimmer: 0.24,
  tapeWow: 0.28,
  echoMix: 0.24,
  warmth: 0.48,
  toneMood: 'auto',
  scaleKey: 'D_dorian',
  evolveKeys: true,
  allowedChords: [],
  pace: 8.2,
  silence: 0.24,
  master: 0.74,
};

function makeParams(overrides: Partial<SynthParams>): SynthParams {
  return { ...BASE_PARAMS, ...overrides, allowedChords: [...(overrides.allowedChords ?? [])] };
}

/**
 * Six Curated Album Soundworlds derived directly from the user's 5 Spotify playlists.
 * Each World contains 3 internal Recipes ("movements/tracks") that Auto Drift slowly
 * breathes through over several minutes before organically shifting to a neighboring World.
 */
export const WORLDS: WorldDef[] = [
  {
    id: 'cathedral-strings',
    name: 'Cathedral Strings',
    short: 'Cathedral',
    accent: '#d6b376',
    subtitle: 'Re-amped church strings & floating felt motifs',
    lineage: 'A Winged Victory for the Sullen · Max Richter · Dustin O’Halloran',
    blueprint: 'Chamber cello & viola swells braided with soft felt upright phrases inside a stone vault.',
    defaultTone: 'melancholic',
    defaultScale: 'D_dorian',
    neighbors: ['midnight-felt', 'tape-clarinet', 'orbital-steelpan'],
    recipes: [
      {
        id: 'vault-swell',
        name: 'Vault Swell',
        tagline: 'Lush strings & floating felt upright',
        params: makeParams({
          droneMix: 0.78, pianoMix: 0.54, malletMix: 0.04, clarinetMix: 0.14, pluckMix: 0.0, subMix: 0.58,
          attack: 3.4, release: 7.4, brightness: 0.44, formant: 0.52, felt: 0.32, foley: 0.28,
          reverbSpace: 'cathedral', reverbMix: 0.68, shimmer: 0.26, tapeWow: 0.28, echoMix: 0.24, warmth: 0.48,
          scaleKey: 'D_dorian', pace: 8.4, silence: 0.22,
        }),
      },
      {
        id: 'elegiac-quintet',
        name: 'Elegiac Quintet',
        tagline: 'Focused Richter string choir & hall clarity',
        params: makeParams({
          droneMix: 0.88, pianoMix: 0.3, malletMix: 0.0, clarinetMix: 0.1, pluckMix: 0.0, subMix: 0.66,
          attack: 2.2, release: 5.2, brightness: 0.54, formant: 0.66, detune: 8, felt: 0.44, foley: 0.18,
          reverbSpace: 'hall', reverbMix: 0.54, shimmer: 0.1, tapeWow: 0.14, echoMix: 0.14, warmth: 0.38,
          scaleKey: 'Bb_minor', pace: 5.8, silence: 0.14,
        }),
      },
      {
        id: 'floating-motifs',
        name: 'Floating Motifs',
        tagline: 'Piano-forward dust & cathedral shimmer',
        params: makeParams({
          droneMix: 0.48, pianoMix: 0.78, malletMix: 0.12, clarinetMix: 0.08, pluckMix: 0.14, subMix: 0.42,
          attack: 2.8, release: 7.8, brightness: 0.4, formant: 0.44, felt: 0.26, foley: 0.42,
          reverbSpace: 'cathedral', reverbMix: 0.7, shimmer: 0.34, tapeWow: 0.32, echoMix: 0.3, warmth: 0.52,
          scaleKey: 'D_dorian', pace: 7.6, silence: 0.28,
        }),
      },
    ],
  },
  {
    id: 'orbital-steelpan',
    name: 'Orbital Steelpan',
    short: 'Solaris',
    accent: '#7fc8d6',
    subtitle: 'Hammered steelpan droplets, bowed metal & zero-gravity clouds',
    lineage: 'Cliff Martinez (Solaris) · Hammock (Columbus) · Stars of the Lid',
    blueprint: 'Soft rubber-mallet steelpan + bowed vibraphone sustain washing into silver stereo echo & infinite cloud.',
    defaultTone: 'weightless',
    defaultScale: 'Eb_lydian',
    neighbors: ['cathedral-strings', 'shadowed-vault', 'sunlit-memory'],
    recipes: [
      {
        id: 'first-sleep',
        name: 'First Sleep',
        tagline: 'Warm rubber-mallet steelpan, muted metallic bar & bowed glass',
        params: makeParams({
          droneMix: 0.46, pianoMix: 0.06, malletMix: 0.88, bellMix: 0.48, clarinetMix: 0.04, pluckMix: 0.0, subMix: 0.52,
          attack: 3.4, release: 7.6, brightness: 0.38, formant: 0.48, felt: 0.24, foley: 0.0,
          reverbSpace: 'hall', reverbMix: 0.46, shimmer: 0.22, tapeWow: 0.16, echoMix: 0.34, warmth: 0.5,
          scaleKey: 'Eb_lydian', pace: 7.4, silence: 0.0,
        }),
      },
      {
        id: 'zero-gravity-haze',
        name: 'Zero-Gravity Haze',
        tagline: 'Glacial bowed shimmer & distant pan echoes',
        params: makeParams({
          droneMix: 0.86, pianoMix: 0.08, malletMix: 0.48, bellMix: 0.34, choirMix: 0.24, clarinetMix: 0.12, pluckMix: 0.0, subMix: 0.58,
          attack: 6.2, release: 10.6, brightness: 0.44, formant: 0.6, detune: 13, felt: 0.3, foley: 0.04,
          reverbSpace: 'infinite', reverbMix: 0.82, shimmer: 0.44, tapeWow: 0.36, echoMix: 0.38, warmth: 0.48,
          scaleKey: 'Eb_lydian', pace: 13.0, silence: 0.26,
        }),
      },
      {
        id: 'distant-horizon',
        name: 'Distant Horizon',
        tagline: 'Steelpan, soft piano & plucked glass ripples',
        params: makeParams({
          droneMix: 0.44, pianoMix: 0.44, malletMix: 0.7, bellMix: 0.36, clarinetMix: 0.0, pluckMix: 0.34, subMix: 0.36,
          attack: 3.2, release: 7.8, brightness: 0.56, formant: 0.68, felt: 0.46, foley: 0.14,
          reverbSpace: 'cathedral', reverbMix: 0.72, shimmer: 0.42, tapeWow: 0.26, echoMix: 0.42, warmth: 0.4,
          scaleKey: 'D_dorian', pace: 7.8, silence: 0.24,
        }),
      },
    ],
  },
  {
    id: 'midnight-felt',
    name: 'Midnight Felt',
    short: 'Felt',
    accent: '#e6d5b8',
    subtitle: 'Close felt upright, rippling arpeggios & warm organ',
    lineage: 'Joep Beving · Goldmund · Dustin O’Halloran · Philip Glass',
    blueprint: 'Intimate felt upright with key-bed foley, hypnotic rippling arpeggios (Impermanence), and warm cello/organ bed (Sometimes / Noumenon).',
    defaultTone: 'melancholic',
    defaultScale: 'A_minor',
    neighbors: ['cathedral-strings', 'sunlit-memory', 'tape-clarinet'],
    recipes: [
      {
        id: 'quiet-room',
        name: 'Quiet Room',
        tagline: 'Intimate felt upright, soft phrasing & wood breath',
        params: makeParams({
          droneMix: 0.14, pianoMix: 0.94, malletMix: 0.0, clarinetMix: 0.0, pluckMix: 0.08, subMix: 0.22,
          attack: 0.9, release: 3.8, brightness: 0.26, detune: 5, formant: 0.32, felt: 0.22, hammer: 0.62, foley: 0.78,
          reverbSpace: 'room', reverbMix: 0.36, shimmer: 0.02, tapeWow: 0.14, echoMix: 0.08, warmth: 0.54,
          scaleKey: 'A_minor', pace: 6.8, silence: 0.36,
        }),
      },
      {
        id: 'rippling-felt',
        name: 'Rippling Felt',
        tagline: 'Hypnotic muted felt-piano arpeggios (Impermanence / Midwayer)',
        params: makeParams({
          droneMix: 0.24, pianoMix: 0.9, malletMix: 0.0, clarinetMix: 0.0, pluckMix: 0.18, subMix: 0.28,
          attack: 1.4, release: 4.2, brightness: 0.28, detune: 6, formant: 0.34, felt: 0.24, hammer: 0.56, foley: 0.66,
          reverbSpace: 'hall', reverbMix: 0.44, shimmer: 0.06, tapeWow: 0.18, echoMix: 0.18, warmth: 0.56,
          scaleKey: 'A_minor', pace: 5.4, silence: 0.16,
        }),
      },
      {
        id: 'candlelight-cello',
        name: 'Candlelight Organ',
        tagline: 'Warm upright cradled by quiet pipe organ & cello (Sometimes / Noumenon)',
        params: makeParams({
          droneMix: 0.56, pianoMix: 0.78, malletMix: 0.0, clarinetMix: 0.14, pluckMix: 0.0, subMix: 0.62,
          attack: 2.6, release: 5.8, brightness: 0.3, detune: 7, formant: 0.26, felt: 0.24, hammer: 0.46, foley: 0.54,
          reverbSpace: 'hall', reverbMix: 0.52, shimmer: 0.1, tapeWow: 0.2, echoMix: 0.14, warmth: 0.58,
          scaleKey: 'Bb_minor', pace: 7.2, silence: 0.26,
        }),
      },
    ],
  },
  {
    id: 'tape-clarinet',
    name: 'Tape Clarinet',
    short: 'Clarinet',
    accent: '#7ab8b2',
    subtitle: 'Breathy tape-delayed clarinet choir & minimal piano',
    lineage: 'Bing & Ruth · Brian McBride · Stars of the Lid',
    blueprint: 'Soft concert clarinet sustains washed through analog tape echo, paired with pulsing felt piano & sub weight.',
    defaultTone: 'nostalgic',
    defaultScale: 'G_aeolian',
    neighbors: ['cathedral-strings', 'midnight-felt', 'shadowed-vault'],
    recipes: [
      {
        id: 'golden-age-haze',
        name: 'Golden Age Haze',
        tagline: 'Breathy clarinet swells + soft felt piano',
        params: makeParams({
          droneMix: 0.36, pianoMix: 0.6, malletMix: 0.0, clarinetMix: 0.84, pluckMix: 0.06, subMix: 0.54,
          attack: 2.8, release: 6.6, brightness: 0.38, detune: 11, formant: 0.42, felt: 0.26, foley: 0.38,
          reverbSpace: 'hall', reverbMix: 0.64, shimmer: 0.18, tapeWow: 0.46, echoMix: 0.38, warmth: 0.62,
          scaleKey: 'G_aeolian', pace: 7.4, silence: 0.26,
        }),
      },
      {
        id: 'slow-drift-choir',
        name: 'Slow Drift Choir',
        tagline: 'Pure clarinet & cello cloud with heavy tape sag',
        params: makeParams({
          droneMix: 0.72, pianoMix: 0.18, malletMix: 0.04, choirMix: 0.28, clarinetMix: 0.78, pluckMix: 0.0, subMix: 0.66,
          attack: 5.0, release: 9.4, brightness: 0.32, detune: 15, formant: 0.36, felt: 0.2, foley: 0.12,
          reverbSpace: 'cathedral', reverbMix: 0.74, shimmer: 0.26, tapeWow: 0.54, echoMix: 0.36, warmth: 0.68,
          scaleKey: 'F_minor', pace: 11.2, silence: 0.28,
        }),
      },
      {
        id: 'tape-memory',
        name: 'Tape Memory',
        tagline: 'Intimate piano pulse & distant clarinet breath',
        params: makeParams({
          droneMix: 0.24, pianoMix: 0.78, malletMix: 0.0, clarinetMix: 0.56, pluckMix: 0.2, subMix: 0.38,
          attack: 2.0, release: 5.4, brightness: 0.4, detune: 9, formant: 0.48, felt: 0.3, foley: 0.5,
          reverbSpace: 'hall', reverbMix: 0.56, shimmer: 0.14, tapeWow: 0.42, echoMix: 0.32, warmth: 0.58,
          scaleKey: 'D_dorian', pace: 6.4, silence: 0.24,
        }),
      },
    ],
  },
  {
    id: 'sunlit-memory',
    name: 'Sunlit Memory',
    short: 'Sunlit',
    accent: '#d99270',
    subtitle: 'Clean chorus electric guitar, volume swells & warm tape keys',
    lineage: 'Helios · Hammock · Western Skies Motel · Goldmund',
    blueprint: 'Clean hollow-body electric guitar through stereo modulated chorus & volume swells + nostalgic felt piano + warm tape haze.',
    defaultTone: 'bittersweet',
    defaultScale: 'D_dorian',
    neighbors: ['midnight-felt', 'orbital-steelpan', 'cathedral-strings'],
    recipes: [
      {
        id: 'morning-pluck',
        name: 'Morning Guitar',
        tagline: 'Warm fingerpicked clean electric guitar, chorus swells & hazy felt upright',
        params: makeParams({
          droneMix: 0.34, pianoMix: 0.72, malletMix: 0.14, clarinetMix: 0.08, pluckMix: 0.84, subMix: 0.32,
          attack: 2.0, release: 5.4, brightness: 0.44, detune: 9, formant: 0.5, felt: 0.36, foley: 0.46,
          reverbSpace: 'hall', reverbMix: 0.56, shimmer: 0.18, tapeWow: 0.42, echoMix: 0.36, warmth: 0.62,
          scaleKey: 'D_dorian', pace: 6.4, silence: 0.24,
        }),
      },
      {
        id: 'amber-horizon',
        name: 'Amber Horizon',
        tagline: 'Acoustic pluck floating on warm string clouds',
        params: makeParams({
          droneMix: 0.68, pianoMix: 0.38, malletMix: 0.22, clarinetMix: 0.16, pluckMix: 0.72, subMix: 0.46,
          attack: 3.4, release: 7.2, brightness: 0.48, detune: 11, formant: 0.56, felt: 0.38, foley: 0.26,
          reverbSpace: 'cathedral', reverbMix: 0.66, shimmer: 0.28, tapeWow: 0.38, echoMix: 0.34, warmth: 0.58,
          scaleKey: 'Eb_lydian', pace: 8.2, silence: 0.22,
        }),
      },
      {
        id: 'warm-blanket',
        name: 'Warm Blanket',
        tagline: 'Cozy felt piano, gentle pluck & dusty room air',
        params: makeParams({
          droneMix: 0.28, pianoMix: 0.84, malletMix: 0.08, clarinetMix: 0.18, pluckMix: 0.54, subMix: 0.36,
          attack: 1.8, release: 5.0, brightness: 0.36, detune: 8, formant: 0.42, felt: 0.28, foley: 0.56,
          reverbSpace: 'room', reverbMix: 0.46, shimmer: 0.1, tapeWow: 0.46, echoMix: 0.28, warmth: 0.66,
          scaleKey: 'G_aeolian', pace: 6.8, silence: 0.3,
        }),
      },
    ],
  },
  {
    id: 'shadowed-vault',
    name: 'Shadowed Vault',
    short: 'Shadowed',
    accent: '#8c9fc4',
    subtitle: 'Subterranean synth choir, rosewood xylophone & deep cavern drums',
    lineage: 'Robyn Miller (Riven) · Adam Wiltzie · The Dead Texan · Tim Hecker',
    blueprint: 'Ethereal vocal formant synth choir + hollow rosewood xylophone + deep cavern percussion & brooding cello.',
    defaultTone: 'shadowed',
    defaultScale: 'F_minor',
    neighbors: ['tape-clarinet', 'orbital-steelpan', 'cathedral-strings'],
    recipes: [
      {
        id: 'subterranean-pedal',
        name: 'Subterranean Pedal',
        tagline: 'Heavy cello/sub gravity, ethereal choir & aged tape sag',
        params: makeParams({
          droneMix: 0.84, pianoMix: 0.06, malletMix: 0.0, choirMix: 0.34, clarinetMix: 0.22, pluckMix: 0.0, subMix: 0.86,
          airMix: 0.38, attack: 5.4, release: 9.6, brightness: 0.22, detune: 18, formant: 0.16, felt: 0.12, foley: 0.1,
          reverbSpace: 'cathedral', reverbMix: 0.74, shimmer: 0.18, tapeWow: 0.6, echoMix: 0.36, warmth: 0.74,
          scaleKey: 'F_minor', pace: 12.0, silence: 0.3,
        }),
      },
      {
        id: 'cavern-chimes',
        name: 'Cavern Chimes',
        tagline: 'Riven synth choir, rosewood xylophone & deep cavern drums',
        params: makeParams({
          droneMix: 0.38, pianoMix: 0.0, malletMix: 0.0, xyloMix: 0.72, bellMix: 0.42, choirMix: 0.76, clarinetMix: 0.36, pluckMix: 0.0, subMix: 0.68, percMix: 0.48,
          airMix: 0.26, attack: 4.4, release: 8.8, brightness: 0.3, detune: 14, formant: 0.24, felt: 0.2, foley: 0.0,
          reverbSpace: 'infinite', reverbMix: 0.78, shimmer: 0.28, tapeWow: 0.32, echoMix: 0.56, warmth: 0.6,
          scaleKey: 'Fs_minor', pace: 10.6, silence: 0.28,
        }),
      },
      {
        id: 'misty-passage',
        name: 'Misty Passage',
        tagline: 'Shadowed clarinet, synth choir & deep cello floor',
        params: makeParams({
          droneMix: 0.72, pianoMix: 0.16, malletMix: 0.0, bellMix: 0.28, choirMix: 0.52, clarinetMix: 0.64, pluckMix: 0.0, subMix: 0.76,
          airMix: 0.28, attack: 4.2, release: 8.6, brightness: 0.24, detune: 14, formant: 0.2, felt: 0.18, foley: 0.14,
          reverbSpace: 'infinite', reverbMix: 0.78, shimmer: 0.26, tapeWow: 0.48, echoMix: 0.36, warmth: 0.68,
          scaleKey: 'C_minor', pace: 10.4, silence: 0.0,
        }),
      },
    ],
  },
  {
    id: 'minimalist-organ',
    name: 'Minimalist Organ',
    short: 'Organ',
    accent: '#b6a3d1',
    subtitle: 'Architectural pipe organ pedals, chamber strings & slow pulse',
    lineage: 'Greg Haines · Max Richter · Philip Glass · Joep Beving (Noumenon)',
    blueprint: 'Sustained church pipe organ manuals & deep pedal weight braided with disciplined chamber strings and solemn felt accents.',
    defaultTone: 'melancholic',
    defaultScale: 'Bb_minor',
    neighbors: ['cathedral-strings', 'shadowed-vault', 'midnight-felt'],
    recipes: [
      {
        id: 'noumenon-pedal',
        name: 'Noumenon Pedal',
        tagline: 'Solemn quiet pipe organ, deep sub pedal & dark cello',
        params: makeParams({
          droneMix: 0.76, pianoMix: 0.24, malletMix: 0.0, clarinetMix: 0.14, pluckMix: 0.0, subMix: 0.94,
          airMix: 0.16, attack: 3.6, release: 7.8, brightness: 0.28, detune: 8, formant: 0.26, felt: 0.22, foley: 0.2,
          reverbSpace: 'cathedral', reverbMix: 0.72, shimmer: 0.14, tapeWow: 0.18, echoMix: 0.16, warmth: 0.62,
          scaleKey: 'Bb_minor', pace: 8.8, silence: 0.0,
        }),
      },
      {
        id: 'caden-cotard',
        name: 'Caden Cotard',
        tagline: 'Warm French horn, cello chorale & church organ bloom',
        params: makeParams({
          droneMix: 0.9, pianoMix: 0.12, malletMix: 0.0, clarinetMix: 0.2, pluckMix: 0.0, subMix: 0.82,
          airMix: 0.18, attack: 4.4, release: 9.2, brightness: 0.34, detune: 11, formant: 0.32, felt: 0.24, foley: 0.1,
          reverbSpace: 'cathedral', reverbMix: 0.76, shimmer: 0.2, tapeWow: 0.24, echoMix: 0.2, warmth: 0.58,
          scaleKey: 'F_minor', pace: 9.4, silence: 0.0,
        }),
      },
      {
        id: 'glass-pulse',
        name: 'Glass Pulse',
        tagline: 'Steady architectural felt ripples over pipe organ foundation',
        params: makeParams({
          droneMix: 0.54, pianoMix: 0.84, malletMix: 0.0, clarinetMix: 0.08, pluckMix: 0.0, subMix: 0.74,
          airMix: 0.12, attack: 2.0, release: 5.2, brightness: 0.38, detune: 7, formant: 0.44, felt: 0.3, foley: 0.44,
          reverbSpace: 'hall', reverbMix: 0.54, shimmer: 0.08, tapeWow: 0.14, echoMix: 0.16, warmth: 0.5,
          scaleKey: 'C_minor', pace: 5.4, silence: 0.0,
        }),
      },
    ],
  },
  {
    id: 'dusty-salon',
    name: 'Dusty Salon',
    short: 'Salon',
    accent: '#c99b7a',
    subtitle: 'Tape-warped upright piano, guitar volume clouds & warm vinyl air',
    lineage: 'The Dead Texan · Hammock · Dustin O’Halloran · Balmorhea',
    blueprint: 'Nostalgic analog-tape salon piano and zero-attack chorused electric guitar clouds drifting through dusty room warmth.',
    defaultTone: 'nostalgic',
    defaultScale: 'F_minor',
    neighbors: ['sunlit-memory', 'midnight-felt', 'tape-clarinet'],
    recipes: [
      {
        id: 'taco-salon',
        name: 'Taco Salon',
        tagline: 'Rubato dusty upright piano & hazy varispeed cello',
        params: makeParams({
          droneMix: 0.46, pianoMix: 0.86, malletMix: 0.0, clarinetMix: 0.1, pluckMix: 0.12, subMix: 0.44,
          airMix: 0.28, attack: 3.2, release: 7.2, brightness: 0.3, detune: 12, formant: 0.36, felt: 0.22, foley: 0.52,
          reverbSpace: 'hall', reverbMix: 0.6, shimmer: 0.14, tapeWow: 0.48, echoMix: 0.26, warmth: 0.68,
          scaleKey: 'F_minor', pace: 7.4, silence: 0.0,
        }),
      },
      {
        id: 'volume-cloud',
        name: 'Volume Cloud',
        tagline: 'Zero-attack chorused electric guitar swells in infinite fog',
        params: makeParams({
          droneMix: 0.62, pianoMix: 0.08, malletMix: 0.0, clarinetMix: 0.12, pluckMix: 0.86, subMix: 0.66,
          airMix: 0.18, attack: 4.8, release: 10.2, brightness: 0.4, detune: 12, formant: 0.5, felt: 0.28, foley: 0.04,
          reverbSpace: 'infinite', reverbMix: 0.84, shimmer: 0.46, tapeWow: 0.32, echoMix: 0.46, warmth: 0.58,
          scaleKey: 'Eb_lydian', pace: 9.2, silence: 0.0,
        }),
      },
      {
        id: 'late-polaroid',
        name: 'Late Polaroid',
        tagline: 'Intimate guitar arpeggios, felt keys & warm tape wobble',
        params: makeParams({
          droneMix: 0.34, pianoMix: 0.62, malletMix: 0.0, clarinetMix: 0.16, pluckMix: 0.74, subMix: 0.42,
          airMix: 0.26, attack: 2.2, release: 5.8, brightness: 0.36, detune: 10, formant: 0.44, felt: 0.26, foley: 0.42,
          reverbSpace: 'room', reverbMix: 0.48, shimmer: 0.14, tapeWow: 0.52, echoMix: 0.36, warmth: 0.7,
          scaleKey: 'A_minor', pace: 6.4, silence: 0.0,
        }),
      },
    ],
  },
];

export function getWorldById(id: string): WorldDef {
  return WORLDS.find((w) => w.id === id) ?? WORLDS[0];
}

const REVERB_ORDER: ReverbSpace[] = ['room', 'hall', 'cathedral', 'infinite'];

/**
 * Smooth cosine-eased parameter interpolation between two SynthParams snapshots.
 * Used for multi-minute organic sound drift across Recipes and Album Worlds with zero jumps.
 */
export function blendSynthParams(
  a: SynthParams,
  b: SynthParams,
  rawT: number,
  options?: { lockDryVoices?: boolean; keepSource?: SynthParams['source']; keepMaster?: number }
): SynthParams {
  const clamped = Math.max(0, Math.min(1, rawT));
  const t = 0.5 - 0.5 * Math.cos(Math.PI * clamped);
  const lerp = (x: number, y: number) => x + (y - x) * t;

  const lockDry = options?.lockDryVoices ?? false;
  const spIdx = Math.round(lerp(REVERB_ORDER.indexOf(a.reverbSpace), REVERB_ORDER.indexOf(b.reverbSpace)));
  const reverbSpace = REVERB_ORDER[Math.max(0, Math.min(3, spIdx))];

  return {
    source: options?.keepSource ?? a.source,
    droneMix: lockDry ? a.droneMix : lerp(a.droneMix, b.droneMix),
    pianoMix: lockDry ? a.pianoMix : lerp(a.pianoMix, b.pianoMix),
    malletMix: lockDry ? a.malletMix : lerp(a.malletMix, b.malletMix),
    xyloMix: lockDry ? a.xyloMix : lerp(a.xyloMix, b.xyloMix),
    bellMix: lockDry ? a.bellMix : lerp(a.bellMix, b.bellMix),
    choirMix: lockDry ? a.choirMix : lerp(a.choirMix, b.choirMix),
    clarinetMix: lockDry ? a.clarinetMix : lerp(a.clarinetMix, b.clarinetMix),
    pluckMix: lockDry ? a.pluckMix : lerp(a.pluckMix, b.pluckMix),
    subMix: lockDry ? a.subMix : lerp(a.subMix, b.subMix),
    percMix: lockDry ? a.percMix : lerp(a.percMix, b.percMix),
    airMix: lerp(a.airMix, b.airMix),
    attack: lerp(a.attack, b.attack),
    release: lerp(a.release, b.release),
    brightness: lerp(a.brightness, b.brightness),
    detune: lerp(a.detune, b.detune),
    formant: lerp(a.formant, b.formant),
    motion: lerp(a.motion, b.motion),
    felt: lerp(a.felt, b.felt),
    hammer: lerp(a.hammer, b.hammer),
    foley: lerp(a.foley, b.foley),
    reverbSpace,
    reverbMix: lerp(a.reverbMix, b.reverbMix),
    shimmer: lerp(a.shimmer, b.shimmer),
    tapeWow: lerp(a.tapeWow, b.tapeWow),
    echoMix: lerp(a.echoMix, b.echoMix),
    warmth: lerp(a.warmth, b.warmth),
    toneMood: a.toneMood,
    scaleKey: clamped < 0.5 ? a.scaleKey : b.scaleKey,
    evolveKeys: a.evolveKeys,
    allowedChords: [...a.allowedChords],
    pace: lerp(a.pace, b.pace),
    silence: lerp(a.silence, b.silence),
    master: options?.keepMaster ?? a.master,
  };
}

const META_PHASES = [
  'Dusk Arrival',
  'Deep Immersion',
  'Luminous Drift',
  'Midnight Reflection',
  'Quiet Afterglow',
];

let chapterUid = 1;

/**
 * Plans a multi-album listening Session arc (30 min – 2+ hours) starting from `startWorldId`.
 */
export function buildSessionMetaArc(
  startWorldId: string,
  scope: SessionScope,
  chapters = 5,
  rng: () => number = Math.random
): SessionArcChapter[] {
  const out: SessionArcChapter[] = [];
  let cur = getWorldById(startWorldId);

  for (let i = 0; i < chapters; i++) {
    const durationMin = 12 + Math.floor(rng() * 9);
    out.push({
      uid: `chap-${chapterUid++}-${i}`,
      worldId: cur.id,
      worldName: cur.name,
      worldShort: cur.short,
      accent: cur.accent,
      metaPhase: META_PHASES[i % META_PHASES.length],
      durationMin,
      tone: cur.defaultTone,
    });

    if (scope === 'stay') {
      continue;
    }
    if (scope === 'nearby') {
      const candidates = cur.neighbors
        .map((nid) => getWorldById(nid))
        .filter((w) => w.id !== cur.id);
      if (candidates.length > 0) {
        cur = candidates[Math.floor(rng() * candidates.length)];
      }
    } else {
      const others = WORLDS.filter((w) => w.id !== cur.id);
      cur = others[Math.floor(rng() * others.length)];
    }
  }
  return out;
}

/** Studio 320kbps sample attributions (100% CC0-1.0 & Public Domain) and DSP modules. */
export const VOICE_CREDITS: VoiceAdapterInfo[] = [
  {
    id: 'hybrid-felt',
    name: 'Knight Felt Upright Piano',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 · Versilian VCSL (Simon Dalzell / Ivy Audio)',
    notes: '9 close player-mic pianissimo zones (320kbps stereo) with dynamic felt damping, human micro-rubato phrasing, and mechanical key-bed/pedal foley.',
  },
  {
    id: 'hybrid-strings',
    name: 'Chamber Cello, Viola, High Violins, French Horn & Re-Amped Harmonium',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 · Versilian Studios VSCO-2-CE & VCSL',
    notes: '17 cello, viola & soaring violin section zones, 5 French horn zones, 7 full-stop Renaissance organ & open pedal zones, 5 vibrating metal free-reed harmonium whine zones, and 6 quiet pipe organ zones (320kbps stereo).',
  },
  {
    id: 'hybrid-clarinet',
    name: 'Concert Clarinet & Vocal-Formant Choir',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 · Versilian Studios VSCO-2-CE + Formant Choir DSP',
    notes: '5 long-sustain concert clarinet zones paired with velvety parallel vowel-formant choir swells for Bing & Ruth, Max Richter, and Riven.',
  },
  {
    id: 'hybrid-steelpan-vibe',
    name: 'Studio Steel Drum, Vibraphone, Rosewood Xylophone, Marimba, Glockenspiel & Glass',
    kind: 'hybrid-sample-live',
    license: 'Public Domain (Unlicense) jlearman.SteelDrum + CC0-1.0 Versilian VCSL',
    notes: '7 rubber-mallet tenor steel drum zones, 6 Hard-Mallet Vibraphone zones (warm low-passed midrange metallic saturation), 5 dry Rosewood Xylophone zones (Riven cavern wood percussion), 6 Outrigger Marimba, 5 Glockenspiel, 4 Hand Chimes, 5 Bowed Vibraphone, and 4 Bowed Wine Glass zones.',
  },
  {
    id: 'hybrid-eguitar',
    name: 'Clean Ambient Electric Guitar & Concert Harp',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 · Karoryfer Samples (Emilyguitar) & VSCO-2-CE',
    notes: '7 clean studio electric guitar zones routed through modulated stereo chorus & dark tape echo for Helios and Hammock volume-swell textures.',
  },
  {
    id: 'worklet-dsp',
    name: 'Zero-Crackle Audio-Thread Shimmer & Analog Space',
    kind: 'synthesis',
    license: 'AudioWorklet Granular Shimmer & Dual-Convolver DSP (MIT)',
    notes: 'Off-main-thread 4-grain shimmer, pop-free dual-convolver reverb crossfading, smooth cancelAndHold voice ramps, brickwall ±0.94 limiter, and 1s silent pause.',
  },
];
