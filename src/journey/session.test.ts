import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keyAt, placeAt, placeKey, SONG_SPOTS, WORLD_SPOTS } from '../land/places';
import { farOf, firstRoute, legsOf, newStop, radiusOf, WIDE, writeRoute } from './route';
import { piecesOf } from './pieces';
import { Session } from './session';
import { madeAt, soundAt } from './sound';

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

describe('changing what plays', () => {
  const made = madeAt(a.x, a.y), at = placeKey(a.x, a.y), given = () => s.engine.getRoute()[0].with;
  const begin = () => { start(); s.setHome(a.x, a.y); vi.useFakeTimers(); };
  const rest = () => vi.advanceTimersByTime(800);
  afterEach(() => { vi.useRealTimers(); });
  it('is heard at once, stays with the place and saves nothing', () => {
    begin();
    s.tune(at, 'glassMix', 0.6); s.tune(at, 'mode', 'dorian');
    expect([soundAt(a.x, a.y).glassMix, madeAt(a.x, a.y)]).toEqual([0.6, made]);
    expect(s.engine.getParams().glassMix).toBe(0.6);
    rest();
    expect(given()).toEqual({ glassMix: 0.6, mode: 'dorian' });
    expect(s.own).toHaveLength(0);
    // elsewhere nothing of it is heard, and it waits here
    s.setHome(b.x, b.y); s.setFar(0.3);
    expect(given()).toEqual({});
    s.dispose(); start();
    expect(s.isChanged(at)).toBe(true);
    s.setHome(a.x, a.y);
    expect(given()).toEqual({ glassMix: 0.6, mode: 'dorian' });
    expect(keyAt(a.x, a.y).label).toMatch(/Dorian/);
  });
  it('is kept even when the listener leaves before it has settled', () => {
    begin();
    s.tune(at, 'glassMix', 0.6); s.setHome(b.x, b.y); rest(); s.dispose(); start();
    expect(s.changes).toEqual([{ at, set: { glassMix: 0.6 } }]);
  });
  it('holds while the music strays round home', () => {
    begin();
    s.setFar(farOf(120));
    s.tune(at, 'glassMix', 0.6); rest();
    const legs = s.engine.getRoute();
    expect(legs.length).toBeGreaterThan(3);
    expect(legs.every((l) => l.with?.glassMix === 0.6)).toBe(true);
  });
  it('goes back to the original at one press, or slider by slider, and can come back', () => {
    begin();
    s.tune(at, 'shimmer', 0.9); s.tune(at, 'shimmer', made.shimmer);
    expect(s.isChanged(at)).toBe(false);
    s.tune(at, 'shimmer', 0.9); rest(); s.putBack(at);
    expect([given(), soundAt(a.x, a.y), s.canBringBack(at)]).toEqual([{}, made, true]);
    s.bringBack();
    expect([given(), s.canBringBack(at)]).toEqual([{ shimmer: 0.9 }, false]);
  });
  it('becomes a world of one’s own only when saved, and the music goes on where it was', () => {
    begin();
    s.tune(at, 'glassMix', 0.6); rest();
    s.time = 200; s.engine.travel(s.engine.getRoute(), { from: { stop: 0, sec: 200 } });
    const seed = s.home.seed, before = soundAt(a.x, a.y), o = s.saveAs(at, ' Rain ')!;
    expect([o.name, s.home.at, s.home.seed, s.here, s.own.length]).toEqual(['Rain', `own:${o.id}`, seed, `own:${o.id}`, 1]);
    expect(s.time).toBeCloseTo(200, 0);
    expect([soundAt(o.x, o.y), soundAt(a.x, a.y), s.changes]).toEqual([before, made, []]);
    // a saved world changes only when it is saved again
    const own = `own:${o.id}`;
    s.tune(own, 'glassMix', 0.2); rest();
    expect([s.own[0].set.glassMix, given()?.glassMix]).toEqual([0.6, 0.2]);
    s.update(o.id, 'Rain two');
    expect([s.own[0].name, s.own[0].set.glassMix, s.isChanged(own), s.here]).toEqual(['Rain two', 0.2, false, own]);
    s.tune(own, 'glassMix', 0.9); rest();
    const other = s.saveAs(own, 'Louder')!;
    expect([s.own.map((q) => q.set.glassMix), s.here]).toEqual([[0.2, 0.9], `own:${other.id}`]);
    s.removeOwn(o.id); s.removeOwn(other.id);
    expect(s.own).toHaveLength(0);
  });
  it('can be found again at a spot without a name', () => {
    begin();
    const [x, y] = [430, 330];
    s.setHome(x, y);
    const here = s.here;
    expect(here).toBe('430,330');
    s.tune(here, 'hornMix', 0.7); rest(); s.setHome(b.x, b.y); s.dispose(); start();
    expect(s.changes.map((c) => c.at)).toEqual([here]);
    s.setHome(x, y);
    expect(given()?.hornMix).toBe(0.7);
    s.putBack(here);
  });
  it('changes one place on a round trip and leaves the others', () => {
    begin();
    const pads = 0.63; // no place has this by itself, so the change is never taken for none
    s.setFar(0.8); s.go(3);
    const there = s.here, n = s.stop;
    s.tune(there, 'synthMix', pads); rest();
    expect(s.engine.getRoute().map((q) => q.with?.synthMix === pads)).toEqual(legsOf(s.route).map((l) => l.stop === n));
    const o = s.saveAs(there, 'Third')!;
    expect([s.here, s.stop, s.home.at]).toEqual([`own:${o.id}`, n, `song:${a.study.song.id}`]);
    s.pause(); s.removeOwn(o.id);
  });
  it('reads the worlds build 96 saved, and drops what is not a change', () => {
    put('synth.own.v1', { layout: 1, old: true, list: [{ id: 'w1', name: 'Old one', mix: { [a.study.song.id]: 1 }, set: { droneMix: 0.4, pianoMix: 0.7 }, x: 300, y: 300 }] });
    put('synth.changes.v1', { map: 3, list: [{ at: 'song:gone', set: { shimmer: 1 } }, { at, set: { nothing: 4 } }, { at: 'own:w1', set: { hornMix: 0.5 } }, null] });
    start();
    const o = s.own[0];
    expect([o.name, o.set, s.changes]).toEqual(['Old one', { droneMix: 0.4, pianoMix: 0.7 }, [{ at: 'own:w1', set: { hornMix: 0.5 } }]]);
    expect([placeAt(o.x, o.y).own?.id, soundAt(o.x, o.y).hornMix, soundAt(o.x, o.y).pianoMix]).toEqual(['w1', 0.5, 0.7]);
    s.removeOwn('w1');
    expect(s.changes).toEqual([]);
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
