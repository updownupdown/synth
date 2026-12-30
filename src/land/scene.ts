/**
 * Draws the landscape: a sky with stars, clouds and the moon, and four hills that are the instruments.
 * What moves slowly or only scrolls is kept as a picture (sky.ts and ground.ts), so most of a frame is showing pictures.
 */
import { WORLDS } from '../audio/worlds';
import type { Seen } from './land';
import type { Turn } from './score';
import { blank } from './canvas';
import { groundOf } from './ground';
import { drawMoon } from './moon';
import { GOLD, noteMark } from './notes';
import { airAt, skyOf } from './sky';
import type { Star } from './orbit';
import type { Room } from './players';
import { css, paletteOf, type Palette, type Rgb } from './places';
import { hash, settle, sow } from './sow';

export interface Light { at: number; midi: number; loud: number }
export interface SceneView {
  w: number;
  h: number;
  /** Where now is, in pixels from the left. */
  now: number;
  /** The moment of the evening at the bar, in seconds. */
  t: number;
  /** The same for what is far away or in the air. It only ever scrolls, also where the evening jumps. */
  drift: number;
  /** A clock for what moves by itself. */
  live: number;
  /** Pixels per second. */
  speed: number;
  /** Pixels per semitone, and the height of pitch 34. */
  px: number;
  floor: number;
  /** Size of what stands on the land. */
  size: number;
  pitch: (voice: number, t: number) => number;
  /** How much of each world the land has at a time. */
  biome: (t: number) => number[];
  /** What stands between two times. */
  seen: (a: number, b: number) => Seen[];
  /** 0 = full moon, 6 = thinnest, and how far the evening has come. */
  away: number;
  evening: number;
  /** 0..1 */
  shimmer: number;
  depth: number;
  lights: Light[];
  /** Pixels at the top the moon keeps clear of. */
  clear?: number;
  /** How bright the windows are, 0..1. */
  glow: number;
  /** The notes around the moon. */
  stars: Star[];
  /** Where the chord changes between two times. */
  turns?: (a: number, b: number) => Turn[];
  /** The room the music sounds in: its size in the banks of cloud, its shimmer in the high wisps. */
  room?: Room;
  /** What the land is, where it lies still: then its hills are painted once and only scroll. */
  land?: object;
  /** Pixels of the screen in one of ours. */
  dpr?: number;
}

export const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2;
export const at = (id: string): number => WORLDS.findIndex((w) => w.id === id);
export const [CATHEDRAL, ORBITAL, FELT, CLARINET, SUNLIT, VAULT, ORGAN, SALON] = ['cathedral-strings', 'orbital-steelpan', 'midnight-felt', 'tape-clarinet', 'sunlit-memory', 'shadowed-vault', 'minimalist-organ', 'dusty-salon'].map(at);

export const heightOf = (v: SceneView, midi: number): number => v.floor - (midi <= 72 ? midi - 34 : 38 + (midi - 72) * 0.45) * v.px;
/** Slow swells that keep a held note from looking like a shelf. */
const roll = (voice: number, t: number): number => 0.5 * Math.sin(t * 0.19 * (1 + voice * 0.17) + voice * 2.1) + 0.28 * Math.sin(t * 0.47 + voice * 4.3);
export const edgeOf = (v: SceneView, voice: number, t: number): number => heightOf(v, v.pitch(voice, t)) - roll(voice, t) * v.px;

export const disc = (c: CanvasRenderingContext2D, x: number, y: number, r: number): void => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const glows = new Map<string, HTMLCanvasElement>();
/** A soft light. There is one small picture of it in each colour, which is much cheaper than a gradient for every firefly. */
export const halo = (c: CanvasRenderingContext2D, x: number, y: number, r: number, col: Rgb, a: number): void => {
  const near = col.map((v) => Math.min(255, Math.round(v / 12) * 12)) as unknown as Rgb, key = near.join();
  let el = glows.get(key);
  if (!el) {
    if (glows.size > 40) glows.clear();
    glows.set(key, el = blank(64, 64));
    const q = el.getContext('2d')!, g = q.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, css(near, 1)); g.addColorStop(0.4, css(near, 0.32)); g.addColorStop(1, css(near, 0));
    q.fillStyle = g; q.fillRect(0, 0, 64, 64);
  }
  const was = c.globalAlpha;
  c.globalAlpha = was * Math.min(1, a); c.drawImage(el, x - r, y - r, 2 * r, 2 * r); c.globalAlpha = was;
};

/** Where the moon stands: right above the line that marks now. It rises and sinks a little in the course of an evening. */
export function moonAt(v: Pick<SceneView, 'w' | 'px' | 'floor' | 'clear' | 'evening' | 'now'>): { x: number; y: number; r: number } {
  const line = v.floor - 26 * v.px, top = v.clear ?? 0, e = clamp(v.evening);
  return { x: v.now, y: top + (line - top) * (0.5 - 0.24 * Math.sin(Math.PI * (0.12 + 0.76 * e))), r: Math.max(4, Math.min(v.w * 0.052, (line - top) * 0.09, 26)) };
}

/** The twelve notes around the moon: those of the harmony close by with their letters, the others small and further out. */
function notes(c: CanvasRenderingContext2D, stars: Star[], x: number, y: number, r: number): void {
  const big = Math.max(9, r * 0.4);
  for (const s of stars) {
    const sx = x + Math.cos(s.angle) * s.far * r, sy = y + Math.sin(s.angle) * s.far * r, rest = 1 - clamp(s.on * 1.6);
    if (rest > 0) { // one that waits: a golden dot for a home note, a fainter speck for any other
      c.fillStyle = css(GOLD, 0.95 * rest * s.home); disc(c, sx, sy, 2.3);
      c.fillStyle = css([246, 240, 232], 0.42 * rest * (1 - s.home)); disc(c, sx, sy, 1.5);
    }
    if (s.on > 0.25) noteMark(c, sx, sy, big * (0.4 + 0.6 * s.on), s.letter, s.home, clamp((s.on - 0.25) / 0.5));
  }
}

/** A few faint fireflies low over the nearest hill. Lights in the sky belong to the chords. */
function fireflies(c: CanvasRenderingContext2D, v: SceneView, p: Palette, w: number[]): void {
  if (v.h < 200) return;
  const slip = v.t - v.drift, much = 0.12 + 0.2 * (w[FELT] + w[CLARINET] + w[VAULT]), a = Math.floor((v.drift - v.now / v.speed) / 5) - 1, b = Math.ceil((v.drift + (v.w - v.now) / v.speed) / 5) + 1;
  for (let n = a; n <= b; n++) {
    if (hash(n, 61) > much) continue;
    const t = slip + (n + hash(n, 62)) * 5 + 0.5 * Math.sin(v.live * 0.23 + n), on = Math.pow(0.5 + 0.5 * Math.sin(v.live * (0.5 + 0.5 * hash(n, 64)) + n * 1.7), 3);
    if (on < 0.03) continue;
    c.fillStyle = css(p[6], 0.6 * on); disc(c, v.now + (t - v.t) * v.speed, edgeOf(v, 0, t) - (5 + 16 * hash(n, 63) + 4 * Math.sin(v.live * 0.37 + n * 2)) * v.size, 0.8 * v.size);
  }
}

/**
 * Where the chord changes, a small light hangs over the land: larger for a bigger change, golden where it comes home. Around
 * it hang smaller ones, one for every note that is new. They wake together as they reach the bar.
 */
function chordLights(c: CanvasRenderingContext2D, v: SceneView): void {
  if (!v.turns) return;
  const z = Math.min(1.25, v.size), mid = v.now;
  for (const { t, much, fresh, home } of v.turns(v.t - (mid + 20) / v.speed, v.t + (v.w - mid + 20) / v.speed)) {
    const x = mid + (t - v.t) * v.speed, top = Math.min(...[0, 1, 2, 3].map((k) => edgeOf(v, k, t))), age = v.t - t, wake = age < 0 ? 0 : Math.exp(-age / 1.5);
    const a = x < mid ? Math.max(0.3, 0.75 - (mid - x) / 420) : 1 - 0.3 * clamp((x - mid) / (v.w - mid)), seed = t * 7.3, col: Rgb = home ? [255, 220, 142] : [255, 253, 250]; // a gold light enough for a bright sky
    const y = top - (19 + 1.2 * Math.sin(v.live * 0.6 + t)) * z, on = Math.min(1, a + wake);
    c.fillStyle = css(col, on); disc(c, x, y, (1.9 + 1.1 * much + 1.1 * wake) * z);
    c.fillStyle = css(col, 0.8 * on);
    for (let i = 0; i < fresh; i++) { // each in its own direction, not quite evenly, and drifting a little
      const turn = TAU * ((i + 0.5 * hash(seed, i + 1)) / fresh + hash(seed, 9)) + 0.25 * Math.sin(v.live * 0.31 + i * 2 + seed), far = (7 + 3 * hash(seed, i + 20) + 1.6 * wake) * z;
      disc(c, x + Math.cos(turn) * far, y + Math.sin(turn) * far, (0.8 + 0.35 * wake) * z);
    }
  }
}

/** The moon is the harmony: its shadow grows on the way from home. */
function moon(c: CanvasRenderingContext2D, v: SceneView, p: Palette): void {
  const { x, y, r } = moonAt(v), lit = 1 - Math.min(5, Math.max(0, v.away)) * 0.16;
  drawMoon(c, x, y, r * 1.2, lit, p, airAt(v, p, y));
  if (v.stars.length) notes(c, v.stars, x, y, r);
}

export function paintScene(c: CanvasRenderingContext2D, v: SceneView): void {
  const w = v.biome(v.t), p = paletteOf(w);
  skyOf(c).show(c, v, p, w);
  moon(c, v, p);
  groundOf(c).show(c, v);
  chordLights(c, v);
  fireflies(c, v, p, w);
  // struck notes leave the bar as birds over warm country and as specks over dark
  const warm = w[CATHEDRAL] * 0.6 + w[CLARINET] + w[SUNLIT] + w[SALON] > 0.5, far = v.speed * 0.72;
  for (const l of v.lights) {
    const age = v.t - l.at, x = v.now - age * far;
    if (age < 0 || x < -10) continue;
    const y = heightOf(v, l.midi) - (warm ? age * 1.6 : age * 0.7), a = clamp(1 - age / (warm ? 13 : 5)) * (0.45 + 0.5 * l.loud), fresh = clamp(1 - age / 1.1), z = Math.max(0.6, v.size);
    if (warm) {
      const f = 2.4 * z * (0.75 + 0.35 * Math.sin(age * 5 + l.midi));
      c.strokeStyle = css(p[6], a); c.lineWidth = 1.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - 5.5 * z, y - f); c.quadraticCurveTo(x - 2.4 * z, y - f * 1.3, x, y); c.quadraticCurveTo(x + 2.4 * z, y - f * 1.3, x + 5.5 * z, y - f); c.stroke();
    } else { c.fillStyle = css(p[6], a); disc(c, x, y, (0.8 + 1.1 * fresh) * z); }
  }
}

/** A small still picture of a spot, for lists. */
export function paintStill(c: CanvasRenderingContext2D, w: number, h: number, biome: number[], seed: number): void {
  const t = 40 + (seed % 7) * 31, base = [40, 51, 58, 65], speed = h * 0.13, near = () => biome;
  const pitch = (v: number, q: number) => base[v] + 2.6 * Math.sin(q * 0.23 + v * 1.9 + seed) + 1.4 * Math.sin(q * 0.51 + v), all = sow('still', seed + 1, t - 40, t + 40, near).map((q) => settle(q, pitch));
  paintScene(c, {
    w, h, now: w * 0.5, t, live: 0, speed, px: h * 0.0142, floor: h * 0.94, size: Math.max(0.42, h / 170), biome: near, away: 1, evening: 0.55, shimmer: 0.6, depth: 0.4, lights: [], glow: 0.8, drift: t, stars: [],
    pitch, seen: (a, b) => all.filter((q) => q.t > a && q.t < b && (h > 60 || q.hill < 2)).map((thing) => ({ thing, alpha: 1 })),
  });
}
