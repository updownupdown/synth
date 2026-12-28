/// <reference lib="webworker" />
/** Turns decoded recordings into playable tables away from the page and the audio thread. */
import type { Instrument } from '../core/model';
import { buildInstrument, type Clip, type SoundTable } from '../core/tables';

export interface BuildJob { inst: Instrument; clips: Array<[string, Clip]>; rate: number }
export interface Built { inst: Instrument; tables: SoundTable[] }

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = (e: MessageEvent<BuildJob>) => {
  const { inst, clips, rate } = e.data;
  const tables = buildInstrument(inst, new Map(clips), rate);
  const move = new Set<ArrayBufferLike>();
  for (const t of tables) for (const a of t.kind === 'held' ? [t.data] : [t.left, t.right, t.tail]) if (a) move.add(a.buffer);
  scope.postMessage({ inst, tables } satisfies Built, [...move] as Transferable[]);
};
