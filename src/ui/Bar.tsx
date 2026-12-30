import { useRef } from 'react';
import { Icon, type IconName } from './icons';
import { useSession } from './useSession';

/**
 * A level as a wide bar. It moves only with a sideways finger, so scrolling past never changes a level.
 * A tap sets it where you touch.
 */
export function Bar({ label, value, onChange, color, icon, show, min = 0, max = 1, step = 0.01, onDone, thin, mark, dim }: {
  label: string; value: number; onChange: (v: number) => void; color: string; icon?: IconName; show?: (v: number) => string; min?: number; max?: number; step?: number; onDone?: () => void; /** A slim line with a knob and no words. */ thin?: boolean;
  /** Where the place itself has it: a small notch, and the bar rests there when it comes close. */ mark?: number; /** It sits out this part of the music. */ dim?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null), grab = useRef<{ x: number; y: number; from: number; on: boolean } | null>(null);
  const f = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const set = (q: number) => { const v = Math.round((min + Math.max(0, Math.min(1, q)) * (max - min)) / step) * step; onChange(mark !== undefined && Math.abs(v - mark) < (max - min) * 0.0125 ? mark : Math.round(v * 1000) / 1000); };
  const at = (x: number) => { const b = el.current!.getBoundingClientRect(); return (x - b.left) / b.width; };
  const text = show ? show(value) : String(Math.round(value * 100));
  return (
    <div ref={el} className={`bar ${thin ? 'thin' : f < 0.05 ? 'off' : ''} ${dim ? 'dim' : ''}`} style={{ '--c': color, '--v': `${f * 100}%` } as React.CSSProperties} role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text}
      onPointerDown={(e) => { if (e.button) return; grab.current = { x: e.clientX, y: e.clientY, from: f, on: e.pointerType === 'mouse' }; if (e.pointerType === 'mouse') { e.currentTarget.setPointerCapture(e.pointerId); set(at(e.clientX)); grab.current.from = at(e.clientX); } }}
      onPointerMove={(e) => {
        const g = grab.current;
        if (!g) return;
        const dx = e.clientX - g.x;
        if (!g.on) { if (Math.abs(dx) < 8) return; g.on = true; g.x = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); return; }
        set(g.from + dx / e.currentTarget.clientWidth);
      }}
      onPointerUp={(e) => { const g = grab.current; grab.current = null; if (g && !g.on && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) set(at(e.clientX)); if (g) onDone?.(); }}
      onPointerCancel={() => { const g = grab.current; grab.current = null; if (g?.on) onDone?.(); }}
      onKeyUp={(e) => { if (/^(Arrow|Page|Home|End)/.test(e.key)) onDone?.(); }}
      onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key]; if (d) { e.preventDefault(); set(f + d * 0.02); } else if (e.key === 'Home') set(0); else if (e.key === 'End') set(1); }}>
      <i />
      {mark !== undefined && mark !== value && mark > min + 0.02 && <u style={{ left: `${Math.max(0, Math.min(1, (mark - min) / (max - min))) * 100}%` }} />}
      {icon && <Icon name={icon} size={21} />}
      <span>{label}</span>
      <b>{text}</b>
    </div>
  );
}

export function Toggle({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" className="toggle" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
      <i />
    </button>
  );
}

export function Choice<T extends string>({ label, items, value, onChange }: { label: string; items: Array<[T, string]>; value: T | null; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {items.map(([k, n]) => <button key={k} type="button" aria-pressed={k === value} className={k === value ? 'on' : ''} onClick={() => onChange(k)}>{n}</button>)}
    </div>
  );
}

/** The volume: a line to drag, and the speaker to press for silence. */
export function Volume() {
  const s = useSession(), { muted, volume } = s.prefs;
  return (
    <div className="volume">
      <button type="button" onClick={() => s.setPrefs({ muted: !muted })} aria-label={muted ? 'Sound on' : 'Mute'}><Icon name={muted ? 'muted' : 'volume'} size={24} /></button>
      <Bar thin label="Volume" color="#fffaf0" value={muted ? 0 : volume} onChange={(v) => s.setPrefs({ volume: v, muted: false })} />
    </div>
  );
}
