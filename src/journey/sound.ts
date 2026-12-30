/** What a spot on the map sounds like as slider positions, and which spot sounds most like some sliders. */
import { blend, momentOf } from '../audio/core/conductor';
import { DEFAULT_PARAMS } from '../audio/params';
import { paramsOf, shown, SINGLE_KEYS } from '../audio/shape';
import { songById } from '../audio/studies';
import type { SynthParams } from '../audio/types';
import { blendAt, BOX, CHANGES, heardAt, pointOf, MOVE_SPOTS, OWN_SPOTS, setOwn, SONG_SPOTS, type Blend, type Point } from '../land/places';

/** The sliders of a mix of songs as it is by itself. */
export function soundOf(mix: Record<string, number>): SynthParams {
  const ids = Object.keys(mix);
  return paramsOf(blend(ids.map((id) => momentOf(songById(id), songById(id).scenes.length > 1 ? 1 : 0)), ids.map((id) => mix[id])), DEFAULT_PARAMS);
}
const heard = new Map<string, SynthParams>();
/** The sliders of a spot as it is heard now. */
export const soundAt = (x: number, y: number): SynthParams => sliders(heardAt(x, y));
/** The sliders of a spot as it was made, without the listener's changes. */
export const madeAt = (x: number, y: number): SynthParams => sliders(blendAt(x, y));
function sliders(b: Blend): SynthParams {
  const k = JSON.stringify(b);
  let p = heard.get(k);
  if (!p) {
    p = shown(soundOf(b.mix), b.with);
    if (heard.size > 300) heard.clear();
    heard.set(k, p);
  }
  return p;
}

const FEEL = [['reverbMix', 0.5], ['brightness', 0.6], ['shimmer', 0.4], ['echoMix', 0.3]] as const;
let grid: Array<{ p: Point; v: SynthParams }> | null = null;
/** The free spot whose own sound is closest to these sliders. `keep` is the world that is being placed. */
export function spotFor(want: SynthParams, keep?: string): Point {
  if (!grid) {
    // measured without the listener's worlds, or each would only find itself
    const own = OWN_SPOTS;
    setOwn([]);
    grid = [];
    for (let x = BOX.x0 + 14; x < BOX.x1; x += 18) for (let y = BOX.y0 + 22; y < BOX.y1; y += 18) {
      const near = Math.min(...[...SONG_SPOTS, ...MOVE_SPOTS].map((q) => Math.hypot(q.x - x, q.y - y)));
      if (near > 20 && near < 66) { const b = blendAt(x, y); grid.push({ p: [x, y], v: shown(soundOf(b.mix), b.with) }); }
    }
    setOwn(own);
  }
  let best: Point = [420, 370], low = Infinity;
  const taken = CHANGES.flatMap((c) => (c.at.includes(':') ? [] : [pointOf(c.at)!])); // a changed spot without a name keeps its place
  for (const { p, v } of grid) {
    if (OWN_SPOTS.some((q) => q.id !== keep && Math.hypot(q.x - p[0], q.y - p[1]) < 26) || taken.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 12)) continue;
    let d = 0;
    // a quiet instrument matters less than a loud one, and a missing one most of all
    for (const k of SINGLE_KEYS) d += (Math.max(want[k], 0.3) - Math.max(v[k], 0.3)) ** 2;
    for (const [k, w] of FEEL) d += w * (want[k] - v[k]) ** 2;
    if (d < low) { low = d; best = p; }
  }
  return best;
}
