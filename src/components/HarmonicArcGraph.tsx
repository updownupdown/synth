import { useEffect, useRef, useState } from 'react';
import { Lock, RefreshCw, Unlock } from 'lucide-react';
import type { PlannedChordStep, ToneMood } from '../audio/types';
import { TONE_MOODS } from '../audio/worlds';

interface HarmonicArcGraphProps {
  progression: PlannedChordStep[];
  activeScaleLabel: string;
  toneMood: ToneMood;
  evolveKeys: boolean;
  autoComposing: boolean;
  stepStartedAt: number;
  stepDurationMs: number;
  restrictedCount: number;
  accentColor: string;
  onJumpStep: (index: number) => void;
  onSelectTone: (tone: ToneMood) => void;
  onToggleEvolveKeys: () => void;
  onRegenerate: () => void;
}

const STRAND_COLORS = ['#8c9fc4', '#d6b376', '#7ab8b2', '#7fc8d6'];

/**
 * Smoothly animated Emotional Elevation Curve + Voice-Leading Strands:
 *  - Glides node elevations smoothly via requestAnimationFrame whenever chords advance or Tone shifts
 *  - All text >= 12px with high nocturnal contrast
 *  - Plain-English feeling labels primary + chord symbols as quiet sub-labels
 */
export function HarmonicArcGraph({
  progression,
  activeScaleLabel,
  toneMood,
  evolveKeys,
  autoComposing,
  stepStartedAt,
  stepDurationMs,
  restrictedCount,
  accentColor,
  onJumpStep,
  onSelectTone,
  onToggleEvolveKeys,
  onRegenerate,
}: HarmonicArcGraphProps) {
  const barRef = useRef<HTMLDivElement | null>(null);

  const targetElevs = progression.map((s) => s.elevation);
  const [dispElevs, setDispElevs] = useState<number[]>(() => targetElevs);
  const curElevRef = useRef<number[]>(targetElevs);
  const tgtElevRef = useRef<number[]>(targetElevs);
  tgtElevRef.current = targetElevs;

  // Smoothly ease curve elevation transitions whenever chords shift or Tone mood changes
  useEffect(() => {
    if (curElevRef.current.length !== tgtElevRef.current.length) {
      curElevRef.current = [...tgtElevRef.current];
      setDispElevs(curElevRef.current);
      return;
    }
    let rafId = 0;
    const animate = () => {
      let moving = false;
      const next = curElevRef.current.map((val, i) => {
        const diff = tgtElevRef.current[i] - val;
        if (Math.abs(diff) > 0.25) {
          moving = true;
          return val + diff * 0.14;
        }
        return tgtElevRef.current[i];
      });
      curElevRef.current = next;
      setDispElevs(next);
      if (moving) {
        rafId = requestAnimationFrame(animate);
      }
    };
    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [progression]);

  // Zero-re-render smooth progress hairline via DOM ref
  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    if (!autoComposing || !stepStartedAt || stepDurationMs <= 0) {
      el.style.width = '100%';
      el.style.opacity = '0.32';
      return;
    }
    el.style.opacity = '1';
    let rafId = 0;
    const tick = () => {
      const elapsed = performance.now() - stepStartedAt;
      const pct = Math.max(0, Math.min(100, (elapsed / stepDurationMs) * 100));
      el.style.width = `${pct.toFixed(1)}%`;
      if (pct < 100) {
        rafId = requestAnimationFrame(tick);
      }
    };
    tick();
    return () => cancelAnimationFrame(rafId);
  }, [autoComposing, stepStartedAt, stepDurationMs]);

  const W = 760;
  const H = 142;
  const padX = 64;
  const count = Math.max(1, progression.length);

  const pts = progression.map((step, i) => {
    const x = count > 1 ? padX + (i / (count - 1)) * (W - padX * 2) : W / 2;
    const elev = dispElevs[i] ?? step.elevation;
    const y = H - 36 - (elev / 100) * (H - 68);
    return { x, y, step, i };
  });

  let curveD = '';
  let areaD = '';
  if (pts.length > 0) {
    curveD = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      curveD += ` C ${mx} ${pts[i].y}, ${mx} ${pts[i + 1].y}, ${pts[i + 1].x} ${pts[i + 1].y}`;
    }
    areaD = `${curveD} L ${pts[pts.length - 1].x} ${H - 26} L ${pts[0].x} ${H - 26} Z`;
  }

  const strands: Array<{ d: string; color: string }> = [];
  if (pts.length >= 2) {
    for (let v = 0; v < 4; v++) {
      const vPts = pts.map((p) => {
        const notes = p.step.midi;
        const midi = notes[Math.min(v, Math.max(0, notes.length - 1))] ?? 55;
        const norm = Math.max(0, Math.min(1, (midi - 34) / 44));
        return { x: p.x, y: H - 28 - norm * (H - 52) };
      });
      let d = `M ${vPts[0].x} ${vPts[0].y}`;
      for (let i = 0; i < vPts.length - 1; i++) {
        const mx = (vPts[i].x + vPts[i + 1].x) / 2;
        d += ` C ${mx} ${vPts[i].y}, ${mx} ${vPts[i + 1].y}, ${vPts[i + 1].x} ${vPts[i + 1].y}`;
      }
      strands.push({ d, color: STRAND_COLORS[v] });
    }
  }

  return (
    <section className="arc-panel" aria-label="Emotional Harmonic Arc">
      <div className="arc-head">
        <div className="arc-tone-row" role="group" aria-label="Emotional Tone">
          <span className="section-title" style={{ marginRight: 2 }}>Tone</span>
          {TONE_MOODS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tone-pill ${toneMood === t.id ? 'active' : ''}`}
              onClick={() => onSelectTone(t.id)}
              title={t.description}
            >
              {t.short}
            </button>
          ))}
        </div>

        <div className="arc-actions">
          <span className="prog-key-pill mono">{activeScaleLabel}</span>
          {restrictedCount > 0 && (
            <span className="prog-filter-pill mono">{restrictedCount}/8</span>
          )}
          <button
            type="button"
            className={`prog-mini-btn ${evolveKeys ? 'active' : ''}`}
            onClick={onToggleEvolveKeys}
            title={evolveKeys ? 'Auto key evolution on (click to lock key)' : 'Key locked (click to allow key shifts)'}
          >
            {evolveKeys ? <Unlock size={12} /> : <Lock size={12} />}
            <span>{evolveKeys ? 'Auto Keys' : 'Locked'}</span>
          </button>
          <button
            type="button"
            className="prog-mini-btn"
            onClick={onRegenerate}
            title="Plan a fresh emotional arc"
            aria-label="Plan a fresh emotional arc"
          >
            <RefreshCw size={12} />
          </button>
        </div>
      </div>

      {/* Smoothly Gliding Emotional Elevation Curve + Voice-Leading Strands */}
      <div className="arc-svg-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} className="arc-svg" role="img" aria-label="Upcoming harmonic elevation curve">
          <defs>
            <linearGradient id="arcFillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentColor} stopOpacity="0.24" />
              <stop offset="100%" stopColor={accentColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {strands.map((st, idx) => (
            <path
              key={idx}
              d={st.d}
              fill="none"
              stroke={st.color}
              strokeWidth="1.3"
              strokeOpacity="0.28"
            />
          ))}

          <line x1="20" y1={H - 26} x2={W - 20} y2={H - 26} stroke="rgba(236,230,218,0.12)" strokeDasharray="3 4" />

          {areaD && <path d={areaD} fill="url(#arcFillGrad)" />}
          {curveD && (
            <path
              d={curveD}
              fill="none"
              stroke={accentColor}
              strokeWidth="2.3"
              strokeOpacity="0.9"
              strokeLinecap="round"
            />
          )}

          {pts.map((p) => {
            const isNow = p.i === 0;
            const nodeColor = p.step.isModulation ? '#9cc2d4' : accentColor;
            return (
              <g
                key={p.step.uid}
                className="arc-node"
                onClick={() => onJumpStep(p.i)}
              >
                <title>{`${p.step.feeling} (${p.step.symbol} · ${p.step.roman}) — ${p.step.pull}`}</title>
                {isNow && (
                  <circle cx={p.x} cy={p.y} r="14" fill={nodeColor} fillOpacity="0.2" />
                )}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isNow ? 6.8 : 5.2}
                  fill={isNow ? nodeColor : '#121318'}
                  stroke={nodeColor}
                  strokeWidth="2.2"
                />
                <text
                  x={p.x}
                  y={p.y - 13}
                  textAnchor="middle"
                  className={`arc-label-primary ${isNow ? 'now' : ''}`}
                >
                  {p.step.feeling}
                </text>
                <text
                  x={p.x}
                  y={H - 7}
                  textAnchor="middle"
                  className={`arc-label-sub ${p.step.isModulation ? 'mod' : ''}`}
                >
                  {p.step.isModulation ? `→ ${p.step.scaleLabel}` : p.step.symbol}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="arc-progress-track" aria-hidden="true">
        <div
          ref={barRef}
          className="arc-progress-fill"
          style={{ width: autoComposing ? '0%' : '100%', background: accentColor, opacity: autoComposing ? 1 : 0.3 }}
        />
      </div>
    </section>
  );
}
