import type { SynthParams } from './types';

/** Slider positions before any music has set them. */
export const DEFAULT_PARAMS: SynthParams = {
  droneMix: 0, pianoMix: 0, malletMix: 0, xyloMix: 0, bellMix: 0, choirMix: 0, clarinetMix: 0, pluckMix: 0, subMix: 0, percMix: 0, airMix: 0,
  attack: 2, release: 4, brightness: 0.5, motion: 0.5, felt: 0.5, reverbSpace: 'hall', reverbMix: 0.5, shimmer: 0, tapeWow: 0.2, echoMix: 0.1, warmth: 0.1,
  toneMood: 'auto', scaleKey: 'A_minor', evolveKeys: true, pace: 8, master: 0.74,
};
