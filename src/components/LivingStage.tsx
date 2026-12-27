import { useEffect, useRef, useState } from 'react';
import { BookOpen, Compass, Disc3, Lock, RefreshCw, Sparkles, X } from 'lucide-react';
import { getSongStudyById, SONG_STUDIES } from '../audio/studies';
import { explainChordTheory } from '../audio/theory';
import type {
  PlannedChordStep,
  SessionArcChapter,
  SessionScope,
  SynthParams,
  VoiceKey,
} from '../audio/types';
import { DRY_VOICES, getWorldById, WORLDS } from '../audio/worlds';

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
  activeStudyId: string | null;
  manualOverrides: string[];
  params: SynthParams;
  progression: PlannedChordStep[];
  activeScaleLabel: string;
  autoComposing: boolean;
  stepStartedAt: number;
  stepDurationMs: number;
  analyser: AnalyserNode | null;
  getVoiceLevels: () => Record<VoiceKey, number>;
  onSelectWorld: (worldId: string, recipeIdx?: number) => void;
  onSelectRecipe: (recipeIdx: number) => void;
  onSelectStudy: (studyId: string | null) => void;
  onJumpChapter: (index: number) => void;
  onChangeScope: (scope: SessionScope) => void;
  onChangeDriftSpeed: (mult: number) => void;
  onRefreshSession: () => void;
  onJumpStep: (index: number) => void;
  onRegenerateArc: () => void;
  onChangeVoice: (key: VoiceKey, value: number) => void;
  onToggleInstrumentDrift: () => void;
}

/** Crisp minimalist SVG icons for each of the 6 instrument voices. */
function VoiceIcon({ voice, color }: { voice: VoiceKey; color: string }) {
  switch (voice) {
    case 'droneMix':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 17c4-8 12-8 16 0" />
          <path d="M5 12c4.5-6.5 9.5-6.5 14 0" opacity="0.65" />
          <line x1="3" y1="20" x2="21" y2="6" strokeWidth="1.4" opacity="0.85" />
        </svg>
      );
    case 'pianoMix':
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
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.2" opacity="0.7" />
          <circle cx="12" cy="12" r="1.5" fill={color} stroke="none" />
        </svg>
      );
    case 'clarinetMix':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 10h11a3 3 0 1 0-3-3" />
          <path d="M3 14h15a2.5 2.5 0 1 1-2.5 2.5" />
          <path d="M3 18h8" opacity="0.65" />
        </svg>
      );
    case 'pluckMix':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.5 4.5l5 5-8.5 8.5a4.2 4.2 0 1 1-6-6l9.5-7.5z" />
          <circle cx="9.2" cy="14.8" r="1.3" fill={color} stroke="none" />
        </svg>
      );
    case 'subMix':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <line x1="6" y1="19" x2="6" y2="5" />
          <line x1="10" y1="19" x2="10" y2="8" />
          <line x1="14" y1="19" x2="14" y2="6.5" />
          <line x1="18" y1="19" x2="18" y2="10" />
          <line x1="4" y1="19" x2="20" y2="19" opacity="0.65" />
        </svg>
      );
  }
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 216;
  const g = parseInt(clean.slice(2, 4), 16) || 175;
  const b = parseInt(clean.slice(4, 6), 16) || 114;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

/** Smooth hermite S-curve interpolation across sorted control points. */
function sampleCurveY(pts: Array<{ x: number; y: number }>, x: number): number {
  if (pts.length === 0) return 100;
  if (x <= pts[0].x) return pts[0].y;
  if (x >= pts[pts.length - 1].x) return pts[pts.length - 1].y;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    if (x >= p0.x && x <= p1.x) {
      const span = Math.max(0.0001, p1.x - p0.x);
      const t = (x - p0.x) / span;
      const s = t * t * (3 - 2 * t);
      return p0.y + (p1.y - p0.y) * s;
    }
  }
  return pts[pts.length - 1].y;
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
  activeStudyId,
  manualOverrides,
  params,
  progression,
  activeScaleLabel,
  autoComposing,
  stepStartedAt,
  stepDurationMs,
  analyser,
  getVoiceLevels,
  onSelectWorld,
  onSelectRecipe,
  onSelectStudy,
  onJumpChapter,
  onChangeScope,
  onChangeDriftSpeed,
  onRefreshSession,
  onJumpStep,
  onRegenerateArc,
  onChangeVoice,
  onToggleInstrumentDrift,
}: LivingStageProps) {
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryTab, setLibraryTab] = useState<'studies' | 'worlds'>('studies');
  const [inspectedIdx, setInspectedIdx] = useState<number | null>(null);

  const curveBoxRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const curveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const nodeGroupRefs = useRef<Array<SVGGElement | null>>([]);
  const nowDotRef = useRef<SVGGElement | null>(null);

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

  // Track the chord that just passed off the left edge so the scrolling curve extends smoothly past NOW!
  const prevStepRef = useRef<PlannedChordStep | null>(null);
  const lastHeadUidRef = useRef<string | null>(null);
  const steps = progression.slice(0, 6);
  const currentHead = steps[0] ?? null;
  if (currentHead && lastHeadUidRef.current && lastHeadUidRef.current !== currentHead.uid) {
    // Head just shifted forward; keep previous head for silky left-edge continuity
  }
  useEffect(() => {
    if (!currentHead) return;
    if (lastHeadUidRef.current && lastHeadUidRef.current !== currentHead.uid) {
      setInspectedIdx(null);
    }
    return () => {
      if (currentHead) {
        prevStepRef.current = currentHead;
        lastHeadUidRef.current = currentHead.uid;
      }
    };
  }, [currentHead]);

  // Measure actual full-width curve container 1:1
  const [curveSize, setCurveSize] = useState({ width: 780, height: 196 });
  useEffect(() => {
    const el = curveBoxRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCurveSize({
          width: Math.max(320, Math.round(rect.width)),
          height: Math.max(176, Math.round(rect.height)),
        });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeWorld = getWorldById(activeWorldId);
  const activeStudy = activeStudyId ? getSongStudyById(activeStudyId) : null;
  const stageAccent = activeStudy ? activeStudy.accent : activeWorld.accent;
  const activeRecipe = activeWorld.recipes[activeRecipeIdx % activeWorld.recipes.length];
  const targetRecipe = activeWorld.recipes[targetRecipeIdx % activeWorld.recipes.length];
  const totalSessionMin = sessionArc.reduce((sum, c) => sum + c.durationMin, 0);

  const W = curveSize.width;
  const H = curveSize.height;
  const isCompact = W < 520;
  // Current chord dot is ALWAYS anchored clearly near the left edge; upcoming chords glide smoothly leftward!
  const nowX = isCompact ? 82 : 118;
  const visibleSlots = isCompact ? 3.2 : 4.6;
  const stepSpacing = (W - nowX - 36) / visibleSlots;
  const topY = 44;
  const botY = H - 36;

  const elevToY = (elev: number) => botY - (Math.max(0, Math.min(100, elev)) / 100) * (botY - topY);

  // Refs for zero-re-render 60fps animation loop
  const stepsRef = useRef(steps);
  stepsRef.current = steps;
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const accentRef = useRef(stageAccent);
  accentRef.current = stageAccent;
  const autoRef = useRef(autoComposing);
  autoRef.current = autoComposing;
  const geomRef = useRef({ W, H, nowX, stepSpacing, topY, botY });
  geomRef.current = { W, H, nowX, stepSpacing, topY, botY };

  useEffect(() => {
    let raf = 0;
    const timeBuf = new Uint8Array(256);
    let phase = 0;
    let smoothRms = 0; // Heavily smoothed macro musical swell trend (calm, zero jitter!)

    const frame = () => {
      phase += 0.01;
      const levels = getVoiceLevels();

      // 1. Live Instrument Dock halos & activity bars
      for (const v of DRY_VOICES) {
        const live = levels[v.key] ?? 0;
        const mix = paramsRef.current[v.key];
        const energy = Math.min(1, Math.max(mix * 0.22, live));
        const glowEl = voiceGlowRefs.current[v.key];
        if (glowEl) {
          glowEl.style.opacity = (0.16 + energy * 0.84).toFixed(3);
          glowEl.style.transform = `scale(${(0.92 + live * 0.3).toFixed(3)})`;
        }
        const meterEl = voiceMeterRefs.current[v.key];
        if (meterEl) {
          const pct = Math.max(2, Math.round(live * 100));
          meterEl.style.width = `${pct}%`;
          meterEl.style.opacity = (0.35 + live * 0.65).toFixed(2);
        }
      }

      // 2. Compute smooth conveyor scroll progress (0 -> 1 over chord duration)
      let stepT = 0;
      if (autoRef.current && stepStartedAt > 0 && stepDurationMs > 0) {
        stepT = Math.max(0, Math.min(1, (performance.now() - stepStartedAt) / stepDurationMs));
      }

      // Measure slow, calm macro RMS trend (no fast jittery sine shaking!)
      let instRms = 0;
      if (analyser) {
        analyser.getByteTimeDomainData(timeBuf);
        for (let i = 0; i < timeBuf.length; i++) {
          const v = (timeBuf[i] - 128) / 128;
          instRms += v * v;
        }
        instRms = Math.sqrt(instRms / timeBuf.length);
      }
      smoothRms += (instRms - smoothRms) * 0.06;

      // Top active instruments for rich, calm ambient washes
      const sorted = [...DRY_VOICES].sort(
        (a, b) =>
          (levels[b.key] + paramsRef.current[b.key] * 0.55) -
          (levels[a.key] + paramsRef.current[a.key] * 0.55)
      );
      const lead = sorted[0];
      const second = sorted[1];
      const leadEnergy = Math.max(0.24, levels[lead.key] ?? 0, paramsRef.current[lead.key] * 0.42);
      const secEnergy = Math.max(0.18, levels[second.key] ?? 0, paramsRef.current[second.key] * 0.32);

      // 3. Calm atmospheric color backdrop
      const bgCanvas = bgCanvasRef.current;
      if (bgCanvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = bgCanvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const cw = Math.round(rect.width * dpr);
          const ch = Math.round(rect.height * dpr);
          if (bgCanvas.width !== cw || bgCanvas.height !== ch) {
            bgCanvas.width = cw;
            bgCanvas.height = ch;
          }
          const ctx = bgCanvas.getContext('2d');
          if (ctx) {
            ctx.save();
            ctx.scale(dpr, dpr);
            const bw = rect.width;
            const bh = rect.height;
            ctx.clearRect(0, 0, bw, bh);

            const cx1 = bw * (0.2 + Math.sin(phase * 0.4) * 0.05);
            const cy1 = bh * (0.42 + Math.cos(phase * 0.35) * 0.06);
            const g1 = ctx.createRadialGradient(cx1, cy1, 10, cx1, cy1, bw * 0.54);
            g1.addColorStop(0, hexToRgba(lead.color, 0.14 + leadEnergy * 0.18));
            g1.addColorStop(0.6, hexToRgba(lead.color, 0.04 + leadEnergy * 0.05));
            g1.addColorStop(1, 'transparent');
            ctx.fillStyle = g1;
            ctx.fillRect(0, 0, bw, bh);

            const cx2 = bw * (0.78 + Math.cos(phase * 0.35) * 0.05);
            const cy2 = bh * (0.55 + Math.sin(phase * 0.3) * 0.06);
            const g2 = ctx.createRadialGradient(cx2, cy2, 10, cx2, cy2, bw * 0.48);
            g2.addColorStop(0, hexToRgba(second.color, 0.12 + secEnergy * 0.15));
            g2.addColorStop(1, 'transparent');
            ctx.fillStyle = g2;
            ctx.fillRect(0, 0, bw, bh);
            ctx.restore();
          }
        }
      }

      // 4. Calm Continuous Left-Anchored Scrolling Harmonic Curve Canvas
      const { W: w, H: h, nowX: anchorX, stepSpacing: sp, topY: ty, botY: by } = geomRef.current;
      const stList = stepsRef.current;
      const scrollPx = autoRef.current ? stepT * sp : 0;

      // Build extended control points: [prevStep (to left of NOW), step0, step1, ..., step5]
      const ctrlPts: Array<{ x: number; y: number }> = [];
      const toY = (el: number) => by - (Math.max(0, Math.min(100, el)) / 100) * (by - ty);
      const prevEl = prevStepRef.current?.elevation ?? stList[0]?.elevation ?? 50;
      ctrlPts.push({ x: anchorX - sp - scrollPx, y: toY(prevEl) });
      for (let i = 0; i < stList.length; i++) {
        ctrlPts.push({ x: anchorX + i * sp - scrollPx, y: toY(stList[i].elevation) });
      }
      if (stList.length > 0) {
        const lastEl = stList[stList.length - 1].elevation;
        ctrlPts.push({ x: anchorX + stList.length * sp - scrollPx, y: toY(lastEl) });
      }

      // Move clickable SVG node groups smoothly leftward in lockstep with the canvas!
      for (let i = 0; i < stList.length; i++) {
        const gEl = nodeGroupRefs.current[i];
        if (gEl) {
          const nx = anchorX + i * sp - scrollPx;
          const ny = toY(stList[i].elevation);
          gEl.setAttribute('transform', `translate(${nx.toFixed(1)}, ${ny.toFixed(1)})`);
          // Gently fade nodes out as they pass far past the NOW anchor on the left
          const fade = nx < anchorX - 24 ? Math.max(0, 1 - (anchorX - 24 - nx) / (sp * 0.65)) : 1;
          gEl.style.opacity = fade.toFixed(3);
        }
      }

      // Position the fixed-left NOW orb cleanly on the exact curve height at `anchorX`!
      const nowY = sampleCurveY(ctrlPts, anchorX);
      if (nowDotRef.current) {
        nowDotRef.current.setAttribute('transform', `translate(${anchorX.toFixed(1)}, ${nowY.toFixed(1)})`);
      }

      const curveCanvas = curveCanvasRef.current;
      if (curveCanvas && ctrlPts.length >= 2) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cw = Math.round(w * dpr);
        const ch = Math.round(h * dpr);
        if (curveCanvas.width !== cw || curveCanvas.height !== ch) {
          curveCanvas.width = cw;
          curveCanvas.height = ch;
        }
        const ctx = curveCanvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, w, h);

          const accent = accentRef.current;
          const xLeft = 48;
          const xRight = w - 12;
          const floorY = h - 22;

          // Fixed Y-axis guide rails (High / Mid / Low)
          ctx.save();
          ctx.setLineDash([3, 6]);
          ctx.strokeStyle = 'rgba(240, 235, 224, 0.08)';
          ctx.lineWidth = 1;
          for (const gy of [ty, (ty + by) / 2, by]) {
            ctx.beginPath();
            ctx.moveTo(xLeft, gy);
            ctx.lineTo(xRight, gy);
            ctx.stroke();
          }
          ctx.restore();

          // Vertical luminous "NOW" playhead rail on the left
          const railGrad = ctx.createLinearGradient(0, ty - 14, 0, floorY);
          railGrad.addColorStop(0, hexToRgba(accent, 0.04));
          railGrad.addColorStop(0.5, hexToRgba(accent, 0.42));
          railGrad.addColorStop(1, hexToRgba(accent, 0.06));
          ctx.strokeStyle = railGrad;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(anchorX, ty - 14);
          ctx.lineTo(anchorX, floorY);
          ctx.stroke();

          // Soft calm glow centered on the NOW orb
          const glowR = 68 + smoothRms * 120;
          const spot = ctx.createRadialGradient(anchorX, nowY, 4, anchorX, nowY, glowR);
          spot.addColorStop(0, hexToRgba(accent, autoRef.current ? 0.34 + Math.min(0.24, smoothRms * 1.6) : 0.16));
          spot.addColorStop(1, 'transparent');
          ctx.fillStyle = spot;
          ctx.fillRect(0, 0, w, h);

          // Sample calm main curve (100% steady — ZERO frantic shaking!)
          const N = 160;
          const xs = new Float32Array(N + 1);
          const ys = new Float32Array(N + 1);
          for (let i = 0; i <= N; i++) {
            const x = xLeft + (i / N) * (xRight - xLeft);
            xs[i] = x;
            ys[i] = sampleCurveY(ctrlPts, x);
          }

          // Smooth translucent gradient fill under the curve
          const fillGrad = ctx.createLinearGradient(0, ty - 8, 0, floorY);
          fillGrad.addColorStop(0, hexToRgba(accent, 0.3));
          fillGrad.addColorStop(0.6, hexToRgba(lead.color, 0.11));
          fillGrad.addColorStop(1, hexToRgba(accent, 0.01));

          ctx.beginPath();
          ctx.moveTo(xs[0], ys[0]);
          for (let i = 1; i <= N; i++) ctx.lineTo(xs[i], ys[i]);
          ctx.lineTo(xRight, floorY);
          ctx.lineTo(xLeft, floorY);
          ctx.closePath();
          ctx.fillStyle = fillGrad;
          ctx.fill();

          // TWO CALM, SLOW-BREATHING SECONDARY HARMONIC RIBBONS (macro swell trends, ZERO jitter!)
          const swellAmp = autoRef.current ? 4 + Math.min(18, smoothRms * 88) : 2.5;
          for (const dir of [-1, 1]) {
            ctx.beginPath();
            for (let i = 0; i <= N; i++) {
              const x = xs[i];
              const frac = i / N;
              // Slow, graceful harmonic wave that breathes wider near NOW and gently tapers toward horizon
              const distNow = Math.abs(x - anchorX) / Math.max(140, w * 0.36);
              const focus = 0.25 + 0.75 * Math.exp(-distNow * distNow * 0.9);
              const slowWave =
                Math.sin(frac * Math.PI * 2.5 - phase * (dir === 1 ? 1.1 : 0.85) + (dir === 1 ? 0 : 1.7)) * 0.55 +
                0.45;
              const offset = dir * swellAmp * focus * (0.45 + slowWave * 0.75);
              if (i === 0) ctx.moveTo(x, ys[i] + offset);
              else ctx.lineTo(x, ys[i] + offset);
            }
            ctx.strokeStyle = hexToRgba(dir === 1 ? lead.color : accent, autoRef.current ? 0.34 : 0.16);
            ctx.lineWidth = 1.35;
            ctx.stroke();
          }

          // STEADY, CRISP MAIN HARMONIC CURVE LINE (zero shaking!)
          const mainGrad = ctx.createLinearGradient(xLeft, 0, xRight, 0);
          const nowStop = Math.max(0.05, Math.min(0.45, (anchorX - xLeft) / Math.max(1, xRight - xLeft)));
          mainGrad.addColorStop(0, hexToRgba(accent, 0.28));
          mainGrad.addColorStop(nowStop, '#fff8ed');
          mainGrad.addColorStop(Math.min(1, nowStop + 0.18), hexToRgba(accent, 0.94));
          mainGrad.addColorStop(1, hexToRgba(accent, 0.52));

          ctx.beginPath();
          ctx.moveTo(xs[0], ys[0]);
          for (let i = 1; i <= N; i++) ctx.lineTo(xs[i], ys[i]);
          ctx.strokeStyle = mainGrad;
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.stroke();

          ctx.restore();
        }
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [analyser, getVoiceLevels, stepStartedAt, stepDurationMs]);

  const curChapterDur = (sessionArc[0]?.durationMin ?? 15) * 60;
  const chapterPct = Math.min(100, (chapterElapsedSec / Math.max(60, curChapterDur)) * 100);

  // Music theory breakdown for the currently inspected or currently playing chord!
  const theoryStep = steps[inspectedIdx ?? 0] ?? steps[0] ?? null;
  const theory = theoryStep ? explainChordTheory(theoryStep.symbol, theoryStep.midi) : null;

  return (
    <div className="story-layout">
      {/* 1. CONNECTED SESSION MAP (Full session set on top -> visually connects right down into the active stage below!) */}
      <section className={`session-bar ${activeStudy ? 'study-active' : ''}`} aria-label="Session overview">
        <div className="session-bar-head">
          <div className="session-title-group">
            {activeStudy ? (
              <>
                <span className="section-title study-badge">Song Study</span>
                <span className="study-head-meta">
                  {activeStudy.title} <span className="muted">· {activeStudy.artist}</span>
                </span>
                <button
                  type="button"
                  className="prog-mini-btn"
                  onClick={() => onSelectStudy(null)}
                  title="Return to evolving Session mode"
                >
                  Back to Session
                </button>
              </>
            ) : (
              <>
                <span className="section-title">Full Session</span>
                <span className="meta-duration mono">~{totalSessionMin}m set</span>
              </>
            )}

            <button
              type="button"
              className="world-switcher-btn"
              onClick={() => {
                setLibraryTab(activeStudy ? 'studies' : 'worlds');
                setLibraryOpen(true);
              }}
              title="Open Library of 8 Album Worlds (24 Presets) & 8 Faithful Song Studies"
            >
              <Compass size={14} />
              <span>Library · 8 Worlds &amp; 8 Studies</span>
            </button>
          </div>

          {!activeStudy && (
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
          )}
        </div>

        {/* Full Session Timeline Strip — Active Chapter visibly bridges down into the Living Stage! */}
        {!activeStudy ? (
          <div className="meta-chapters" aria-label="Session chapter sequence">
            {sessionArc.map((chap, idx) => (
              <div key={chap.uid} className="meta-chapter-wrap">
                {idx > 0 && <span className="prog-arrow">→</span>}
                <button
                  type="button"
                  className={`meta-chip ${idx === 0 ? 'current' : ''}`}
                  style={idx === 0 ? { borderColor: chap.accent } : undefined}
                  onClick={() => onJumpChapter(idx)}
                  title={`${chap.worldName} (${chap.metaPhase}, ~${chap.durationMin} min)`}
                >
                  {idx === 0 && <span className="now-tag mono">NOW</span>}
                  <span className="world-dot" style={{ background: chap.accent }} />
                  <span className="meta-chip-name">{chap.worldName}</span>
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
        ) : (
          <p className="study-banner-note">
            <strong>Fixed reference arrangement</strong> (random phrase generation off) — {activeStudy.howItWorks}
          </p>
        )}

        {/* Visual bridge connecting the active Session chapter directly down into the large current stage */}
        <div className="session-connector" aria-hidden="true">
          <div className="session-connector-stem" style={{ background: stageAccent }} />
        </div>
      </section>

      {/* 2. ACTIVE CHAPTER / STUDY STAGE (Continuous Left-Anchored Scrolling Theory Graph + Music Theory Decoder + Working Instrument Sliders) */}
      <section
        className="living-stage"
        style={{ borderTopColor: hexToRgba(stageAccent, 0.45) }}
        aria-label="Current chapter playback stage"
      >
        <canvas ref={bgCanvasRef} className="living-stage-canvas" aria-hidden="true" />

        {/* Stage Header: Current Chapter Title + Movement Pills (or Study info) + Key */}
        <div className="stage-header">
          <div className="stage-identity">
            <div className="stage-world-row">
              <span className="world-dot-lg" style={{ background: stageAccent }} />
              <h2 className="stage-world-title serif">
                {activeStudy ? `${activeStudy.title}` : activeWorld.name}
              </h2>
              <span className="stage-context-sub">
                {activeStudy ? `${activeStudy.artist} · ${activeStudy.album}` : 'Current chapter in Session'}
              </span>
            </div>

            {!activeStudy && (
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
            )}
          </div>

          <div className="stage-phrase-meta">
            <span className="prog-key-pill mono">{activeScaleLabel}</span>
            {!activeStudy && (
              <button
                type="button"
                className="prog-mini-btn"
                onClick={onRegenerateArc}
                title="Generate fresh upcoming chords"
                aria-label="Generate fresh upcoming chords"
              >
                <RefreshCw size={12} />
                <span>New Chords</span>
              </button>
            )}
          </div>
        </div>

        {/* Stage Center: Calm Left-Anchored Continuously Scrolling Chord Curve (Real Music Theory!) */}
        <div className="stage-curve-wrap" ref={curveBoxRef}>
          <div className="stage-curve-inner" style={{ width: `${W}px`, height: `${H}px` }}>
            <canvas
              ref={curveCanvasRef}
              className="stage-curve-canvas"
              style={{ width: `${W}px`, height: `${H}px` }}
              aria-hidden="true"
            />
            <svg
              width={W}
              height={H}
              viewBox={`0 0 ${W} ${H}`}
              className="stage-curve-overlay"
              aria-label="Scrolling chord progression timeline"
            >
              {/* Fixed Y-axis pitch/openness labels */}
              <text x="8" y={topY + 4} className="curve-axis-label">
                Open
              </text>
              <text x="8" y={(topY + botY) / 2 + 4} className="curve-axis-label dim">
                Mid
              </text>
              <text x="8" y={botY + 4} className="curve-axis-label">
                Deep
              </text>

              {/* Fixed LEFT "NOW" label above the left anchor line */}
              <text x={nowX} y={18} textAnchor="middle" className="curve-now-label">
                NOW
              </text>

              {/* Smoothly scrolling chord nodes (gliding continuously right -> left into NOW!) */}
              {steps.map((st, idx) => {
                const isNow = idx === 0;
                const isMod = st.isModulation;
                const isInspected = inspectedIdx === idx;
                const initX = nowX + idx * stepSpacing;
                const initY = elevToY(st.elevation);
                return (
                  <g
                    key={st.uid}
                    ref={(el) => {
                      nodeGroupRefs.current[idx] = el;
                    }}
                    transform={`translate(${initX.toFixed(1)}, ${initY.toFixed(1)})`}
                    className="arc-node"
                    onMouseEnter={() => setInspectedIdx(idx)}
                    onMouseLeave={() => setInspectedIdx(null)}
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
                    <circle cx={0} cy={0} r={22} fill="transparent" />
                    <circle
                      cx={0}
                      cy={0}
                      r={isNow || isInspected ? 6 : 4.5}
                      fill={isNow ? '#fff7eb' : '#14161c'}
                      stroke={isMod ? '#96bed0' : stageAccent}
                      strokeWidth={isNow || isInspected ? 2.4 : 1.8}
                    />
                    {/* Real Music Theory Chord Symbol as Primary Label (e.g. Fadd9, Cm9, Ebmaj7) */}
                    <text
                      x={0}
                      y={-15}
                      textAnchor="middle"
                      className={`curve-chord-symbol ${isNow ? 'now' : ''}`}
                    >
                      {st.symbol}
                    </text>
                    {isMod && (
                      <text x={0} y={20} textAnchor="middle" className="arc-label-sub mod">
                        → {st.scaleLabel}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Fixed LEFT NOW indicator orb riding smoothly along the exact curve height at `nowX` */}
              {steps.length > 0 && (
                <g
                  ref={nowDotRef}
                  transform={`translate(${nowX.toFixed(1)}, ${elevToY(steps[0].elevation).toFixed(1)})`}
                  style={{ pointerEvents: 'none' }}
                >
                  <circle r="13" fill={stageAccent} fillOpacity={autoComposing ? 0.24 : 0.14} />
                  <circle r="5" fill="#fffaf0" stroke={stageAccent} strokeWidth="2" />
                </g>
              )}
            </svg>
          </div>
        </div>

        {/* Plain-English Music Theory Decoder Strip (Explains what `add9`, `m`, `maj7`, `ø7`, `sus` mean & why they feel that way!) */}
        {theory && (
          <div className="theory-strip" aria-live="polite">
            <div className="theory-strip-head">
              <span className="theory-symbol mono" style={{ color: stageAccent }}>
                {theory.symbol}
              </span>
              <span className="theory-quality">{theory.qualityName}</span>
              {theory.notes.length > 0 && (
                <span className="theory-notes mono">Notes: {theory.notes.join(' · ')}</span>
              )}
              {inspectedIdx !== null && inspectedIdx > 0 && (
                <span className="theory-preview-tag mono">Upcoming · click to jump</span>
              )}
            </div>
            <div className="theory-tokens">
              {theory.tokens.map((tk, i) => (
                <span key={i} className="theory-token">
                  <strong className="mono">{tk.part}</strong> = {tk.meaning}
                </span>
              ))}
            </div>
            <p className="theory-why">
              <BookOpen size={13} className="theory-icon" />
              <span>{theory.whyItSounds}</span>
            </p>
          </div>
        )}

        {/* Stage Bottom: Interactive 6-Instrument Dock (Instant 50ms response + NEVER snapped back by Auto Drift!) */}
        <div className="stage-ensemble-section">
          <div className="ensemble-head">
            <span className="section-title">Instruments</span>
            <div className="ensemble-head-right">
              {manualOverrides.length > 0 && !activeStudy && (
                <span className="override-hint">Custom mix active</span>
              )}
              {!activeStudy && (
                <button
                  type="button"
                  className={`prog-mini-btn ${instrumentDrift ? 'active' : ''}`}
                  onClick={onToggleInstrumentDrift}
                  title="Let untouched instruments evolve organically across movements, or lock your mix"
                >
                  {instrumentDrift ? <Sparkles size={12} /> : <Lock size={12} />}
                  <span>{instrumentDrift ? 'Auto Drift' : 'Mix Locked'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="stage-ensemble" role="group" aria-label="Interactive instrument mix">
            {DRY_VOICES.map((v) => {
              const val = params[v.key];
              const isPresent = val >= 0.06;
              const isCustom = manualOverrides.includes(v.key);
              return (
                <div
                  key={v.key}
                  className={`ensemble-card ${isPresent ? 'present' : 'quiet'} ${isCustom ? 'customized' : ''}`}
                  title={`${v.label} (${Math.round(val * 100)}%) — ${v.hint}`}
                >
                  <div className="ensemble-card-row">
                    <div className="ensemble-icon-wrap">
                      <div
                        ref={(el) => {
                          voiceGlowRefs.current[v.key] = el;
                        }}
                        className="ensemble-halo"
                        style={{ background: v.color, opacity: 0.16 }}
                      />
                      <VoiceIcon voice={v.key} color={isPresent ? v.color : '#8a857b'} />
                    </div>
                    <div className="ensemble-top">
                      <span className="ensemble-name">{v.short}</span>
                      <span className="ensemble-pct mono">{Math.round(val * 100)}%</span>
                    </div>
                  </div>

                  <div className="ensemble-slider-wrap">
                    <div className="ensemble-live-track" aria-hidden="true">
                      <div
                        ref={(el) => {
                          voiceMeterRefs.current[v.key] = el;
                        }}
                        className="ensemble-live-fill"
                        style={{ width: '0%', background: v.color }}
                      />
                    </div>
                    <input
                      type="range"
                      className="ensemble-range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={val}
                      aria-label={`${v.label} level`}
                      style={{ accentColor: v.color }}
                      onChange={(e) => onChangeVoice(v.key, Number(e.target.value))}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. CLEAN LIBRARY MODAL OVERLAY (8 Faithful Song Studies + 8 Album Worlds / 24 Presets — ZERO duplication!) */}
      {libraryOpen && (
        <div
          className="library-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Soundworlds and Song Studies Library"
          onClick={() => setLibraryOpen(false)}
        >
          <div className="library-modal" onClick={(e) => e.stopPropagation()}>
            <div className="library-head">
              <div className="library-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={libraryTab === 'studies'}
                  className={`library-tab ${libraryTab === 'studies' ? 'active' : ''}`}
                  onClick={() => setLibraryTab('studies')}
                >
                  <Disc3 size={14} />
                  <span>Song Studies ({SONG_STUDIES.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={libraryTab === 'worlds'}
                  className={`library-tab ${libraryTab === 'worlds' ? 'active' : ''}`}
                  onClick={() => setLibraryTab('worlds')}
                >
                  <Compass size={14} />
                  <span>Album Worlds ({WORLDS.length})</span>
                </button>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setLibraryOpen(false)}
                aria-label="Close library"
              >
                <X size={17} />
              </button>
            </div>

            <div className="library-body">
              {libraryTab === 'studies' ? (
                <>
                  <p className="helper">
                    Handcrafted arrangements inspired directly by your reference tracks. Random phrase generation is turned <strong>off</strong> so you can judge raw sound, tone, and groove directly.
                  </p>
                  <div className="library-grid">
                    {SONG_STUDIES.map((st) => {
                      const isActive = activeStudyId === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          className={`library-card ${isActive ? 'active' : ''}`}
                          style={isActive ? { borderColor: st.accent } : undefined}
                          onClick={() => {
                            onSelectStudy(st.id);
                            setLibraryOpen(false);
                          }}
                        >
                          <div className="world-card-top">
                            <span className="world-dot" style={{ background: st.accent }} />
                            <span className="world-card-name serif">{st.title}</span>
                          </div>
                          <span className="world-rich-lineage mono">
                            {st.artist} · {st.album} ({st.bpm} BPM)
                          </span>
                          <p className="world-rich-desc">{st.summary}</p>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <p className="helper">
                    8 evolving Album Soundworlds (24 presets). Pick any World or jump directly into one of its 3 internal movements for continuous Session listening.
                  </p>
                  <div className="library-grid">
                    {WORLDS.map((w) => {
                      const isActive = !activeStudyId && w.id === activeWorldId;
                      return (
                        <article
                          key={w.id}
                          className={`world-rich-card ${isActive ? 'active' : ''}`}
                          style={isActive ? { borderColor: w.accent } : undefined}
                        >
                          <button
                            type="button"
                            className="world-rich-head"
                            onClick={() => {
                              onSelectWorld(w.id, 0);
                              setLibraryOpen(false);
                            }}
                          >
                            <div className="world-card-top">
                              <span className="world-dot" style={{ background: w.accent }} />
                              <span className="world-card-name serif">{w.name}</span>
                            </div>
                            <span className="world-rich-lineage mono">{w.lineage}</span>
                            <p className="world-rich-desc">{w.blueprint}</p>
                          </button>
                          <div className="world-rich-recipes">
                            {w.recipes.map((r, rIdx) => {
                              const isThisRecipe = isActive && rIdx === activeRecipeIdx;
                              return (
                                <button
                                  key={r.id}
                                  type="button"
                                  className={`recipe-pill ${isThisRecipe ? 'active' : ''}`}
                                  onClick={() => {
                                    onSelectWorld(w.id, rIdx);
                                    setLibraryOpen(false);
                                  }}
                                  title={r.tagline}
                                >
                                  {r.name}
                                </button>
                              );
                            })}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
