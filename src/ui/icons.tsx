import type { VoiceKey } from '../audio/types';

/** 24-unit line icons. */
export const PATHS = {
  play: 'M8 5.5v13l10.5-6.5z', pause: 'M8.5 6v12M15.5 6v12', volume: 'M5 9.5h3l4-3.5v12l-4-3.5H5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11', muted: 'M5 9.5h3l4-3.5v12l-4-3.5H5zM16 9.5l5 5M21 9.5l-5 5',
  search: 'M10.5 5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M15 15l4 4', plus: 'M12 6v12M6 12h12', minus: 'M6 12h12', grip: 'M7 9h10M7 15h10', map: 'M4 7l5-2 6 2 5-2v12l-5 2-6-2-5 2zM9 5v12M15 7v12',
  land: 'M3 18l6-8 4.5 5.5 3-3.500L21 18M17 6.500a1.800 1.800 0 1 0 .01 0', sliders: 'M4 8h9M17 8h3M15 5.8v4.4M4 16h3M11 16h9M9 13.8v4.4', left: 'M14.5 6l-6 6 6 6', right: 'M9.5 6l6 6-6 6', down: 'M6 9.500l6 6 6-6', up: 'M6 14.5l6-6 6 6',
  home: 'M4 11.5L12 5l8 6.5M6.500 10v9h11v-9', close: 'M7 7l10 10M17 7L7 17', trash: 'M6 8h12M9.5 8V5.5h5V8M8 8l.8 11h6.4L16 8', dice: 'M4 12a8 8 0 0 1 13.700-5.600L20 8.500M20 4.500v4h-4M20 12a8 8 0 0 1-13.700 5.600L4 15.500M4 19.500v-4h4', save: 'M7 4.500h10v15l-5-4-5 4z',
  droneMix: 'M5 19L19 5M7 6c3 0 3 3 5.500 3.500S18 12 18 17', pianoMix: 'M5 6h14v12H5zM9.700 6v7M14.300 6v7M9.700 18v-5M14.300 18v-5', malletMix: 'M4 9.500C4 7.300 7.600 5.500 12 5.500s8 1.800 8 4-3.600 4-8 4-8-1.800-8-4zM4 9.500c0 5 3.600 9 8 9s8-4 8-9',
  xyloMix: 'M5 6v12M9.700 7v10M14.300 8v8M19 9v6M3.500 10.500l17 1M3.500 14l17-1', bellMix: 'M12 5c-3.500 0-4.500 3-4.500 6S6 15.500 5.500 16.500h13C18 15.500 16.500 14 16.500 11S15.500 5 12 5zM10.500 19h3',
  choirMix: 'M8 8.500a2.200 2.200 0 1 0 0-.1M4.500 18c0-3 1.500-5 3.700-5M16 8.500a2.200 2.200 0 1 0 0-.1M9.500 18.500c0-3.500 1-5.500 2.500-5.500s2.500 2 2.500 5.500M15.800 13c2.200 0 3.700 2 3.700 5', clarinetMix: 'M5 19.500l3-1L18.500 8 16 5.500 5.500 16zM16 5.500l2-1.500 2 2-1.500 2M10 14h.01M12.500 11.500h.01M15 9h.01',
  pluckMix: 'M12 19c-3-3.200-6-7-6-10 0-2 2.500-3.200 6-3.200S18 7 18 9c0 3-3 6.800-6 10z', subMix: 'M5 9v9M9 5.500V18M13 7.500V18M17 11v7M3.500 18h16', percMix: 'M5 9c0-1.700 3.100-3 7-3s7 1.300 7 3-3.100 3-7 3-7-1.300-7-3zM5 9v6.500c0 1.700 3.100 3 7 3s7-1.300 7-3V9',
} satisfies Record<VoiceKey, string> & Record<string, string>;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, fill = false }: { name: IconName; size?: number; fill?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={40 / size > 2 ? 2 : 40 / size} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
