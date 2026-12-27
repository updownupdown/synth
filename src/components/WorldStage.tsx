import { useEffect, useRef } from 'react';
import { Compass, RefreshCw } from 'lucide-react';
import type { SessionArcChapter, SessionScope, SynthParams } from '../audio/types';
import { DRY_VOICES, getWorldById, WORLDS } from '../audio/worlds';

interface WorldStageProps {
  activeWorldId: string;
  activeRecipeIdx: number;
  targetRecipeIdx: number;
  recipeProgress: number;
  chapterElapsedSec: number;
  sessionScope: SessionScope;
  instrumentDrift: boolean;
  driftSpeed: number;
  sessionArc: SessionArcChapter[];
  params: SynthParams;
  analyser: AnalyserNode | null;
  onSelectWorld: (worldId: string) => void;
  onSelectRecipe: (recipeIdx: number) => void;
  onJumpChapter: (chapterIdx: number) => void;
  onChangeScope: (scope: SessionScope) => void;
  onChangeDriftSpeed: (mult: number) => void;
  onRefreshSession: () => void;
}

export function WorldStage({
  activeWorldId,
  activeRecipeIdx,
  targetRecipeIdx,
  recipeProgress,
  chapterElapsedSec,
  sessionScope,
  instrumentDrift,
  driftSpeed,
  sessionArc,
  params,
  analyser,
  onSelectWorld,
  onSelectRecipe,
  onJumpChapter,
  onChangeScope,
  onChangeDriftSpeed,
  onRefreshSession,
}: WorldStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeWorld = getWorldById(activeWorldId);
  const targetRecipe = activeWorld.recipes[targetRecipeIdx % activeWorld.recipes.length];

  // Calm living audio horizon ribbon behind the active world recipe strip
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const buf = new Uint8Array(512);
    let phase = 0;

    const render = () => {
      rafId = requestAnimationFrame(render);
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      phase += 0.012;
      let energy = 0;
      if (analyser) {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        energy = Math.min(1, Math.sqrt(sum / buf.length) * 4.2);
      }

      ctx.beginPath();
      const midY = h * 0.52;
      const samples = 96;
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const px = t * w;
        const env = Math.sin(t * Math.PI);
        let yOff = 0;
        if (analyser && energy > 0.008) {
          const idx = Math.floor(t * (buf.length - 1));
          yOff = ((buf[idx] - 128) / 128) * (h * 0.44) * env;
        } else {
          yOff = Math.sin(t * Math.PI * 3 + phase) * 3.2 * env;
        }
        if (i === 0) ctx.moveTo(px, midY + yOff);
        else ctx.lineTo(px, midY + yOff);
      }
      ctx.strokeStyle = activeWorld.accent;
      ctx.globalAlpha = 0.22 + energy * 0.48;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    render();
    return () => cancelAnimationFrame(rafId);
  }, [analyser, activeWorld.accent]);

  const totalMin = sessionArc.reduce((acc, c) => acc + c.durationMin, 0);
  const currentChapDurSec = Math.max(60, (sessionArc[0]?.durationMin ?? 15) * 60);
  const chapPct = Math.min(100, (chapterElapsedSec / currentChapDurSec) * 100);

  return (
    <section className="world-stage" aria-label="Session Meta-Arc and Album Worlds">
      {/* 1. Session Meta-Arc (30m – 2h+ journey across Album Worlds) */}
      <div className="meta-arc-bar">
        <div className="meta-arc-head">
          <div className="meta-arc-title-group">
            <Compass size={12} style={{ color: 'var(--accent)' }} />
            <span className="section-title">Session Journey</span>
            <span className="mono meta-duration">~{totalMin} min</span>
          </div>

          <div className="meta-arc-controls">
            <div className="mini-seg" role="group" aria-label="Session world drift scope">
              {(
                [
                  ['stay', 'Stay'],
                  ['nearby', 'Nearby'],
                  ['journey', 'Journey'],
                ] as Array<[SessionScope, string]>
              ).map(([sc, lbl]) => (
                <button
                  key={sc}
                  type="button"
                  className={`mini-seg-btn ${sessionScope === sc ? 'active' : ''}`}
                  onClick={() => onChangeScope(sc)}
                  title={
                    sc === 'stay'
                      ? 'Stay within the current Album World'
                      : sc === 'nearby'
                        ? 'Stay ~15 min per World, then drift to a neighboring World'
                        : 'Drift widely across all 6 Album Worlds'
                  }
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="mini-seg" role="group" aria-label="Sound evolution speed">
              {[
                [1, '1×'],
                [4, '4×'],
                [12, '12×'],
              ].map(([mult, lbl]) => (
                <button
                  key={mult}
                  type="button"
                  className={`mini-seg-btn ${driftSpeed === mult ? 'active' : ''}`}
                  onClick={() => onChangeDriftSpeed(Number(mult))}
                  title={`Evolution speed ${lbl}`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="prog-mini-btn"
              onClick={onRefreshSession}
              title="Plan a fresh multi-world session arc"
              aria-label="Refresh session arc"
            >
              <RefreshCw size={12} />
            </button>
          </div>
        </div>

        <div className="meta-chapters" role="list">
          {sessionArc.map((ch, idx) => (
            <div key={ch.uid} className="meta-chapter-wrap" role="listitem">
              {idx > 0 && <span className="prog-arrow" aria-hidden="true">→</span>}
              <button
                type="button"
                className={`meta-chip ${idx === 0 ? 'current' : ''}`}
                onClick={() => onJumpChapter(idx)}
                title={`${ch.worldName} · ${ch.metaPhase} (~${ch.durationMin} min)`}
              >
                <span className="world-dot" style={{ background: ch.accent }} />
                <span className="meta-chip-name">{ch.worldShort}</span>
                <span className="meta-chip-min mono">{ch.durationMin}m</span>
                {idx === 0 && (
                  <span className="meta-chip-bar" style={{ width: `${Math.max(4, chapPct)}%`, background: ch.accent }} />
                )}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Album Worlds Grid (6 curated playlist worlds with color-coded ingredient dots) */}
      <div className="world-grid">
        {WORLDS.map((w) => {
          const isActive = w.id === activeWorldId;
          const leadParams = isActive ? params : w.recipes[0].params;
          return (
            <button
              key={w.id}
              type="button"
              className={`world-card ${isActive ? 'active' : ''}`}
              style={isActive ? { borderColor: w.accent } : undefined}
              onClick={() => onSelectWorld(w.id)}
              title={`${w.name} — ${w.lineage}`}
            >
              <div className="world-card-top">
                <span className="world-dot" style={{ background: w.accent }} />
                <span className="world-card-name serif">{w.name}</span>
              </div>
              <div className="world-card-sub">{w.subtitle}</div>
              <div className="world-voice-bars" aria-hidden="true">
                {DRY_VOICES.map((dv) => {
                  const val = leadParams[dv.key];
                  return (
                    <span
                      key={dv.key}
                      className="voice-pip-track"
                      title={`${dv.label}: ${Math.round(val * 100)}%`}
                    >
                      <span
                        className="voice-pip-fill"
                        style={{
                          width: `${Math.round(val * 100)}%`,
                          background: dv.color,
                          opacity: val > 0.08 ? 0.92 : 0.15,
                        }}
                      />
                    </span>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>

      {/* 3. Active World Recipes + Live Breathing Waveform */}
      <div className="recipe-bar">
        <canvas ref={canvasRef} className="recipe-wave-canvas" />
        <div className="recipe-bar-content">
          <div className="recipe-pills">
            <span className="recipe-world-label serif" style={{ color: activeWorld.accent }}>
              {activeWorld.short} Recipes:
            </span>
            {activeWorld.recipes.map((r, idx) => {
              const isCurrent = idx === activeRecipeIdx;
              const isTarget = instrumentDrift && idx === targetRecipeIdx && targetRecipeIdx !== activeRecipeIdx;
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`recipe-pill ${isCurrent ? 'active' : ''} ${isTarget ? 'next-target' : ''}`}
                  onClick={() => onSelectRecipe(idx)}
                  title={r.tagline}
                >
                  <span>{r.name}</span>
                </button>
              );
            })}
          </div>
          <span className="recipe-status mono">
            {instrumentDrift && targetRecipe
              ? `Drifting → ${targetRecipe.name} (${Math.round(recipeProgress * 100)}%)`
              : 'Mix locked'}
          </span>
        </div>
      </div>
    </section>
  );
}
