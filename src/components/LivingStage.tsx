import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Lock, RefreshCw, Unlock, X } from 'lucide-react';
import type {
  PlannedChordStep,
  SessionArcChapter,
  SessionScope,
  SynthParams,
  ToneMood,
  VoiceKey,
} from '../audio/types';
import { DRY_VOICES, getWorldById, TONE_MOODS, WORLDS } from '../audio/worlds';

interface LivingStageProps {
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
  progression: PlannedChordStep[];
  activeScaleLabel: string;
  toneMood: ToneMood;
  evolveKeys: boolean;
  autoComposing: boolean;
  stepStartedAt: number;
  stepDurationMs: number;
  restrictedCount: number;
  analyser: AnalyserNode | null;
  getVoiceLevels: () => Record<VoiceKey, number>;
  onSelectWorld: (worldId: string) => void;
  onSelectRecipe: (recipeIdx: number) => void;
  onJumpChapter: (index: number) => void;
  onChangeScope: (scope: SessionScope) => void;
  onChangeDriftSpeed: (mult: number) => void;
  onRefreshSession: () => void;
  onJumpStep: (index: number) => void;
  onSelectTone: (tone: ToneMood) => void;
  onToggleEvolveKeys: () => void;
  onRegenerateArc: () => void;
  onFocusVoice: (key: VoiceKey) => void;
}

/** Crisp custom minimalist SVG icons for each of the 6 instrument voices. */
function VoiceIcon({ voice, color }: { voice: VoiceKey; color: string }) {
  switch (voice) {
    case 'droneMix':
      // Bowed strings & horn wave arc
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 17c4-8 12-8 16 0" />
          <path d="M5 12c4.5-6.5 9.5-6.5 14 0" opacity="0.65" />
          <line x1="3" y1="20" x2="21" y2="6" strokeWidth="1.4" opacity="0.8" />
        </svg>
      );
    case 'pianoMix':
      // Minimalist felt piano keys emblem
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <line x1="9" y1="5" x2="9" y2="19" opacity="0.55" />
          <line x1="15" y1="5" x2="15" y2="19" opacity="0.55" />
          <rect x="7.4" y="5" width="3.2" height="8" rx="0.8" fill={color} stroke="none" />
          <rect x="13.4" y="5" width="3.2" height="8" rx="0.8" fill={color} stroke="none" />
        </svg>
      );
    case 'malletMix':
      // Solaris steelpan concentric bowl + mallet droplet
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.2" opacity="0.7" />
          <circle cx="12" cy="12" r="1.4" fill={color} stroke="none" />
        </svg>
      );
    case 'clarinetMix':
      // Breathy clarinet & choir airflow
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 10h11a3 3 0 1 0-3-3" />
          <path d="M3 14h15a2.5 2.5 0 1 1-2.5 2.5" />
          <path d="M3 18h8" opacity="0.65" />
        </svg>
      );
    case 'pluckMix':
      // Muted harp / acoustic pluck strings
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 19V5c6 0 11 4 12 14H6z" />
          <line x1="9.5" y1="6.5" x2="9.5" y2="19" opacity="0.7" />
          <line x1="13" y1="9" x2="13" y2="19" opacity="0.7" />
        </svg>
      );
    case 'subMix':
      // Deep pipe organ / sub-harmonic foundation
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <line x1="6" y1="19" x2="6" y2="5" />
          <line x1="10" y1="19" x2="10" y2="8" />
          <line x1="14" y1="19" x2="14" y2="6.5" />
          <line x1="18" y1="19" x2="18" y2="10" />
          <line x1="4" y1="19" x2="20" y2="19" opacity="0.6" />
        </svg>
      );
  }
}

function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const midX = (p0.x + p1.x) * 0.5;
    d += ` C ${midX.toFixed(1)} ${p0.y.toFixed(1)}, ${midX.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

/** Evaluates the cubic Bezier segment between pts[0] and pts[1] at t in [0,1]. */
function evalSegment(p0: { x: number; y: number }, p1: { x: number; y: number }, t: number) {
  const u = Math.max(0, Math.min(1, t));
  const m = 1 - u;
  const cx = (p0.x + p1.x) * 0.5;
  const x = m * m * m * p0.x + 3 * m * m * u * cx + 3 * m * u * u * cx + u * u * u * p1.x;
  const y = m * m * m * p0.y + 3 * m * m * u * p0.y + 3 * m * u * u * p1.y + u * u * u * p1.y;
  return { x, y };
}

export function LivingStage({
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
  progression,
  activeScaleLabel,
  toneMood,
  evolveKeys,
  autoComposing,
  stepStartedAt,
  stepDurationMs,
  restrictedCount,
  analyser,
  getVoiceLevels,
  onSelectWorld,
  onSelectRecipe,
  onJumpChapter,
  onChangeScope,
  onChangeDriftSpeed,
  onRefreshSession,
  onJumpStep,
  onSelectTone,
  onToggleEvolveKeys,
  onRegenerateArc,
  onFocusVoice,
}: LivingStageProps) {
  const [worldPickerOpen, setWorldPickerOpen] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const playheadRef = useRef<SVGGElement | null>(null);
  const voiceGlowRefs = useRef<Record<VoiceKey, HTMLDivElement | null>>({
    droneMix: null,
    pianoMix: null,
    malletMix: null,
    clarinetMix: null,
    pluckMix: null,
    subMix: null,
  });
  const voiceMeterRefs = useRef<Record<VoiceKey, HTMLDivElement | null>>({
    droneMix: null,
    pianoMix: null,
    malletMix: null,
    clarinetMix: null,
    pluckMix: null,
    subMix: null,
  });

  const activeWorld = getWorldById(activeWorldId);
  const activeRecipe = activeWorld.recipes[activeRecipeIdx % activeWorld.recipes.length];
  const targetRecipe = activeWorld.recipes[targetRecipeIdx % activeWorld.recipes.length];
  const totalSessionMin = sessionArc.reduce((sum, c) => sum + c.durationMin, 0);

  const steps = progression.slice(0, 6);
  const W = 760;
  const H = 178;
  const padX = 58;
  const topY = 46;
  const botY = 128;

  // Smoothly interpolate elevation Y positions between harmonic steps/tones (no jarring jumps!)
  const targetYs = steps.map((s) => botY - (s.elevation / 100) * (botY - topY));
  const [smoothYs, setSmoothYs] = useState<number[]>(targetYs);
  const smoothYsRef = useRef<number[]>(targetYs);
  const targetYsRef = useRef<number[]>(targetYs);
  targetYsRef.current = targetYs;

  const paramsRef = useRef(params);
  paramsRef.current = params;
  const accentRef = useRef(activeWorld.accent);
  accentRef.current = activeWorld.accent;
  const autoRef = useRef(autoComposing);
  autoRef.current = autoComposing;

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const cur = smoothYsRef.current;
      const tgt = targetYsRef.current;
      let changed = cur.length !== tgt.length;
      const next = tgt.map((ty, i) => {
        const cy = cur[i] ?? ty;
        const diff = ty - cy;
        if (Math.abs(diff) > 0.25) {
          changed = true;
          return cy + diff * 0.14;
        }
        return ty;
      });
      smoothYsRef.current = next;
      if (changed) {
        setSmoothYs(next);
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps.map((s) => `${s.uid}:${s.elevation}`).join('|')]);

  const points = steps.map((s, i) => {
    const x = steps.length <= 1 ? W / 2 : padX + (i / (steps.length - 1)) * (W - padX * 2);
    const y = smoothYs[i] ?? (botY - (s.elevation / 100) * (botY - topY));
    return { x, y, step: s };
  });
  const pointsRef = useRef(points);
  pointsRef.current = points;

  // Single 60fps animation loop: living audio-reactive aura canvas + travelling curve playhead + live instrument glow!
  useEffect(() => {
    let raf = 0;
    const timeBuf = new Uint8Array(256);
    let phase = 0;

    const frame = () => {
      phase += 0.012;
      const levels = getVoiceLevels();

      // 1. Update live instrument activity halos & meters directly via DOM refs (zero React re-renders!)
      for (const v of DRY_VOICES) {
        const live = levels[v.key] ?? 0;
        const mix = paramsRef.current[v.key];
        const energy = Math.min(1, Math.max(mix * 0.18, live));
        const glowEl = voiceGlowRefs.current[v.key];
        if (glowEl) {
          glowEl.style.opacity = (0.14 + energy * 0.86).toFixed(3);
          glowEl.style.transform = `scale(${(0.92 + live * 0.24).toFixed(3)})`;
        }
        const meterEl = voiceMeterRefs.current[v.key];
        if (meterEl) {
          const pct = Math.max(4, Math.round(Math.max(mix * 0.45, live) * 100));
          meterEl.style.width = `${pct}%`;
        }
      }

      // 2. Smooth chord step progress & gliding curve playhead
      let stepT = 0;
      if (autoRef.current && stepStartedAt > 0 && stepDurationMs > 0) {
        stepT = Math.max(0, Math.min(1, (performance.now() - stepStartedAt) / stepDurationMs));
      }
      if (progressBarRef.current) {
        progressBarRef.current.style.width = `${(stepT * 100).toFixed(2)}%`;
      }
      if (playheadRef.current && pointsRef.current.length >= 2) {
        const pt = evalSegment(pointsRef.current[0], pointsRef.current[1], autoRef.current ? stepT : 0);
        playheadRef.current.setAttribute('transform', `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`);
      }

      // 3. Living atmospheric canvas behind the Tone Curve (tells the sonic story!)
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const cw = Math.round(rect.width * dpr);
          const ch = Math.round(rect.height * dpr);
          if (canvas.width !== cw || canvas.height !== ch) {
            canvas.width = cw;
            canvas.height = ch;
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.save();
            ctx.scale(dpr, dpr);
            const w = rect.width;
            const h = rect.height;
            ctx.clearRect(0, 0, w, h);

            // Soft breathing radial wash tinted by the two loudest active instruments
            const sorted = [...DRY_VOICES].sort(
              (a, b) => (levels[b.key] + paramsRef.current[b.key] * 0.5) - (levels[a.key] + paramsRef.current[a.key] * 0.5)
            );
            const lead = sorted[0];
            const second = sorted[1];
            const leadEnergy = Math.max(0.18, levels[lead.key] ?? 0);
            const secEnergy = Math.max(0.12, levels[second.key] ?? 0);

            const cx1 = w * (0.28 + Math.sin(phase * 0.7) * 0.08);
            const cy1 = h * (0.46 + Math.cos(phase * 0.5) * 0.08);
            const g1 = ctx.createRadialGradient(cx1, cy1, 10, cx1, cy1, w * 0.48);
            g1.addColorStop(0, `${lead.color}${Math.round(leadEnergy * 42).toString(16).padStart(2, '0')}`);
            g1.addColorStop(1, 'transparent');
            ctx.fillStyle = g1;
            ctx.fillRect(0, 0, w, h);

            const cx2 = w * (0.74 + Math.cos(phase * 0.6) * 0.07);
            const cy2 = h * (0.52 + Math.sin(phase * 0.45) * 0.08);
            const g2 = ctx.createRadialGradient(cx2, cy2, 10, cx2, cy2, w * 0.44);
            g2.addColorStop(0, `${second.color}${Math.round(secEnergy * 34).toString(16).padStart(2, '0')}`);
            g2.addColorStop(1, 'transparent');
            ctx.fillStyle = g2;
            ctx.fillRect(0, 0, w, h);

            // Live oscilloscope horizon ribbon driven by AnalyserNode
            let rms = 0;
            if (analyser) {
              analyser.getByteTimeDomainData(timeBuf);
              for (let i = 0; i < timeBuf.length; i++) {
                const v = (timeBuf[i] - 128) / 128;
                rms += v * v;
              }
              rms = Math.sqrt(rms / timeBuf.length);
            }
            const midY = h * 0.54;
            ctx.beginPath();
            for (let i = 0; i < timeBuf.length; i++) {
              const x = (i / (timeBuf.length - 1)) * w;
              const s = analyser ? (timeBuf[i] - 128) / 128 : Math.sin(i * 0.07 + phase) * 0.015;
              const y = midY + s * h * 0.42 + Math.sin(i * 0.04 + phase * 1.4) * 3;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = `${accentRef.current}${Math.round((0.14 + Math.min(0.45, rms * 2.4)) * 255)
              .toString(16)
              .padStart(2, '0')}`;
            ctx.lineWidth = 1.6;
            ctx.stroke();

            ctx.restore();
          }
        }
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [analyser, getVoiceLevels, stepStartedAt, stepDurationMs]);

  const curvePath = buildSmoothPath(points);
  const areaPath =
    points.length > 1
      ? `${curvePath} L ${points[points.length - 1].x.toFixed(1)} ${H - 12} L ${points[0].x.toFixed(1)} ${H - 12} Z`
      : '';

  // Subtle flowing voice-leading strands mirroring actual chord voice movement
  const strands = [0, 1, 2, 3].map((vIdx) => {
    const sPts = points.map((pt) => {
      const m = pt.step.midi[Math.min(vIdx, pt.step.midi.length - 1)] ?? 60;
      const norm = Math.max(0, Math.min(1, (m - 36) / 42));
      return { x: pt.x, y: botY + 12 - norm * (botY - topY + 8) };
    });
    return buildSmoothPath(sPts);
  });

  const curChapterDur = (sessionArc[0]?.durationMin ?? 15) * 60;
  const chapterPct = Math.min(100, (chapterElapsedSec / Math.max(60, curChapterDur)) * 100);
  const currentStep = steps[0];

  return (
    <div className="story-layout">
      {/* 1. COMPACT LINEAR SESSION BAR (Clearly shows linear progression to expect + explicit World Switcher) */}
      <section className="session-bar" aria-label="Session timeline">
        <div className="session-bar-head">
          <div className="session-title-group">
            <span className="section-title">Session</span>
            <span className="meta-duration mono">~{totalSessionMin}m</span>
            <button
              type="button"
              className={`world-switcher-btn ${worldPickerOpen ? 'open' : ''}`}
              onClick={() => setWorldPickerOpen((v) => !v)}
              aria-expanded={worldPickerOpen}
              title="Choose a different Album Soundworld"
            >
              <span className="world-dot" style={{ background: activeWorld.accent }} />
              <span>Switch World</span>
              <ChevronDown size={14} />
            </button>
          </div>

          <div className="meta-arc-controls">
            <div className="mini-seg" role="group" aria-label="Session drift scope">
              {(
                [
                  ['stay', 'Stay'],
                  ['nearby', 'Nearby'],
                  ['journey', 'Drift'],
                ] as Array<[SessionScope, string]>
              ).map(([sc, label]) => (
                <button
                  key={sc}
                  type="button"
                  className={`mini-seg-btn ${sessionScope === sc ? 'active' : ''}`}
                  onClick={() => onChangeScope(sc)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mini-seg" role="group" aria-label="Evolution speed">
              {[1, 4, 12].map((mult) => (
                <button
                  key={mult}
                  type="button"
                  className={`mini-seg-btn mono ${driftSpeed === mult ? 'active' : ''}`}
                  onClick={() => onChangeDriftSpeed(mult)}
                  title={mult === 1 ? 'Real-time album pacing' : `${mult}× faster evolution`}
                >
                  {mult}×
                </button>
              ))}
            </div>

            <button
              type="button"
              className="prog-mini-btn"
              onClick={onRefreshSession}
              title="Plan a fresh session sequence"
              aria-label="Plan a fresh session sequence"
            >
              <RefreshCw size={12} />
            </button>
          </div>
        </div>

        {/* Linear Session Sequence (Now -> Next -> Later) */}
        <div className="meta-chapters">
          {sessionArc.map((chap, idx) => (
            <div key={chap.uid} className="meta-chapter-wrap">
              {idx > 0 && <span className="prog-arrow">→</span>}
              <button
                type="button"
                className={`meta-chip ${idx === 0 ? 'current' : ''}`}
                onClick={() => onJumpChapter(idx)}
                title={`${chap.worldName} (${chap.metaPhase}, ~${chap.durationMin} min)`}
              >
                <span className="world-dot" style={{ background: chap.accent }} />
                <span className="meta-chip-name">{chap.worldShort}</span>
                <span className="meta-chip-min mono">{chap.durationMin}m</span>
                {idx === 0 && (
                  <span
                    className="meta-chip-bar"
                    style={{ width: `${chapterPct}%`, background: chap.accent }}
                  />
                )}
              </button>
            </div>
          ))}
        </div>

        {/* Explicit World Switcher Drawer (Only opens when user wants to browse/pick options!) */}
        {worldPickerOpen && (
          <div className="world-picker-panel" role="dialog" aria-label="Choose Album World">
            <div className="world-picker-head">
              <span className="section-title">Choose a Soundworld</span>
              <button
                type="button"
                className="prog-mini-btn"
                onClick={() => setWorldPickerOpen(false)}
                aria-label="Close world picker"
              >
                <X size={13} /> Close
              </button>
            </div>
            <div className="world-picker-grid">
              {WORLDS.map((w) => {
                const isActive = w.id === activeWorldId;
                return (
                  <button
                    key={w.id}
                    type="button"
                    className={`world-card ${isActive ? 'active' : ''}`}
                    style={isActive ? { borderColor: w.accent } : undefined}
                    onClick={() => {
                      onSelectWorld(w.id);
                      setWorldPickerOpen(false);
                    }}
                  >
                    <div className="world-card-top">
                      <span className="world-dot" style={{ background: w.accent }} />
                      <span className="world-card-name serif">{w.name}</span>
                    </div>
                    <span className="world-card-sub">{w.subtitle}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 2. HERO LIVING PLAYBACK STAGE (Tells the visual story: World + Movement + Animated Tone Graph + Live Instruments) */}
      <section className="living-stage" aria-label="Live playback stage">
        <canvas ref={canvasRef} className="living-stage-canvas" aria-hidden="true" />

        {/* Stage Top: Current World & Smooth Movement Drift + Tone Selector */}
        <div className="stage-header">
          <div className="stage-identity">
            <div className="stage-world-row">
              <span className="world-dot-lg" style={{ background: activeWorld.accent }} />
              <h2 className="stage-world-title serif">{activeWorld.name}</h2>
              {currentStep && (
                <span className="stage-now-feeling">
                  {currentStep.feeling} <span className="mono">{currentStep.symbol}</span>
                </span>
              )}
            </div>

            <div className="stage-movements">
              {activeWorld.recipes.map((r, idx) => {
                const isCurrent = idx === activeRecipeIdx;
                const isNext = instrumentDrift && idx === targetRecipeIdx && idx !== activeRecipeIdx;
                return (
                  <button
                    key={r.id}
                    type="button"
                    className={`recipe-pill ${isCurrent ? 'active' : ''} ${isNext ? 'next-target' : ''}`}
                    onClick={() => onSelectRecipe(idx)}
                    title={r.tagline}
                  >
                    {r.name}
                  </button>
                );
              })}
              {instrumentDrift && activeRecipe && targetRecipe && activeRecipe.id !== targetRecipe.id && (
                <span className="recipe-status mono">
                  → {targetRecipe.name} {Math.round(recipeProgress * 100)}%
                </span>
              )}
            </div>
          </div>

          <div className="stage-tone-controls">
            <div className="arc-tone-row" role="group" aria-label="Emotional tone">
              {TONE_MOODS.map((tm) => (
                <button
                  key={tm.id}
                  type="button"
                  className={`tone-pill ${toneMood === tm.id ? 'active' : ''}`}
                  onClick={() => onSelectTone(tm.id)}
                  title={tm.description}
                >
                  {tm.short}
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
                title={evolveKeys ? 'Auto-modulating across related keys' : 'Key locked'}
              >
                {evolveKeys ? <Unlock size={12} /> : <Lock size={12} />}
                <span>{evolveKeys ? 'Auto Keys' : 'Locked'}</span>
              </button>
              <button
                type="button"
                className="prog-mini-btn"
                onClick={onRegenerateArc}
                title="Plan a fresh harmonic arc"
                aria-label="Plan a fresh harmonic arc"
              >
                <RefreshCw size={12} />
              </button>
            </div>
          </div>
        </div>

        {/* Stage Center: Animated Emotional Tone Curve + Travelling Live Playhead */}
        <div className="stage-curve-wrap">
          <svg viewBox={`0 0 ${W} ${H}`} className="stage-curve-svg" preserveAspectRatio="xMidYMid meet">
            <defs>
              <linearGradient id="storyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={activeWorld.accent} stopOpacity="0.28" />
                <stop offset="100%" stopColor={activeWorld.accent} stopOpacity="0.01" />
              </linearGradient>
              <filter id="playheadGlow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Voice-leading pitch strands */}
            {strands.map((d, idx) => (
              <path
                key={idx}
                d={d}
                fill="none"
                stroke={idx === 0 ? activeWorld.accent : '#96bed0'}
                strokeOpacity={idx === 0 ? 0.24 : 0.14}
                strokeWidth={idx === 0 ? 1.4 : 1.0}
              />
            ))}

            {/* Filled emotional elevation curve */}
            {areaPath && <path d={areaPath} fill="url(#storyAreaGrad)" />}
            {curvePath && (
              <path
                d={curvePath}
                fill="none"
                stroke={activeWorld.accent}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            )}

            {/* Chord nodes along the arc */}
            {points.map((pt, idx) => {
              const isNow = idx === 0;
              const isMod = pt.step.isModulation;
              const isSil = pt.step.isSilence;
              return (
                <g
                  key={pt.step.uid}
                  className="arc-node"
                  onClick={() => onJumpStep(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onJumpStep(idx);
                    }
                  }}
                >
                  {isNow && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={14}
                      fill={activeWorld.accent}
                      fillOpacity={autoComposing ? 0.22 : 0.12}
                    />
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isNow ? 6.5 : 4.5}
                    fill={isNow ? activeWorld.accent : '#121318'}
                    stroke={isMod ? '#96bed0' : activeWorld.accent}
                    strokeWidth={isNow ? 2.2 : 1.7}
                    strokeDasharray={isSil ? '2 2' : undefined}
                  />
                  <text
                    x={pt.x}
                    y={Math.max(20, pt.y - 16)}
                    textAnchor="middle"
                    className={`arc-label-primary ${isNow ? 'now' : ''}`}
                  >
                    {pt.step.feeling}
                  </text>
                  <text
                    x={pt.x}
                    y={H - 12}
                    textAnchor="middle"
                    className={`arc-label-sub ${isMod ? 'mod' : ''}`}
                  >
                    {isMod ? `→ ${pt.step.scaleLabel}` : pt.step.symbol}
                  </text>
                </g>
              );
            })}

            {/* Live gliding playhead orb moving smoothly along the curve toward the next chord */}
            {points.length >= 2 && (
              <g
                ref={playheadRef}
                transform={`translate(${points[0].x.toFixed(1)}, ${points[0].y.toFixed(1)})`}
                style={{ pointerEvents: 'none', opacity: autoComposing ? 1 : 0.45 }}
              >
                <circle r="8.5" fill={activeWorld.accent} fillOpacity="0.28" filter="url(#playheadGlow)" />
                <circle r="3.8" fill="#f7f2e8" />
              </g>
            )}
          </svg>
        </div>

        {/* Stage Bottom: Live Active Instruments Ensemble Strip with Crisp Icons */}
        <div className="stage-ensemble" role="group" aria-label="Live active instruments">
          {DRY_VOICES.map((v) => {
            const val = params[v.key];
            const isPresent = val >= 0.08;
            return (
              <button
                key={v.key}
                type="button"
                className={`ensemble-pill ${isPresent ? 'present' : 'quiet'}`}
                onClick={() => onFocusVoice(v.key)}
                title={`${v.label} (${Math.round(val * 100)}%) — ${v.hint}`}
              >
                <div className="ensemble-icon-wrap">
                  <div
                    ref={(el) => {
                      voiceGlowRefs.current[v.key] = el;
                    }}
                    className="ensemble-halo"
                    style={{ background: v.color, opacity: 0.14 }}
                  />
                  <VoiceIcon voice={v.key} color={isPresent ? v.color : '#8a857b'} />
                </div>
                <div className="ensemble-meta">
                  <div className="ensemble-top">
                    <span className="ensemble-name">{v.short}</span>
                    <span className="ensemble-pct mono">{Math.round(val * 100)}%</span>
                  </div>
                  <div className="ensemble-bar-track">
                    <div
                      ref={(el) => {
                        voiceMeterRefs.current[v.key] = el;
                      }}
                      className="ensemble-bar-fill"
                      style={{ width: `${Math.max(4, Math.round(val * 100))}%`, background: v.color }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="arc-progress-track">
          <div
            ref={progressBarRef}
            className="arc-progress-fill"
            style={{ width: '0%', background: activeWorld.accent }}
          />
        </div>
      </section>
    </div>
  );
}
