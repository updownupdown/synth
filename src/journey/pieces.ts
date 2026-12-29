/** The parts of a song as the screen shows them. */
import { arcOf } from '../audio/route';
import type { SongStudyDef } from '../audio/studies';

export interface Piece { name: string; sec: number; /** Its first step in the song's own form. */ first: number; /** How full it gets on its way, as a CSS clip path. */ shape: string }

/** Neighbours with one aim are one part to the ear, so they are one here too, and no name carries a number. */
export function piecesOf(study: SongStudyDef): Piece[] {
  const steps = arcOf(study.song.id)?.steps, out: Array<Piece & { line: Array<[number, number]> }> = [];
  const high = (k: number) => 0.16 + 0.68 * (steps ? steps[(k + steps.length) % steps.length].to : 0.5);
  study.sections.forEach(({ name, sec }, k) => {
    const plain = name.replace(/ \d+$/, ''), last = out.at(-1);
    if (last?.name === plain) { last.sec += sec; last.line.push([last.sec, high(k)]); } else out.push({ name: plain, sec, first: k, shape: '', line: [[0, high(k - 1)], [sec, high(k)]] });
  });
  return out.map(({ line, ...q }) => ({ ...q, shape: `polygon(0 100%, ${line.map(([t, h]) => `${((100 * t) / q.sec).toFixed(1)}% ${(100 - 100 * h).toFixed(1)}%`).join(', ')}, 100% 100%)` }));
}
