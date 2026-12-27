import { useEffect, useRef } from 'react';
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
 * Combines Designs 1 & 2:
 *  - Plain-English Emotional Elevation Curve (primary feeling labels + quiet chord symbol sub-labels)
 *  - Flowing Voice-Leading Pitch Strands underneath showing how notes glide smoothly
 *  - One-tap Emotional Tone selector (Auto / Melancholy / Bittersweet / Weightless / Shadowed / Warm)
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

  // Zero-re-render smooth progress animation via DOM ref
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

  const W = 720;
  const H = 122;
  const padX = 56;
  const count = Math.max(1, progression.length);

  const pts = progression.map((step, i) => {
    const x = count > 1 ? padX + (i / (count - 1)) * (W - padX * 2) : W / 2;
    const y = H - 30 - (step.elevation / 100) * (H - 58);
    return { x, y, step, i };
  });

  // Smooth cubic curve for the emotional elevation arc
  let curveD = '';
  let areaD = '';
  if (pts.length > 0) {
    curveD = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      curveD += ` C ${mx} ${pts[i].y}, ${mx} ${pts[i + 1].y}, ${pts[i + 1].x} ${pts[i + 1].y}`;
    }
    areaD = `${curveD} L ${pts[pts.length - 1].x} ${H - 22} L ${pts[0].x} ${H - 22} Z`;
  }

  // Subtle flowing voice-leading strands showing actual MIDI note movement
  const strands: Array<{ d: string; color: string }> = [];
  if (pts.length >= 2) {
    for (let v = 0; v < 4; v++) {
      const vPts = pts.map((p) => {
        const notes = p.step.midi;
        const midi = notes[Math.min(v, Math.max(0, notes.length - 1))] ?? 55;
        const norm = Math.max(0, Math.min(1, (midi - 34) / 44));
        return { x: p.x, y: H - 24 - norm * (H - 44) };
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
            {evolveKeys ? <Unlock size={10} /> : <Lock size={10} />}
            <span>{evolveKeys ? 'Auto Keys' : 'Locked'}</span>
          </button>
          <button
            type="button"
            className="prog-mini-btn"
            onClick={onRegenerate}
            title="Plan a fresh emotional arc"
          >
            <RefreshCw size={10} />
          </button>
        </div>
      </div>

      {/* Emotional Elevation Curve + Voice-Leading Strands */}
      <div className="arc-svg-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} className="arc-svg" role="img" aria-label="Upcoming harmonic elevation curve">
          <defs>
            <linearGradient id="arcFillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentColor} stopOpacity="0.22" />
              <stop offset="100%" stopColor={accentColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Subtle flowing pitch-ribbon voice-leading threads */}
          {strands.map((st, idx) => (
            <path
              key={idx}
              d={st.d}
              fill="none"
              stroke={st.color}
              strokeWidth="1.2"
              strokeOpacity="0.24"
            />
          ))}

          {/* Baseline */}
          <line x1="20" y1={H - 22} x2={W - 20} y2={H - 22} stroke="rgba(236,230,218,0.08)" strokeDasharray="3 4" />

          {/* Main emotional elevation contour */}
          {areaD && <path d={areaD} fill="url(#arcFillGrad)" />}
          {curveD && (
            <path
              d={curveD}
              fill="none"
              stroke={accentColor}
              strokeWidth="2.1"
              strokeOpacity="0.88"
              strokeLinecap="round"
            />
          )}

          {/* Clickable harmonic nodes: Plain-English primary label + chord symbol sub-label */}
          {pts.map((p) => {
            const isNow = p.i === 0;
            const nodeColor = p.step.isModulation ? '#8cb2c4' : accentColor;
            return (
              <g
                key={p.step.uid}
                className="arc-node"
                onClick={() => onJumpStep(p.i)}
              >
                <title>{`${p.step.feeling} (${p.step.symbol} · ${p.step.roman}) — ${p.step.pull}`}</title>
                {isNow && (
                  <circle cx={p.x} cy={p.y} r="13" fill={nodeColor} fillOpacity="0.18" />
                )}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isNow ? 6.5 : 4.8}
                  fill={isNow ? nodeColor : '#121318'}
                  stroke={nodeColor}
                  strokeWidth="2"
                />
                {/* Primary plain-English feeling label */}
                <text
                  x={p.x}
                  y={p.y - 12}
                  textAnchor="middle"
                  className={`arc-label-primary ${isNow ? 'now' : ''}`}
                >
                  {p.step.feeling}
                </text>
                {/* Quiet chord symbol sub-label underneath */}
                <text
                  x={p.x}
                  y={H - 6}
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

      {/* Live chord transition progress hairline */}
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
