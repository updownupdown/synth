import { useEffect, useRef } from 'react';
import { grain } from '../land/paper';
import { biomeAt } from '../land/places';
import { paintStill } from '../land/scene';

/** A small picture of a spot on the map. */
export function Still({ x, y, w, h, className = '' }: { x: number; y: number; w: number; h: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), rx = Math.round(x / 4) * 4, ry = Math.round(y / 4) * 4;
  useEffect(() => {
    const el = ref.current!, dpr = Math.min(2, window.devicePixelRatio || 1), c = el.getContext('2d')!;
    el.width = w * dpr; el.height = h * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintStill(c, w, h, biomeAt(rx, ry), (rx * 7 + ry * 13) % 97);
    grain(c, dpr);
  }, [rx, ry, w, h]);
  return <canvas ref={ref} className={`still ${className}`} style={{ aspectRatio: `${w} / ${h}` }} aria-hidden="true" />;
}
