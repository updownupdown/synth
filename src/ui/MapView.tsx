import { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_STRAY, wayPoint } from '../journey/route';
import { fitMap, mapInv, mapX, mapY, paintGround, type MapBox } from '../land/map';
import { biomeAt, css, MOVE_SPOTS, OWN_SPOTS, paletteOf, placeAt, SONG_SPOTS, WORLD_SPOTS, type Point } from '../land/places';
import { Still } from './Still';
import { useSession } from './useSession';

const SNAP = 15;
/** Holds a finger's spot to a song or a world when it is close to one. */
export function snap(x: number, y: number): Point {
  let best: Point = [x, y], d = SNAP;
  for (const p of [...WORLD_SPOTS, ...OWN_SPOTS, ...SONG_SPOTS, ...MOVE_SPOTS]) { const q = Math.hypot(p.x - x, p.y - y); if (q < d) { d = q; best = [p.x, p.y]; } }
  return best;
}
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** The map with the evening's way across it. Numbers drag; the ground stays still. */
export function MapView({ picked, onPick, peek, onPeek }: { picked: string | null; onPick: (id: string | null) => void; peek: Point | null; onPeek: (p: Point | null) => void }) {
  const s = useSession(), box = useRef<HTMLDivElement>(null), ground = useRef<HTMLCanvasElement>(null), [size, setSize] = useState({ w: 0, h: 0 }), [drag, setDrag] = useState<string | null>(null);
  const grab = useRef<{ id: string; dx: number; dy: number; x: number; y: number; moved: boolean; to: Point | null } | null>(null);
  useEffect(() => {
    const el = box.current!, watch = new ResizeObserver(() => setSize({ w: Math.round(el.clientWidth), h: Math.round(el.clientHeight) }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const m: MapBox = useMemo(() => fitMap(size.w || 400, size.h || 400, 46), [size]);
  useEffect(() => {
    if (!size.w) return;
    const el = ground.current!, dpr = Math.min(2, window.devicePixelRatio || 1);
    el.width = size.w * dpr; el.height = size.h * dpr;
    const c = el.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintGround(c, m, document.createElement('canvas'));
  }, [m, size]);

  const X = (x: number) => mapX(m, x), Y = (y: number) => mapY(m, y), { stops } = s.route;
  const way = useMemo(() => {
    let d = '';
    for (let i = 0; i < stops.length - 1; i++) for (let u = i ? 1 : 0; u <= 14; u++) { const [x, y] = wayPoint(stops, i, u / 14); d += `${d ? 'L' : 'M'}${mapX(m, x).toFixed(1)} ${mapY(m, y).toFixed(1)}`; }
    return d;
  }, [stops, m]);
  const here = s.spot(), still = s.stop;

  const down = (e: React.PointerEvent, id: string) => {
    if (e.button) return;
    const st = stops.find((q) => q.id === id)!, b = box.current!.getBoundingClientRect();
    grab.current = { id, dx: e.clientX - b.left - X(st.x), dy: e.clientY - b.top - Y(st.y), x: e.clientX, y: e.clientY, moved: false, to: null };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    e.stopPropagation();
  };
  const move = (e: React.PointerEvent) => {
    const g = grab.current;
    if (!g) return;
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6) return;
    if (!g.moved) { g.moved = true; setDrag(g.id); onPeek(null); }
    const b = box.current!.getBoundingClientRect(), p = mapInv(m, clamp(e.clientX - b.left - g.dx, 14, size.w - 14), clamp(e.clientY - b.top - g.dy, 52, size.h - 14));
    g.to = snap(...p);
    s.dragStop(g.id, ...g.to);
  };
  const up = (e: React.PointerEvent) => {
    const g = grab.current;
    grab.current = null;
    setDrag(null);
    if (!g) return;
    if (g.moved && g.to) s.moveStop(g.id, ...g.to);
    else if (e.type === 'pointerup') { onPeek(null); onPick(picked === g.id ? null : g.id); }
  };
  const tapGround = (e: React.MouseEvent) => {
    const b = box.current!.getBoundingClientRect(), p = snap(...mapInv(m, e.clientX - b.left, e.clientY - b.top));
    onPick(null);
    onPeek([Math.round(clamp(p[0], 10, 830)), Math.round(clamp(p[1], 30, 700))]);
  };
  const nudge = (e: React.KeyboardEvent, id: string) => {
    const d = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key], st = stops.find((q) => q.id === id)!;
    if (d) { e.preventDefault(); s.moveStop(id, clamp(st.x + d[0], 10, 830), clamp(st.y + d[1], 30, 700)); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(picked === id ? null : id); }
  };
  // the ring: how far the music strays from the stop that is open, or playing
  const ringed = stops.find((q) => q.id === picked) ?? (s.endless || s.playing ? stops[still] : undefined);
  const pull = useRef<{ id: string; on: boolean } | null>(null);
  const reach = (e: React.PointerEvent) => { const q = stops.find((k) => k.id === pull.current!.id)!, b = box.current!.getBoundingClientRect(); return Math.min(MAX_STRAY, Math.hypot(e.clientX - b.left - X(q.x), e.clientY - b.top - Y(q.y)) / m.k); };
  const moving = drag && stops.find((q) => q.id === drag);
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
          <rect width={size.w} height={size.h} fill="transparent" onClick={tapGround} />
          <g className="songs" pointerEvents="none">{SONG_SPOTS.map((q) => <circle key={q.study.id} cx={X(q.x)} cy={Y(q.y)} r={1.9} />)}</g>
          <g pointerEvents="none">
            <path d={way} className="way-under" />
            <path d={way} className="way" />
          </g>
          <g className="names" pointerEvents="none">{WORLD_SPOTS.map((w, i) => <text key={w.world.id} x={names[i].x} y={names[i].y + 4}>{w.world.name}</text>)}</g>
          {s.own.map((o) => { const at = ownLabel(o); return <g key={o.id} className="own-spot" pointerEvents="none" transform={`translate(${X(o.x).toFixed(1)} ${Y(o.y).toFixed(1)})`}><circle r={4.5} />{at && <text x={at[0]} y={at[1]}>{short(o.name)}</text>}</g>; })}
          {ringed && ringed.stray > 0 && <circle className="stray" cx={X(ringed.x)} cy={Y(ringed.y)} r={ringed.stray * m.k} pointerEvents="none" />}
          {peek && <circle className="peek" cx={X(peek[0])} cy={Y(peek[1])} r={11} pointerEvents="none" />}
          {s.playing && <circle className="puck-ring" cx={X(here.x)} cy={Y(here.y)} r={15} pointerEvents="none" />}
          {stops.map((q, i) => {
            const on = picked === q.id, name = placeAt(q.x, q.y).title;
            return (
              <g key={q.id} className={`pin ${on ? 'on' : ''} ${still === i ? 'now' : ''}`} transform={`translate(${X(q.x).toFixed(1)} ${Y(q.y).toFixed(1)})`} role="button" tabIndex={0} aria-label={`Stop ${i + 1}, ${name}. Drag to move it, or use the arrow keys.`} onPointerDown={(e) => down(e, q.id)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={(e) => nudge(e, q.id)}>
                <circle r={24} fill="transparent" />
                <circle className="pin-edge" r={on ? 17.5 : 15} />
                <circle className="pin-face" r={on ? 15 : 12.5} style={on ? undefined : { fill: css(paletteOf(biomeAt(q.x, q.y))[4]) }} />
                <text y={5}>{i + 1}</text>
              </g>
            );
          })}
          {ringed && ringed.id === picked && !drag && (() => {
            const a = X(ringed.x) + (ringed.stray || 26 / m.k) * m.k > size.w - 16 ? Math.PI : 0, d = Math.max(30, ringed.stray * m.k);
            return (
              <g className="stray-grip" transform={`translate(${(X(ringed.x) + Math.cos(a) * d).toFixed(1)} ${Y(ringed.y).toFixed(1)})`} aria-hidden="true"
                onPointerDown={(e) => { if (e.button) return; e.stopPropagation(); pull.current = { id: ringed.id, on: false }; (e.currentTarget as Element).setPointerCapture(e.pointerId); }}
                onPointerMove={(e) => { if (pull.current) { pull.current.on = true; s.setStray(ringed.id, reach(e), false); } }}
                onPointerUp={(e) => { const p = pull.current; if (p?.on) s.setStray(p.id, reach(e)); pull.current = null; }}
                onPointerCancel={() => { const p = pull.current; pull.current = null; if (p?.on) s.setStray(p.id, stops.find((q) => q.id === p.id)!.stray); }}>
                <circle r={22} fill="transparent" />
                <circle className="stray-dot" r={7} />
              </g>
            );
          })()}
          {s.playing && (here.to >= 0 || Math.hypot(here.x - stops[still].x, here.y - stops[still].y) * m.k > 9) && <circle className="puck" cx={X(here.x)} cy={Y(here.y)} r={6.5} pointerEvents="none" />}
        </svg>
      )}
      {moving && <Preview x={moving.x} y={moving.y} left={X(moving.x)} top={Y(moving.y)} w={size.w} />}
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
