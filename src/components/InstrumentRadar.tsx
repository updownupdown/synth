import type { SynthParams, VoiceKey } from '../audio/types';
import { DRY_VOICES } from '../audio/worlds';

interface InstrumentRadarProps {
  params: SynthParams;
  instrumentDrift: boolean;
  onToggleDrift: () => void;
  onChangeVoice: (key: VoiceKey, value: number) => void;
}

/**
 * 6-Axis Color-Coded Dry-Ingredient Radar + Paired Sliders (combines Designs 1 & 3).
 * Visibly glides in real time during multi-minute Auto Drift, or locks to your custom recipe.
 */
export function InstrumentRadar({
  params,
  instrumentDrift,
  onToggleDrift,
  onChangeVoice,
}: InstrumentRadarProps) {
  const cx = 115;
  const cy = 92;
  const R = 64;
  const n = DRY_VOICES.length;

  const pts = DRY_VOICES.map((v, i) => {
    const ang = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const val = Math.max(0.05, params[v.key]);
    const r = val * R;
    return {
      v,
      ang,
      x: cx + Math.cos(ang) * r,
      y: cy + Math.sin(ang) * r,
      ax: cx + Math.cos(ang) * R,
      ay: cy + Math.sin(ang) * R,
      lx: cx + Math.cos(ang) * (R + 20),
      ly: cy + Math.sin(ang) * (R + 14),
    };
  });

  const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="radar-block">
      <div className="radar-head">
        <span className="section-title">Dry Ingredients</span>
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

      {/* 6-Axis Sonic Radar Polygon */}
      <svg viewBox="0 0 230 184" className="radar-svg" role="img" aria-label="6-voice instrument balance radar">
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
              stroke="rgba(236, 230, 218, 0.09)"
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
            stroke="rgba(236, 230, 218, 0.08)"
            strokeWidth="1"
          />
        ))}

        <polygon
          points={poly}
          fill="rgba(212, 169, 106, 0.16)"
          stroke="var(--accent-bright)"
          strokeWidth="1.6"
        />

        {pts.map((p) => (
          <g key={p.v.key}>
            <circle cx={p.x} cy={p.y} r="3.8" fill={p.v.color} stroke="#0c0d10" strokeWidth="1" />
            <text
              x={p.lx}
              y={p.ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={params[p.v.key] > 0.25 ? p.v.color : '#98938a'}
              fontSize="10"
              fontFamily="var(--font-mono)"
            >
              {p.v.short}
            </text>
          </g>
        ))}
      </svg>

      {/* 6 Color-Coded Dry Voice Sliders */}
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
