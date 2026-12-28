/**
 * Every harmony of the evening, written out before it is played, so the land is there from the start and only passes by.
 * Times are real seconds from the beginning of the evening, as the engine counts them.
 */
import { Conductor } from '../audio/core/conductor';
import { describeChord } from '../audio/engine-view';
import { Route as EngineRoute, type RouteStop } from '../audio/route';
import type { PlannedChordStep } from '../audio/types';

export interface EveningChord {
  /** Stays the same for as long as its stop does. */
  id: string;
  at: number;
  sec: number;
  step: PlannedChordStep;
  /** The harmonies of one place belong together. */
  group: string;
}
/** A place the engine goes to, with what decides its harmonies. */
export interface Part { group: string; seed: number; at: number; leave: number; cross: number; stop: RouteStop }

const TAIL = 180;
const cache = new Map<string, Array<{ sec: number; step: PlannedChordStep }>>();

/** The harmonies of one place from its beginning on. They depend on nothing but the place and its seed. */
function write(p: Part, long: number): Array<{ sec: number; step: PlannedChordStep }> {
  const key = `${p.seed}|${JSON.stringify(p.stop.mix)}|${JSON.stringify(p.stop.with ?? {})}`, had = cache.get(key);
  if (had && had.reduce((s, c) => s + c.sec, 0) >= long) return had;
  const c = new Conductor(p.seed), m = new EngineRoute([{ ...p.stop, minutes: 1 }]).moment(1);
  c.aim(m, 0, 0);
  let n = Math.ceil(long / 9) + 4, plan = c.ahead(0, n);
  while (plan[plan.length - 1].t + plan[plan.length - 1].dur < long) plan = c.ahead(0, (n += 12));
  const out = plan.map((q, i) => ({ sec: q.dur, step: describeChord(q, i ? plan[i - 1] : null) }));
  if (cache.size > 200) cache.clear();
  cache.set(key, out);
  return out;
}

export function writeEvening(parts: Part[]): EveningChord[] {
  const out: EveningChord[] = [];
  parts.forEach((p, i) => {
    const next = parts[i + 1], from = p.at - p.cross / 2, end = next ? next.at - next.cross / 2 : p.leave + TAIL;
    let t = from;
    write(p, end - from).every((c, n) => {
      const left = end - t, last = left - c.sec < 2.5, sec = last ? left : c.sec; // the last one is cut or stretched to meet the next place
      out.push({ id: `${p.group}.${n}`, at: t, sec, step: { ...c.step, uid: `${p.group}.${n}` }, group: p.group });
      t += sec;
      return !last;
    });
  });
  return out;
}
