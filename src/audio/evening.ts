/**
 * Writes down every harmony of a route before any of it sounds, so a picture of the evening can
 * be drawn and skipped through, and the audio thread plays exactly what the picture shows.
 *
 * Each stop's harmonies come from its own seed and are counted from its arrival. Changing one
 * stop therefore leaves the others as they were. Only the harmony that leads into a stop looks
 * at the stop before.
 */
import { BETWEEN, figureOf, heardIn, holdOf, isRound, pickChord, rests, roundOf, type Moment, type PlannedChord } from './core/conductor';
import { linked } from './core/harmonist';
import { mulberry, type Chord, type Harmony } from './core/model';
import type { Route } from './route';

export interface EveningChord extends PlannedChord {
  /** Stays the same while the stop keeps its seed. */
  tag: string;
}

/** A round longer than this may be left in the middle. */
const PATIENCE = 75;
const lengthOf = (m: Moment): number => m.harmony.chords.reduce((s, c) => s + (c.sec ?? 0), 0);
const mod = (a: number): number => ((a % 12) + 12) % 12;

const same = (a: PlannedChord, b: PlannedChord): boolean => a.bass === b.bass && a.tonic === b.tonic && a.notes.length === b.notes.length && a.notes.every((n) => b.notes.includes(n)) && !a.figure === !b.figure;

function spell(playing: Moment, h: Harmony, pick: number, t: number, dur: number, id: number, tag: string, seed: number): EveningChord {
  const c = h.chords[pick] ?? { bass: 0, notes: [0, 7] };
  const up = (n: number) => mod(n + h.tonic);
  const chord = { id, tag, t, dur, tonic: h.tonic, scale: h.scale.map(up), bass: up(c.bass), notes: c.notes.map(up), home: h.home.map(up), round: roundOf(h, seed), pick, ...figureOf(c, h.tonic) };
  return { ...chord, sounding: heardIn(playing, chord) };
}

const LINKS = new Map<string, Chord[]>();
/** The way into another key, looked up when the same one was asked for before: an evening is written anew after every change. */
function linkOf(ask: Parameters<typeof linked>): Chord[] {
  const key = JSON.stringify(ask), way = LINKS.get(key) ?? linked(...ask);
  if (LINKS.size > 200) LINKS.clear();
  LINKS.set(key, way);
  return way;
}

/**
 * `shape` turns the place at a time into the harmony asked for (mood, key, pace). It must not
 * depend on levels, or moving a slider would rewrite the evening. The last stop is written
 * `after` seconds past its end.
 */
export function writeEvening(route: Route, shape: (m: Moment, stop: number) => Moment, after = 1200): EveningChord[] {
  const out: EveningChord[] = [];
  /** Who of them really plays at that time, where the place has a plan. */
  const playing = (m: Moment, t: number): Moment => (route.planned(t) ? route.bend(m, t) : m);
  const usual = (h: Harmony): number => Math.sqrt(h.hold[0] * h.hold[1]);
  /** What core/harmonist.ts writes for a stop between songs, in the key, mode and pace asked for. */
  const written = (i: number, at: (t: number) => Moment) => {
    const { arrive, end } = route.span(i), next = route.stops[i + 1] ? route.span(i + 1) : null, h = at(arrive).harmony;
    return route.writtenAt(i, (next ? next.arrive - next.cross / 2 : end + after) - arrive, { harmony: h, slow: Math.round((usual(h) / usual(route.home(i, arrive).harmony)) * 100) / 100 });
  };
  route.stops.forEach((_, i) => {
    const { arrive, cross, leave, end } = route.span(i);
    const seed = route.seedOf(i);
    const rnd = mulberry(seed), begin = out.length;
    let last = -1;
    /** Numbers the harmonies and says where the deep bass is, unless a plan says that itself. */
    const settle = (from: number) => {
      const low = rests(mulberry(seed ^ 0x5bd1)), planned = route.phrases(i).length > 0;
      for (let k = from; k < out.length; k++) { const c = out[k], deep = planned ? undefined : low(at(Math.max(arrive, Math.min(c.t + 0.5, leave - 0.01))), c.dur); if (deep !== undefined) c.deep = deep; c.id = k + 1; }
    };
    const seen = new Map<string, Moment>();
    const at = (t: number): Moment => {
      const k = route.colorKey(i, t);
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
      if (cross > 0 && BETWEEN.theory && (before.tonic !== h.tonic || before.scale.join() !== m.harmony.scale.map((n) => mod(n + h.tonic)).join())) {
        // another key: a chord both keys can live with, then one that leans on the first harmony here
        const first = (written(i, at)?.list[0].chord ?? h.chords[isRound(h) ? 0 : pick]) as Chord, way = linkOf([h.scale, h.tonic, { bass: before.bass, notes: before.notes }, first, cross / 2 >= 9.5]);
        way.forEach((c, k) => { const sec = cross / 2 / way.length, x = spell(playing(m, t + k * sec), { ...h, chords: [c], loop: false }, 0, t + k * sec, sec, out.length + 1, k ? `${seed}-lean-in` : `${seed}-in`, seed); delete x.pick; out.push(x); });
      } else if (cross > 0) out.push(spell(playing(m, t), h, pick, t, cross / 2, out.length + 1, `${seed}-in`, seed));
    }
    const next = route.stops[i + 1] ? route.span(i + 1) : null;
    const stopAt = next ? next.arrive - next.cross / 2 : end + after;
    const own = written(i, at);
    if (own) {
      const h = at(arrive).harmony;
      own.list.forEach((w, n) => {
        const t0 = arrive + w.t, cut = stopAt - t0, d = cut - w.dur < 1.2 ? cut : w.dur;
        if (cut < 1.2) return;
        const c = spell(playing(at(Math.min(t0 + 0.01, leave - 0.01)), t0 + Math.min(4, d / 2)), { ...h, chords: [w.chord], loop: false }, 0, t0, d, out.length + 1, `${seed}-w${n}`, seed);
        delete c.pick;
        out.push({ ...c, job: w.job, singers: own.singers, lead: w.lead, line: w.line.filter((q) => q.at < d - 0.2), ...(w.into && d >= w.dur - 0.01 ? { into: { bass: mod(w.into.bass + h.tonic), sec: w.into.sec } } : {}) });
      });
      // the last chord stays until the next place is near, however long that is
      const z = out[out.length - 1];
      if (out.length > begin && z.t + z.dur < stopAt) z.dur = stopAt - z.t;
      settle(begin);
      return;
    }
    let t = arrive;
    let m: Moment | null = null;
    let since = arrive;
    for (let n = 0; t < stopAt - 0.05 && n < 20000; n++) {
      // a song kept to its round changes part where the round comes home, not in the middle of it
      const here = at(Math.min(t, leave - 0.01));
      let want = here;
      if (m && isRound(m.harmony) && last >= 0) {
        if (last < m.harmony.chords.length - 1) { if (t - since <= PATIENCE) want = m; } // in the middle of it
        else want = at(Math.min(t + 0.45 * lengthOf(m), leave - 0.01)); // home: go on now if the next part is near
      }
      if (want !== m) { m = want; if (isRound(m.harmony)) last = -1; }
      if (last < 0 || (last === m.harmony.chords.length - 1)) since = t;
      const pick = last < 0 && isRound(m.harmony) ? 0 : pickChord(m.harmony.chords, last < m.harmony.chords.length ? last : -1, rnd);
      const dur = holdOf(m, pick, rnd);
      last = pick;
      let d = Math.min(dur, stopAt - t);
      if (stopAt - t - d < 1.2) d = stopAt - t; // no scrap of a harmony before the key changes, or at the very end
      out.push(spell(playing(m, t + Math.min(4, d / 2)), m.harmony, pick, t, d, out.length + 1, `${seed}-${n}`, seed));
      t += d;
    }
    // the same harmony written twice is one that stays: nothing is struck or spread anew in the middle of it
    for (let k = Math.max(1, begin); k < out.length; k++) {
      const a = out[k - 1], b = out[k];
      if (k > begin && !a.tag.endsWith('-in') && !a.round && !b.round && same(a, b)) { a.dur += b.dur; out.splice(k--, 1); }
    }
    settle(begin);
  });
  return out;
}
