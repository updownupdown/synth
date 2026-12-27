import type { ArtistPreset, ReverbSpace, SynthParams, VoiceAdapterInfo } from './types';

/**
 * Five carefully researched soundworld landmarks spanning:
 * X-axis: Glacial Drone (0) ↔ Intimate Chamber/Keys (1)
 * Y-axis: Subterranean / Dark (0) ↔ Cathedral / Airy (1)
 */
export const ARTIST_PRESETS: ArtistPreset[] = [
  {
    id: 'stars-of-the-lid',
    name: 'Stars of the Lid',
    short: 'SotL',
    x: 0.14,
    y: 0.72,
    accent: '#9ec4d9',
    subtitle: 'Glacial bowed clouds & infinite decay',
    blueprint: 'Analog-drift harmonic stacks → dark formant banks → 15s velvet cloud + subtle shimmer.',
    confidence: 'Highest',
    productionNotes:
      'Draws on published accounts of Wiltzie/McBride’s analog synth lineage (ARP 2600, Juno, Prophet-style warmth), slow pitch drift, varispeed tape loops, and massive Midiverb/BigSky-style darkened halls.',
    harmonicNotes:
      'Suspended pedal points, root + fifth anchors, 14–20 second breathing swells, and glacial interval shifts.',
    params: {
      droneMix: 0.92,
      pianoMix: 0.08,
      subMix: 0.62,
      airMix: 0.28,
      attack: 6.4,
      release: 10.5,
      brightness: 0.34,
      detune: 14,
      formant: 0.44,
      motion: 0.78,
      felt: 0.18,
      hammer: 0.15,
      reverbSpace: 'infinite',
      reverbMix: 0.78,
      shimmer: 0.34,
      tapeWow: 0.42,
      echoMix: 0.32,
      warmth: 0.56,
      scaleKey: 'Eb_lydian',
      pace: 14.5,
      silence: 0.28,
      master: 0.72,
    },
  },
  {
    id: 'adam-wiltzie',
    name: 'Adam Wiltzie',
    short: 'Wiltzie',
    x: 0.2,
    y: 0.24,
    accent: '#c8955c',
    subtitle: 'Subterranean cello weight & aged tape',
    blueprint: 'Low cello-formant drones + sub harmonic bed + heavy tape wow/flutter + cavernous dark plate.',
    confidence: 'Highest',
    productionNotes:
      'Emphasizes Wiltzie’s darker solo/scoring textures: heavy low-mid cello body warmth, gentle re-amped tape saturation, dusty room floor, and slow harmonic gravity.',
    harmonicNotes:
      'Deep minor pedal tones (F minor / C minor), slow descending bass motion, minimal treble movement.',
    params: {
      droneMix: 0.88,
      pianoMix: 0.12,
      subMix: 0.84,
      airMix: 0.38,
      attack: 5.2,
      release: 9.2,
      brightness: 0.22,
      detune: 18,
      formant: 0.16,
      motion: 0.66,
      felt: 0.1,
      hammer: 0.24,
      reverbSpace: 'cathedral',
      reverbMix: 0.72,
      shimmer: 0.18,
      tapeWow: 0.62,
      echoMix: 0.36,
      warmth: 0.76,
      scaleKey: 'F_minor',
      pace: 12.0,
      silence: 0.32,
      master: 0.72,
    },
  },
  {
    id: 'awvfts',
    name: 'A Winged Victory for the Sullen',
    short: 'AWVFTS',
    x: 0.48,
    y: 0.56,
    accent: '#d6b376',
    subtitle: 'Cathedral string beds & floating felt piano',
    blueprint: 'Lush detuned ensemble swells + soft felt upright motifs + cathedral re-amp tail + silky passive EQ.',
    confidence: 'High',
    productionNotes:
      'Models the Wiltzie + Dustin O’Halloran balance: strings re-amped inside vast church vaults paired with delicate, lilting piano notes and gentle analog tape echo.',
    harmonicNotes:
      'Melancholic suspended triads (`add9`, `sus2`, `maj7`), patient melodic arcs gliding above sustained lower strings.',
    params: {
      droneMix: 0.76,
      pianoMix: 0.54,
      subMix: 0.58,
      airMix: 0.22,
      attack: 3.4,
      release: 7.4,
      brightness: 0.44,
      detune: 11,
      formant: 0.5,
      motion: 0.52,
      felt: 0.32,
      hammer: 0.32,
      reverbSpace: 'cathedral',
      reverbMix: 0.66,
      shimmer: 0.26,
      tapeWow: 0.3,
      echoMix: 0.26,
      warmth: 0.48,
      scaleKey: 'D_dorian',
      pace: 8.6,
      silence: 0.26,
      master: 0.72,
    },
  },
  {
    id: 'max-richter',
    name: 'Max Richter',
    short: 'Richter',
    x: 0.8,
    y: 0.74,
    accent: '#7ab8b2',
    subtitle: 'Chamber quintet swells & ground-bass cycles',
    blueprint: 'Structured cello/viola/violin formant choir + subtle felt pulse + warm concert hall.',
    confidence: 'High',
    productionNotes:
      'Inspired by The Blue Notebooks & Sleep: tight quintet-like harmonic clarity in a rich acoustic hall, restrained tape wobble, and crisp smooth voice-leading.',
    harmonicNotes:
      'Ground-bass cycles in B♭ minor, repeating 4-chord emotional arches, upper elegiac melody emerging gently on top.',
    params: {
      droneMix: 0.84,
      pianoMix: 0.34,
      subMix: 0.66,
      airMix: 0.14,
      attack: 2.1,
      release: 4.8,
      brightness: 0.54,
      detune: 8,
      formant: 0.64,
      motion: 0.42,
      felt: 0.46,
      hammer: 0.22,
      reverbSpace: 'hall',
      reverbMix: 0.5,
      shimmer: 0.08,
      tapeWow: 0.12,
      echoMix: 0.14,
      warmth: 0.38,
      scaleKey: 'Bb_minor',
      pace: 5.4,
      silence: 0.14,
      master: 0.72,
    },
  },
  {
    id: 'joep-beving',
    name: 'Joep Beving',
    short: 'Beving',
    x: 0.84,
    y: 0.22,
    accent: '#dfccb0',
    subtitle: 'Close-miked felt upright & deliberate silence',
    blueprint: 'Pure modal felt-piano voice (inharmonic partials + muted hammer thump) + intimate wooden room.',
    confidence: 'Hybrid Next',
    productionNotes:
      'Approximates an upright stripped of front panels with felt draped across the strings, mic’d intimately inside a warm quiet room with soft dynamics and faint wood/air presence. (Prime target for future CC0 felt-piano micro-samples!)',
    harmonicNotes:
      'Sparse open voicings (1–5–9, 1–3–7), unhurried rubato pacing, and generous silence between thoughts.',
    params: {
      droneMix: 0.14,
      pianoMix: 0.94,
      subMix: 0.22,
      airMix: 0.24,
      attack: 0.8,
      release: 3.6,
      brightness: 0.28,
      detune: 5,
      formant: 0.32,
      motion: 0.2,
      felt: 0.2,
      hammer: 0.64,
      reverbSpace: 'room',
      reverbMix: 0.34,
      shimmer: 0.02,
      tapeWow: 0.14,
      echoMix: 0.08,
      warmth: 0.52,
      scaleKey: 'A_minor',
      pace: 5.8,
      silence: 0.44,
      master: 0.76,
    },
  },
];

const REVERB_ORDER: ReverbSpace[] = ['room', 'hall', 'cathedral', 'infinite'];

/**
 * Smoothly blends all 5 artist soundworlds for any (x, y) position in [0, 1]²
 * using inverse-distance weighting (IDW) — unlocking "the spaces in between".
 */
export function interpolateArtistSpace(x: number, y: number): {
  params: SynthParams;
  weights: Array<{ id: string; name: string; short: string; weight: number }>;
  nearest: ArtistPreset;
} {
  const cx = Math.max(0, Math.min(1, x));
  const cy = Math.max(0, Math.min(1, y));

  const rawWeights = ARTIST_PRESETS.map((p) => {
    const dx = cx - p.x;
    const dy = cy - p.y;
    const dist = Math.hypot(dx, dy);
    // Sharpness power=2.6 keeps landmarks pure when directly on top while blending smoothly in between
    const w = dist < 0.002 ? 1e6 : 1 / Math.pow(dist, 2.6);
    return { preset: p, w, dist };
  });

  const sumW = rawWeights.reduce((acc, r) => acc + r.w, 0);
  const norm = rawWeights.map((r) => ({
    preset: r.preset,
    weight: r.w / sumW,
    dist: r.dist,
  }));

  const blendNum = (key: keyof SynthParams) =>
    norm.reduce((acc, r) => acc + (r.preset.params[key] as number) * r.weight, 0);

  // Interpolate reverb space index
  const spaceVal = norm.reduce(
    (acc, r) => acc + REVERB_ORDER.indexOf(r.preset.params.reverbSpace) * r.weight,
    0
  );
  const reverbSpace = REVERB_ORDER[Math.round(Math.max(0, Math.min(3, spaceVal)))];

  // Nearest preset determines discrete scaleKey
  const nearest = norm.reduce((best, cur) => (cur.dist < best.dist ? cur : best), norm[0]).preset;

  const params: SynthParams = {
    droneMix: blendNum('droneMix'),
    pianoMix: blendNum('pianoMix'),
    subMix: blendNum('subMix'),
    airMix: blendNum('airMix'),
    attack: blendNum('attack'),
    release: blendNum('release'),
    brightness: blendNum('brightness'),
    detune: blendNum('detune'),
    formant: blendNum('formant'),
    motion: blendNum('motion'),
    felt: blendNum('felt'),
    hammer: blendNum('hammer'),
    reverbSpace,
    reverbMix: blendNum('reverbMix'),
    shimmer: blendNum('shimmer'),
    tapeWow: blendNum('tapeWow'),
    echoMix: blendNum('echoMix'),
    warmth: blendNum('warmth'),
    scaleKey: nearest.params.scaleKey,
    pace: blendNum('pace'),
    silence: blendNum('silence'),
    master: blendNum('master'),
  };

  return {
    params,
    weights: norm
      .map((r) => ({
        id: r.preset.id,
        name: r.preset.name,
        short: r.preset.short,
        weight: r.weight,
      }))
      .sort((a, b) => b.weight - a.weight),
    nearest,
  };
}

/** Documents active synthesis layers and planned CC0/CC-BY hybrid sample upgrades. */
export const VOICE_ROADMAP: VoiceAdapterInfo[] = [
  {
    id: 'drone-formant',
    name: 'Bowed Drone & Formant Choir',
    kind: 'synthesis',
    license: 'Procedural Web Audio (MIT)',
    notes: 'Multi-oscillator Juno/Prophet-style detuned stacks through 3-band cello/viola/violin body formants + stochastic drift.',
  },
  {
    id: 'space-tape',
    name: 'Procedural Vault Reverb & Analog Tape',
    kind: 'synthesis',
    license: 'Procedural Web Audio (MIT)',
    notes: 'Stereo exponentially damped convolution IRs (Room → Infinite), varispeed tape wow/flutter, darkened echo, shimmer halo, soft passive EQ.',
  },
  {
    id: 'felt-modal',
    name: 'Modal Felt Upright (v1)',
    kind: 'synthesis',
    license: 'Procedural Web Audio (MIT)',
    notes: 'Inharmonic string partials, 3-string unison micro-detuning, velocity felt damping, and muffled hammer noise burst.',
  },
  {
    id: 'hybrid-felt',
    name: 'Micro-Sampled Felt Piano (v2 Roadmap)',
    kind: 'hybrid-sample-planned',
    license: 'CC0 / CC-BY (e.g. Versilian VCSL, Salamander Grand)',
    notes: 'Drop-in soft velocity layer (~3–6 MB OGG) routed through our existing felt/tape/reverb bus for hyper-intimate wood & key-bed texture.',
  },
  {
    id: 'hybrid-strings',
    name: 'Sustained Chamber Strings (v2 Roadmap)',
    kind: 'hybrid-sample-planned',
    license: 'CC0 / Public Domain (e.g. VCSL, Univ. of Iowa MIS)',
    notes: 'Sparse sustained cello/viola crossfaded zones (~4 MB) fed straight into our cathedral re-amp & shimmer chain for close-up Richter realism.',
  },
];
