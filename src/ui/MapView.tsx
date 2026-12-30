import { useEffect, useMemo, useRef, useState } from 'react';
import { wayPoint } from '../journey/route';
import { fitMap, lightAt, mapInv, mapX, mapY, paintGround, type MapBox } from '../land/map';
import { grain } from '../land/paper';
import { CHANGES, css, MOVE_SPOTS, OWN_SPOTS, placeAt, pointOf, SONG_SPOTS, WORLD_SPOTS, type Point } from '../land/places';
import { FarSlider } from './HomePanel';
import { Still } from './Still';
import { useSession } from './useSession';

const SNAP = 15;
/** Height of the ground under the land, where the slider lies, and the air round the land. */
const FOOT = 56, AIR = 12;
/** Holds a finger's spot to a song or a world when it is close to one. */
export function snap(x: number, y: number): Point {
  let best: Point = [x, y], d = SNAP;
  for (const p of [...WORLD_SPOTS, ...OWN_SPOTS, ...SONG_SPOTS, ...MOVE_SPOTS]) { const q = Math.hypot(p.x - x, p.y - y); if (q < d) { d = q; best = [p.x, p.y]; } }
  // a changed spot without a name can be found again
  for (const c of CHANGES) { const p = c.at.includes(':') ? null : pointOf(c.at), q = p ? Math.hypot(p[0] - x, p[1] - y) : d; if (p && q < d) { d = q; best = p; } }
  return best;
}
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** The map: home, how far the music may go from it, and the way once that is far enough. A press makes a spot home; the ground stays still. */
export function MapView() {
  const s = useSession(), box = useRef<HTMLDivElement>(null), ground = useRef<HTMLCanvasElement>(null), [size, setSize] = useState({ w: 0, h: 0, top: 0 }), [drag, setDrag] = useState<Point | null>(null);
  const grab = useRef<{ dx: number; dy: number; x: number; y: number; to: Point | null } | null>(null);
  useEffect(() => {
    const el = box.current!, watch = new ResizeObserver(() => setSize({ w: Math.round(el.clientWidth), h: Math.round(el.clientHeight), top: parseFloat(getComputedStyle(el).paddingTop) || 0 }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const m: MapBox = useMemo(() => fitMap(size.w || 400, size.h || 400, size.top, FOOT, AIR), [size]);
  useEffect(() => {
    if (!size.w) return;
    const el = ground.current!, dpr = Math.min(3, window.devicePixelRatio || 1);
    el.width = Math.round(size.w * dpr); el.height = Math.round(size.h * dpr);
    const c = el.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintGround(c, m, dpr);
    grain(c, dpr);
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
  /** From home to the furthest corner. A ring nearly that wide holds the whole map, and the bit of it left in a corner would only puzzle. */
  const reach = 0.93 * Math.hypot(Math.max(X(home[0]), size.w - X(home[0])), Math.max(Y(home[1]), size.h - Y(home[1])));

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
    const b = box.current!.getBoundingClientRect(), p = mapInv(m, clamp(e.clientX - b.left - g.dx, 14, size.w - 14), clamp(e.clientY - b.top - g.dy, 14, size.h - FOOT));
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

  return (
    <div ref={box} className="map">
      <canvas ref={ground} aria-hidden="true" />
      {size.w > 0 && (
        <svg width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} role="group" aria-label="Map of sounds">
          <linearGradient id="to-slider" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={size.h - FOOT - 22} y2={size.h - FOOT + 4}><stop stopColor="#fff" /><stop offset="1" /></linearGradient>
          <mask id="above-slider" maskUnits="userSpaceOnUse" x="0" y="0" width={size.w} height={size.h}><rect width={size.w} height={size.h} fill="url(#to-slider)" /></mask>
          <rect width={size.w} height={size.h} fill="transparent" onClick={tapGround} />
          <g className="hearts" pointerEvents="none">{WORLD_SPOTS.map((w) => <circle key={w.world.id} cx={X(w.x)} cy={Y(w.y)} r={2.8} style={{ fill: css(lightAt(w.x, w.y)) }} />)}</g>
          <g className="songs" pointerEvents="none">{SONG_SPOTS.map((q) => <circle key={q.study.id} cx={X(q.x)} cy={Y(q.y)} r={1.6} />)}</g>
          <g className="changed-spots" pointerEvents="none">{s.changes.map((c) => { const q = c.at.startsWith('own:') ? null : pointOf(c.at); return q && <circle key={c.at} cx={X(q[0])} cy={Y(q[1])} r={2.6} />; })}</g>
          {!kept && s.radius > 0 && s.radius * m.k < reach && <circle className="stray" cx={X(home[0])} cy={Y(home[1])} r={s.radius * m.k} pointerEvents="none" mask="url(#above-slider)" />}
          <g pointerEvents="none">
            <path d={way} className="way-under" />
            <path d={way} className="way" />
          </g>
          <g className="names" pointerEvents="none">{WORLD_SPOTS.map((w, i) => <text key={w.world.id} x={names[i].x} y={names[i].y + 4}>{w.world.name}</text>)}</g>
          {s.own.map((o) => { const at = ownLabel(o); return <g key={o.id} className="own-spot" pointerEvents="none" transform={`translate(${X(o.x).toFixed(1)} ${Y(o.y).toFixed(1)})`}><circle r={4.5} />{at && <text x={at[0]} y={at[1]}>{short(o.name)}</text>}</g>; })}
          <g className="soon" pointerEvents="none">{dots.map((q) => <circle key={q.id} cx={X(q.x)} cy={Y(q.y)} r={5.2} />)}</g>
          {s.playing && !drag && <circle className="puck-ring" cx={X(here.x)} cy={Y(here.y)} r={13} pointerEvents="none" />}
          {!kept && (
            <g className="home" transform={`translate(${X(home[0]).toFixed(1)} ${Y(home[1]).toFixed(1)})`} role="button" tabIndex={0} aria-label={`Home, ${placeAt(...home).title}. Drag to move it, or use the arrow keys.`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={nudge}>
              <circle r={24} fill="transparent" />
              <circle className="home-face" r={13} />
              <path d="M-6 .400L0-5.200 6 .400M-4.100-1V5.500H4.100V-1" />
            </g>
          )}
          {s.playing && !drag && (kept || Math.hypot(here.x - home[0], here.y - home[1]) * m.k > 9) && <circle className="puck" cx={X(here.x)} cy={Y(here.y)} r={5} pointerEvents="none" />}
        </svg>
      )}
      <div className="map-low">{kept ? <p><strong>{kept.name}</strong><small>A saved evening. Press any place to leave it</small></p> : <FarSlider />}</div>
      {drag && <Preview x={drag[0]} y={drag[1]} left={X(drag[0])} top={Y(drag[1])} w={size.w} />}
    </div>
  );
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
