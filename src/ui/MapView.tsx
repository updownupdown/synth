import { useEffect, useMemo, useRef, useState } from 'react';
import { wayPoint } from '../journey/route';
import { fitMap, mapInv, mapX, mapY, paintGround, type MapBox } from '../land/map';
import { biomeAt, css, MOVE_SPOTS, OWN_SPOTS, paletteOf, placeAt, SONG_SPOTS, WORLD_SPOTS, type Point } from '../land/places';
import { marks, type Mark } from '../land/overlay';
import { Choice } from './Bar';
import { PATHS } from './icons';
import { Still } from './Still';
import { useSession } from './useSession';

const SNAP = 15;
/** Holds a finger's spot to a song or a world when it is close to one. */
export function snap(x: number, y: number): Point {
  let best: Point = [x, y], d = SNAP;
  for (const p of [...WORLD_SPOTS, ...OWN_SPOTS, ...SONG_SPOTS, ...MOVE_SPOTS]) { const q = Math.hypot(p.x - x, p.y - y); if (q < d) { d = q; best = [p.x, p.y]; } }
  return best;
}
type View = 'worlds' | 'instruments' | 'rooms';
const SAYS: Record<View, string> = { worlds: '', instruments: 'Who leads at each place', rooms: 'Bigger dot, bigger space. Wider ring, longer echo' };
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** The map: home, how far the music may go from it, and the way once that is far enough. A press makes a spot home; the ground stays still. */
export function MapView() {
  const s = useSession(), box = useRef<HTMLDivElement>(null), ground = useRef<HTMLCanvasElement>(null), [size, setSize] = useState({ w: 0, h: 0 }), [drag, setDrag] = useState<Point | null>(null), [view, setView] = useState<View>('worlds');
  const grab = useRef<{ dx: number; dy: number; x: number; y: number; to: Point | null } | null>(null);
  useEffect(() => {
    const el = box.current!, watch = new ResizeObserver(() => setSize({ w: Math.round(el.clientWidth), h: Math.round(el.clientHeight) }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const m: MapBox = useMemo(() => fitMap(size.w || 400, size.h || 400, s.kept ? 46 : 52, 40), [size, !s.kept]);
  useEffect(() => {
    if (!size.w) return;
    const el = ground.current!, dpr = Math.min(2, window.devicePixelRatio || 1);
    el.width = size.w * dpr; el.height = size.h * dpr;
    const c = el.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintGround(c, m, document.createElement('canvas'));
  }, [m, size]);

  const X = (x: number) => mapX(m, x), Y = (y: number) => mapY(m, y), { plan, kept } = s;
  const now = s.route.stops[s.stop], home: Point = drag ?? [s.home.x, s.home.y], next = s.next(kept ? 12 : 3), key = kept ? kept.id : next.map((q) => q.stop.id).join();
  const at = Math.max(0, plan.stops.findIndex((q) => q.id === now.id));
  // a saved evening shows its whole way, and otherwise the next few places are enough
  const way = useMemo(() => {
    const all = plan.stops, n = all.length;
    if (n < 2 || drag) return '';
    const l = kept ? all : Array.from({ length: Math.min(4, n) }, (_, k) => all[(at + k) % n]);
    let d = '';
    for (let i = 0; i < l.length - 1; i++) for (let u = i ? 1 : 0; u <= 14; u++) { const [x, y] = wayPoint(l, i, u / 14); d += `${d ? 'L' : 'M'}${mapX(m, x).toFixed(1)} ${mapY(m, y).toFixed(1)}`; }
    return d;
  }, [plan, m, at, key, drag]); // eslint-disable-line react-hooks/exhaustive-deps
  const dots = drag ? [] : (kept ? kept.route.stops : [now, ...next.map((q) => q.stop)]).filter((q) => (kept || Math.hypot(q.x - home[0], q.y - home[1]) > 9));
  /** Everything a name on the map should stay clear of. */
  const stops = [...(kept ? [] : [{ x: home[0], y: home[1] }]), ...dots];
  const here = s.spot();

  const down = (e: React.PointerEvent) => {
    if (e.button) return;
    const b = box.current!.getBoundingClientRect();
    grab.current = { dx: e.clientX - b.left - X(s.home.x), dy: e.clientY - b.top - Y(s.home.y), x: e.clientX, y: e.clientY, to: null };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    e.stopPropagation();
  };
  const move = (e: React.PointerEvent) => {
    const g = grab.current;
    if (!g || (!g.to && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6)) return;
    const b = box.current!.getBoundingClientRect(), p = mapInv(m, clamp(e.clientX - b.left - g.dx, 14, size.w - 14), clamp(e.clientY - b.top - g.dy, 14, size.h - 14));
    g.to = snap(...p);
    setDrag(g.to);
  };
  const go = (x: number, y: number) => { s.setHome(Math.round(clamp(x, 10, 830)), Math.round(clamp(y, 30, 700))); };
  const up = (e: React.PointerEvent) => {
    const g = grab.current;
    grab.current = null;
    setDrag(null);
    if (!g || e.type !== 'pointerup') return;
    if (g.to) go(...g.to); else go(s.home.x, s.home.y);
  };
  const tapGround = (e: React.MouseEvent) => { const b = box.current!.getBoundingClientRect(); go(...snap(...mapInv(m, e.clientX - b.left, e.clientY - b.top))); };
  const nudge = (e: React.KeyboardEvent) => {
    const d = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
    if (d) { e.preventDefault(); go(s.home.x + d[0], s.home.y + d[1]); }
  };
  // names that would sit under a stop move to the other side of it
  const names = WORLD_SPOTS.reduce<{ x: number; y: number; half: number }[]>((l, w) => {
    const half = w.world.name.length * 3.6, x = clamp(X(w.x), 62, size.w - 62);
    const free = (dy: number) => { const y = Y(w.y) + dy; return !stops.some((q) => Math.abs(Y(q.y) - y) < 22 && Math.abs(X(q.x) - x) < half + 14) && !l.some((n) => Math.abs(n.y - y) < 16 && Math.abs(n.x - x) < half + n.half); };
    return [...l, { x, y: Y(w.y) + ([27, -27, 42, -42, 6].find(free) ?? 27), half }];
  }, []);
  // one of the listener's own worlds is named above its dot, or below or beside it where another name or stop is in the way
  const short = (n: string) => (n.length > 18 ? `${n.slice(0, 17)}…` : n);
  const ownLabel = (o: { x: number; y: number; name: string }) => {
    const on = stops.some((q) => Math.hypot(q.x - o.x, q.y - o.y) < 9), half = short(o.name).length * 3.4, far = on ? 22 : 10;
    const free = ([dx, dy]: readonly number[]) => {
      const x = X(o.x) + dx, y = Y(o.y) + dy;
      return x - half > 4 && x + half < size.w - 4 && !names.some((n) => Math.abs(n.y + 4 - y) < 15 && Math.abs(n.x - x) < n.half + half) && !stops.some((q) => Math.abs(Y(q.y) - y + 4) < 19 && Math.abs(X(q.x) - x) < half + 14 && Math.hypot(q.x - o.x, q.y - o.y) >= 9);
    };
    const all: number[][] = [[0, on ? -23 : -9], [0, on ? 31 : 19], ...[4, 12, -4, 18, -10].flatMap((dy) => [[far + half, dy], [-far - half, dy]])];
    return all.find(free); // with no room anywhere the dot stands alone, and the list has the name
  };

  // a mark for every world, and for the songs that have room: none covers a name, a stop or another mark
  const shown = view === 'worlds' ? [] : [...marks()].sort((a, b) => Number(b.world) - Number(a.world)).reduce<Mark[]>((l, q) => {
    const x = X(q.x), y = Y(q.y), clear = !names.some((n) => Math.abs(n.y - y) < 19 && Math.abs(n.x - x) < n.half + 11) && !l.some((o) => Math.hypot(X(o.x) - x, Y(o.y) - y) < 30) && !stops.some((o) => Math.hypot(X(o.x) - x, Y(o.y) - y) < 22);
    return clear || (q.world && !l.some((o) => o.world && Math.hypot(X(o.x) - x, Y(o.y) - y) < 24)) ? [...l, q] : l;
  }, []);

  return (
    <div ref={box} className="map">
      <canvas ref={ground} aria-hidden="true" />
      {size.w > 0 && (
        <svg width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} role="group" aria-label="Map of sounds">
          <rect width={size.w} height={size.h} fill="transparent" onClick={tapGround} />
          {view !== 'worlds' && <rect width={size.w} height={size.h} fill="rgba(22, 21, 31, .42)" pointerEvents="none" />}
          <g className="songs" pointerEvents="none">{SONG_SPOTS.filter((q) => !shown.some((o) => o.key === q.study.id)).map((q) => <circle key={q.study.id} cx={X(q.x)} cy={Y(q.y)} r={1.9} />)}</g>
          <g pointerEvents="none" opacity={view === 'worlds' ? 1 : 0.35}>
            <path d={way} className="way-under" />
            <path d={way} className="way" />
          </g>
          {view !== 'worlds' && <g className={`marks ${view}`} pointerEvents="none">{shown.map((q) => <g key={q.key} transform={`translate(${X(q.x).toFixed(1)} ${Y(q.y).toFixed(1)})`}>{view === 'instruments' ? <Who icon={q.icon} world={q.world} /> : <Space room={q.room} />}</g>)}</g>}
          <g className={`names ${view === 'worlds' ? '' : 'faint'}`} pointerEvents="none">{WORLD_SPOTS.map((w, i) => <text key={w.world.id} x={names[i].x} y={names[i].y + 4}>{w.world.name}</text>)}</g>
          {s.own.map((o) => { const at = ownLabel(o); return <g key={o.id} className="own-spot" pointerEvents="none" transform={`translate(${X(o.x).toFixed(1)} ${Y(o.y).toFixed(1)})`}><circle r={4.5} />{at && <text x={at[0]} y={at[1]}>{short(o.name)}</text>}</g>; })}
          {!kept && s.radius > 0 && <circle className="stray" cx={X(home[0])} cy={Y(home[1])} r={s.radius * m.k} pointerEvents="none" />}
          <g className="soon" pointerEvents="none">{dots.map((q) => <circle key={q.id} cx={X(q.x)} cy={Y(q.y)} r={6} style={{ fill: css(paletteOf(biomeAt(q.x, q.y))[4]) }} />)}</g>
          {s.playing && !drag && <circle className="puck-ring" cx={X(here.x)} cy={Y(here.y)} r={15} pointerEvents="none" />}
          {!kept && (
            <g className="home" transform={`translate(${X(home[0]).toFixed(1)} ${Y(home[1]).toFixed(1)})`} role="button" tabIndex={0} aria-label={`Home, ${placeAt(...home).title}. Drag to move it, or use the arrow keys.`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={nudge}>
              <circle r={24} fill="transparent" />
              <circle className="home-face" r={15} />
              <path d="M-7 .500L0-6 7 .500M-4.800-1V6.500H4.800V-1" />
            </g>
          )}
          {s.playing && !drag && (kept || Math.hypot(here.x - home[0], here.y - home[1]) * m.k > 9) && <circle className="puck" cx={X(here.x)} cy={Y(here.y)} r={6.5} pointerEvents="none" />}
        </svg>
      )}
      <div className="map-views">
        {SAYS[view] && <small key={view}>{SAYS[view]}</small>}
        <Choice<View> label="What the map shows" items={[['worlds', 'Worlds'], ['instruments', 'Instruments'], ['rooms', 'Spaces']]} value={view} onChange={setView} />
      </div>
      {drag && <Preview x={drag[0]} y={drag[1]} left={X(drag[0])} top={Y(drag[1])} w={size.w} />}
    </div>
  );
}

function Who({ icon, world }: { icon: keyof typeof PATHS; world: boolean }) {
  const r = world ? 11.5 : 9, z = (r * 1.42) / 24;
  return <><circle r={r} /><path d={PATHS[icon]} transform={`scale(${z.toFixed(3)}) translate(-12 -12)`} strokeWidth={(1.35 / z).toFixed(2)} /></>;
}
/** A space as a small planet: as big as the room, with rings as wide as its echo is long. */
function Space({ room }: { room: { big: number; long: number; much: number } }) {
  const r = 2 + 5.4 * room.big, reach = r + 1.8 + 6 * room.long, on = 0.45 + 0.5 * room.much;
  return <g transform="rotate(-17)" opacity={on}><circle r={r} />{[0, 1, 2].map((k) => reach - k * 3 > r + 1.5 && <ellipse key={k} rx={reach - k * 3} ry={(reach - k * 3) * 0.3} />)}</g>;
}

/** What a spot looks like and what it is called, clear of the finger that drags there. */
function Preview({ x, y, left, top, w }: { x: number; y: number; left: number; top: number; w: number }) {
  const p = placeAt(x, y), W = 188, above = top > 176;
  return (
    <div className="preview" style={{ width: W, left: clamp(left - W / 2, 8, w - W - 8), top: above ? top - 166 : top + 34 }}>
      <Still x={x} y={y} w={180} h={70} />
      <strong>{p.title}</strong>
      <span>{p.sub || (p.kind === 'world' ? 'The heart of this world' : `In ${p.world.name}`)}</span>
    </div>
  );
}
