import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SONG_SPOTS, WORLD_SPOTS } from '../land/places';
import { farOf, firstRoute, newStop, radiusOf, WIDE, writeRoute } from './route';
import { piecesOf } from './pieces';
import { Session } from './session';

const store = new Map<string, string>();
const put = (k: string, v: unknown) => store.set(k, JSON.stringify(v));
let s: Session;
const start = () => (s = new Session('./'));
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {}, visibilityState: 'visible' });
});
afterEach(() => { s?.dispose(); vi.unstubAllGlobals(); });
const three = { stops: [newStop(WORLD_SPOTS[2].x, WORLD_SPOTS[2].y, 7), newStop(WORLD_SPOTS[4].x, WORLD_SPOTS[4].y, 9), newStop(SONG_SPOTS[3].x, SONG_SPOTS[3].y, 8)] };
const [a, b] = SONG_SPOTS;

describe('what older versions stored', () => {
  it('keeps an evening of stops, the one set aside and the saved ones, and plays them as they were', () => {
    const other = { stops: three.stops.slice(0, 2) };
    put('synth.evening.v1', writeRoute(three)); put('synth.aside.v1', writeRoute(other));
    put('synth.evenings.v1', [{ id: 'x', name: 'Rainy', savedAt: 5, route: writeRoute(firstRoute()) }]);
    start();
    expect(s.saved.map((e) => e.route.stops.length).sort()).toEqual([2, 3, 5]);
    expect([s.home.x, s.home.y, s.far, s.endless]).toEqual([three.stops[0].x, three.stops[0].y, 0, true]);
    expect(store.has('synth.aside.v1')).toBe(false);
    s.dispose();
    start(); // once only
    expect(s.saved).toHaveLength(3);
    const old = s.saved.find((e) => e.route.stops.length === 3)!;
    s.load(old.id);
    expect(s.route.stops.map((q) => [q.at, q.min])).toEqual(three.stops.map((q) => [q.at, q.min]));
    s.dispose();
    start();
    expect(s.kept?.id).toBe(old.id);
    s.setHome(s.home.x, s.home.y);
    expect([s.kept, s.endless]).toEqual([null, true]);
  });
  it('makes a place someone stayed at home, with its ring, and saves nothing nobody made', () => {
    put('synth.evening.v1', writeRoute({ stops: [{ ...newStop(a.x, a.y), stray: 90 }] })); put('synth.aside.v1', writeRoute(firstRoute()));
    start();
    expect(s.home.at).toBe(`song:${a.study.song.id}`);
    expect(s.radius).toBeCloseTo(90, 3);
    expect(s.saved).toHaveLength(0);
  });
});

describe('home and the slider', () => {
  it('goes to a new home at once, and keeps the distance', () => {
    start();
    s.setHome(a.x, a.y);
    s.setFar(farOf(100));
    s.setHome(b.x, b.y);
    expect([s.home.at, s.radius, s.endless]).toEqual([`song:${b.study.song.id}`, expect.closeTo(100, 3), true]);
  });
  it('makes a new world of one’s own home, also on the very spot where a deleted one lay', () => {
    start();
    const { x, y } = WORLD_SPOTS[0], first = s.makeOwn(x, y)!;
    s.removeOwn(first.id);
    const o = s.makeOwn(x, y)!;
    expect([s.home.at, s.isHere(o.id)]).toEqual([`own:${o.id}`, true]);
    s.removeOwn(o.id);
  });
  it('shows the way while the slider moves and plays it when the finger lifts', () => {
    start();
    s.setHome(a.x, a.y);
    const was = s.route;
    s.setFar(0.7, false);
    expect(s.route).toBe(was);
    expect(s.next(3)).toHaveLength(3);
    s.setFar(0.7);
    expect(s.plan).toBe(s.route);
    expect(s.route.stops.length).toBeGreaterThan(5);
    expect(s.radius).toBeGreaterThan(WIDE);
    const [, second] = s.next(3);
    s.go(second.i);
    expect(s.route.stops[s.stop].id).toBe(second.stop.id);
    // the place we are at stays when only another one is traded
    s.swap(s.next(1)[0].i);
    expect(s.route.stops[s.stop].id).toBe(second.stop.id);
    // after the last place comes home again
    s.go(s.route.stops.length - 1);
    expect(s.next(1)[0].i).toBe(0);
    s.setFar(0);
    expect([s.endless, s.stop, s.route.stops[0].stray]).toEqual([true, 0, 0]);
  });
  it('keeps the same ring when the slider is spread anew', () => {
    put('synth.evening.v1', { ...(writeRoute({ stops: [newStop(a.x, a.y)] }) as object), v: 3, home: newStop(a.x, a.y), far: 0.66, dice: 4, kept: null });
    start();
    expect(s.radius).toBeCloseTo(24 + 760 * 0.66 ** 1.6, 3);
  });
  it('remembers home, distance and way', () => {
    start();
    s.setHome(a.x, a.y);
    s.setFar(0.8);
    s.swap(3);
    const way = s.route.stops.map((q) => q.id);
    s.dispose();
    start();
    expect(s.route.stops.map((q) => q.id)).toEqual(way);
    expect([s.home.at, s.far, radiusOf(s.far) > WIDE]).toEqual([`song:${a.study.song.id}`, 0.8, true]);
  });
});

describe('the parts of a song', () => {
  it('are few, plainly named, and a press lands where it says, in the round that is playing', () => {
    start();
    for (const { x, y, study } of SONG_SPOTS) {
      const list = piecesOf(study), round = study.sections.reduce((n, q) => n + q.sec, 0);
      expect(list.every((q, k) => !/\d/.test(q.name) && q.name !== list[k - 1]?.name), study.title).toBe(true);
      expect(list.length, study.title).toBeLessThanOrEqual(10);
      s.setHome(x, y); s.playing = true;
      for (const now of [5, 1400]) for (const q of list) {
        s.time = now; s.goPart(0, study.sections, q.first);
        expect(s.part(0, study.sections), `${study.title}, ${q.name}`).toBe(q.first);
        if (now > 1000 && q.first) expect(Math.abs(s.time - now), `${study.title}, ${q.name}`).toBeLessThan(1.6 * round);
      }
    }
    s.playing = false;
  });
});
