import { useEffect, useRef } from 'react';
import { paintParts } from '../land/lines';
import { useQuietSession } from './useSession';

const H = 176;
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
      view = Math.abs(target - view) > 1.5 ? target : view + (target - view) * Math.min(1, dt * 2.5);
      // slow chords and quick ones both show a few changes at a time
      const i = score.indexAt(view), near = score.chords.slice(Math.max(0, i - 1), i + 5), mean = near.reduce((a, q) => a + q.sec, 0) / Math.max(1, near.length), want = w / Math.max(20, Math.min(80, mean * 4.6));
      speed = speed ? speed + (want - speed) * (1 - Math.exp(-dt * 0.8)) : want;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintParts(c, w, h, score, view, speed);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [s]);
  return <canvas ref={ref} className="parts" style={{ height: H }} role="img" aria-label="Each note of the chords as a line. Held notes run flat, moving ones step." />;
}
