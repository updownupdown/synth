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

/** 6 color-coded Instrument Voices shared across Radar, Sliders, World Cards, and Visualizers. */
export const DRY_VOICES: DryVoiceMeta[] = [
  { key: 'droneMix', label: 'Strings & Horn', short: 'Strings', color: '#d6b376', hint: 'Cello, viola & French horn swells' },
  { key: 'pianoMix', label: 'Felt Piano', short: 'Piano', color: '#e6d5b8', hint: 'Close felt upright' },
  { key: 'malletMix', label: 'Solaris Steelpan', short: 'Steelpan', color: '#7fc8d6', hint: 'Steelpan, bowed vibe & glass' },
  { key: 'clarinetMix', label: 'Tape Clarinet', short: 'Clarinet', color: '#7ab8b2', hint: 'Breathy woodwind choir' },
  { key: 'pluckMix', label: 'Muted Pluck', short: 'Pluck', color: '#d99270', hint: 'Soft acoustic harp/guitar' },
  { key: 'subMix', label: 'Sub Tape', short: 'Sub', color: '#8c9fc4', hint: 'Deep cello & tape weight' },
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
  clarinetMix: 0.0,
  pluckMix: 0.0,
  subMix: 0.5,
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
        tagline: 'Foreground Solaris steelpan pulse, bowed glass & silver echo',
        params: makeParams({
          droneMix: 0.36, pianoMix: 0.14, malletMix: 0.92, clarinetMix: 0.06, pluckMix: 0.08, subMix: 0.42,
          attack: 3.6, release: 8.6, brightness: 0.66, formant: 0.68, felt: 0.52, foley: 0.06,
          reverbSpace: 'infinite', reverbMix: 0.72, shimmer: 0.44, tapeWow: 0.2, echoMix: 0.54, warmth: 0.34,
          scaleKey: 'Eb_lydian', pace: 8.4, silence: 0.18,
        }),
      },
      {
        id: 'zero-gravity-haze',
        name: 'Zero-Gravity Haze',
        tagline: 'Glacial bowed shimmer & distant pan echoes',
        params: makeParams({
          droneMix: 0.86, pianoMix: 0.08, malletMix: 0.48, clarinetMix: 0.12, pluckMix: 0.0, subMix: 0.58,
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
          droneMix: 0.44, pianoMix: 0.44, malletMix: 0.7, clarinetMix: 0.0, pluckMix: 0.34, subMix: 0.36,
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
    subtitle: 'Close-miked felt upright, wooden foley & deliberate silence',
    lineage: 'Joep Beving · Goldmund · Dustin O’Halloran · Philip Glass',
    blueprint: 'Player-mic Knight upright draped in felt, tactile damper & pedal foley, intimate wooden room.',
    defaultTone: 'melancholic',
    defaultScale: 'A_minor',
    neighbors: ['cathedral-strings', 'sunlit-memory', 'tape-clarinet'],
    recipes: [
      {
        id: 'quiet-room',
        name: 'Quiet Room',
        tagline: 'Solo close-miked felt upright & wood breath',
        params: makeParams({
          droneMix: 0.12, pianoMix: 0.94, malletMix: 0.0, clarinetMix: 0.0, pluckMix: 0.08, subMix: 0.2,
          attack: 0.9, release: 3.8, brightness: 0.28, detune: 5, formant: 0.32, felt: 0.2, hammer: 0.62, foley: 0.8,
          reverbSpace: 'room', reverbMix: 0.34, shimmer: 0.02, tapeWow: 0.14, echoMix: 0.08, warmth: 0.52,
          scaleKey: 'A_minor', pace: 5.8, silence: 0.38,
        }),
      },
      {
        id: 'candlelight-cello',
        name: 'Candlelight Cello',
        tagline: 'Felt upright cradled by low warm cellos',
        params: makeParams({
          droneMix: 0.52, pianoMix: 0.82, malletMix: 0.0, clarinetMix: 0.12, pluckMix: 0.0, subMix: 0.44,
          attack: 2.4, release: 5.4, brightness: 0.34, detune: 7, formant: 0.28, felt: 0.24, hammer: 0.48, foley: 0.62,
          reverbSpace: 'hall', reverbMix: 0.48, shimmer: 0.08, tapeWow: 0.2, echoMix: 0.14, warmth: 0.54,
          scaleKey: 'Bb_minor', pace: 6.6, silence: 0.28,
        }),
      },
      {
        id: 'stillness-and-air',
        name: 'Stillness & Air',
        tagline: 'Unhurried felt droplets & muted harp harmonics',
        params: makeParams({
          droneMix: 0.22, pianoMix: 0.86, malletMix: 0.06, clarinetMix: 0.0, pluckMix: 0.38, subMix: 0.24,
          attack: 1.6, release: 4.8, brightness: 0.32, detune: 6, formant: 0.4, felt: 0.22, hammer: 0.54, foley: 0.68,
          reverbSpace: 'room', reverbMix: 0.42, shimmer: 0.06, tapeWow: 0.22, echoMix: 0.18, warmth: 0.56,
          scaleKey: 'A_minor', pace: 7.4, silence: 0.44,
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
          droneMix: 0.72, pianoMix: 0.18, malletMix: 0.04, clarinetMix: 0.78, pluckMix: 0.0, subMix: 0.66,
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
    subtitle: 'Muted acoustic pluck, warm tape keys & golden haze',
    lineage: 'Helios · Western Skies Motel · Balmorhea · Goldmund',
    blueprint: 'Warm-filtered acoustic harp/guitar plucks + nostalgic felt piano + gentle tape wobble & sunlit shimmer.',
    defaultTone: 'bittersweet',
    defaultScale: 'D_dorian',
    neighbors: ['midnight-felt', 'orbital-steelpan', 'cathedral-strings'],
    recipes: [
      {
        id: 'morning-pluck',
        name: 'Morning Pluck',
        tagline: 'Soft acoustic pluck & hazy felt upright',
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
    subtitle: 'Subterranean cello weight, dark tape & distant metallic chimes',
    lineage: 'Robyn Miller (Riven) · Adam Wiltzie · The Dead Texan · Tim Hecker',
    blueprint: 'Deep cello & sub-harmonic gravity + worn varispeed tape + enigmatic hollow metal chimes & cavernous air.',
    defaultTone: 'shadowed',
    defaultScale: 'F_minor',
    neighbors: ['tape-clarinet', 'orbital-steelpan', 'cathedral-strings'],
    recipes: [
      {
        id: 'subterranean-pedal',
        name: 'Subterranean Pedal',
        tagline: 'Heavy cello/sub gravity & aged tape sag',
        params: makeParams({
          droneMix: 0.88, pianoMix: 0.1, malletMix: 0.08, clarinetMix: 0.22, pluckMix: 0.0, subMix: 0.86,
          airMix: 0.38, attack: 5.4, release: 9.6, brightness: 0.22, detune: 18, formant: 0.16, felt: 0.12, foley: 0.1,
          reverbSpace: 'cathedral', reverbMix: 0.74, shimmer: 0.18, tapeWow: 0.6, echoMix: 0.36, warmth: 0.74,
          scaleKey: 'F_minor', pace: 12.0, silence: 0.3,
        }),
      },
      {
        id: 'cavern-chimes',
        name: 'Cavern Chimes',
        tagline: 'Riven horn/cello drone, breathy reed & bowed wine glasses',
        params: makeParams({
          droneMix: 0.72, pianoMix: 0.12, malletMix: 0.58, clarinetMix: 0.44, pluckMix: 0.16, subMix: 0.74,
          airMix: 0.32, attack: 4.4, release: 8.8, brightness: 0.34, detune: 15, formant: 0.22, felt: 0.22, foley: 0.12,
          reverbSpace: 'cathedral', reverbMix: 0.76, shimmer: 0.38, tapeWow: 0.44, echoMix: 0.44, warmth: 0.62,
          scaleKey: 'Fs_minor', pace: 10.6, silence: 0.3,
        }),
      },
      {
        id: 'misty-passage',
        name: 'Misty Passage',
        tagline: 'Shadowed clarinet, low French horn & deep drone floor',
        params: makeParams({
          droneMix: 0.76, pianoMix: 0.2, malletMix: 0.24, clarinetMix: 0.64, pluckMix: 0.0, subMix: 0.74,
          airMix: 0.3, attack: 4.2, release: 8.6, brightness: 0.28, detune: 14, formant: 0.2, felt: 0.18, foley: 0.16,
          reverbSpace: 'infinite', reverbMix: 0.78, shimmer: 0.26, tapeWow: 0.5, echoMix: 0.36, warmth: 0.68,
          scaleKey: 'C_minor', pace: 10.4, silence: 0.28,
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
  // Cosine ease-in-out for organic, unhurried breath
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
    clarinetMix: lockDry ? a.clarinetMix : lerp(a.clarinetMix, b.clarinetMix),
    pluckMix: lockDry ? a.pluckMix : lerp(a.pluckMix, b.pluckMix),
    subMix: lockDry ? a.subMix : lerp(a.subMix, b.subMix),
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
 * Plans a multi-album listening Session Meta-Arc (30 min – 2+ hours) starting from `startWorldId`.
 * - `stay`: remains inside the chosen World (like listening to one cohesive album)
 * - `nearby`: stays ~14–20 min per World, then shifts to an adjacent tangential World
 * - `journey`: explores wider contrasts across the entire library of Worlds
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
    const durationMin = 12 + Math.floor(rng() * 9); // 12–20 min per album chapter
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

/** Studio CC0-1.0 320kbps sample attributions and DSP modules shown in the Notes tab. */
export const VOICE_CREDITS: VoiceAdapterInfo[] = [
  {
    id: 'hybrid-felt',
    name: 'Knight Felt Upright Piano',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 · Versilian VCSL (Simon Dalzell / Ivy Audio)',
    notes: '9 close player-mic pianissimo zones (320kbps CBR stereo, full decays, 30Hz high-passed) shaped through dynamic felt damping + mechanical key-bed/pedal foley.',
  },
  {
    id: 'hybrid-strings',
    name: 'Chamber Cello, Viola & French Horn',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 · Versilian Studios VSCO-2-CE',
    notes: '11 soft-dynamic cello & viola zones plus 5 warm orchestral French horn sustains (320kbps stereo) played via staggered cosine-crossfaded overlaps.',
  },
  {
    id: 'hybrid-clarinet',
    name: 'Concert Clarinet Choir',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 · Versilian Studios VSCO-2-CE',
    notes: '5 soft long-sustain concert clarinet zones (320kbps stereo) washed through analog tape drift & dark echo for Bing & Ruth and Riven woodwind textures.',
  },
  {
    id: 'hybrid-steelpan-vibe',
    name: 'Solaris Steelpan, Bowed Vibe & Wine Glasses',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 Versilian VCSL Bowed Vibe & Wine Glasses + Modal Steelpan DSP',
    notes: 'Foreground physically-modeled rubber-mallet steelpan paired with 5 bowed vibraphone zones and 4 slow-bowed wine glass sustains (320kbps stereo).',
  },
  {
    id: 'hybrid-harp-pluck',
    name: 'Muted Concert Harp / Acoustic Pluck',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 · Versilian Studios VSCO-2-CE',
    notes: '5 studio concert harp zones (320kbps stereo, full natural decays) softly warm-filtered through tape saturation & echo for Helios / Balmorhea textures.',
  },
  {
    id: 'worklet-dsp',
    name: 'AudioWorklet Granular Shimmer & PaulStretch Freeze',
    kind: 'synthesis',
    license: 'Zero-Crackle Audio-Thread DSP & Radix-2 FFT (MIT)',
    notes: 'Off-main-thread 4-grain +12st/+7st shimmer, pop-free dual-convolver reverb crossfading, brickwall ±0.94 soft-ceiling limiter, and FFT PaulStretch cloud freeze.',
  },
];
