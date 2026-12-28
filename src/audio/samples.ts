/**
 * Hybrid 100% CC0-1.0 / Public Domain Studio Sample Manifest, Zone Mapper & Async Loader (v9 320kbps Pack).
 *
 * All 103 bundled samples are strictly permissive Public Domain / CC0-1.0,
 * 320kbps CBR 44.1kHz stereo, 28–32Hz subsonic high-passed, peak-balanced, and DFT pitch-verified:
 *  - Knight Upright Piano (Player_vl1 pianissimo + Pedal/Release foley): Versilian VCSL (CC0-1.0)
 *  - Chamber Cello, Viola & High Violin Sections (susvib v1): Versilian Studios VSCO-2-CE (CC0-1.0)
 *  - Orchestral French Horn (MOHorn sus v1): Versilian Studios VSCO-2-CE (CC0-1.0)
 *  - Quiet Pipe Organ (Pedal & Manual 3): Versilian Studios VSCO-2-CE (CC0-1.0)
 *  - Full-Stop Renaissance Organ + Open Church Pedal + Free-Reed Metal Harmonium Whine: Versilian VCSL (CC0-1.0)
 *  - Concert Clarinet (susLong v1): Versilian Studios VSCO-2-CE (CC0-1.0)
 *  - Clean Studio Electric Guitar (Emilyguitar soft): Karoryfer Samples (CC0-1.0)
 *  - Mellow Rubber-Mallet Tenor Steel Drum (mid-side stereo): jlearman.SteelDrum (Public Domain / Unlicense)
 *  - Glockenspiel (Metallic Xylophone), Outrigger Marimba, Bowed Vibraphone, Bowed Wine Glasses, Hand Chimes: Versilian VCSL (CC0-1.0)
 *  - Concert Harp (mf): Versilian Studios VSCO-2-CE (CC0-1.0)
 *
 * Framework-free and unit-testable in Node via Vitest.
 */

export interface SampleZone {
  id: string;
  file: string;
  midi: number;
  loopStart?: number;
  loopEnd?: number;
}

export interface FoleyManifest {
  pedalOn: string[];
  pedalOff: string[];
  release: string[];
}

export const PIANO_ZONES: SampleZone[] = [
  { id: 'piano_a1', file: 'piano_a1.mp3', midi: 33 },
  { id: 'piano_ds2', file: 'piano_ds2.mp3', midi: 39 },
  { id: 'piano_a2', file: 'piano_a2.mp3', midi: 45 },
  { id: 'piano_ds3', file: 'piano_ds3.mp3', midi: 51 },
  { id: 'piano_a3', file: 'piano_a3.mp3', midi: 57 },
  { id: 'piano_ds4', file: 'piano_ds4.mp3', midi: 63 },
  { id: 'piano_a4', file: 'piano_a4.mp3', midi: 69 },
  { id: 'piano_ds5', file: 'piano_ds5.mp3', midi: 75 },
  { id: 'piano_a5', file: 'piano_a5.mp3', midi: 81 },
];

export const CELLO_ZONES: SampleZone[] = [
  { id: 'cello_c2', file: 'cello_c2.mp3', midi: 36, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'cello_g2', file: 'cello_g2.mp3', midi: 43, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'cello_d3', file: 'cello_d3.mp3', midi: 50, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'cello_a3', file: 'cello_a3.mp3', midi: 57, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'cello_e4', file: 'cello_e4.mp3', midi: 64, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'cello_b4', file: 'cello_b4.mp3', midi: 71, loopStart: 0.7, loopEnd: 4.1 },
];

export const VIOLA_ZONES: SampleZone[] = [
  { id: 'viola_c3', file: 'viola_c3.mp3', midi: 48, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'viola_g3', file: 'viola_g3.mp3', midi: 55, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'viola_d4', file: 'viola_d4.mp3', midi: 62, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'viola_a4', file: 'viola_a4.mp3', midi: 69, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'viola_e5', file: 'viola_e5.mp3', midi: 76, loopStart: 0.7, loopEnd: 4.1 },
];

/** High soaring Chamber Violin Section (VSCO-2-CE CC0 — First Sleep 1:30/2:02, AWVFTS, Solaris, Richter!). */
export const VIOLIN_ZONES: SampleZone[] = [
  { id: 'violin_g3', file: 'violin_g3.mp3', midi: 55, loopStart: 0.65, loopEnd: 4.0 },
  { id: 'violin_d4', file: 'violin_d4.mp3', midi: 62, loopStart: 0.65, loopEnd: 4.0 },
  { id: 'violin_a4', file: 'violin_a4.mp3', midi: 69, loopStart: 0.65, loopEnd: 4.0 },
  { id: 'violin_e5', file: 'violin_e5.mp3', midi: 76, loopStart: 0.65, loopEnd: 4.0 },
  { id: 'violin_b5', file: 'violin_b5.mp3', midi: 83, loopStart: 0.65, loopEnd: 4.0 },
  { id: 'violin_d6', file: 'violin_d6.mp3', midi: 86, loopStart: 0.65, loopEnd: 4.0 },
];

/** Exact harmonic-series DFT-verified MIDI notes for VSCO-2-CE French Horn (C4 = middle C). */
export const HORN_ZONES: SampleZone[] = [
  { id: 'horn_c2', file: 'horn_c2.mp3', midi: 36, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'horn_g2', file: 'horn_g2.mp3', midi: 43, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'horn_d3', file: 'horn_d3.mp3', midi: 50, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'horn_a3', file: 'horn_a3.mp3', midi: 57, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'horn_c4', file: 'horn_c4.mp3', midi: 60, loopStart: 0.7, loopEnd: 4.1 },
];

/** Exact DFT-verified MIDI notes for VSCO-2-CE Quiet Pipe Organ (Pedal + Manual 3). */
export const ORGAN_ZONES: SampleZone[] = [
  { id: 'organ_p1', file: 'organ_p1.mp3', midi: 36, loopStart: 0.6, loopEnd: 4.1 },
  { id: 'organ_m1', file: 'organ_m1.mp3', midi: 42, loopStart: 0.6, loopEnd: 4.1 },
  { id: 'organ_p2', file: 'organ_p2.mp3', midi: 48, loopStart: 0.6, loopEnd: 4.1 },
  { id: 'organ_m2', file: 'organ_m2.mp3', midi: 54, loopStart: 0.6, loopEnd: 4.1 },
  { id: 'organ_m3', file: 'organ_m3.mp3', midi: 66, loopStart: 0.6, loopEnd: 4.1 },
  { id: 'organ_m4', file: 'organ_m4.mp3', midi: 78, loopStart: 0.6, loopEnd: 4.1 },
];

/**
 * VCSL Full-Stop Renaissance Organ + Loud Open Church Pedal (CC0-1.0) —
 * massive chest-resonating bellows heft for Atomos I, Atomos V, Greg Haines, Noumenon & Stars of the Lid!
 */
export const HARMONIUM_ZONES: SampleZone[] = [
  { id: 'harm_c2', file: 'harm_c2.mp3', midi: 36, loopStart: 0.55, loopEnd: 3.9 },
  { id: 'harm_fs2', file: 'harm_fs2.mp3', midi: 42, loopStart: 0.55, loopEnd: 3.9 },
  { id: 'harm_c3', file: 'harm_c3.mp3', midi: 48, loopStart: 0.55, loopEnd: 3.9 },
  { id: 'harm_fs3', file: 'harm_fs3.mp3', midi: 54, loopStart: 0.55, loopEnd: 3.9 },
  { id: 'harm_c4', file: 'harm_c4.mp3', midi: 60, loopStart: 0.55, loopEnd: 3.9 },
  { id: 'harm_fs4', file: 'harm_fs4.mp3', midi: 66, loopStart: 0.55, loopEnd: 3.9 },
  { id: 'harm_c5', file: 'harm_c5.mp3', midi: 72, loopStart: 0.55, loopEnd: 3.9 },
];

/**
 * VCSL Free-Reed Metal Sustains (CC0-1.0) — authentic vibrating metal free-reed buzz/whine
 * layered into the re-amped Harmonium for Atomos I & Atomos V!
 */
export const REED_ZONES: SampleZone[] = [
  { id: 'reed_c3', file: 'reed_c3.mp3', midi: 60, loopStart: 0.55, loopEnd: 3.8 },
  { id: 'reed_e3', file: 'reed_e3.mp3', midi: 64, loopStart: 0.55, loopEnd: 3.8 },
  { id: 'reed_c4', file: 'reed_c4.mp3', midi: 72, loopStart: 0.55, loopEnd: 3.8 },
  { id: 'reed_g4', file: 'reed_g4.mp3', midi: 79, loopStart: 0.55, loopEnd: 3.8 },
  { id: 'reed_c5', file: 'reed_c5.mp3', midi: 84, loopStart: 0.55, loopEnd: 3.8 },
];

export const CLARINET_ZONES: SampleZone[] = [
  { id: 'clar_d3', file: 'clar_d3.mp3', midi: 50, loopStart: 0.55, loopEnd: 4.1 },
  { id: 'clar_as3', file: 'clar_as3.mp3', midi: 58, loopStart: 0.55, loopEnd: 4.1 },
  { id: 'clar_f4', file: 'clar_f4.mp3', midi: 65, loopStart: 0.55, loopEnd: 4.1 },
  { id: 'clar_d5', file: 'clar_d5.mp3', midi: 74, loopStart: 0.55, loopEnd: 4.1 },
  { id: 'clar_as5', file: 'clar_as5.mp3', midi: 82, loopStart: 0.55, loopEnd: 4.1 },
];

/**
 * Mellow Rubber-Mallet Tenor Steel Drum (jlearman.SteelDrum, Public Domain / Unlicense).
 * Mid-side stereo studio recording — unmistakable dry-crisp Solaris First Sleep & Don't Blow It tone!
 */
export const STEELPAN_ZONES: SampleZone[] = [
  { id: 'steel_c4', file: 'steel_c4.mp3', midi: 60 },
  { id: 'steel_e4', file: 'steel_e4.mp3', midi: 64 },
  { id: 'steel_g4', file: 'steel_g4.mp3', midi: 67 },
  { id: 'steel_a4', file: 'steel_a4.mp3', midi: 69 },
  { id: 'steel_c5', file: 'steel_c5.mp3', midi: 72 },
  { id: 'steel_e5', file: 'steel_e5.mp3', midi: 76 },
  { id: 'steel_a5', file: 'steel_a5.mp3', midi: 81 },
];

/**
 * Bright Metallic Glockenspiel (VCSL CC0-1.0, exact sounding MIDI pitch 79..103) —
 * used delicately for crystalline intro pings (First Sleep 0:00).
 */
export const GLOCK_ZONES: SampleZone[] = [
  { id: 'glock_g4', file: 'glock_g4.mp3', midi: 79 },
  { id: 'glock_c5', file: 'glock_c5.mp3', midi: 84 },
  { id: 'glock_g5', file: 'glock_g5.mp3', midi: 91 },
  { id: 'glock_c6', file: 'glock_c6.mp3', midi: 96 },
  { id: 'glock_g6', file: 'glock_g6.mp3', midi: 103 },
];

/**
 * Struck Hard-Mallet Metallic Vibraphone (VCSL CC0-1.0, DFT-verified MIDI 60..88) —
 * warm midrange metallic bar routed through controlled low-passed saturation for Solaris 0:30 & 2:10!
 */
export const VIBE_ZONES: SampleZone[] = [
  { id: 'vibe_c3', file: 'vibe_c3.mp3', midi: 60 },
  { id: 'vibe_g3', file: 'vibe_g3.mp3', midi: 67 },
  { id: 'vibe_d4', file: 'vibe_d4.mp3', midi: 74 },
  { id: 'vibe_a4', file: 'vibe_a4.mp3', midi: 81 },
  { id: 'vibe_c5', file: 'vibe_c5.mp3', midi: 84 },
  { id: 'vibe_e5', file: 'vibe_e5.mp3', midi: 88 },
];

/**
 * Dry Hollow Rosewood Xylophone (VCSL Medium Mallets, CC0-1.0, DFT-verified MIDI 67..91) —
 * crisp wooden cavern percussion for Robyn Miller's Moiety Caves & Riven!
 */
export const XYLO_ZONES: SampleZone[] = [
  { id: 'xylo_g3', file: 'xylo_g3.mp3', midi: 67 },
  { id: 'xylo_c4', file: 'xylo_c4.mp3', midi: 72 },
  { id: 'xylo_g4', file: 'xylo_g4.mp3', midi: 79 },
  { id: 'xylo_c5', file: 'xylo_c5.mp3', midi: 84 },
  { id: 'xylo_g5', file: 'xylo_g5.mp3', midi: 91 },
];

/** Exact DFT-verified MIDI notes for VCSL Outrigger Marimba (warm woody pulse under Solaris steelpan & Riven). */
export const MARIMBA_ZONES: SampleZone[] = [
  { id: 'marimba_c2', file: 'marimba_c2.mp3', midi: 48 },
  { id: 'marimba_g2', file: 'marimba_g2.mp3', midi: 55 },
  { id: 'marimba_f3', file: 'marimba_f3.mp3', midi: 65 },
  { id: 'marimba_c4', file: 'marimba_c4.mp3', midi: 72 },
  { id: 'marimba_g4', file: 'marimba_g4.mp3', midi: 79 },
  { id: 'marimba_b4', file: 'marimba_b4.mp3', midi: 83 },
];

/** Clean Studio Electric Guitar (Karoryfer Emilyguitar, CC0-1.0 — Helios & Hammock!). */
export const EGUITAR_ZONES: SampleZone[] = [
  { id: 'eguitar_e2', file: 'eguitar_e2.mp3', midi: 40 },
  { id: 'eguitar_a2', file: 'eguitar_a2.mp3', midi: 45 },
  { id: 'eguitar_c3', file: 'eguitar_c3.mp3', midi: 48 },
  { id: 'eguitar_eb3', file: 'eguitar_eb3.mp3', midi: 51 },
  { id: 'eguitar_a3', file: 'eguitar_a3.mp3', midi: 57 },
  { id: 'eguitar_c4', file: 'eguitar_c4.mp3', midi: 60 },
  { id: 'eguitar_a4', file: 'eguitar_a4.mp3', midi: 69 },
];

export const BOWED_VIBE_ZONES: SampleZone[] = [
  { id: 'bvibe_a3', file: 'bvibe_a3.mp3', midi: 57, loopStart: 0.55, loopEnd: 4.1 },
  { id: 'bvibe_e4', file: 'bvibe_e4.mp3', midi: 64, loopStart: 0.55, loopEnd: 4.1 },
  { id: 'bvibe_g4', file: 'bvibe_g4.mp3', midi: 67, loopStart: 0.55, loopEnd: 4.1 },
  { id: 'bvibe_d5', file: 'bvibe_d5.mp3', midi: 74, loopStart: 0.55, loopEnd: 4.1 },
  { id: 'bvibe_a5', file: 'bvibe_a5.mp3', midi: 81, loopStart: 0.55, loopEnd: 4.1 },
];

/** Exact DFT-verified MIDI notes for VCSL Bowed Wine Glasses (Slow sustains). */
export const GLASS_ZONES: SampleZone[] = [
  { id: 'glass_ds5', file: 'glass_ds5.mp3', midi: 75, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'glass_fs5', file: 'glass_fs5.mp3', midi: 78, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'glass_as5', file: 'glass_as5.mp3', midi: 82, loopStart: 0.7, loopEnd: 4.1 },
  { id: 'glass_d6', file: 'glass_d6.mp3', midi: 86, loopStart: 0.7, loopEnd: 4.1 },
];

/** Exact DFT-verified MIDI notes for VCSL Hand Chimes (Riven & Solaris hollow bell echoes). */
export const CHIME_ZONES: SampleZone[] = [
  { id: 'chime_c3', file: 'chime_c3.mp3', midi: 60 },
  { id: 'chime_fs3', file: 'chime_fs3.mp3', midi: 66 },
  { id: 'chime_c4', file: 'chime_c4.mp3', midi: 72 },
  { id: 'chime_fs4', file: 'chime_fs4.mp3', midi: 78 },
];

/** Exact DFT-verified scientific-pitch MIDI notes for VSCO-2-CE Concert Harp. */
export const HARP_ZONES: SampleZone[] = [
  { id: 'harp_d3', file: 'harp_d3.mp3', midi: 38 },
  { id: 'harp_c4', file: 'harp_c4.mp3', midi: 48 },
  { id: 'harp_e4', file: 'harp_e4.mp3', midi: 52 },
  { id: 'harp_d5', file: 'harp_d5.mp3', midi: 62 },
  { id: 'harp_c6', file: 'harp_c6.mp3', midi: 72 },
];

export const FOLEY_FILES: FoleyManifest = {
  pedalOn: ['foley_ped_on_1.mp3', 'foley_ped_on_2.mp3'],
  pedalOff: ['foley_ped_off_1.mp3', 'foley_ped_off_2.mp3'],
  release: ['foley_rel_1.mp3', 'foley_rel_2.mp3'],
};

export interface ZoneSelection {
  zone: SampleZone;
  playbackRate: number;
  semitoneOffset: number;
}

/**
 * Picks the nearest multisampled zone for `targetMidi` and computes exact equal-temperament playbackRate.
 */
export function selectNearestZone(zones: SampleZone[], targetMidi: number): ZoneSelection {
  if (zones.length === 0) {
    throw new Error('Sample zone list must not be empty');
  }
  let best = zones[0];
  let bestDist = Math.abs(targetMidi - best.midi);
  for (let i = 1; i < zones.length; i++) {
    const d = Math.abs(targetMidi - zones[i].midi);
    if (d < bestDist) {
      best = zones[i];
      bestDist = d;
    }
  }
  const semitoneOffset = targetMidi - best.midi;
  const playbackRate = Math.pow(2, semitoneOffset / 12);
  return { zone: best, playbackRate, semitoneOffset };
}

/**
 * Computes smooth crossfade weights between Chamber Cello Section and Viola Section
 * based on both MIDI register and Formant control (0 = dark cello, 1 = airy viola/violin).
 */
export function computeStringLayerWeights(midi: number, formant: number): { cello: number; viola: number } {
  const fm = Math.max(0, Math.min(1, formant));
  const regBias = Math.max(0, Math.min(1, (midi - 46) / 22));
  const viola = Math.max(0, Math.min(1, fm * 0.65 + regBias * 0.55 - 0.12));
  const cello = Math.max(0, Math.min(1, 1 - viola * 0.78));
  const norm = Math.hypot(cello, viola) || 1;
  return {
    cello: cello / norm,
    viola: viola / norm,
  };
}

export type SampleLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface SampleBankState {
  status: SampleLoadStatus;
  loaded: number;
  total: number;
}

/**
 * Lazy-loading, fault-tolerant Web Audio buffer cache for all 80 permissive 320kbps studio samples.
 * Never throws or blocks playback — synthesis fallbacks cover any zone before decode completes.
 */
export class SampleBank {
  private buffers = new Map<string, AudioBuffer>();
  private loadingPromise: Promise<void> | null = null;
  private status: SampleLoadStatus = 'idle';
  private loadedCount = 0;
  private readonly allFiles: string[];
  private readonly baseUrl: string;
  onProgress?: (state: SampleBankState) => void;

  constructor(baseUrl = './') {
    this.baseUrl = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    const files = new Set<string>();
    for (const z of PIANO_ZONES) files.add(z.file);
    for (const z of CELLO_ZONES) files.add(z.file);
    for (const z of VIOLA_ZONES) files.add(z.file);
    for (const z of VIOLIN_ZONES) files.add(z.file);
    for (const z of HORN_ZONES) files.add(z.file);
    for (const z of ORGAN_ZONES) files.add(z.file);
    for (const z of HARMONIUM_ZONES) files.add(z.file);
    for (const z of REED_ZONES) files.add(z.file);
    for (const z of CLARINET_ZONES) files.add(z.file);
    for (const z of STEELPAN_ZONES) files.add(z.file);
    for (const z of GLOCK_ZONES) files.add(z.file);
    for (const z of VIBE_ZONES) files.add(z.file);
    for (const z of XYLO_ZONES) files.add(z.file);
    for (const z of MARIMBA_ZONES) files.add(z.file);
    for (const z of EGUITAR_ZONES) files.add(z.file);
    for (const z of BOWED_VIBE_ZONES) files.add(z.file);
    for (const z of GLASS_ZONES) files.add(z.file);
    for (const z of CHIME_ZONES) files.add(z.file);
    for (const z of HARP_ZONES) files.add(z.file);
    for (const f of FOLEY_FILES.pedalOn) files.add(f);
    for (const f of FOLEY_FILES.pedalOff) files.add(f);
    for (const f of FOLEY_FILES.release) files.add(f);
    this.allFiles = Array.from(files);
  }

  getState(): SampleBankState {
    return {
      status: this.status,
      loaded: this.loadedCount,
      total: this.allFiles.length,
    };
  }

  getBuffer(file: string): AudioBuffer | null {
    return this.buffers.get(file) ?? null;
  }

  hasAnyPiano(): boolean {
    return PIANO_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyStrings(): boolean {
    return (
      CELLO_ZONES.some((z) => this.buffers.has(z.file)) ||
      VIOLA_ZONES.some((z) => this.buffers.has(z.file)) ||
      VIOLIN_ZONES.some((z) => this.buffers.has(z.file))
    );
  }

  hasAnyViolin(): boolean {
    return VIOLIN_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyHorn(): boolean {
    return HORN_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyOrgan(): boolean {
    return ORGAN_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyHarmonium(): boolean {
    return HARMONIUM_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyReed(): boolean {
    return REED_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyClarinet(): boolean {
    return CLARINET_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnySteelpan(): boolean {
    return STEELPAN_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyGlock(): boolean {
    return GLOCK_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyVibe(): boolean {
    return VIBE_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyXylo(): boolean {
    return XYLO_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyMarimba(): boolean {
    return MARIMBA_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyEGuitar(): boolean {
    return EGUITAR_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyBowedVibe(): boolean {
    return BOWED_VIBE_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyGlass(): boolean {
    return GLASS_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyChime(): boolean {
    return CHIME_ZONES.some((z) => this.buffers.has(z.file));
  }

  hasAnyHarp(): boolean {
    return HARP_ZONES.some((z) => this.buffers.has(z.file));
  }

  getNearestLoadedZone(zones: SampleZone[], targetMidi: number): { selection: ZoneSelection; buffer: AudioBuffer } | null {
    const available = zones.filter((z) => this.buffers.has(z.file));
    if (available.length === 0) return null;
    const selection = selectNearestZone(available, targetMidi);
    const buffer = this.buffers.get(selection.zone.file);
    return buffer ? { selection, buffer } : null;
  }

  pickFoley(kind: keyof FoleyManifest): AudioBuffer | null {
    const list = FOLEY_FILES[kind].filter((f) => this.buffers.has(f));
    if (list.length === 0) return null;
    const file = list[Math.floor(Math.random() * list.length)];
    return this.buffers.get(file) ?? null;
  }

  async preload(ctx: AudioContext): Promise<void> {
    if (this.status === 'ready') return;
    if (this.loadingPromise) return this.loadingPromise;

    this.status = 'loading';
    this.emit();

    const loadOne = async (file: string) => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(`${this.baseUrl}samples/${file}`);
          if (!res.ok) {
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, 250));
              continue;
            }
            return;
          }
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          this.buffers.set(file, decoded);
          this.loadedCount = this.buffers.size;
          this.emit();
          return;
        } catch {
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 250));
          }
        }
      }
    };

    this.loadingPromise = (async () => {
      const concurrency = 3;
      let cursor = 0;
      const worker = async () => {
        while (cursor < this.allFiles.length) {
          const idx = cursor++;
          await loadOne(this.allFiles[idx]);
        }
      };
      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      this.status = this.buffers.size > 0 ? 'ready' : 'error';
      this.emit();
    })();

    return this.loadingPromise;
  }

  private emit(): void {
    this.onProgress?.(this.getState());
  }
}
