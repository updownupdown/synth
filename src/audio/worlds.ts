import type {
  ScaleKey,
  SessionArcChapter,
  SessionScope,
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

/** One slider for each instrument, for a world of the listener's own. Goes with SINGLE_KEYS and shown() in shape.ts. */
export const SINGLE_VOICES: DryVoiceMeta[] = [
  { key: 'pianoMix', label: 'Felt piano', short: 'Piano', color: '#e6d5b8', hint: 'A close, soft upright piano' },
  { key: 'stringMix', label: 'Strings', short: 'Strings', color: '#d6b376', hint: 'Cello, viola and violins, bowed' },
  { key: 'hornMix', label: 'Horn', short: 'Horn', color: '#d9a35f', hint: 'A soft, held horn' },
  { key: 'clarinetMix', label: 'Clarinet', short: 'Clarinet', color: '#7ab8b2', hint: 'Breathy held notes' },
  { key: 'voiceMix', label: 'Choir', short: 'Choir', color: '#b49cd9', hint: 'Voices singing one vowel' },
  { key: 'organMix', label: 'Organ', short: 'Organ', color: '#8c9fc4', hint: 'Pipes that hold the chord' },
  { key: 'reedMix', label: 'Harmonium', short: 'Harmonium', color: '#a58fb0', hint: 'Reeds pumped by a bellows' },
  { key: 'glassMix', label: 'Glass', short: 'Glass', color: '#9fd4e6', hint: 'Rubbed glasses, high and still' },
  { key: 'metalMix', label: 'Metal bars and bells', short: 'Metal bars', color: '#a8b9d9', hint: 'Bars, bells and chimes' },
  { key: 'malletMix', label: 'Steelpan', short: 'Steelpan', color: '#7fc8d6', hint: 'A soft steelpan pattern' },
  { key: 'xyloMix', label: 'Xylophone', short: 'Xylophone', color: '#c79b6b', hint: 'Dry, hollow wood' },
  { key: 'pluckMix', label: 'Guitar and harp', short: 'Guitar', color: '#d99270', hint: 'Plucked strings' },
  { key: 'synthMix', label: 'Synth', short: 'Synth', color: '#c08fb8', hint: 'Warm, plain synth notes' },
  { key: 'bassMix', label: 'Deep bass', short: 'Deep bass', color: '#7d8fb8', hint: 'A low note under everything' },
  { key: 'percMix', label: 'Drums', short: 'Drums', color: '#87c49a', hint: 'Deep, sparse drums' },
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

/**
 * Six Curated Album Soundworlds mixed from the studied songs.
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
        blend: { 'atomos': 0.5, 'lord-debussy': 0.5 },
      },
      {
        id: 'elegiac-quintet',
        name: 'Elegiac Quintet',
        tagline: 'Focused Richter string choir & hall clarity',
        blend: { 'bridgets-theme': 0.6, 'all-farewells': 0.4 },
      },
      {
        id: 'floating-motifs',
        name: 'Floating Motifs',
        tagline: 'Piano-forward dust & cathedral shimmer',
        blend: { 'lord-debussy': 0.5, 'sometimes': 0.3, 'symphonie-pathetique': 0.2 },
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
        blend: { 'first-sleep': 0.75, 'dont-blow-it': 0.25 },
      },
      {
        id: 'zero-gravity-haze',
        name: 'Zero-Gravity Haze',
        tagline: 'Glacial bowed shimmer & distant pan echoes',
        blend: { 'proton-accel': 0.4, 'dont-bother': 0.35, 'first-sleep': 0.25 },
      },
      {
        id: 'distant-horizon',
        name: 'Distant Horizon',
        tagline: 'Steelpan, soft piano & plucked glass ripples',
        blend: { 'puppet': 0.6, 'wear-seatbelt': 0.4 },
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
        blend: { 'dervish': 0.6, 'sometimes': 0.4 },
      },
      {
        id: 'rippling-felt',
        name: 'Rippling Felt',
        tagline: 'Hypnotic muted felt-piano arpeggios (Impermanence / Midwayer)',
        blend: { 'impermanence': 0.55, 'midwayer': 0.45 },
      },
      {
        id: 'candlelight-cello',
        name: 'Candlelight Organ',
        tagline: 'Warm upright cradled by quiet pipe organ & cello (Sometimes / Noumenon)',
        blend: { 'noumenon': 0.6, 'sometimes': 0.4 },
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
        blend: { 'dont-bother': 0.5, 'for-steven': 0.5 }, with: { clarinetMix: 0.74 },
      },
      {
        id: 'slow-drift-choir',
        name: 'Slow Drift Choir',
        tagline: 'Pure clarinet & cello cloud with heavy tape sag',
        blend: { 'dont-bother': 0.6, 'symphonie-pathetique': 0.4 }, with: { clarinetMix: 0.7 },
      },
      {
        id: 'tape-memory',
        name: 'Tape Memory',
        tagline: 'Intimate piano pulse & distant clarinet breath',
        blend: { 'for-steven': 0.6, 'taco-de-macque': 0.4 }, with: { clarinetMix: 0.6 },
      },
    ],
  },
  {
    id: 'sunlit-memory',
    name: 'Sunlit Memory',
    short: 'Sunlit',
    accent: '#d99270',
    subtitle: 'Bright held strings, soft piano & warm tape keys',
    lineage: 'Hammock · Goldmund · The Dead Texan',
    blueprint: 'Wide held chords that swell slowly + nostalgic felt piano + warm tape haze.',
    defaultTone: 'bittersweet',
    defaultScale: 'D_dorian',
    neighbors: ['midnight-felt', 'orbital-steelpan', 'cathedral-strings'],
    recipes: [
      {
        id: 'morning-pluck',
        name: 'Morning Light',
        tagline: 'Bright held strings that lean on each other, with a close, soft piano',
        blend: { 'pei': 0.65, 'for-steven': 0.35 },
      },
      {
        id: 'amber-horizon',
        name: 'Amber Horizon',
        tagline: 'Acoustic pluck floating on warm string clouds',
        blend: { 'pei': 0.7, 'atomos': 0.3 },
      },
      {
        id: 'warm-blanket',
        name: 'Warm Blanket',
        tagline: 'Cozy felt piano, gentle pluck & dusty room air',
        blend: { 'sometimes': 0.5, 'aegina-airlines': 0.25, 'pei': 0.25 },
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
        blend: { 'catherine': 0.5, 'broken-harbors': 0.5 },
      },
      {
        id: 'cavern-chimes',
        name: 'Cavern Chimes',
        tagline: 'Riven synth choir, rosewood xylophone & deep cavern drums',
        blend: { 'moiety-caves': 0.7, 'gateroom': 0.3 },
      },
      {
        id: 'misty-passage',
        name: 'Misty Passage',
        tagline: 'Shadowed clarinet, synth choir & deep cello floor',
        blend: { 'atrus-theme': 0.5, 'gehn-speaks': 0.3, 'dont-bother': 0.2 }, with: { clarinetMix: 0.62 },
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
        blend: { 'noumenon': 0.7, 'symphonie-pathetique': 0.3 },
      },
      {
        id: 'caden-cotard',
        name: 'Caden Cotard',
        tagline: 'Warm French horn, cello chorale & church organ bloom',
        blend: { 'caden-cotard': 0.8, 'bridgets-theme': 0.2 },
      },
      {
        id: 'glass-pulse',
        name: 'Glass Pulse',
        tagline: 'Steady architectural felt ripples over pipe organ foundation',
        blend: { 'shade-wings': 0.8, 'impermanence': 0.2 },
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
        blend: { 'taco-de-macque': 0.7, 'aegina-airlines': 0.3 },
      },
      {
        id: 'volume-cloud',
        name: 'Volume Cloud',
        tagline: 'Zero-attack chorused electric guitar swells in infinite fog',
        blend: { 'ballade-alain': 0.5, 'pei': 0.5 },
      },
      {
        id: 'late-polaroid',
        name: 'Late Polaroid',
        tagline: 'Intimate guitar arpeggios, felt keys & warm tape wobble',
        blend: { 'ballade-alain': 0.5, 'sometimes': 0.5 },
      },
    ],
  },
];

export function getWorldById(id: string): WorldDef {
  return WORLDS.find((w) => w.id === id) ?? WORLDS[0];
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
    notes: '9 soft zones. The app lets each note ring on after its recording ends.',
  },
  {
    id: 'hybrid-strings',
    name: 'Chamber Cello, Viola, High Violins, French Horn & Re-Amped Harmonium',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 · Versilian Studios VSCO-2-CE & VCSL',
    notes: 'Cello, viola and violin sections, French horn, Renaissance organ and free reeds, turned into sounds that can be held for ever.',
  },
  {
    id: 'hybrid-clarinet',
    name: 'Concert Clarinet',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 · Versilian Studios VSCO-2-CE',
    notes: '5 long, breathy zones.',
  },
  {
    id: 'hybrid-steelpan-vibe',
    name: 'Studio Steel Drum, Vibraphone, Rosewood Xylophone, Marimba, Glockenspiel & Glass',
    kind: 'hybrid-sample-live',
    license: 'Public Domain (Unlicense) jlearman.SteelDrum + CC0-1.0 Versilian VCSL',
    notes: 'Steel drum, vibraphone (struck and bowed), xylophone, marimba, glockenspiel, hand chimes and bowed wine glasses.',
  },
  {
    id: 'hybrid-eguitar',
    name: 'Clean Ambient Electric Guitar & Concert Harp',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 · Karoryfer Samples (Emilyguitar) & VSCO-2-CE',
    notes: 'Soft electric guitar and concert harp.',
  },
  {
    id: 'worklet-dsp',
    name: 'Choir, pads, bass, drums, noise and rooms',
    kind: 'synthesis',
    license: 'Made in the app',
    notes: 'Computed while it plays, with no recordings.',
  },
];
