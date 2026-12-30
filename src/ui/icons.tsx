import type { Instrument } from '../audio/core/model';
import type { VoiceKey } from '../audio/types';

/** 24-unit line icons. */
export const PATHS = {
  play: 'M8 5.5v13l10.5-6.5z', pause: 'M8.5 6v12M15.5 6v12', volume: 'M5 9.5h3l4-3.5v12l-4-3.5H5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11', muted: 'M5 9.5h3l4-3.5v12l-4-3.5H5zM16 9.5l5 5M21 9.5l-5 5',
  plus: 'M12 6v12M6 12h12', map: 'M4 7l5-2 6 2 5-2v12l-5 2-6-2-5 2zM9 5v12M15 7v12',
  land: 'M3 18l6-8 4.5 5.5 3-3.500L21 18M17 6.500a1.800 1.800 0 1 0 .01 0', sliders: 'M4 8h9M17 8h3M15 5.8v4.4M4 16h3M11 16h9M9 13.8v4.4', left: 'M14.5 6l-6 6 6 6', right: 'M9.5 6l6 6-6 6', down: 'M6 9.500l6 6 6-6', up: 'M6 14.500l6-6 6 6',
  parts: 'M3.5 6h17M3.5 11.500h17M3.5 16h5.500c3.500 0 2.500 3.500 6 3.500h5.500', room: 'M4.500 20v-8.500a7.500 7.500 0 0 1 15 0V20M9 20v-6.500a3 3 0 0 1 6 0V20M2.500 20h19', layers: 'M12 4l8.500 4.500L12 13 3.500 8.500zM4 12.500l8 4.300 8-4.300M4 16l8 4.300L20 16',
  home: 'M4 11.5L12 5l8 6.5M6.500 10v9h11v-9', close: 'M7 7l10 10M17 7L7 17', trash: 'M6 8h12M9.5 8V5.5h5V8M8 8l.8 11h6.4L16 8', swap: 'M4 12a8 8 0 0 1 13.700-5.600L20 8.500M20 4.500v4h-4M20 12a8 8 0 0 1-13.700 5.600L4 15.500M4 19.500v-4h4',
  gear: 'M12 8.700a3.300 3.300 0 1 0 0 6.600a3.300 3.300 0 0 0 0-6.600M10.300 3.500h3.400l.5 2.500 1.700 1 2.400-.9 1.700 3-1.900 1.600v2.600l1.900 1.600-1.700 3-2.400-.9-1.700 1-.5 2.500h-3.400l-.5-2.500-1.700-1-2.400.9-1.700-3 1.900-1.600v-2.600L4 9.100l1.700-3 2.400.9 1.700-1z',
  undo: 'M8.500 4.500L4 9l4.500 4.500M4 9h9.500a5.500 5.500 0 0 1 0 11H8', redo: 'M15.500 4.500L20 9l-4.500 4.500M20 9h-9.500a5.500 5.500 0 0 0 0 11H16', check: 'M5 12.500l4.500 4.500L19 7.500',
  mood: 'M12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 0 0 0-17M12 3.500c-5 5-5 12 0 17M12 3.500v17', tone: 'M12 3.500v2.500M12 18v2.500M3.500 12H6M18 12h2.500M6 6l1.700 1.700M16.300 16.300L18 18M6 18l1.700-1.700M16.300 7.700L18 6M12 8.800a3.200 3.200 0 1 0 0 6.400a3.200 3.200 0 0 0 0-6.400',
  // how large a space is
  room1: 'M9 19v-4a3 3 0 0 1 6 0v4M4 19h16', room2: 'M7.500 19v-6a4.500 4.500 0 0 1 9 0v6M3 19h18', room3: 'M5 19.500v-8a7 7 0 0 1 14 0v8M9 19.500V13a3 3 0 0 1 6 0v6.500M2.500 19.500h19', room4: 'M7 18.500a4 4 0 0 1-.5-8a5.500 5.500 0 0 1 10.500-1.500a4.800 4.800 0 0 1 .5 9.500z',
  // how the chords move: their own way, in long steps, over one line that stays
  walk1: 'M3 15h3.500v-4H11v6h4.500V8H21', walk2: 'M3 15.500h8.500v-6H21', walk3: 'M3 18.500h18M3 12h4.500V8.500H12V12h4.500V6.500H21',
  bright: 'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8M12 2.800v2M12 19.200v2M2.800 12h2M19.200 12h2M5.500 5.500l1.400 1.400M17.100 17.100l1.400 1.400M5.500 18.500l1.400-1.400M17.100 6.900l1.400-1.400', echo: 'M4 6v12M9 8v8M14 9.500v5M19 11v2',
  shine: 'M12 3.500l1.900 6.600 6.600 1.900-6.600 1.900L12 20.500l-1.900-6.600L3.500 12l6.600-1.900z', depth: 'M3.500 5.500h17v13h-17zM8 9h8v6H8zM3.500 5.500L8 9M20.500 5.500L16 9M3.500 18.500L8 15M20.500 18.500L16 15',
  wobble: 'M3 12c1.500-5 3-5 4.500 0s3 5 4.500 0 3-5 4.500 0 3 5 4.500 0', tape: 'M3 6.500h18v11H3zM8 9.800a2.200 2.200 0 1 0 0 4.400a2.200 2.200 0 0 0 0-4.400M16 9.800a2.200 2.200 0 1 0 0 4.400a2.200 2.200 0 0 0 0-4.400M8 14.200h8', time: 'M12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 0 0 0-17M12 7.500V12l3 2',
  // instruments, each drawn to be told apart at 18 pixels on a hill
  strings: 'M12 8C15.2 8 16.4 9.3 16.1 11.1C15.9 12.3 14.6 12.8 14.6 13.7C14.6 14.6 17.2 15 17.2 17.4C17.2 19.6 15 20.4 12 20.4C9 20.4 6.8 19.6 6.8 17.4C6.8 15 9.4 14.6 9.4 13.7C9.4 12.8 8.1 12.3 7.9 11.1C7.6 9.3 8.8 8 12 8ZM12 8L12 1.8M12 20.4L12 23M10.4 3.2L13.6 3.2M10.6 16.6L13.4 16.6',
  violins: 'M13.07 8.81C15.05 10.48 15.12 12.08 13.91 13.19C13.13 13.94 11.94 13.51 11.32 14.26C10.69 15 12.14 16.64 10.47 18.62C8.95 20.44 6.63 20.19 4.8 18.66C2.98 17.13 2.33 14.89 3.86 13.07C5.52 11.08 7.39 12.22 8.01 11.48C8.63 10.74 8 9.64 8.61 8.74C9.49 7.36 11.08 7.15 13.07 8.81ZM13.07 8.81L17.79 3.19M21.5 10.5L10.5 22M21.5 10.5l.6 1.7',
  horn: 'M9.5 4.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 0 0 0-11M9.5 8a2 2 0 1 0 0 4a2 2 0 0 0 0-4M15 10c.2 3.2 2.5 4 6 2.8M9.5 15.5c3.2.2 4 2.5 3 6M21 12.8L12.5 21.5',
  organ: 'M3.5 9h4.2v11.5H3.5zM9.9 3.5h4.2v17H9.9zM16.3 9h4.2v11.5h-4.2zM3.5 16.5h4.2M9.9 16.5h4.2M16.3 16.5h4.2',
  reed: 'M3 6h4v12H3zM17 6h4v12h-4zM7 8l2.5-1.5L12 8l2.5-1.5L17 8M7 16l2.5 1.5L12 16l2.5 1.5L17 16M9.5 6.5v11M12 8v8M14.5 6.5v11',
  clarinet: 'M17.8 2.8L8 14.8M20.6 5L10.8 17M17.8 2.8L20.6 5M8 14.8c-1.5 1.7-3 2.3-5 2.5L7.9 21.5c.5-2 1.4-3.2 2.9-4.5M12.1 9.8l2.8 2.3M15 6.3l2.8 2.3',
  glass: 'M7 3.5h10c.3 5.5-1.2 9.5-5 9.5S6.7 9 7 3.5zM12 13v7.5M8 20.5h8M7.3 7.5h9.4',
  bowed: 'M2.5 9c0-1.6 4.2-3 9.5-3s9.5 1.4 9.5 3-4.2 2.5-9.5 2.5S2.5 10.6 2.5 9zM12 6V3.5M12 11.5V20.5M8 20.5h8',
  choir: 'M8.5 4.5a3 3 0 1 0 0 6a3 3 0 0 0 0-6M2.8 19.5c0-4 2.2-6 5.7-6s5.7 2 5.7 6M15.5 5.5c1.3 1.3 1.3 3.2 0 4.5M18.5 3.3c2.5 2.5 2.5 6.4 0 8.9',
  synth: 'M3 6h18v12.5H3zM3 12h18M7.5 12v6.5M12 12v6.5M16.5 12v6.5M6.5 9h.01M10 9h.01M14 9h4',
  wave: 'M2.5 12c1.6-6 3.2-7.5 4.75-7.5C10.5 4.5 13.5 19.5 16.75 19.5c1.55 0 3.15-1.5 4.75-7.5',
  piano: 'M3.5 5h17v14h-17zM9.2 19v-6.5M14.8 19v-6.5M7.7 5v7.5h3V5M13.3 5v7.5h3V5',
  pan: 'M3 9c0-2.6 4-4.5 9-4.5s9 1.9 9 4.5-4 4.5-9 4.5S3 11.6 3 9zM3 9c.3 6 4 10.5 9 10.5S20.7 15 21 9M8.2 8.3h1.8M14 8.3h1.8M11 11h2',
  wood: 'M4.5 4.5v15M9.5 6v12M14.5 7.5v9M19.5 9v6M2.5 9.5l19 1M2.5 14.5l19-1',
  log: 'M15.5 3.5a5 5 0 0 1 5 5c0 3-2.7 4.7-5.4 4.7a4.5 4.5 0 0 1-4.3-4.3c0-2.7 1.7-5.4 4.7-5.4M11.8 12.2L4 20M14.5 7.5h.01M17 9.5h.01',
  bar: 'M3 6h13v3.5H3zM3 12.5h10V16H3zM21 5l-5.5 13M15.2 17.6a1.7 1.7 0 1 0 .1 0',
  chime: 'M3 4h18M6 4v9M10 4v12M14 4v14.5M18 4v17',
  bell: 'M12 4c-3.7 0-5 3-5 6.5S6 15.5 4.5 17h15c-1.5-1.5-2.5-3-2.5-6.5S15.7 4 12 4zM10 20h4',
  guitar: 'M14.53 9.85C16.49 11.49 16.61 12.87 15.57 13.79C14.87 14.48 14.24 14.47 13.89 15.19C13.53 15.92 14.06 17.12 12.8 18.63C11.29 20.43 9.18 20.19 7.23 18.56C5.27 16.92 4.68 14.88 6.19 13.08C7.45 11.58 8.73 11.89 9.38 11.41C10.04 10.94 9.91 10.32 10.47 9.51C11.2 8.33 12.58 8.21 14.53 9.85ZM11.76 13.15L19.57 3.84M18.22 2.71L20.92 4.98',
  harp: 'M5.5 20.5V3.5c3 0 4 3.5 7.5 3.5s3.5-2 6.5-1c.5 5-4.5 11-10.5 14.5zM9 5.5v11.5M12.5 7v8M16 6.5v5',
  sub: 'M5 3h14v18H5zM12 9.5a4.2 4.2 0 1 0 0 8.4a4.2 4.2 0 0 0 0-8.4M12 13.6h.01M12 6.2h.01',
  drum: 'M4 8.5c0-2 3.6-3.5 8-3.5s8 1.5 8 3.5-3.6 3.5-8 3.5-8-1.5-8-3.5zM4 8.5v7.5c0 2 3.6 3.5 8 3.5s8-1.5 8-3.5V8.5M8 12v7M16 12v7',
  air: 'M3 9h9.5a2.7 2.7 0 1 0-2.7-2.7M3 13h14.5a2.7 2.7 0 1 1-2.7 2.7M3 17h6.5a2 2 0 1 1-2 2',
} satisfies Record<string, string>;
export type IconName = keyof typeof PATHS;
/** The picture of each instrument. */
export const INSTRUMENT_ICON: Record<Instrument, IconName> = {
  strings: 'strings', violins: 'violins', horn: 'horn', organ: 'organ', reed: 'reed', clarinet: 'clarinet', glass: 'glass', bowed: 'bowed', choir: 'choir', saw: 'synth', hollow: 'synth', warm: 'synth', synth: 'synth',
  piano: 'piano', pan: 'pan', marimba: 'wood', wood: 'wood', bar: 'bar', glock: 'bar', chime: 'chime', guitar: 'guitar', harp: 'harp', log: 'log', sub: 'sub', drum: 'drum', air: 'air',
};
/** The picture of each slider of a world of one's own. */
export const VOICE_ICON: Record<VoiceKey, IconName> = { droneMix: 'strings', pianoMix: 'piano', malletMix: 'pan', xyloMix: 'wood', bellMix: 'bar', choirMix: 'choir', clarinetMix: 'clarinet', pluckMix: 'guitar', subMix: 'reed', percMix: 'drum', stringMix: 'strings', hornMix: 'horn', metalMix: 'bar', glassMix: 'glass', voiceMix: 'choir', synthMix: 'synth', organMix: 'organ', reedMix: 'reed', bassMix: 'sub' };

export function Icon({ name, size = 22, fill = false }: { name: IconName; size?: number; fill?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={40 / size > 2 ? 2 : 40 / size} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
