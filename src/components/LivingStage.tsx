import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Compass,
  Disc3,
  Lock,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { getSongStudyById, SONG_STUDIES } from '../audio/studies';
import {
  CHORD_QUALITY_SPECS,
  type ChordNodeShape,
  explainChordTheory,
  getChordVisualSpec,
} from '../audio/theory';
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
  activeSectionIdx: number;
  activeSectionName: string;
  manualOverrides: string[];
  params: SynthParams;
  progression: PlannedChordStep[];
  activeScaleLabel: string;
  autoComposing: boolean;
  stepStartedAt: number;
  stepDurationMs: number;
  analyser: AnalyserNode | null;
  getVoiceLevels: () => Record<VoiceKey, number>;
  acousticsSlot: ReactNode;
  onSelectWorld: (worldId: string, recipeIdx?: number) => void;
  onSelectRecipe: (recipeIdx: number) => void;
  onSelectStudy: (studyId: string | null) => void;
  onJumpStudySection: (sectionIdx: number) => void;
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

/** Distinct geometric node marker encoding each chord's harmonic quality (m, maj7, add9, sus, ø7, 5). */
function ChordShapeGlyph({
  shape,
  color,
  size = 5,
  filled = false,
}: {
  shape: ChordNodeShape;
  color: string;
  size?: number;
  filled?: boolean;
}) {
  const fill = filled ? color : '#111319';
  switch (shape) {
    case 'diamond':
      return (
        <polygon
          points={`0,${-size * 1.18} ${size * 1.12},0 0,${size * 1.18} ${-size * 1.12},0`}
          fill={fill}
          stroke={color}
          strokeWidth={1.7}
        />
      );
    case 'triangle':
      return (
        <polygon
          points={`0,${-size * 1.22} ${size * 1.16},${size * 0.92} ${-size * 1.16},${size * 0.92}`}
          fill={fill}
          stroke={color}
          strokeWidth={1.7}
        />
      );
    case 'ring':
      return (
        <g>
          <circle cx={0} cy={0} r={size * 1.12} fill="#111319" stroke={color} strokeWidth={1.6} />
          <circle cx={0} cy={0} r={size * 0.42} fill={color} />
        </g>
      );
    case 'square':
      return (
        <rect
          x={-size * 0.92}
          y={-size * 0.92}
          width={size * 1.84}
          height={size * 1.84}
          rx={1.5}
          fill={fill}
          stroke={color}
          strokeWidth={1.7}
        />
      );
    case 'bar':
      return (
        <rect
          x={-size * 1.35}
          y={-size * 0.42}
          width={size * 2.7}
          height={size * 0.84}
          rx={2}
          fill={color}
        />
      );
    case 'circle':
    default:
      return <circle cx={0} cy={0} r={size} fill={fill} stroke={color} strokeWidth={1.7} />;
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) || 216,
    parseInt(clean.slice(2, 4), 16) || 175,
    parseInt(clean.slice(4, 6), 16) || 114,
  ];
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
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

/** Extracts 3 real voiced pitch levels (bass, mid, top) normalized to 0..100 for 3D voice-leading ribbons. */
function getVoicedLevels(step: PlannedChordStep | null | undefined): [number, number, number] {
  const midi = step?.midi ?? [45, 52, 59, 64];
  const sorted = [...midi].sort((a, b) => a - b);
  const toNorm = (m: number) => Math.max(6, Math.min(94, ((m - 30) / 46) * 100));
  const bass = toNorm(sorted[0] ?? 42);
  const mid = toNorm(sorted[Math.floor(sorted.length / 2)] ?? 55);
  const top = toNorm(sorted[sorted.length - 1] ?? 65);
  return [bass, mid, top];
}

const LEGEND_ITEMS = [
  CHORD_QUALITY_SPECS.minor,
  CHORD_QUALITY_SPECS.maj7,
  CHORD_QUALITY_SPECS.add9,
  CHORD_QUALITY_SPECS.sus,
  CHORD_QUALITY_SPECS.halfdim,
  CHORD_QUALITY_SPECS.open5,
];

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
  activeSectionIdx,
  activeSectionName,
  manualOverrides,
  params,
  progression,
  activeScaleLabel,
  autoComposing,
  stepStartedAt,
  stepDurationMs,
  analyser,
  getVoiceLevels,
  acousticsSlot,
  onSelectWorld,
  onSelectRecipe,
  onSelectStudy,
  onJumpStudySection,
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
  const [explainerOpen, setExplainerOpen] = useState(true);

  const curveBoxRef = useRef<HTMLDivElement | null>(null);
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

  // ATOMIC SYNCHRONOUS TIMELINE REF — zero frame jumps or RAF restarts when a chord advances!
  const timelineRef = useRef<{
    steps: PlannedChordStep[];
    prevStep: PlannedChordStep | null;
    lastHeadUid: string | null;
    stepStartedAt: number;
    stepDurationMs: number;
    autoComposing: boolean;
  }>({
    steps: progression,
    prevStep: null,
    lastHeadUid: progression[0]?.uid ?? null,
    stepStartedAt,
    stepDurationMs,
    autoComposing,
  });

  const headUid = progression[0]?.uid ?? null;
  if (headUid && timelineRef.current.lastHeadUid && timelineRef.current.lastHeadUid !== headUid) {
    // Synchronously preserve the outgoing chord as `prevStep` in the EXACT same render frame!
    const oldHead = timelineRef.current.steps[0];
    if (oldHead) {
      timelineRef.current.prevStep = oldHead;
    }
    timelineRef.current.lastHeadUid = headUid;
  } else if (headUid && !timelineRef.current.lastHeadUid) {
    timelineRef.current.lastHeadUid = headUid;
  }
  timelineRef.current.steps = progression;
  timelineRef.current.stepStartedAt = stepStartedAt;
  timelineRef.current.stepDurationMs = stepDurationMs;
  timelineRef.current.autoComposing = autoComposing;

  useEffect(() => {
    setInspectedIdx(null);
  }, [headUid]);

  // Smooth 0.5s fade-out -> 0.5s fade-in transition for Chord Explainer!
  const targetTheoryStep = progression[inspectedIdx ?? 0] ?? progression[0] ?? null;
  const [displayedStep, setDisplayedStep] = useState<PlannedChordStep | null>(targetTheoryStep);
  const [explainerFading, setExplainerFading] = useState(false);
  const fadeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!targetTheoryStep) return;
    if (!displayedStep) {
      setDisplayedStep(targetTheoryStep);
      return;
    }
    if (displayedStep.uid === targetTheoryStep.uid) return;

    if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    setExplainerFading(true);
    // 500ms smooth fade-out, swap chord content, then 500ms smooth fade-in!
    fadeTimerRef.current = window.setTimeout(() => {
      setDisplayedStep(targetTheoryStep);
      setExplainerFading(false);
    }, 500);

    return () => {
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    };
  }, [targetTheoryStep, displayedStep]);

  // Measure actual graph container 1:1
  const [curveSize, setCurveSize] = useState({ width: 760, height: 214 });
  useEffect(() => {
    const el = curveBoxRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCurveSize({
          width: Math.max(300, Math.round(rect.width)),
          height: Math.max(190, Math.round(rect.height)),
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
  const isCompact = W < 500;
  const plotLeft = 44;
  const plotRight = W - 12;
  const nowX = isCompact ? 86 : 114;
  // Visible span fits ~4 chords while engine buffers 8 (3+ invisible chords off-screen right -> ZERO edge pop!)
  const visibleSlots = isCompact ? 3.1 : 4.2;
  const stepSpacing = (plotRight - nowX - 24) / visibleSlots;
  const topY = 44;
  const botY = H - 34;

  const elevToY = (elev: number) => botY - (Math.max(0, Math.min(100, elev)) / 100) * (botY - topY);

  const paramsRef = useRef(params);
  paramsRef.current = params;
  const geomRef = useRef({ W, H, plotLeft, plotRight, nowX, stepSpacing, topY, botY });
  geomRef.current = { W, H, plotLeft, plotRight, nowX, stepSpacing, topY, botY };

  // SINGLE CONTINUOUS 60fps ANIMATION LOOP — NEVER RESTARTS ON CHORD CHANGES!
  useEffect(() => {
    let raf = 0;

    const frame = () => {
      const levels = getVoiceLevels();

      // 1. Live Instrument Dock pulses & activity bars
      for (const v of DRY_VOICES) {
        const live = levels[v.key] ?? 0;
        const mix = paramsRef.current[v.key];
        const energy = Math.min(1, Math.max(mix * 0.2, live));
        const glowEl = voiceGlowRefs.current[v.key];
        if (glowEl) {
          glowEl.style.opacity = (0.14 + energy * 0.86).toFixed(3);
          glowEl.style.transform = `scale(${(0.92 + live * 0.28).toFixed(3)})`;
        }
        const meterEl = voiceMeterRefs.current[v.key];
        if (meterEl) {
          const pct = Math.max(2, Math.round(live * 100));
          meterEl.style.width = `${pct}%`;
          meterEl.style.opacity = (0.35 + live * 0.65).toFixed(2);
        }
      }

      // 2. Atomic continuous conveyor scroll progress (0 -> 1)
      const tl = timelineRef.current;
      const stList = tl.steps;
      let stepT = 0;
      if (tl.autoComposing && tl.stepStartedAt > 0 && tl.stepDurationMs > 0) {
        stepT = Math.max(0, Math.min(1, (performance.now() - tl.stepStartedAt) / tl.stepDurationMs));
      }

      const { W: w, H: h, plotLeft: pL, plotRight: pR, nowX: anchorX, stepSpacing: sp, topY: ty, botY: by } =
        geomRef.current;
      const scrollPx = tl.autoComposing ? stepT * sp : 0;
      const toY = (el: number) => by - (Math.max(0, Math.min(100, el)) / 100) * (by - ty);

      // Build extended control points from prevStep (-1) through all 8 buffered steps (0..7)
      const ctrlPts: Array<{ x: number; y: number; color: string; depthBias: number }> = [];
      const bassPts: Array<{ x: number; y: number }> = [];
      const midPts: Array<{ x: number; y: number }> = [];
      const topPts: Array<{ x: number; y: number }> = [];

      const pushNode = (x: number, st: PlannedChordStep | null, fallbackElev: number) => {
        const elev = st?.elevation ?? fallbackElev;
        const vis = getChordVisualSpec(st?.symbol ?? '');
        ctrlPts.push({ x, y: toY(elev), color: vis.color, depthBias: vis.depthBias });
        const [bN, mN, tN] = getVoicedLevels(st);
        bassPts.push({ x, y: toY(bN) });
        midPts.push({ x, y: toY(mN) });
        topPts.push({ x, y: toY(tN) });
      };

      const prevSt = tl.prevStep ?? stList[0] ?? null;
      pushNode(anchorX - sp - scrollPx, prevSt, stList[0]?.elevation ?? 50);
      for (let i = 0; i < stList.length; i++) {
        pushNode(anchorX + i * sp - scrollPx, stList[i], 50);
      }

      // Smoothly translate clickable SVG chord nodes & fade cleanly inside strict plot bounds
      for (let i = 0; i < stList.length; i++) {
        const gEl = nodeGroupRefs.current[i];
        if (!gEl) continue;
        const nx = anchorX + i * sp - scrollPx;
        const ny = toY(stList[i].elevation);
        gEl.setAttribute('transform', `translate(${nx.toFixed(1)}, ${ny.toFixed(1)})`);

        // Strictly fade labels in/out BEFORE they touch left or right graph boundaries!
        let opacity = 1;
        if (nx < anchorX - 18) {
          opacity = Math.max(0, 1 - (anchorX - 18 - nx) / (sp * 0.48));
        } else if (nx > pR - 46) {
          opacity = Math.max(0, 1 - (nx - (pR - 46)) / 42);
        }
        gEl.style.opacity = opacity.toFixed(3);
        gEl.style.pointerEvents = opacity > 0.25 ? 'auto' : 'none';
      }

      // Position the clean left-anchored NOW dot directly on the curve height
      const nowY = sampleCurveY(ctrlPts, anchorX);
      if (nowDotRef.current) {
        nowDotRef.current.setAttribute('transform', `translate(${anchorX.toFixed(1)}, ${nowY.toFixed(1)})`);
      }

      // 3. Draw 2.5D / 3D Perspective Harmonic Graph Canvas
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

          // Strict plot-area clip so NOTHING ever spills outside the graph box
          ctx.beginPath();
          ctx.rect(pL, 4, Math.max(10, pR - pL), h - 8);
          ctx.clip();

          const floorY = h - 4;
          const horizonY = ty + (by - ty) * 0.52;
          const vanishX = anchorX + (pR - anchorX) * 0.62;

          // A. Subtle 2.5D perspective floor grid (receding spatial depth fading downward)
          ctx.save();
          // Horizontal depth planes fading smoothly into the dark floor
          const depthLevels = [
            { y: ty, alpha: 0.08 },
            { y: horizonY, alpha: 0.07 },
            { y: by, alpha: 0.06 },
            { y: by + (floorY - by) * 0.55, alpha: 0.03 },
          ];
          ctx.lineWidth = 1;
          for (const lvl of depthLevels) {
            ctx.strokeStyle = `rgba(240, 235, 224, ${lvl.alpha})`;
            ctx.beginPath();
            ctx.moveTo(pL, lvl.y);
            ctx.lineTo(pR, lvl.y);
            ctx.stroke();
          }
          // Subtle receding perspective lines below the horizon for gentle 3D space feel
          ctx.strokeStyle = 'rgba(240, 235, 224, 0.035)';
          const rayCount = 7;
          for (let r = 0; r < rayCount; r++) {
            const bx = pL + ((pR - pL) * r) / (rayCount - 1);
            const tx = vanishX + (bx - vanishX) * 0.42;
            ctx.beginPath();
            ctx.moveTo(tx, horizonY);
            ctx.lineTo(bx, floorY);
            ctx.stroke();
          }
          ctx.restore();

          // B. Sample main curve & real voiced chord registers across X
          const N = 140;
          const xs = new Float32Array(N + 1);
          const ys = new Float32Array(N + 1);
          const bYs = new Float32Array(N + 1);
          const mYs = new Float32Array(N + 1);
          const tYs = new Float32Array(N + 1);
          for (let i = 0; i <= N; i++) {
            const x = pL + (i / N) * (pR - pL);
            xs[i] = x;
            ys[i] = sampleCurveY(ctrlPts, x);
            bYs[i] = sampleCurveY(bassPts, x);
            mYs[i] = sampleCurveY(midPts, x);
            tYs[i] = sampleCurveY(topPts, x);
          }

          // C. Silky smooth chord-quality color curtain fading completely into the floor below (zero banding!)
          const hGrad = ctx.createLinearGradient(pL, 0, pR, 0);
          const spanW = Math.max(1, pR - pL);
          const stopPairs: Array<{ stop: number; color: string }> = [];
          for (let k = 0; k < ctrlPts.length; k++) {
            const st = Math.max(0, Math.min(1, (ctrlPts[k].x - pL) / spanW));
            stopPairs.push({ stop: st, color: ctrlPts[k].color });
          }
          if (stopPairs.length === 0) {
            hGrad.addColorStop(0, hexToRgba('#8aa4cf', 0.24));
            hGrad.addColorStop(1, hexToRgba('#8aa4cf', 0.24));
          } else {
            // Ensure stops cover 0..1 monotonically
            const sortedStops = stopPairs.sort((a, b) => a.stop - b.stop);
            hGrad.addColorStop(0, hexToRgba(sortedStops[0].color, 0.24));
            for (const spItem of sortedStops) {
              hGrad.addColorStop(spItem.stop, hexToRgba(spItem.color, 0.24));
            }
            hGrad.addColorStop(1, hexToRgba(sortedStops[sortedStops.length - 1].color, 0.24));
          }

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(xs[0], ys[0]);
          for (let i = 1; i <= N; i++) ctx.lineTo(xs[i], ys[i]);
          ctx.lineTo(pR, floorY);
          ctx.lineTo(pL, floorY);
          ctx.closePath();
          ctx.fillStyle = hGrad;
          ctx.fill();

          // Smooth bottom fade-out mask into the exact card floor (#0b0c10)
          const floorFade = ctx.createLinearGradient(0, ty, 0, floorY);
          floorFade.addColorStop(0, 'rgba(11, 12, 16, 0)');
          floorFade.addColorStop(0.55, 'rgba(11, 12, 16, 0.35)');
          floorFade.addColorStop(0.86, 'rgba(11, 12, 16, 0.86)');
          floorFade.addColorStop(1, 'rgba(11, 12, 16, 1)');
          ctx.fillStyle = floorFade;
          ctx.fill();
          ctx.restore();

          // D. 3D Voiced Chord Spread Ribbon + Meaningful Voice-Leading Lines (Bass, Mid, Top real chord notes!)
          ctx.beginPath();
          ctx.moveTo(xs[0], tYs[0]);
          for (let i = 1; i <= N; i++) ctx.lineTo(xs[i], tYs[i]);
          for (let i = N; i >= 0; i--) ctx.lineTo(xs[i], bYs[i]);
          ctx.closePath();
          ctx.fillStyle = 'rgba(240, 235, 224, 0.032)';
          ctx.fill();

          const drawVoiceLine = (arr: Float32Array, alpha: number, dash: number[] = []) => {
            ctx.save();
            ctx.setLineDash(dash);
            ctx.beginPath();
            ctx.moveTo(xs[0], arr[0]);
            for (let i = 1; i <= N; i++) ctx.lineTo(xs[i], arr[i]);
            ctx.strokeStyle = `rgba(235, 228, 214, ${alpha})`;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
          };
          drawVoiceLine(tYs, 0.22); // Top melody voice
          drawVoiceLine(mYs, 0.14, [2, 4]); // Inner harmony voice
          drawVoiceLine(bYs, 0.18); // Bass foundation voice

          // E. Subtle 3D Drop-Stems from each chord node down to the floor (gives instant spatial height & depth!)
          for (let i = 0; i < stList.length; i++) {
            const nx = anchorX + i * sp - scrollPx;
            if (nx < pL - 2 || nx > pR + 2) continue;
            const ny = toY(stList[i].elevation);
            const vis = getChordVisualSpec(stList[i].symbol);
            const stemGrad = ctx.createLinearGradient(0, ny, 0, floorY);
            stemGrad.addColorStop(0, hexToRgba(vis.color, 0.34));
            stemGrad.addColorStop(0.75, hexToRgba(vis.color, 0.06));
            stemGrad.addColorStop(1, hexToRgba(vis.color, 0));
            ctx.strokeStyle = stemGrad;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(nx, ny + 6);
            ctx.lineTo(nx, floorY);
            ctx.stroke();
          }

          // F. Clean vertical NOW playhead line (solid subtle hairline, fades smoothly at bottom)
          const nowSpec = getChordVisualSpec(stList[0]?.symbol ?? '');
          const railGrad = ctx.createLinearGradient(0, ty - 14, 0, floorY);
          railGrad.addColorStop(0, hexToRgba(nowSpec.color, 0.05));
          railGrad.addColorStop(0.35, hexToRgba(nowSpec.color, 0.45));
          railGrad.addColorStop(1, hexToRgba(nowSpec.color, 0));
          ctx.strokeStyle = railGrad;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(anchorX, ty - 14);
          ctx.lineTo(anchorX, floorY);
          ctx.stroke();

          // G. CRISP, CLEAN, SOLID-COLOR MAIN HARMONIC LINE (no gradients in line, no shaking!)
          ctx.beginPath();
          ctx.moveTo(xs[0], ys[0]);
          for (let i = 1; i <= N; i++) ctx.lineTo(xs[i], ys[i]);
          ctx.strokeStyle = '#efe9dc';
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();

          ctx.restore();
        }
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [analyser, getVoiceLevels]);

  const curChapterDur = (sessionArc[0]?.durationMin ?? 15) * 60;
  const chapterPct = Math.min(100, (chapterElapsedSec / Math.max(60, curChapterDur)) * 100);

  const shownTheory = displayedStep ? explainChordTheory(displayedStep.symbol, displayedStep.midi) : null;
  const shownSpec = displayedStep ? getChordVisualSpec(displayedStep.symbol) : CHORD_QUALITY_SPECS.minor;
  const nowSpec = getChordVisualSpec(progression[0]?.symbol ?? '');

  return (
    <div className="v8-workspace">
      {/* ==================== 1. TOP BAND: HARMONIC GRAPH + CHORD INFO (LEFT) | ACOUSTICS (RIGHT) ==================== */}
      <div className="v8-top-band">
        <section className="graph-stage-card" aria-label="Harmonic progression graph and chord theory">
          {/* Compact Stage Context Header */}
          <div className="stage-header">
            <div className="stage-identity">
              <div className="stage-world-row">
                <span className="world-dot-lg" style={{ background: stageAccent }} />
                <h2 className="stage-world-title serif">
                  {activeStudy ? activeStudy.title : activeWorld.name}
                </h2>
                <span className="stage-context-sub">
                  {activeStudy ? `${activeStudy.artist} · ${activeStudy.album}` : activeRecipe?.name ?? ''}
                </span>
              </div>

              {activeStudy ? (
                <div className="stage-movements" role="group" aria-label="Song study sections">
                  {activeStudy.sections.map((sec, idx) => {
                    const isCurrent = idx === activeSectionIdx;
                    return (
                      <button
                        key={`${activeStudy.id}-sec-${idx}`}
                        type="button"
                        className={`recipe-pill ${isCurrent ? 'active' : ''}`}
                        onClick={() => onJumpStudySection(idx)}
                        title={`Jump to section: ${sec.name}`}
                      >
                        {sec.name}
                      </button>
                    );
                  })}
                  {activeSectionName && (
                    <span className="recipe-status mono">
                      Section {activeSectionIdx + 1}/{activeStudy.sections.length}
                    </span>
                  )}
                </div>
              ) : (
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

          {/* 2.5D/3D Glitch-Free Harmonic Graph (Strict Clip Bounds, Meaningful Colors/Shapes, Voice Lines) */}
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
                aria-label="Scrolling harmonic progression timeline"
              >
                <defs>
                  <clipPath id="v8-graph-clip">
                    <rect x={plotLeft} y={2} width={Math.max(10, plotRight - plotLeft)} height={H - 4} />
                  </clipPath>
                </defs>

                {/* Fixed Y-axis harmonic height labels */}
                <text x="6" y={topY + 4} className="curve-axis-label">
                  Open
                </text>
                <text x="6" y={(topY + botY) / 2 + 4} className="curve-axis-label dim">
                  Mid
                </text>
                <text x="6" y={botY + 4} className="curve-axis-label">
                  Deep
                </text>

                {/* Fixed LEFT NOW label */}
                <text x={nowX} y={18} textAnchor="middle" className="curve-now-label" style={{ fill: nowSpec.color }}>
                  NOW
                </text>

                {/* Strictly clipped scrolling chord nodes & clean borderless labels */}
                <g clipPath="url(#v8-graph-clip)">
                  {progression.map((st, idx) => {
                    const isNow = idx === 0;
                    const isInspected = inspectedIdx === idx;
                    const vis = getChordVisualSpec(st.symbol);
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
                        <ChordShapeGlyph
                          shape={vis.shape}
                          color={vis.color}
                          size={isNow || isInspected ? 5.8 : 4.6}
                          filled={isNow}
                        />
                        {/* Clean borderless chord symbol tinted by harmonic quality */}
                        <text
                          x={0}
                          y={-14}
                          textAnchor="middle"
                          className={`curve-chord-symbol ${isNow ? 'now' : ''}`}
                          style={{ fill: isNow ? '#faf5ea' : vis.color }}
                        >
                          {st.symbol}
                        </text>
                        {st.isModulation && (
                          <text x={0} y={20} textAnchor="middle" className="arc-label-sub mod">
                            → {st.scaleLabel}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Clean riding NOW dot (NO cheesy double-glow!) */}
                  {progression.length > 0 && (
                    <g
                      ref={nowDotRef}
                      transform={`translate(${nowX.toFixed(1)}, ${elevToY(progression[0].elevation).toFixed(1)})`}
                      style={{ pointerEvents: 'none' }}
                    >
                      <circle r="5.5" fill="#fffaf0" stroke={nowSpec.color} strokeWidth="2" />
                    </g>
                  )}
                </g>
              </svg>
            </div>
          </div>

          {/* Compact Meaningful Visual Legend (explains colors, shapes & voice lines at a glance) */}
          <div className="graph-legend" aria-label="Chord color and shape guide">
            <div className="graph-legend-items">
              {LEGEND_ITEMS.map((spec) => (
                <span key={spec.kind} className="legend-chip" title={spec.meaning}>
                  <svg width="11" height="11" viewBox="-7 -7 14 14" aria-hidden="true">
                    <ChordShapeGlyph shape={spec.shape} color={spec.color} size={4.2} filled={spec.kind === 'maj7'} />
                  </svg>
                  <span className="mono" style={{ color: spec.color }}>
                    {spec.shortLabel}
                  </span>
                </span>
              ))}
            </div>
            <span className="legend-voices-hint">Thin lines: bass, inner &amp; top voiced notes</span>
          </div>

          {/* Collapsible Chord Theory Explainer with 0.5s Fade-Out -> 0.5s Fade-In */}
          {shownTheory && (
            <div className="theory-strip">
              <button
                type="button"
                className="theory-collapse-head"
                onClick={() => setExplainerOpen((v) => !v)}
                aria-expanded={explainerOpen}
              >
                <div className="theory-collapse-left">
                  <BookOpen size={13} className="theory-icon" />
                  <span className="theory-toggle-label">Chord Theory</span>
                  <span
                    className={`theory-summary-pill mono ${explainerFading ? 'fading' : ''}`}
                    style={{ color: shownSpec.color }}
                  >
                    {shownTheory.symbol} · {shownTheory.qualityName}
                  </span>
                  {inspectedIdx !== null && inspectedIdx > 0 && (
                    <span className="theory-preview-tag mono">Upcoming · click to jump</span>
                  )}
                </div>
                {explainerOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>

              {explainerOpen && (
                <div className={`theory-body ${explainerFading ? 'fading' : ''}`} aria-live="polite">
                  <div className="theory-tokens">
                    {shownTheory.notes.length > 0 && (
                      <span className="theory-notes mono">Notes: {shownTheory.notes.join(' · ')}</span>
                    )}
                    {shownTheory.tokens.map((tk, i) => (
                      <span key={i} className="theory-token">
                        <strong className="mono" style={{ color: i === 0 ? '#f0ebe0' : shownSpec.color }}>
                          {tk.part}
                        </strong>{' '}
                        = {tk.meaning}
                      </span>
                    ))}
                  </div>
                  <p className="theory-why">{shownTheory.whyItSounds}</p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* RIGHT PANEL: Simplified Acoustics Panel */}
        {acousticsSlot}
      </div>

      {/* ==================== 2. MIDDLE BAND (ABOVE INSTRUMENTS): SESSION CONTROLS ==================== */}
      <section className={`session-bar ${activeStudy ? 'study-active' : ''}`} aria-label="Session controls">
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
                <span className="section-title">Session</span>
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
              title={`Browse ${WORLDS.length} Album Worlds & ${SONG_STUDIES.length} Reference Song Studies`}
            >
              <Compass size={14} />
              <span>
                Library · {WORLDS.length} Worlds &amp; {SONG_STUDIES.length} Studies
              </span>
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
            <strong>Measured reference study</strong> — {activeStudy.howItWorks}
          </p>
        )}
      </section>

      {/* ==================== 3. LOWER BAND (ABOVE BOTTOM BAR): INSTRUMENTS ==================== */}
      <section className="instruments-bar" aria-label="Interactive instrument mix">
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

        <div className="stage-ensemble" role="group" aria-label="Instrument level sliders">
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
      </section>

      {/* ==================== LIBRARY MODAL: ALL 20 REFERENCE SONG STUDIES + 8 ALBUM WORLDS ==================== */}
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
                    All <strong>{SONG_STUDIES.length} whole-song reference studies</strong> — each structured into distinct evolving sections (Intro → Build → Climax → Resolve) with custom instrument mixes, measured key, tempo &amp; micro-rubato.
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
                            {st.artist} · {st.album} ({st.sections.length} sections · {st.bpm} BPM)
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
                    {WORLDS.length} evolving Album Soundworlds ({WORLDS.length * 3} movements). Pick any World or jump directly into one of its movements for continuous Session listening.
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
