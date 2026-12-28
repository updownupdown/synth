import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Icon } from './icons';

export type SheetState = 'closed' | 'half' | 'full';

/**
 * A sheet that follows the finger. Swipe it up for more and down to close, from its handle or from anywhere in it.
 * While its content is scrolled the finger scrolls; at the top, pulling down moves the sheet.
 */
export function Sheet({ state, onState, half, title, head, children, onHeight }: {
  state: SheetState; onState: (s: SheetState) => void;
  /** Height when half open, or null when there is no half. */
  half: number | null; title: string; head?: ReactNode; children: ReactNode; onHeight?: (px: number) => void;
}) {
  const el = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null), y = useRef(0), live = useRef({ state, onState, half, onHeight });
  live.current = { state, onState, half, onHeight };
  const full = useCallback(() => el.current?.offsetHeight ?? 700, []);
  /** How far the sheet is pushed down for a state. */
  const rest = useCallback((s: SheetState) => (s === 'full' ? 0 : s === 'half' && live.current.half ? Math.max(0, full() - live.current.half) : full()), [full]);
  const put = useCallback((px: number, slide: boolean) => {
    const e = el.current;
    if (!e) return;
    y.current = px;
    e.style.transition = slide ? 'transform .28s cubic-bezier(.2,.8,.25,1), visibility 0s' : 'none';
    e.style.transform = `translateY(${px}px)`;
    live.current.onHeight?.(Math.max(0, full() - px));
  }, [full]);

  useLayoutEffect(() => {
    const e = el.current!;
    if (state !== 'closed') e.style.visibility = 'visible';
    put(rest(state), true);
    if (state !== 'closed') return;
    body.current!.scrollTop = 0;
    const t = window.setTimeout(() => { if (live.current.state === 'closed') e.style.visibility = 'hidden'; }, 300);
    return () => window.clearTimeout(t);
  }, [state, half, put, rest]);
  useEffect(() => { const w = new ResizeObserver(() => put(rest(live.current.state), false)); w.observe(el.current!); return () => w.disconnect(); }, [put, rest]);

  useEffect(() => {
    const e = el.current!;
    let g: { x: number; y: number; from: number; way: '' | 'sheet' | 'other'; at: number; last: number; speed: number; head: boolean } | null = null;
    const start = (x: number, py: number, target: EventTarget | null) => { g = { x, y: py, from: y.current, way: '', at: performance.now(), last: py, speed: 0, head: !!(target as Element | null)?.closest?.('.sheet-head') }; };
    /** Returns true when the sheet took the movement. */
    const drag = (x: number, py: number): boolean => {
      if (!g) return false;
      const dx = x - g.x, dy = py - g.y;
      if (!g.way) {
        if (Math.hypot(dx, dy) < 7) return false;
        const top = body.current!.scrollTop <= 0, open = live.current.state === 'full';
        g.way = Math.abs(dy) > Math.abs(dx) * 1.1 && (g.head || !open || (top && dy > 0)) ? 'sheet' : 'other';
        if (g.way === 'sheet') g.y = py;
      }
      if (g.way !== 'sheet') return false;
      const now = performance.now();
      g.speed = 0.6 * g.speed + 0.4 * ((py - g.last) / Math.max(1, now - g.at));
      g.last = py; g.at = now;
      const to = g.from + py - g.y;
      put(to < 0 ? to * 0.2 : to, false);
      return true;
    };
    const end = () => {
      const q = g;
      g = null;
      if (q?.way !== 'sheet') return;
      const stops: SheetState[] = live.current.half ? ['full', 'half', 'closed'] : ['full', 'closed'], aim = y.current + (performance.now() - q.at < 90 ? q.speed * 190 : 0);
      const next = stops.reduce((a, b) => (Math.abs(rest(b) - aim) < Math.abs(rest(a) - aim) ? b : a));
      if (next === live.current.state) put(rest(next), true); else live.current.onState(next);
    };
    const ts = (ev: TouchEvent) => { if (ev.touches.length === 1) start(ev.touches[0].clientX, ev.touches[0].clientY, ev.target); };
    const tm = (ev: TouchEvent) => { if (drag(ev.touches[0].clientX, ev.touches[0].clientY) && ev.cancelable) ev.preventDefault(); };
    const mm = (ev: MouseEvent) => { drag(ev.clientX, ev.clientY); };
    const mu = () => { window.removeEventListener('mousemove', mm); window.removeEventListener('mouseup', mu); end(); };
    const md = (ev: MouseEvent) => { if (!(ev.target as Element).closest('.sheet-head') || (ev.target as Element).closest('button')) return; start(ev.clientX, ev.clientY, ev.target); window.addEventListener('mousemove', mm); window.addEventListener('mouseup', mu); };
    e.addEventListener('touchstart', ts, { passive: true });
    e.addEventListener('touchmove', tm, { passive: false });
    e.addEventListener('touchend', end);
    e.addEventListener('touchcancel', end);
    e.addEventListener('mousedown', md);
    return () => { e.removeEventListener('touchstart', ts); e.removeEventListener('touchmove', tm); e.removeEventListener('touchend', end); e.removeEventListener('touchcancel', end); e.removeEventListener('mousedown', md); window.removeEventListener('mousemove', mm); window.removeEventListener('mouseup', mu); };
  }, [put, rest]);

  return (
    <div ref={el} className={`sheet ${state}`} role="dialog" aria-label={title} aria-hidden={state === 'closed'} style={{ transform: 'translateY(100%)', visibility: 'hidden' }}>
      <div className="sheet-head">
        <span className="sheet-handle" />
        <div className="sheet-title">
          <h2>{title}</h2>
          <button type="button" className="btn plain" onClick={() => onState('closed')}>Close<Icon name="down" size={20} /></button>
        </div>
        {head}
      </div>
      <div ref={body} className="sheet-body">{children}</div>
    </div>
  );
}
