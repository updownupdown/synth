import type { ArtistPreset, ReverbSpace, SynthParams, VoiceAdapterInfo } from './types';

/**
 * Eight generalized ambient & chamber soundworld archetypes spanning:
 * X-axis: Glacial Drone (0) ↔ Intimate Chamber / Keys (1)
 * Y-axis: Subterranean / Close (0) ↔ Airy / Cathedral (1)
 *
 * Internally tuned from researched production & harmonic blueprints of 12 seminal
 * ambient/neo-classical soundworlds (credited in the Notes tab).
 */
export const ARTIST_PRESETS: ArtistPreset[] = [
  {
    id: 'glacial-vault',
    name: 'Glacial Vault',
    short: 'Vault',
    x: 0.14,
    y: 0.71,
    accent: '#9ec4d9',
    subtitle: 'Infinite bowed clouds & weightless cathedral decay',
    lineage: 'Stars of the Lid · Hammock (Columbus)',
    blueprint: 'Slow-swelling chamber strings + analog formant bed → granular octave shimmer → 15s velvet vault.',
    confidence: 'Highest',
    productionNotes:
      'Draws on warm analog synth/string drift, varispeed tape loops, slow-blooming octave shimmer, and vast darkened cathedral halls with glacial harmonic gravity.',
    harmonicNotes:
      'Suspended pedal points, root + fifth anchors, 14–18 second breathing swells, and serene Lydian color.',
    params: {
      source: 'hybrid',
      droneMix: 0.92,
      pianoMix: 0.08,
      malletMix: 0.04,
      subMix: 0.64,
      airMix: 0.28,
      attack: 6.4,
      release: 10.5,
      brightness: 0.34,
      detune: 14,
      formant: 0.44,
      motion: 0.78,
      felt: 0.18,
      hammer: 0.14,
      foley: 0.06,
      reverbSpace: 'infinite',
      reverbMix: 0.8,
      shimmer: 0.36,
      tapeWow: 0.42,
      echoMix: 0.32,
      warmth: 0.56,
      scaleKey: 'Eb_lydian',
      evolveKeys: true,
      allowedChords: [],
      pace: 14.0,
      silence: 0.26,
      master: 0.72,
    },
  },
  {
    id: 'glass-horizon',
    name: 'Glass Horizon',
    short: 'Horizon',
    x: 0.46,
    y: 0.73,
    accent: '#96c9d4',
    subtitle: 'Solaris steelpan droplets, crystalline shimmer & orbital stillness',
    lineage: 'Cliff Martinez (Solaris) · Hammock (Columbus)',
    blueprint: 'Hammered steelpan / metallic mallet resonance + airy string haze → granular +12st/+7st shimmer + silver stereo echo.',
    confidence: 'High',
    productionNotes:
      'Evokes zero-gravity atmospheric scores: soft rubber-mallet steelpan notes ringing into cavernous modulated delay, suspended crystalline overtones, and weightless upper-register shimmer.',
    harmonicNotes:
      'Floating Lydian & Dorian suspensions (maj7, add9, sus2), hypnotic slow-motion steelpan motifs, and gradual orbital key drift.',
    params: {
      source: 'hybrid',
      droneMix: 0.74,
      pianoMix: 0.24,
      malletMix: 0.78,
      subMix: 0.46,
      airMix: 0.22,
      attack: 4.4,
      release: 8.8,
      brightness: 0.62,
      detune: 10,
      formant: 0.76,
      motion: 0.62,
      felt: 0.56,
      hammer: 0.18,
      foley: 0.08,
      reverbSpace: 'infinite',
      reverbMix: 0.78,
      shimmer: 0.52,
      tapeWow: 0.24,
      echoMix: 0.46,
      warmth: 0.36,
      scaleKey: 'Eb_lydian',
      evolveKeys: true,
      allowedChords: [],
      pace: 9.8,
      silence: 0.22,
      master: 0.72,
    },
  },
  {
    id: 'chamber-elegy',
    name: 'Chamber Elegy',
    short: 'Elegy',
    x: 0.82,
    y: 0.71,
    accent: '#7ab8b2',
    subtitle: 'Structured string quintet swells & ground-bass cycles',
    lineage: 'Max Richter · Dustin O’Halloran',
    blueprint: 'Sustained chamber cello & viola sections + soft upright pulse + crisp concert hall clarity.',
    confidence: 'High',
    productionNotes:
      'Models modern chamber minimalism: focused acoustic quintet voicing inside a warm concert hall, restrained tape sag, and clear emotional voice-leading.',
    harmonicNotes:
      'Ground-bass minor cycles, repeating 4-chord arches, and an elegiac upper register rising over anchored cellos.',
    params: {
      source: 'hybrid',
      droneMix: 0.84,
      pianoMix: 0.36,
      malletMix: 0.0,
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
      foley: 0.2,
      reverbSpace: 'hall',
      reverbMix: 0.5,
      shimmer: 0.08,
      tapeWow: 0.12,
      echoMix: 0.14,
      warmth: 0.38,
      scaleKey: 'Bb_minor',
      evolveKeys: true,
      allowedChords: [],
      pace: 5.4,
      silence: 0.14,
      master: 0.72,
    },
  },
  {
    id: 'obsidian-mist',
    name: 'Obsidian Mist',
    short: 'Mist',
    x: 0.2,
    y: 0.47,
    accent: '#7b9da8',
    subtitle: 'Mysterious cavernous drones, distant metallic chimes & shadowed air',
    lineage: 'Robyn Miller (Riven) · Cliff Martinez (Solaris)',
    blueprint: 'Dark cello/formant shadow bed + sparse damped steelpan/chime pings + eerie cathedral tail & slow tape drift.',
    confidence: 'High',
    productionNotes:
      'Inspired by enigmatic environmental scores: brooding low-mid modal drones, distant metallic resonances, misty air floor, and patient atmospheric suspense.',
    harmonicNotes:
      'Dark F♯ minor & C minor pedals, open fifths, unresolved sus4 tensions, and slow enigmatic modulations.',
    params: {
      source: 'hybrid',
      droneMix: 0.86,
      pianoMix: 0.18,
      malletMix: 0.42,
      subMix: 0.78,
      airMix: 0.42,
      attack: 4.8,
      release: 8.6,
      brightness: 0.28,
      detune: 16,
      formant: 0.28,
      motion: 0.72,
      felt: 0.22,
      hammer: 0.26,
      foley: 0.14,
      reverbSpace: 'cathedral',
      reverbMix: 0.74,
      shimmer: 0.24,
      tapeWow: 0.48,
      echoMix: 0.38,
      warmth: 0.62,
      scaleKey: 'Fs_minor',
      evolveKeys: true,
      allowedChords: [],
      pace: 11.4,
      silence: 0.34,
      master: 0.72,
    },
  },
  {
    id: 'cathedral-chamber',
    name: 'Cathedral Chamber',
    short: 'Cathedral',
    x: 0.52,
    y: 0.49,
    accent: '#d6b376',
    subtitle: 'Re-amped church strings & floating felt upright',
    lineage: 'A Winged Victory for the Sullen · Dustin O’Halloran',
    blueprint: 'Chamber cello/viola swells + soft felt Knight upright motifs + granular shimmer vault + silky passive EQ.',
    confidence: 'High',
    productionNotes:
      'Balances strings re-amped inside vast stone vaults with delicate, lilting upright piano phrases, gentle passive shelf warmth, and darkened analog echo.',
    harmonicNotes:
      'Melancholic suspended triads (add9, sus2, maj7), patient melodic arcs gliding above sustained lower strings.',
    params: {
      source: 'hybrid',
      droneMix: 0.76,
      pianoMix: 0.56,
      malletMix: 0.06,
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
      foley: 0.3,
      reverbSpace: 'cathedral',
      reverbMix: 0.66,
      shimmer: 0.28,
      tapeWow: 0.3,
      echoMix: 0.26,
      warmth: 0.48,
      scaleKey: 'D_dorian',
      evolveKeys: true,
      allowedChords: [],
      pace: 8.4,
      silence: 0.24,
      master: 0.72,
    },
  },
  {
    id: 'warm-tape-keys',
    name: 'Warm Tape Keys',
    short: 'Tape Keys',
    x: 0.82,
    y: 0.46,
    accent: '#d8a574',
    subtitle: 'Sunlit hazy piano, soft halo & nostalgic tape wobble',
    lineage: 'Helios · Goldmund',
    blueprint: 'Soft felt upright + glowing ambient string halo → warm tape saturation, gentle wow/flutter & misty echo.',
    confidence: 'Hybrid Live',
    productionNotes:
      'Captures intimate nostalgic ambient piano: gently rolled soft-velocity chords, tape-warmed harmonics, tender stereo echo repeats, and a delicate sustaining haze.',
    harmonicNotes:
      'Bittersweet Dorian & minor add9 voicings, unhurried melodic breathing, and warm domestic acoustics.',
    params: {
      source: 'hybrid',
      droneMix: 0.38,
      pianoMix: 0.82,
      malletMix: 0.14,
      subMix: 0.34,
      airMix: 0.3,
      attack: 1.9,
      release: 5.2,
      brightness: 0.4,
      detune: 9,
      formant: 0.48,
      motion: 0.36,
      felt: 0.34,
      hammer: 0.44,
      foley: 0.52,
      reverbSpace: 'hall',
      reverbMix: 0.54,
      shimmer: 0.16,
      tapeWow: 0.46,
      echoMix: 0.34,
      warmth: 0.64,
      scaleKey: 'G_aeolian',
      evolveKeys: true,
      allowedChords: [],
      pace: 6.4,
      silence: 0.26,
      master: 0.74,
    },
  },
  {
    id: 'subterranean-tape',
    name: 'Subterranean Tape',
    short: 'Sub Tape',
    x: 0.18,
    y: 0.21,
    accent: '#c8955c',
    subtitle: 'Deep cello gravity, worn varispeed tape & dusty floor',
    lineage: 'Adam Wiltzie · The Dead Texan',
    blueprint: 'Low cello-section + sub-harmonic drone bed + heavy tape wow/flutter + cavernous dark saturation.',
    confidence: 'Highest',
    productionNotes:
      'Focuses on heavy low-mid cello body weight, worn re-amped magnetic tape saturation, dusty room air, and slow subterranean harmonic gravity.',
    harmonicNotes:
      'Deep minor pedal tones (F minor / C minor), slow descending bass motion, minimal treble movement.',
    params: {
      source: 'hybrid',
      droneMix: 0.88,
      pianoMix: 0.14,
      malletMix: 0.0,
      subMix: 0.84,
      airMix: 0.38,
      attack: 5.2,
      release: 9.2,
      brightness: 0.22,
      detune: 18,
      formant: 0.16,
      motion: 0.66,
      felt: 0.12,
      hammer: 0.24,
      foley: 0.14,
      reverbSpace: 'cathedral',
      reverbMix: 0.72,
      shimmer: 0.18,
      tapeWow: 0.62,
      echoMix: 0.36,
      warmth: 0.76,
      scaleKey: 'F_minor',
      evolveKeys: true,
      allowedChords: [],
      pace: 12.0,
      silence: 0.32,
      master: 0.72,
    },
  },
  {
    id: 'intimate-felt',
    name: 'Intimate Felt',
    short: 'Felt',
    x: 0.8,
    y: 0.2,
    accent: '#dfccb0',
    subtitle: 'Close-miked felt upright, wood foley & deliberate silence',
    lineage: 'Joep Beving · Goldmund · Dustin O’Halloran',
    blueprint: 'Close player-mic Knight upright (CC0) through heavy felt damping + key-bed/pedal foley + intimate room.',
    confidence: 'Hybrid Live',
    productionNotes:
      'Models an upright stripped of front panels with felt draped across the strings, close-miked in a quiet wooden room with soft pianissimo touch, damper releases, and pedal creaks.',
    harmonicNotes:
      'Sparse open voicings (1–5–9, 1–3–7), unhurried rubato pacing, and generous silence between thoughts.',
    params: {
      source: 'hybrid',
      droneMix: 0.14,
      pianoMix: 0.94,
      malletMix: 0.0,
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
      foley: 0.78,
      reverbSpace: 'room',
      reverbMix: 0.34,
      shimmer: 0.02,
      tapeWow: 0.14,
      echoMix: 0.08,
      warmth: 0.52,
      scaleKey: 'A_minor',
      evolveKeys: true,
      allowedChords: [],
      pace: 5.8,
      silence: 0.42,
      master: 0.76,
    },
  },
];

const REVERB_ORDER: ReverbSpace[] = ['room', 'hall', 'cathedral', 'infinite'];

/**
 * Smoothly blends all 8 soundworld archetypes for any (x, y) position in [0, 1]²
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
    // Sharpness power=2.8 keeps archetypes pure when directly on top while blending smoothly across 8 landmarks
    const w = dist < 0.002 ? 1e6 : 1 / Math.pow(dist, 2.8);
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
    source: nearest.params.source,
    droneMix: blendNum('droneMix'),
    pianoMix: blendNum('pianoMix'),
    malletMix: blendNum('malletMix'),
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
    foley: blendNum('foley'),
    reverbSpace,
    reverbMix: blendNum('reverbMix'),
    shimmer: blendNum('shimmer'),
    tapeWow: blendNum('tapeWow'),
    echoMix: blendNum('echoMix'),
    warmth: blendNum('warmth'),
    scaleKey: nearest.params.scaleKey,
    evolveKeys: nearest.params.evolveKeys,
    allowedChords: [...nearest.params.allowedChords],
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

/** Documents active synthesis layers, CC0-1.0 hybrid sample credits, and v2 DSP engines. */
export const VOICE_ROADMAP: VoiceAdapterInfo[] = [
  {
    id: 'hybrid-felt',
    name: 'Knight Felt Upright Piano (v2 Hybrid)',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 · Versilian VCSL (Simon Dalzell / Ivy Audio)',
    notes: '9 close player-perspective pianissimo zones (Player_vl1) shaped through velocity felt damping, tape wow/flutter, and room/vault reverb. Switch to Pure Synth anytime to A/B against the modal engine.',
  },
  {
    id: 'hybrid-strings',
    name: 'Sustained Chamber Cello & Viola (v2 Hybrid)',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 · Versilian Studios VSCO-2-CE',
    notes: '11 seamlessly crossfade-looped cello & viola section zones (susvib v1) morphed organically by the Body/Formant fader and layered softly with bowed analog warmth.',
  },
  {
    id: 'paulstretch-shimmer',
    name: 'Granular Shimmer & PaulStretch Cloud Freeze',
    kind: 'synthesis',
    license: 'Procedural Web Audio / Radix-2 FFT (MIT)',
    notes: 'Real-time +12st/+7st Hann-windowed granular shimmer fed into the convolution hall, plus true FFT phase-randomized PaulStretch stereo freeze capturing any played piano or string chord.',
  },
  {
    id: 'keybed-foley',
    name: 'Mechanical Key-Bed & Pedal Foley',
    kind: 'hybrid-sample-live',
    license: 'CC0-1.0 VCSL Knight Pedal/Releases + Procedural DSP',
    notes: 'Intimate key-down wood/felt thump, key-off damper release brush, and subtle sustain-pedal wood creak scaled by the Key-Bed Foley fader.',
  },
  {
    id: 'harmony-evolution',
    name: 'Evolving Harmonic Arc & Lookahead Planner',
    kind: 'synthesis',
    license: 'Procedural Music Theory Engine (MIT)',
    notes: 'Circle-of-fifths and modal key evolution with live lookahead chord visualization (Roman numeral, chord symbol, function, and modulation bridges) plus optional key/chord locking.',
  },
];
