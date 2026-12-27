import { useEffect, useRef, useState } from 'react';
import type { SynthParams, VoiceKey } from '../audio/types';
import { DRY_VOICES } from '../audio/worlds';

interface InstrumentRadarProps {
  params: SynthParams;
  instrumentDrift: boolean;
  onToggleDrift: () => void;
  onChangeVoice: (key: VoiceKey, value: number) => void;
}

/**
 * 6-Axis Color-Coded Instrument Radar + Paired Sliders.
 * Smoothly interpolates radar geometry at 60fps so World switches, Recipe changes,
 * and Auto-Drift glide organically instead of snapping.
 */
export function InstrumentRadar({
  params,
  instrumentDrift,
  onToggleDrift,
  onChangeVoice,
}: InstrumentRadarProps) {
  const targetVals = DRY_VOICES.map((v) => params[v.key]);
  const [dispVals, setDispVals] = useState<number[]>(() => targetVals);
  const currentRef = useRef<number[]>(targetVals);
  const targetRef = useRef<number[]>(targetVals);
  targetRef.current = targetVals;

  useEffect(() => {
    let rafId = 0;
    const step = () => {
      let moving = false;
      const cur = currentRef.current;
      const tgt = targetRef.current;
      const next = cur.map((v, i) => {
        const diff = tgt[i] - v;
        if (Math.abs(diff) > 0.002) {
          moving = true;
          return v + diff * 0.14;
        }
        return tgt[i];
      });
      currentRef.current = next;
      setDispVals(next);
      if (moving) {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [
    params.droneMix,
    params.pianoMix,
    params.malletMix,
    params.clarinetMix,
    params.pluckMix,
    params.subMix,
  ]);

  const cx = 136;
  const cy = 98;
  const R = 64;
  const n = DRY_VOICES.length;

  const pts = DRY_VOICES.map((v, i) => {
    const ang = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const val = Math.max(0.06, dispVals[i] ?? 0.06);
    const r = val * R;
    return {
      v,
      ang,
      x: cx + Math.cos(ang) * r,
      y: cy + Math.sin(ang) * r,
      ax: cx + Math.cos(ang) * R,
      ay: cy + Math.sin(ang) * R,
      lx: cx + Math.cos(ang) * (R + 28),
      ly: cy + Math.sin(ang) * (R + 17),
    };
  });

  const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="radar-block">
      <div className="radar-head">
        <span className="section-title">Instruments</span>
        <button
          type="button"
          className={`prog-mini-btn ${instrumentDrift ? 'active' : ''}`}
          onClick={onToggleDrift}
          title={
            instrumentDrift
              ? 'Instruments evolve smoothly across the World’s recipes (click to lock your mix)'
              : 'Instrument mix locked (click to allow gradual evolution)'
          }
        >
          {instrumentDrift ? 'Auto Drift' : 'Mix Locked'}
        </button>
      </div>

      {/* 6-Axis Smoothly Animated Instrument Radar */}
      <svg viewBox="0 0 272 196" className="radar-svg" role="img" aria-label="6-voice instrument balance radar">
        {[0.33, 0.66, 1].map((ring) => {
          const ringPts = DRY_VOICES.map((_, i) => {
            const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
            return `${(cx + Math.cos(a) * R * ring).toFixed(1)},${(cy + Math.sin(a) * R * ring).toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={ring}
              points={ringPts}
              fill="none"
              stroke="rgba(236, 230, 218, 0.12)"
              strokeWidth="1"
            />
          );
        })}

        {pts.map((p) => (
          <line
            key={p.v.key}
            x1={cx}
            y1={cy}
            x2={p.ax.toFixed(1)}
            y2={p.ay.toFixed(1)}
            stroke="rgba(236, 230, 218, 0.1)"
            strokeWidth="1"
          />
        ))}

        <polygon
          points={poly}
          fill="rgba(212, 169, 106, 0.18)"
          stroke="var(--accent-bright)"
          strokeWidth="1.7"
        />

        {pts.map((p) => (
          <g key={p.v.key}>
            <circle cx={p.x} cy={p.y} r="4.2" fill={p.v.color} stroke="#0c0d10" strokeWidth="1.2" />
            <text
              x={p.lx}
              y={p.ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={params[p.v.key] > 0.22 ? p.v.color : '#b8b2a6'}
              fontSize="12"
              fontFamily="var(--font-ui)"
              fontWeight={params[p.v.key] > 0.35 ? '600' : '400'}
            >
              {p.v.short}
            </text>
          </g>
        ))}
      </svg>

      {/* 6 Color-Coded Instrument Sliders */}
      <div className="dry-sliders">
        {DRY_VOICES.map((v) => {
          const val = params[v.key];
          return (
            <label key={v.key} className="fader-row">
              <div className="fader-head">
                <span className="voice-label-dot">
                  <span className="world-dot" style={{ background: v.color }} />
                  {v.label}
                </span>
                <span className="fader-val">{Math.round(val * 100)}%</span>
              </div>
              <input
                type="range"
                className="fader"
                style={{ accentColor: v.color }}
                min={0}
                max={1}
                step={0.01}
                value={val}
                onChange={(e) => onChangeVoice(v.key, Number(e.target.value))}
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}
