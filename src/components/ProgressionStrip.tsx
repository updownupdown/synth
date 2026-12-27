import { useEffect, useRef } from 'react';
import { Lock, RefreshCw, Unlock } from 'lucide-react';
import type { PlannedChordStep } from '../audio/types';

interface ProgressionStripProps {
  progression: PlannedChordStep[];
  activeScaleLabel: string;
  evolveKeys: boolean;
  autoComposing: boolean;
  stepStartedAt: number;
  stepDurationMs: number;
  restrictedCount: number;
  onJumpStep: (index: number) => void;
  onToggleEvolveKeys: () => void;
  onRegenerate: () => void;
}

export function ProgressionStrip({
  progression,
  activeScaleLabel,
  evolveKeys,
  autoComposing,
  stepStartedAt,
  stepDurationMs,
  restrictedCount,
  onJumpStep,
  onToggleEvolveKeys,
  onRegenerate,
}: ProgressionStripProps) {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    if (!autoComposing || !stepStartedAt || stepDurationMs <= 0) {
      el.style.width = '100%';
      el.style.opacity = '0.35';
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

  return (
    <section className="prog-strip" aria-label="Planned harmonic progression">
      <div className="prog-head">
        <div className="prog-meta">
          <span className="prog-title">Harmonic Arc</span>
          <span className="prog-key-pill mono">{activeScaleLabel}</span>
          {restrictedCount > 0 && (
            <span className="prog-filter-pill mono">{restrictedCount}/8 chords</span>
          )}
        </div>
        <div className="prog-actions">
          <button
            type="button"
            className={`prog-mini-btn ${evolveKeys ? 'active' : ''}`}
            onClick={onToggleEvolveKeys}
            title={
              evolveKeys
                ? 'Keys evolve smoothly across related modes (click to lock key)'
                : 'Key locked (click to allow smooth key evolution)'
            }
          >
            {evolveKeys ? <Unlock size={11} /> : <Lock size={11} />}
            <span>{evolveKeys ? 'Auto Keys' : 'Key Locked'}</span>
          </button>
          <button
            type="button"
            className="prog-mini-btn"
            onClick={onRegenerate}
            title="Plan a fresh upcoming chord progression"
          >
            <RefreshCw size={11} />
            <span>New Arc</span>
          </button>
        </div>
      </div>

      <div className="prog-track" role="list">
        {progression.map((step, idx) => {
          const isCurrent = idx === 0;
          return (
            <div key={step.uid} className="prog-item-wrap" role="listitem">
              {idx > 0 && <span className="prog-arrow" aria-hidden="true">→</span>}
              <button
                type="button"
                className={`prog-card ${isCurrent ? 'current' : ''} ${
                  step.isModulation ? 'modulation' : ''
                } ${step.isSilence ? 'silence' : ''}`}
                onClick={() => onJumpStep(idx)}
                title={`${step.symbol} (${step.roman}) in ${step.scaleLabel} — ${step.theoryRole}`}
              >
                <div className="prog-card-top">
                  <span className="prog-roman serif">{step.roman}</span>
                  <span className="prog-symbol mono">{step.symbol}</span>
                </div>
                <div className="prog-role">
                  {step.isModulation ? `→ ${step.scaleLabel}` : step.theoryRole}
                </div>
                {isCurrent && (
                  <div className="prog-bar-track" aria-hidden="true">
                    <div
                      ref={barRef}
                      className="prog-bar-fill"
                      style={{ width: autoComposing ? '0%' : '100%', opacity: autoComposing ? 1 : 0.35 }}
                    />
                  </div>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
