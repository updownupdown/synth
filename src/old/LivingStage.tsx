import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Compass,
  Disc3,
  Lock,
  RefreshCw,
  Search,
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

export type MobileWorkspaceTab = 'library' | 'session' | 'instruments' | 'acoustics';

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
  toward: { studyId: string; amount: number } | null;
  onLean: (studyId: string | null, amount: number) => void;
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
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 17c4-8 12-8 16 0" />
          <path d="M5 12c4.5-6.5 9.5-6.5 14 0" opacity="0.65" />
          <line x1="3" y1="20" x2="21" y2="6" strokeWidth="1.4" opacity="0.85" />
        </svg>
      );
    case 'pianoMix':
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <line x1="9" y1="5" x2="9" y2="19" opacity="0.55" />
          <line x1="15" y1="5" x2="15" y2="19" opacity="0.55" />
          <rect x="7.4" y="5" width="3.2" height="8" rx="0.8" fill={color} stroke="none" />
          <rect x="13.4" y="5" width="3.2" height="8" rx="0.8" fill={color} stroke="none" />
        </svg>
      );
    case 'malletMix':
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.2" opacity="0.7" />
          <circle cx="12" cy="12" r="1.5" fill={color} stroke="none" />
        </svg>
      );
    case 'xyloMix':
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <line x1="5" y1="6" x2="5" y2="18" />
          <line x1="9.5" y1="7.5" x2="9.5" y2="17" />
          <line x1="14" y1="9" x2="14" y2="16" />
          <line x1="18.5" y1="10.5" x2="18.5" y2="15" />
          <line x1="3.5" y1="12" x2="20.5" y2="12" opacity="0.4" strokeWidth="1.2" />
        </svg>
      );
    case 'bellMix':
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4v2" />
          <path d="M7 15c0-4 2-7 5-7s5 3 5 7l1.5 2H5.5L7 15z" />
          <circle cx="12" cy="19.2" r="1.3" fill={color} stroke="none" />
        </svg>
      );
    case 'choirMix':
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 12c2.5-4.5 5.5-4.5 8 0s5.5 4.5 8 0" />
          <path d="M5 16.5c2-3 5-3 7 0s5 3 7 0" opacity="0.6" />
          <circle cx="12" cy="6.5" r="2.2" />
        </svg>
      );
    case 'clarinetMix':
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 10h11a3 3 0 1 0-3-3" />
          <path d="M3 14h15a2.5 2.5 0 1 1-2.5 2.5" />
          <path d="M3 18h8" opacity="0.65" />
        </svg>
      );
    case 'pluckMix':
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.5 4.5l5 5-8.5 8.5a4.2 4.2 0 1 1-6-6l9.5-7.5z" />
          <circle cx="9.2" cy="14.8" r="1.3" fill={color} stroke="none" />
        </svg>
      );
    case 'subMix':
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <line x1="6" y1="19" x2="6" y2="5" />
          <line x1="10" y1="19" x2="10" y2="8" />
          <line x1="14" y1="19" x2="14" y2="6.5" />
          <line x1="18" y1="19" x2="18" y2="10" />
          <line x1="4" y1="19" x2="20" y2="19" opacity="0.65" />
        </svg>
      );
    case 'percMix':
      return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="12" cy="9" rx="7.5" ry="3.5" />
          <path d="M4.5 9v6c0 1.9 3.4 3.5 7.5 3.5s7.5-1.6 7.5-3.5V9" />
          <line x1="9" y1="12.2" x2="9" y2="17.8" opacity="0.55" />
          <line x1="15" y1="12.2" x2="15" y2="17.8" opacity="0.55" />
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
  const fill = filled ? color : '#101218';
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
          <circle cx={0} cy={0} r={size * 1.12} fill="#101218" stroke={color} strokeWidth={1.6} />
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
  toward,
  onLean,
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
  const [libraryTab, setLibraryTab] = useState<'studies' | 'worlds'>('studies');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [mobileTab, setMobileTab] = useState<MobileWorkspaceTab>('instruments');
  const [inspectedIdx, setInspectedIdx] = useState<number | null>(null);
  const [explainerExpanded, setExplainerExpanded] = useState(false);

  const curveBoxRef = useRef<HTMLDivElement | null>(null);
  const curveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const nodeGroupRefs = useRef<Array<SVGGElement | null>>([]);
  const nowDotRef = useRef<SVGGElement | null>(null);

  const voiceGlowRefs = useRef<Record<VoiceKey, HTMLDivElement | null>>({
    droneMix: null,
    pianoMix: null,
    malletMix: null,
    xyloMix: null,
    bellMix: null,
    choirMix: null,
    clarinetMix: null,
    pluckMix: null,
    subMix: null,
    percMix: null,
  });
  const voiceMeterRefs = useRef<Record<VoiceKey, HTMLDivElement | null>>({
    droneMix: null,
    pianoMix: null,
    malletMix: null,
    xyloMix: null,
    bellMix: null,
    choirMix: null,
    clarinetMix: null,
    pluckMix: null,
    subMix: null,
    percMix: null,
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
    const oldHead = timelineRef.current.steps[0];
    if (oldHead) timelineRef.current.prevStep = oldHead;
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

  // Smooth 0.5s fade-out -> 0.5s fade-in transition for Chord Theory Explainer!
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
    fadeTimerRef.current = window.setTimeout(() => {
      setDisplayedStep(targetTheoryStep);
      setExplainerFading(false);
    }, 500);

    return () => {
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
    };
  }, [targetTheoryStep, displayedStep]);

  // Measure actual full-width bottom graph container 1:1
  const [curveSize, setCurveSize] = useState({ width: 960, height: 158 });
  useEffect(() => {
    const el = curveBoxRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCurveSize({
          width: Math.max(300, Math.round(rect.width)),
          height: Math.max(114, Math.round(rect.height)),
        });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const filteredStudies = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    if (!q) return SONG_STUDIES;
    return SONG_STUDIES.filter(
      (st) =>
        st.title.toLowerCase().includes(q) ||
        st.artist.toLowerCase().includes(q) ||
        st.album.toLowerCase().includes(q) ||
        st.about.toLowerCase().includes(q)
    );
  }, [libraryQuery]);

  const filteredWorlds = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    if (!q) return WORLDS;
    return WORLDS.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.lineage.toLowerCase().includes(q) ||
        w.blueprint.toLowerCase().includes(q) ||
        w.recipes.some((r) => r.name.toLowerCase().includes(q))
    );
  }, [libraryQuery]);

  const activeWorld = getWorldById(activeWorldId);
  const activeStudy = activeStudyId ? getSongStudyById(activeStudyId) : null;
  const stageAccent = activeStudy ? activeStudy.accent : activeWorld.accent;
  const activeRecipe = activeWorld.recipes[activeRecipeIdx % activeWorld.recipes.length];
  const targetRecipe = activeWorld.recipes[targetRecipeIdx % activeWorld.recipes.length];
  const totalSessionMin = sessionArc.reduce((sum, c) => sum + c.durationMin, 0);

  const W = curveSize.width;
  const H = curveSize.height;
  const isCompact = W < 540;
  const plotLeft = isCompact ? 40 : 48;
  const plotRight = W - 12;
  const nowX = isCompact ? 80 : 124;
  // Visible span fits ~4.8 chords on desktop full-width (engine buffers 8 -> ZERO edge pop!)
  const visibleSlots = isCompact ? 3.1 : 4.8;
  const stepSpacing = (plotRight - nowX - 24) / visibleSlots;
  const topY = isCompact ? 28 : 34;
  const botY = H - (isCompact ? 20 : 24);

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

      const pushVoicePts = (x: number, step: PlannedChordStep | null | undefined) => {
        const [b, m, t] = getVoicedLevels(step);
        bassPts.push({ x, y: toY(b) });
        midPts.push({ x, y: toY(m) });
        topPts.push({ x, y: toY(t) });
      };

      const prevRef = tl.prevStep ?? stList[0];
      if (prevRef) {
        const prevVis = getChordVisualSpec(prevRef.symbol);
        const px = anchorX - sp - scrollPx;
        ctrlPts.push({ x: px, y: toY(prevRef.elevation), color: prevVis.color, depthBias: prevVis.depthBias });
        pushVoicePts(px, prevRef);
      }

      for (let i = 0; i < stList.length; i++) {
        const st = stList[i];
        const nx = anchorX + i * sp - scrollPx;
        const ny = toY(st.elevation);
        const vis = getChordVisualSpec(st.symbol);
        ctrlPts.push({ x: nx, y: ny, color: vis.color, depthBias: vis.depthBias });
        pushVoicePts(nx, st);

        const gEl = nodeGroupRefs.current[i];
        if (gEl) {
          gEl.setAttribute('transform', `translate(${nx.toFixed(1)}, ${ny.toFixed(1)})`);
          let alpha = 1;
          if (nx < pL + 18) alpha = Math.max(0, (nx - pL) / 18);
          else if (nx > pR - 26) alpha = Math.max(0, (pR - nx) / 26);
          gEl.style.opacity = alpha.toFixed(3);
        }
      }

      // 3. Ride the clean single NOW dot smoothly along the curve at anchorX
      const nowDotY = ctrlPts.length > 0 ? sampleCurveY(ctrlPts, anchorX) : toY(50);
      if (nowDotRef.current) {
        nowDotRef.current.setAttribute('transform', `translate(${anchorX.toFixed(1)}, ${nowDotY.toFixed(1)})`);
      }

      // 4. Draw Next-Gen 3D Perspective Harmonic Graph onto Canvas (Strictly Clipped!)
      const canvas = curveCanvasRef.current;
      if (canvas && ctrlPts.length >= 2) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const cw = Math.round(w * dpr);
        const ch = Math.round(h * dpr);
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, w, h);

          ctx.beginPath();
          ctx.rect(pL, 0, Math.max(10, pR - pL), h);
          ctx.clip();

          // A. Subtle receding 3D perspective register depth planes
          const floorY = h - 6;
          for (let k = 0; k < 3; k++) {
            const gy = ty + ((by - ty) * k) / 2;
            ctx.strokeStyle = k === 2 ? 'rgba(240, 235, 224, 0.08)' : 'rgba(240, 235, 224, 0.05)';
            ctx.lineWidth = 1;
            ctx.setLineDash(k === 2 ? [] : [2, 5]);
            ctx.beginPath();
            ctx.moveTo(pL, gy);
            ctx.lineTo(pR, gy);
            ctx.stroke();
          }
          ctx.setLineDash([]);

          // B. Sample main curve and 3 real voiced pitch lines across [pL..pR]
          const N = 128;
          const xs = new Float32Array(N + 1);
          const ys = new Float32Array(N + 1);
          const bYs = new Float32Array(N + 1);
          const mYs = new Float32Array(N + 1);
          const tYs = new Float32Array(N + 1);
          for (let i = 0; i <= N; i++) {
            const x = pL + ((pR - pL) * i) / N;
            xs[i] = x;
            ys[i] = sampleCurveY(ctrlPts, x);
            bYs[i] = sampleCurveY(bassPts, x);
            mYs[i] = sampleCurveY(midPts, x);
            tYs[i] = sampleCurveY(topPts, x);
          }

          // C. Meaningful Horizontal Harmonic-Quality Color Wash that fades smoothly below
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(xs[0], ys[0]);
          for (let i = 1; i <= N; i++) ctx.lineTo(xs[i], ys[i]);
          ctx.lineTo(pR, floorY);
          ctx.lineTo(pL, floorY);
          ctx.closePath();

          const hGrad = ctx.createLinearGradient(pL, 0, pR, 0);
          const visiblePts = ctrlPts.filter((pt) => pt.x >= pL - sp && pt.x <= pR + sp);
          if (visiblePts.length >= 2) {
            for (const pt of visiblePts) {
              const stop = Math.max(0, Math.min(1, (pt.x - pL) / Math.max(1, pR - pL)));
              hGrad.addColorStop(stop, hexToRgba(pt.color, 0.24));
            }
          } else {
            hGrad.addColorStop(0, 'rgba(138, 174, 212, 0.2)');
            hGrad.addColorStop(1, 'rgba(216, 175, 114, 0.14)');
          }
          ctx.fillStyle = hGrad;
          ctx.fill();

          const floorFade = ctx.createLinearGradient(0, ty, 0, floorY);
          floorFade.addColorStop(0, 'rgba(11, 12, 16, 0)');
          floorFade.addColorStop(0.55, 'rgba(11, 12, 16, 0.36)');
          floorFade.addColorStop(0.86, 'rgba(11, 12, 16, 0.86)');
          floorFade.addColorStop(1, 'rgba(11, 12, 16, 1)');
          ctx.fillStyle = floorFade;
          ctx.fill();
          ctx.restore();

          // D. 3D Voiced Chord Spread Ribbon + Meaningful Bass/Inner/Top Voice-Leading Lines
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
          drawVoiceLine(tYs, 0.22);
          drawVoiceLine(mYs, 0.13, [2, 4]);
          drawVoiceLine(bYs, 0.18);

          // E. 3D Drop-Stems + Glowing Perspective Floor Reflection Ellipses!
          for (let i = 0; i < stList.length; i++) {
            const nx = anchorX + i * sp - scrollPx;
            if (nx < pL - 2 || nx > pR + 2) continue;
            const ny = toY(stList[i].elevation);
            const vis = getChordVisualSpec(stList[i].symbol);
            const isHead = i === 0;
            const stemGrad = ctx.createLinearGradient(0, ny, 0, by);
            stemGrad.addColorStop(0, hexToRgba(vis.color, isHead ? 0.48 : 0.3));
            stemGrad.addColorStop(1, hexToRgba(vis.color, 0.06));
            ctx.strokeStyle = stemGrad;
            ctx.lineWidth = isHead ? 1.25 : 1;
            ctx.beginPath();
            ctx.moveTo(nx, ny + 6);
            ctx.lineTo(nx, by);
            ctx.stroke();

            // 3D Floor reflection ellipse grounding each chord node
            ctx.fillStyle = hexToRgba(vis.color, isHead ? 0.28 : 0.13);
            ctx.beginPath();
            ctx.ellipse(nx, by, isHead ? 13 : 8, 2.2, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // F. Clean Vertical NOW Playhead Line
          const nowSpec = getChordVisualSpec(stList[0]?.symbol ?? '');
          const railGrad = ctx.createLinearGradient(0, ty - 14, 0, floorY);
          railGrad.addColorStop(0, hexToRgba(nowSpec.color, 0.06));
          railGrad.addColorStop(0.35, hexToRgba(nowSpec.color, 0.5));
          railGrad.addColorStop(1, hexToRgba(nowSpec.color, 0));
          ctx.strokeStyle = railGrad;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(anchorX, ty - 14);
          ctx.lineTo(anchorX, floorY);
          ctx.stroke();

          // G. Crisp Single-Color Main Harmonic Curve (zero shaking, zero gradient in line)
          ctx.beginPath();
          ctx.moveTo(xs[0], ys[0]);
          for (let i = 1; i <= N; i++) ctx.lineTo(xs[i], ys[i]);
          ctx.strokeStyle = '#efe9dc';
          ctx.lineWidth = 2.05;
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
    <div className="c2-layout">
      {/* ==================== MOBILE SINGLE-FOCUS TAB BAR (< 900px) ==================== */}
      <nav className="c2-mobile-tabs" role="tablist" aria-label="Workspace sections">
        {(
          [
            ['library', 'Library'],
            ['session', 'Session'],
            ['instruments', 'Instruments'],
            ['acoustics', 'Acoustics'],
          ] as Array<[MobileWorkspaceTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={mobileTab === key}
            className={`c2-mobile-tab ${mobileTab === key ? 'active' : ''}`}
            onClick={() => setMobileTab(key)}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* ==================== UPPER WORKSPACE: PERSISTENT LEFT LIBRARY RAIL + RIGHT FOCUS CANVAS ==================== */}
      <div className="c2-upper" data-mobile-tab={mobileTab}>
        {/* LEFT PERSISTENT INLINE LIBRARY RAIL (ZERO MODAL!) */}
        <aside className="c2-library-rail" aria-label="Soundworlds and Song Studies library">
          <div className="c2-rail-head">
            <div className="c2-rail-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={libraryTab === 'studies'}
                className={`c2-rail-tab ${libraryTab === 'studies' ? 'active' : ''}`}
                onClick={() => setLibraryTab('studies')}
              >
                <Disc3 size={13} />
                <span>{SONG_STUDIES.length} Studies</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={libraryTab === 'worlds'}
                className={`c2-rail-tab ${libraryTab === 'worlds' ? 'active' : ''}`}
                onClick={() => setLibraryTab('worlds')}
              >
                <Compass size={13} />
                <span>{WORLDS.length} Worlds</span>
              </button>
            </div>

            <div className="c2-rail-search">
              <Search size={13} className="c2-search-icon" />
              <input
                type="text"
                className="c2-search-input"
                placeholder={libraryTab === 'studies' ? 'Filter studies…' : 'Filter worlds…'}
                value={libraryQuery}
                onChange={(e) => setLibraryQuery(e.target.value)}
                aria-label="Filter library"
              />
              {libraryQuery && (
                <button
                  type="button"
                  className="c2-search-clear"
                  onClick={() => setLibraryQuery('')}
                  aria-label="Clear filter"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          <div className="c2-rail-list">
            {libraryTab === 'studies' ? (
              filteredStudies.map((st) => {
                const isActive = activeStudyId === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    className={`c2-study-item ${isActive ? 'active' : ''}`}
                    style={isActive ? { borderColor: st.accent } : undefined}
                    onClick={() => onSelectStudy(st.id)}
                    title={st.about}
                  >
                    <div className="c2-study-item-top">
                      <span className="world-dot" style={{ background: st.accent }} />
                      <span className="c2-study-title serif">{st.title}</span>
                      <span className="c2-study-sec mono">{st.sections.length} parts</span>
                    </div>
                    <div className="c2-study-sub">
                      <span>{st.artist}</span>
                      <span className="mono">{st.key}</span>
                    </div>
                  </button>
                );
              })
            ) : (
              filteredWorlds.map((w) => {
                const isActive = !activeStudyId && w.id === activeWorldId;
                return (
                  <article
                    key={w.id}
                    className={`c2-world-item ${isActive ? 'active' : ''}`}
                    style={isActive ? { borderColor: w.accent } : undefined}
                  >
                    <button
                      type="button"
                      className="c2-world-head"
                      onClick={() => onSelectWorld(w.id, 0)}
                    >
                      <div className="c2-study-item-top">
                        <span className="world-dot" style={{ background: w.accent }} />
                        <span className="c2-study-title serif">{w.name}</span>
                      </div>
                      <span className="c2-world-lineage">{w.lineage}</span>
                    </button>
                    <div className="c2-world-pills">
                      {w.recipes.map((r, rIdx) => {
                        const isThisRecipe = isActive && rIdx === activeRecipeIdx;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            className={`recipe-pill ${isThisRecipe ? 'active' : ''}`}
                            onClick={() => onSelectWorld(w.id, rIdx)}
                            title={r.tagline}
                          >
                            {r.name}
                          </button>
                        );
                      })}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT FOCUS WORKSPACE: SESSION STRIP + 2-COL (INSTRUMENTS | ACOUSTICS) */}
        <div className="c2-focus-col">
          {/* 1. SESSION / ACTIVE STUDY STRIP */}
          <section className={`c2-card c2-session-card ${activeStudy ? 'study-active' : ''}`} aria-label="Session controls">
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
              <>
                <p className="study-banner-note">{activeStudy.about}</p>
                <div className="lean-row">
                  <label className="lean-pick">
                    <span>Lean toward</span>
                    <select
                      className="select-input"
                      value={toward?.studyId ?? ''}
                      onChange={(e) => onLean(e.target.value || null, toward?.amount || 0.5)}
                    >
                      <option value="">Nothing, stay in this song</option>
                      {SONG_STUDIES.filter((s) => s.id !== activeStudy.id).map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  {toward && (
                    <label className="lean-slide">
                      <span>{activeStudy.title}</span>
                      <input
                        type="range"
                        className="fader"
                        min={0}
                        max={1}
                        step={0.05}
                        value={toward.amount}
                        aria-label={`Between ${activeStudy.title} and ${getSongStudyById(toward.studyId)?.title ?? ''}`}
                        onChange={(e) => onLean(toward.studyId, Number(e.target.value))}
                      />
                      <span>{getSongStudyById(toward.studyId)?.title}</span>
                    </label>
                  )}
                </div>
              </>
            )}
          </section>

          {/* 2. INSTRUMENTS + ACOUSTICS SIDE-BY-SIDE (desktop) OR SINGLE TAB (mobile) */}
          <div className="c2-controls-grid">
            {/* INSTRUMENTS CARD */}
            <section className="c2-card c2-instruments-card" aria-label="Interactive instrument mix">
              <div className="ensemble-head">
                <span className="section-title">Instruments</span>
                <div className="ensemble-head-right">
                  {manualOverrides.length > 0 && !activeStudy && (
                    <span className="override-hint">Custom mix</span>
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

              <div className="c2-ensemble-grid" role="group" aria-label="Instrument level sliders">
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

            {/* ACOUSTICS CARD (INLINE — ZERO MODAL / DRAWER!) */}
            <section className="c2-card c2-acoustics-card" aria-label="Acoustics controls">
              {acousticsSlot}
            </section>
          </div>
        </div>
      </div>

      {/* ==================== LOWER FULL-WIDTH PINNED NEXT-GEN 3D HARMONIC GRAPH ==================== */}
      <section className="c2-graph-dock" aria-label="Harmonic progression graph and chord theory">
        {/* Integrated Whole-Song Section Ribbon / World Movement Strip along top edge of graph */}
        <div className="c2-graph-ribbon">
          <div className="c2-ribbon-id">
            <span className="world-dot" style={{ background: stageAccent }} />
            <span className="c2-ribbon-title serif">
              {activeStudy ? activeStudy.title : activeWorld.name}
            </span>
            <span className="c2-ribbon-sub">
              {activeStudy ? `· ${activeStudy.artist}` : `· ${activeRecipe?.name ?? ''}`}
            </span>
          </div>

          <div className="c2-ribbon-pills" role="group" aria-label={activeStudy ? 'Song study sections' : 'World movements'}>
            {activeStudy ? (
              <>
                {activeStudy.sections.map((sec, idx) => (
                  <button
                    key={`${activeStudy.id}-sec-${idx}`}
                    type="button"
                    className={`recipe-pill ${idx === activeSectionIdx ? 'active' : ''}`}
                    onClick={() => onJumpStudySection(idx)}
                    title={`Jump to ${sec.name}`}
                  >
                    {sec.name}
                  </button>
                ))}
                {activeSectionName && (
                  <span className="recipe-status mono c2-hide-mobile">
                    {activeSectionIdx + 1}/{activeStudy.sections.length}
                  </span>
                )}
              </>
            ) : (
              <>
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
                  <span className="recipe-status mono c2-hide-mobile">
                    → {targetRecipe.name} {Math.round(recipeProgress * 100)}%
                  </span>
                )}
              </>
            )}
          </div>

          <div className="c2-ribbon-right">
            <span className="prog-key-pill mono">{activeScaleLabel}</span>
            {!activeStudy && (
              <button
                type="button"
                className="prog-mini-btn c2-hide-mobile"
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

        {/* Next-Gen 3D Perspective Harmonic Graph Canvas */}
        <div className="c2-graph-canvas-wrap" ref={curveBoxRef}>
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
                <clipPath id="c2-graph-clip">
                  <rect x={plotLeft} y={2} width={Math.max(10, plotRight - plotLeft)} height={H - 4} />
                </clipPath>
              </defs>

              <text x="6" y={topY + 4} className="curve-axis-label">
                Open
              </text>
              {!isCompact && (
                <text x="6" y={(topY + botY) / 2 + 4} className="curve-axis-label dim">
                  Mid
                </text>
              )}
              <text x="6" y={botY + 4} className="curve-axis-label">
                Deep
              </text>

              <text x={nowX} y={14} textAnchor="middle" className="curve-now-label" style={{ fill: nowSpec.color }}>
                NOW
              </text>

              <g clipPath="url(#c2-graph-clip)">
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
                        size={isNow || isInspected ? 5.6 : 4.5}
                        filled={isNow}
                      />
                      <text
                        x={0}
                        y={-12}
                        textAnchor="middle"
                        className={`curve-chord-symbol ${isNow ? 'now' : ''}`}
                        style={{ fill: isNow ? '#faf5ea' : vis.color }}
                      >
                        {st.symbol}
                      </text>
                      {st.isModulation && (
                        <text x={0} y={18} textAnchor="middle" className="arc-label-sub mod">
                          → {st.key}
                        </text>
                      )}
                    </g>
                  );
                })}

                {progression.length > 0 && (
                  <g
                    ref={nowDotRef}
                    transform={`translate(${nowX.toFixed(1)}, ${elevToY(progression[0].elevation).toFixed(1)})`}
                    style={{ pointerEvents: 'none' }}
                  >
                    <circle r="5.2" fill="#fffaf0" stroke={nowSpec.color} strokeWidth="2" />
                  </g>
                )}
              </g>
            </svg>
          </div>
        </div>

        {/* Whisper-Clean Inline Collapsible Chord Theory Footer + Legend */}
        {shownTheory && (
          <div className="c2-theory-bar">
            <button
              type="button"
              className="c2-theory-head"
              onClick={() => setExplainerExpanded((v) => !v)}
              aria-expanded={explainerExpanded}
            >
              <div className={`c2-theory-inline ${explainerFading ? 'fading' : ''}`}>
                <BookOpen size={13} className="theory-icon" />
                <strong className="mono" style={{ color: shownSpec.color }}>
                  {shownTheory.symbol}
                </strong>
                <span className="c2-theory-sep">·</span>
                <span className="c2-theory-name">{shownTheory.qualityName}</span>
                {shownTheory.notes.length > 0 && (
                  <span className="c2-theory-notes mono c2-hide-mobile">
                    ({shownTheory.notes.join(' · ')})
                  </span>
                )}
                <span className="c2-theory-preview c2-hide-mobile">— {shownTheory.whyItSounds}</span>
              </div>

              <div className="c2-theory-right">
                <div className="c2-legend-mini c2-hide-mobile" aria-label="Chord color and shape guide">
                  {LEGEND_ITEMS.map((spec) => (
                    <span key={spec.kind} className="legend-chip" title={spec.meaning}>
                      <svg width="10" height="10" viewBox="-7 -7 14 14" aria-hidden="true">
                        <ChordShapeGlyph shape={spec.shape} color={spec.color} size={4.2} filled={spec.kind === 'maj7'} />
                      </svg>
                      <span className="mono" style={{ color: spec.color }}>
                        {spec.shortLabel}
                      </span>
                    </span>
                  ))}
                </div>
                {explainerExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </div>
            </button>

            {explainerExpanded && (
              <div className={`c2-theory-expanded ${explainerFading ? 'fading' : ''}`} aria-live="polite">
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
    </div>
  );
}
