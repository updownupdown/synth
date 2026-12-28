/**
 * Writes down every harmony of a route before any of it sounds, so a picture of the evening can
 * be drawn and skipped through, and the audio thread plays exactly what the picture shows.
 *
 * Each stop's harmonies come from its own seed and are counted from its arrival. Changing one
 * stop therefore leaves the others as they were. Only the harmony that leads into a stop looks
 * at the stop before.
 */
import { heardIn, holdOf, pickChord, type Moment, type PlannedChord } from './core/conductor';
import { mulberry, type Harmony } from './core/model';
import type { Route } from './route';

export interface EveningChord extends PlannedChord {
  /** Stays the same while the stop keeps its seed. */
  tag: string;
}

/** A round longer than this may be left in the middle. */
const PATIENCE = 75;
/** A round is a list of harmonies that always follow one another in that order and close on the last. */
const isRound = (h: Harmony): boolean => !!h.loop && h.chords.length > 1 && h.chords.every((c, i) => (c.to?.[(i + 1) % h.chords.length] ?? 0) > 0.99);
const roundOf = (m: Moment): number => m.harmony.chords.reduce((s, c) => s + (c.sec ?? 0), 0);
const mod = (a: number): number => ((a % 12) + 12) % 12;

function spell(m: Moment, h: Harmony, pick: number, t: number, dur: number, id: number, tag: string): EveningChord {
  const c = h.chords[pick] ?? { bass: 0, notes: [0, 7] };
  const up = (n: number) => mod(n + h.tonic);
  const chord = { id, tag, t, dur, tonic: h.tonic, scale: h.scale.map(up), bass: up(c.bass), notes: c.notes.map(up), home: h.home.map(up) };
  return { ...chord, sounding: heardIn(m, chord) };
}

/**
 * `shape` turns the place at a time into the harmony asked for (mood, key, pace). It must not
 * depend on levels, or moving a slider would rewrite the evening. The last stop is written
 * `after` seconds past its end.
 */
export function writeEvening(route: Route, shape: (m: Moment, stop: number) => Moment, after = 1200): EveningChord[] {
  const out: EveningChord[] = [];
  route.stops.forEach((_, i) => {
    const { arrive, cross, leave, end } = route.span(i);
    const seed = route.seedOf(i);
    const rnd = mulberry(seed);
    let last = -1;
    const seen = new Map<string, Moment>();
    const at = (t: number): Moment => {
      const k = route.sceneKey(i, t);
      let m = seen.get(k);
      if (!m) { m = shape(route.home(i, t), i); seen.set(k, m); }
      return m;
    };
    if (i > 0) {
      // the way in: the harmony that shares most with the one before, from the middle of the crossing
      const m = at(arrive);
      const h = m.harmony;
      const before = out[out.length - 1];
      const old = [before.bass, ...before.notes];
      const shared = h.chords.map((c) => [c.bass, ...c.notes].filter((n) => old.includes(mod(n + h.tonic))).length / (c.notes.length + 1));
      const pick = shared.indexOf(Math.max(...shared));
      const t = arrive - cross / 2;
      if (cross > 0) out.push(spell(m, h, pick, t, cross / 2, out.length + 1, `${seed}-in`));
    }
    const next = route.stops[i + 1] ? route.span(i + 1) : null;
    const stopAt = next ? next.arrive - next.cross / 2 : end + after;
    let t = arrive;
    let m: Moment | null = null;
    let since = arrive;
    for (let n = 0; t < stopAt - 0.05 && n < 20000; n++) {
      // a song kept to its round changes part where the round comes home, not in the middle of it
      const here = at(Math.min(t, leave - 0.01));
      let want = here;
      if (m && isRound(m.harmony) && last >= 0) {
        if (last < m.harmony.chords.length - 1) { if (t - since <= PATIENCE) want = m; } // in the middle of it
        else want = at(Math.min(t + 0.45 * roundOf(m), leave - 0.01)); // home: go on now if the next part is near
      }
      if (want !== m) { m = want; if (isRound(m.harmony)) last = -1; }
      if (last < 0 || (last === m.harmony.chords.length - 1)) since = t;
      const pick = last < 0 && isRound(m.harmony) ? 0 : pickChord(m.harmony.chords, last < m.harmony.chords.length ? last : -1, rnd);
      const dur = holdOf(m, pick, rnd);
      last = pick;
      let d = Math.min(dur, stopAt - t);
      if (stopAt - t - d < 1.2) d = stopAt - t; // no scrap of a harmony before the key changes, or at the very end
      out.push(spell(m, m.harmony, pick, t, d, out.length + 1, `${seed}-${n}`));
      t += d;
    }
  });
  return out;
}
