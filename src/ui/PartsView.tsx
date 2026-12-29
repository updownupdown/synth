import { useEffect, useRef } from 'react';
import { paintParts } from '../land/lines';
import { useQuietSession } from './useSession';

const H = 204;
/** The parts of the chords, moving with the music. */
export function PartsView() {
  const s = useQuietSession(), ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!, c = el.getContext('2d')!;
    let raf = 0, last = 0, view = s.clock(), speed = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < 32 || document.hidden) return;
      const dt = Math.min(0.2, (now - last) / 1000), dpr = Math.min(2, window.devicePixelRatio || 1), w = el.clientWidth, h = el.clientHeight;
      last = now;
      if (!w) return;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      const target = s.clock(), { score } = s.land;
      view += s.playing ? dt : 0;
      const jumped = Math.abs(target - view) > 1.5;
      view = jumped ? target : view + (target - view) * Math.min(1, dt * 2.5);
      // how much time is in view belongs to the place, and changes unseen on the way to another
      const want = w / score.view(view);
      speed = speed && !jumped ? speed + (want - speed) * (1 - Math.exp(-dt / 8)) : want;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintParts(c, w, h, score, view, speed);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [s]);
  return <canvas ref={ref} className="parts" style={{ height: H }} role="img" aria-label="Each note of the chords as a line. Held notes run flat, moving ones step." />;
}
