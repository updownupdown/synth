/**
 * Draws the landscape. Four hills are the four lines of the harmony, everything else is rare and small.
 * Plain canvas calls and no state, so the live view and the small pictures share it.
 */
import { WORLDS } from '../audio/worlds';
import type { Seen } from './land';
import type { Turn } from './score';
import type { Star } from './orbit';
import type { Room } from './players';
import { css, mixRgb, paletteOf, type Palette, type Rgb } from './places';
import { hash, settle, sow, type Kind } from './sow';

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
  /** Where the chord changes. */
  turns?: Turn[];
  /** The room the music sounds in, drawn as a planet. */
  room?: Room;
}

const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2;
const at = (id: string): number => WORLDS.findIndex((w) => w.id === id);
const [CATHEDRAL, ORBITAL, FELT, CLARINET, SUNLIT, VAULT, ORGAN, SALON] = ['cathedral-strings', 'orbital-steelpan', 'midnight-felt', 'tape-clarinet', 'sunlit-memory', 'shadowed-vault', 'minimalist-organ', 'dusty-salon'].map(at);

export const heightOf = (v: SceneView, midi: number): number => v.floor - (midi <= 72 ? midi - 34 : 38 + (midi - 72) * 0.45) * v.px;
/** Slow swells that keep a held note from looking like a shelf. */
const roll = (voice: number, t: number): number => 0.5 * Math.sin(t * 0.19 * (1 + voice * 0.17) + voice * 2.1) + 0.28 * Math.sin(t * 0.47 + voice * 4.3);
export const edgeOf = (v: SceneView, voice: number, t: number): number => heightOf(v, v.pitch(voice, t)) - roll(voice, t) * v.px;

const disc = (c: CanvasRenderingContext2D, x: number, y: number, r: number): void => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const halo = (c: CanvasRenderingContext2D, x: number, y: number, r: number, col: Rgb, a: number): void => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(col, a)); g.addColorStop(0.4, css(col, a * 0.32)); g.addColorStop(1, css(col, 0));
  c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
};

/** Where the moon stands: right above the line that marks now. It rises and sinks a little in the course of an evening. */
export function moonAt(v: Pick<SceneView, 'w' | 'px' | 'floor' | 'clear' | 'evening' | 'now'>): { x: number; y: number; r: number } {
  const line = v.floor - 26 * v.px, top = v.clear ?? 0, e = clamp(v.evening);
  return { x: v.now, y: top + (line - top) * (0.5 - 0.24 * Math.sin(Math.PI * (0.12 + 0.76 * e))), r: Math.max(4, Math.min(v.w * 0.052, (line - top) * 0.09, 26)) };
}

/** A few long thin clouds, almost still. */
function clouds(c: CanvasRenderingContext2D, v: SceneView, p: Palette, line: number): void {
  if (v.h < 200) return;
  const gap = v.w < 640 ? 300 : 430, off = v.live * 1.1 + v.drift * v.speed * 0.04, n0 = Math.floor(off / gap) - 1;
  for (let n = n0; n <= n0 + Math.ceil(v.w / gap) + 2; n++) {
    const x = n * gap - off + hash(n, 41) * gap * 0.6, y = line * (0.3 + 0.52 * hash(n, 42)), l = gap * (0.28 + 0.4 * hash(n, 43));
    c.fillStyle = css(mixRgb(p[1], p[6], 0.35), 0.1 + 0.08 * hash(n, 44));
    for (const [dx, dy, k] of [[0, 0, 1], [0.24, 3.4, 0.6], [-0.2, 6, 0.4]]) { c.beginPath(); c.ellipse(x + dx * l, y + dy, l * k * 0.5, 2.6 * k + 0.6, 0, 0, TAU); c.fill(); }
  }
}

/** From the planet outwards: where a band begins and ends, in planet radii, and how much light it holds. */
const BANDS = [[1.24, 1.36, 0.17], [1.39, 1.58, 0.42], [1.59, 1.66, 0.26], [1.74, 1.93, 0.34], [1.96, 2.0, 0.15], [2.08, 2.2, 0.26], [2.24, 2.44, 0.2]] as const;
/**
 * The room as a planet, faint as a daytime moon. It is as big as the room, its rings reach as far as the echo
 * is long, and small stars wink around it where the sound shimmers. Neither it nor the moon has a glow: James took it out. The far half of the rings passes behind it, the near half in front.
 */
function planet(c: CanvasRenderingContext2D, x: number, y: number, most: number, q: Room, live: number, air: Rgb, light: Rgb): void {
  const flat = 0.27, much = 0.62 + 0.3 * q.much, r = most * (0.24 + 0.76 * q.big), reach = 1.2 + 1.26 * q.long, thick = Math.min(1, 0.45 + 0.8 * q.long), rings = (near: boolean) => {
    const [a, b] = near ? [0, Math.PI] : [Math.PI, TAU];
    for (const [from, whole, lit] of BANDS) {
      const to = Math.min(whole, reach);
      if (to - from < 0.01) continue;
      c.beginPath(); c.ellipse(0, 0, to * r, to * r * flat, 0, a, b); c.ellipse(0, 0, from * r, from * r * flat, 0, b, a, true); c.closePath();
      c.fillStyle = css(light, lit * thick * (near ? 0.62 : 0.46) * much); c.fill();
    }
  };
  if (q.shine > 0.02) {
    for (let i = 0; i < 9; i++) { // sparks that come and go around it
      const on = Math.max(0, Math.sin(live * (0.35 + 0.3 * hash(i, 71)) + i * 2.4)) ** 2 * clamp(q.shine * 1.6 - i * 0.1), a = TAU * hash(i, 72), d = r * 1.25 + most * (0.25 + 0.95 * hash(i, 73));
      if (on > 0.03) { const sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d * 0.8; c.fillStyle = css(light, 0.8 * on); disc(c, sx, sy, 0.95); }
    }
  }
  c.save(); c.translate(x, y); c.rotate(-0.3);
  rings(false);
  const g = c.createLinearGradient(-r, -r * 0.5, r, r * 0.6);
  g.addColorStop(0, css(mixRgb(air, light, 0.3 * much))); g.addColorStop(0.55, css(mixRgb(air, light, 0.17 * much))); g.addColorStop(1, css(mixRgb(air, light, 0.05 * much)));
  c.fillStyle = g; disc(c, 0, 0, r);
  c.save(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip(); // soft belts, more of them on a big one, and the shadow of the rings
  for (const [at, wide, from] of [[-0.42, 0.13, 0], [0.5, 0.17, 0], [0.12, 0.07, 0.35], [-0.72, 0.08, 0.6]]) { const on = clamp((q.big - from) * 5 + (from ? 0 : 1)); if (!on) continue; c.fillStyle = css(light, 0.05 * much * on); c.beginPath(); c.ellipse(0, at * r, r * 1.1, wide * r, 0, 0, TAU); c.fill(); }
  if (q.long > 0.04) { c.strokeStyle = css(air, 0.4 * much); c.lineWidth = r * 0.1; c.beginPath(); c.ellipse(0, -r * 0.2, r * 1.55, r * 1.55 * flat, 0, 0, Math.PI); c.stroke(); }
  c.restore();
  rings(true);
  c.restore();
}

/** The twelve notes around the moon: those of the harmony close by with their letters, the others small and further out. */
function notes(c: CanvasRenderingContext2D, stars: Star[], x: number, y: number, r: number, p: Palette): void {
  const gold: Rgb = [255, 216, 143], pale = mixRgb(p[6], [255, 255, 255], 0.3), big = Math.max(8.5, r * 0.4);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const s of stars) {
    const sx = x + Math.cos(s.angle) * s.far * r, sy = y + Math.sin(s.angle) * s.far * r, col = mixRgb(pale, gold, s.home), z = (1.9 + 0.5 * s.home) * (1 - s.on) + big * s.on;
    c.fillStyle = css(mixRgb(col, p[1], 0.12 * (1 - s.on)), 0.42 + 0.2 * s.home * (1 - s.on) + 0.5 * s.on); disc(c, sx, sy, z);
    if (s.on < 0.4) continue;
    c.globalAlpha = (s.on - 0.4) / 0.6; c.fillStyle = 'rgba(24,20,34,.95)'; c.font = `600 ${z * (s.letter.length > 1 ? 1.16 : 1.3)}px "Outfit Variable", system-ui, sans-serif`;
    c.fillText(s.letter, sx, sy + z * 0.08); c.globalAlpha = 1;
  }
}

/** Where the chord changes, a post with a small lamp stands on the far hill: taller for a bigger change, golden where it comes home. */
function posts(c: CanvasRenderingContext2D, v: SceneView, p: Palette): void {
  const gold: Rgb = [255, 216, 143], pale = mixRgb(p[6], [255, 255, 255], 0.3), z = Math.min(1.25, v.size);
  for (const { t, much, home } of v.turns ?? []) {
    const x = v.now + (t - v.t) * v.speed, y = edgeOf(v, 3, t), h = (8 + 13 * much) * z, past = x < v.now, a = past ? Math.max(0.12, 0.55 - (v.now - x) / 260) : 0.62 - 0.27 * clamp((x - v.now) / (v.w - v.now)), col = home ? gold : pale;
    c.strokeStyle = css(col, a * 0.8); c.lineWidth = 1.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y + 1); c.lineTo(x, y - h); c.stroke();
    c.fillStyle = css(col, Math.min(1, a * 1.5)); disc(c, x, y - h, 1.9 * z);
  }
}

function sky(c: CanvasRenderingContext2D, v: SceneView, p: Palette, w: number[]): void {
  const { h } = v, line = heightOf(v, 60);
  const g = c.createLinearGradient(0, 0, 0, line);
  g.addColorStop(0, css(p[0])); g.addColorStop(0.55, css(mixRgb(p[0], p[1], 0.52))); g.addColorStop(1, css(p[1]));
  c.fillStyle = g; c.fillRect(0, 0, v.w, h);
  const dark = clamp(w[ORBITAL] + w[FELT] * 0.7 + w[ORGAN] * 0.55 + w[VAULT] * 0.4 + w[CATHEDRAL] * 0.25 + w[SALON] * 0.2);
  const stars = dark * (0.35 + 0.65 * v.shimmer);
  if (stars > 0.05) {
    const n = Math.round((v.w * line) / 9000);
    c.fillStyle = '#ffffff';
    for (let i = 0; i < n; i++) {
      const y = hash(i, 2) * line * 0.8;
      c.globalAlpha = stars * (0.25 + 0.6 * hash(i, 3)) * (1 - y / line);
      const r = (i % 7 ? 0.7 : 1.2) * Math.min(1, h / 260);
      c.fillRect(hash(i, 1) * v.w, y, r * 1.6, r * 1.6);
    }
    c.globalAlpha = 1;
  }
  if (v.room) {
    // on a phone it hangs lower, clear of the chord's name
    const slim = v.w < 640, most = Math.min(v.w * 0.085, line * 0.1), y = line * (slim ? 0.67 : 0.34), u = y / line, mid = mixRgb(p[0], p[1], 0.52);
    planet(c, v.w - Math.max(v.w * (slim ? 0.2 : 0.16), most * 2.5), y, most, v.room, v.live, u < 0.55 ? mixRgb(p[0], mid, u / 0.55) : mixRgb(mid, p[1], (u - 0.55) / 0.45), p[6]);
  }
  clouds(c, v, p, line);
  // the moon is the harmony: full on the home chord, thinner the further it goes
  const { x: mx, y: my, r } = moonAt(v), lit = 1 - Math.min(5, Math.max(0, v.away)) * 0.16, k = r * Math.abs(2 * lit - 1);
  c.fillStyle = css(p[6], 0.14); disc(c, mx, my, r);
  c.fillStyle = css(mixRgb(p[6], [255, 255, 255], 0.25));
  c.beginPath(); c.arc(mx, my, r, -Math.PI / 2, Math.PI / 2); c.ellipse(mx, my, k, r, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5); c.fill();
  if (v.stars.length) notes(c, v.stars, mx, my, r, p);
  // hills beyond the music
  for (const [q, up, lean] of [[0.16, 9.4, 0.3], [0.26, 6.4, 0.55]] as const) {
    c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= v.w + 12; x += 12) {
      const u = (v.drift * v.speed * q + x) / (v.px * 26);
      c.lineTo(x, heightOf(v, 66) - v.px * (up - 5 + 1.7 * Math.sin(u + q * 40) + 0.9 * Math.sin(u * 2.3 + q * 9)));
    }
    c.lineTo(v.w + 12, h); c.fillStyle = css(mixRgb(p[1], p[2], lean)); c.fill();
  }
}

/** One small thing on a hill, in the hill's own colour so it belongs to the ground. `foot` gives the ground under any part of it. */
function stand(c: CanvasRenderingContext2D, kind: Kind, x: number, z: number, s: number, foot: (a: number) => number, light: Rgb, glow: number, near: boolean): void {
  const y = foot(0), ink = c.fillStyle, r = (k: number) => hash(s * 91, k);
  /** A body from the ground up: its feet follow the slope and run on below it. */
  const wall = (a: number, b: number, top: Array<[number, number]>) => { c.beginPath(); c.moveTo(x + a * z, foot(a) + 5 * z); for (const [q, h] of top) c.lineTo(x + q * z, y - h * z); c.lineTo(x + b * z, foot(b) + 5 * z); c.closePath(); c.fill(); };
  const blade = (a: number, h: number, lean: number, w: number) => { const f = foot(a); c.lineWidth = w * z; c.beginPath(); c.moveTo(x + a * z, f + 2 * z); c.quadraticCurveTo(x + (a + lean * 0.2) * z, f - h * 0.6 * z, x + (a + lean) * z, f - h * z); c.stroke(); };
  const blob = (a: number, h: number, w: number, t: number) => { c.beginPath(); c.ellipse(x + a * z, y - h * z, w * z, t * z, 0, 0, TAU); c.fill(); };
  const lit = (a: number, b: number, w: number, h: number) => { if (!near) return; halo(c, x + a * z, y - b * z, 17 * z, light, 0.34 * glow); c.fillStyle = css(light, 0.45 + 0.5 * glow); c.fillRect(x + (a - w / 2) * z, y - (b + h / 2) * z, w * z, h * z); c.fillStyle = ink; };
  c.strokeStyle = ink; c.lineCap = 'round';
  switch (kind) {
    case 'grass': for (let i = 0, n = 4 + Math.floor(r(1) * 5); i < n; i++) blade((i - n / 2) * 2.1 + r(i), 4 + r(i + 9) * 5, (r(i + 20) - 0.4) * 5, 0.9); break;
    case 'wheat': for (let i = 0, n = 6 + Math.floor(r(1) * 5); i < n; i++) { const a = (i - n / 2) * 2.4, h = 8 + r(i + 9) * 6, l = 2 + r(i + 20) * 3; blade(a, h, l, 0.8); c.lineWidth = 1.9 * z; c.beginPath(); c.moveTo(x + (a + l) * z, foot(a) - h * z); c.lineTo(x + (a + l + 0.7) * z, foot(a) - (h + 2.6) * z); c.stroke(); } break;
    case 'reeds': for (let i = 0; i < 4; i++) { const a = -8 + i * 5 + r(i) * 3, h = 14 + r(i + 9) * 14, l = (r(i + 20) - 0.35) * 7; blade(a, h, l, 1); if (i % 2) { c.lineWidth = 2.5 * z; c.beginPath(); c.moveTo(x + (a + l) * z, foot(a) - h * z); c.lineTo(x + (a + l * 0.86) * z, foot(a) - (h - 5) * z); c.stroke(); } } break;
    case 'fern': for (const l of [-9, -5, 0, 5, 9]) blade(0, 9 - Math.abs(l) * 0.55, l, 1.1); break;
    case 'flowers': for (let i = 0; i < 4; i++) { const a = -6 + i * 4 + r(i) * 2, h = 5 + r(i + 9) * 4, l = (r(i + 20) - 0.5) * 3; blade(a, h, l, 0.8); c.fillStyle = css(light, 0.5); disc(c, x + (a + l) * z, foot(a) - h * z, 1.1 * z); c.fillStyle = ink; } break;
    case 'shrub': wall(-7, 7, [[-6, 2], [6, 2]]); blob(-3, 3, 5, 4); blob(3, 4, 5.5, 4.6); break;
    case 'stone': wall(-5, 6, [[-4.4, 2.5], [-1.5, 5 + r(1) * 2], [2.6, 4.4], [5, 1.4]]); break;
    case 'round': { const h = 15 + r(1) * 9, w = 7.5 + r(2) * 3; wall(-1.3, 1.3, [[-0.8, h], [0.8, h]]); blob(0, h, w * 1.1, w); blob(w * 0.6, h - 2.5, w * 0.7, w * 0.62); blob(-w * 0.62, h - 1.5, w * 0.62, w * 0.56); break; }
    case 'pine': { const h = 20 + r(1) * 12; wall(-1, 1, [[-0.8, 5], [0.8, 5]]); c.beginPath(); c.moveTo(x, y - h * z); for (const [q, u] of [[0.13, 0.52], [0.08, 0.5], [0.2, 0.14], [-0.2, 0.14], [-0.08, 0.5], [-0.13, 0.52]]) c.lineTo(x + q * h * z, y - u * h * z); c.closePath(); c.fill(); break; }
    case 'cypress': case 'poplar': { const h = (kind === 'poplar' ? 27 : 21) + r(1) * 10, w = kind === 'poplar' ? 0.085 : 0.11; wall(-1, 1, [[-0.8, 4], [0.8, 4]]); c.beginPath(); c.moveTo(x, y - 1.5 * z); c.bezierCurveTo(x - w * 2.1 * h * z, y - h * 0.3 * z, x - w * h * z, y - h * 0.75 * z, x + 0.5 * z, y - h * z); c.bezierCurveTo(x + w * 1.1 * h * z, y - h * 0.7 * z, x + w * 2 * h * z, y - h * 0.28 * z, x, y - 1.5 * z); c.fill(); break; }
    case 'bare': { const h = 17 + r(1) * 9, l = (r(2) - 0.5) * 5; blade(0, h, l, 1.5); c.lineWidth = 0.9 * z; for (const [u, d] of [[0.42, 7], [0.56, -7], [0.7, 5], [0.8, -4]]) { const bx = x + l * u * u * z, by = y - h * u * z; c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx + d * 0.6 * z, by - 2 * z, bx + d * z, by - (5 + 3 * r(u * 50)) * z); c.stroke(); } break; }
    case 'house': wall(-10, 10, [[-10, 9], [-11.5, 8.6], [-5, 17], [5, 17], [11.5, 8.6], [10, 9]]); wall(4, 7, [[4, 21], [7, 21]]); lit(-3, 5, 3.4, 4); break;
    case 'chapel': wall(-12, 5, [[-12, 11], [-4, 17], [5, 12]]); wall(5, 11, [[5, 20], [8, 32], [11, 20]]); lit(-4, 6, 2.4, 5); break;
    case 'fence': c.lineWidth = 1 * z; for (let i = -2; i <= 2; i++) blade(i * 8, 7, 0.4, 1.2); for (const h of [3, 5.6]) { c.lineWidth = 0.8 * z; c.beginPath(); for (let i = -2; i <= 2; i++) c[i > -2 ? 'lineTo' : 'moveTo'](x + i * 8 * z, foot(i * 8) - h * z); c.stroke(); } break;
    case 'lamp': wall(-0.8, 0.8, [[-0.5, 24], [0.5, 24]]); blob(0, 25, 2, 2.4); if (near) { halo(c, x, y - 25 * z, 22 * z, light, 0.4 * glow); c.fillStyle = css(light, 0.5 + 0.45 * glow); disc(c, x, y - 25 * z, 1.5 * z); c.fillStyle = ink; } break;
    case 'stones': for (const [a, h, w] of [[-9, 10, 2.4], [0, 15 + 4 * r(1), 2.6], [8, 8, 2.8]]) wall(a - w, a + w, [[a - w * 0.8, h], [a + w * 0.5, h + 1.4]]); break;
    case 'mushrooms': for (const [a, h] of [[-4, 5], [0.5, 8], [5, 4]]) { blade(a, h, 0.4, 1.1); c.beginPath(); c.arc(x + (a + 0.4) * z, foot(a) - (h - 0.6) * z, 2.6 * z, Math.PI, TAU); c.fill(); if (near) halo(c, x + a * z, foot(a) - h * z, 8 * z, light, 0.2 * glow); } break;
    case 'pool': break; // lies on the ground, drawn after it
  }
}

const SCALE = [1, 0.66, 0.46];

/** Small lights that drift over the two nearest hills, more of them in dark country. In warm light they are seeds in the air. */
function fireflies(c: CanvasRenderingContext2D, v: SceneView, p: Palette, w: number[]): void {
  if (v.h < 200) return;
  const slip = v.t - v.drift, much = 0.3 * (w[SUNLIT] + w[CATHEDRAL]) + 0.5 * (w[ORBITAL] + w[ORGAN] + w[SALON]) + 0.75 * (w[FELT] + w[CLARINET] + w[VAULT]), a = Math.floor((v.drift - v.now / v.speed) / 1.7) - 1, b = Math.ceil((v.drift + (v.w - v.now) / v.speed) / 1.7) + 1;
  for (let n = a; n <= b; n++) {
    if (hash(n, 61) > much) continue;
    const s = hash(n, 62), t = slip + (n + s) * 1.7 + 0.5 * Math.sin(v.live * 0.23 + n), hill = s > 0.55 ? 1 : 0;
    const x = v.now + (t - v.t) * v.speed, y = edgeOf(v, hill, t) - (6 + 34 * hash(n, 63) + 7 * Math.sin(v.live * 0.37 + n * 2)) * v.size * (hill ? 0.7 : 1), on = Math.pow(0.5 + 0.5 * Math.sin(v.live * (0.5 + 0.5 * hash(n, 64)) + n * 1.7), 3), z = v.size * (hill ? 0.75 : 1);
    if (on < 0.03) continue;
    halo(c, x, y, 8 * z, p[6], 0.3 * on); c.fillStyle = css(p[6], 0.75 * on); disc(c, x, y, 1.15 * z);
  }
}

export function paintScene(c: CanvasRenderingContext2D, v: SceneView): void {
  const w = v.biome(v.t), p = paletteOf(w), end = (v.w - v.now) / v.speed;
  sky(c, v, p, w);
  const stops = [-v.now / v.speed, 0, end * 0.5, end].map((d) => ({ x: clamp((v.now + d * v.speed) / v.w), p: d === 0 ? p : paletteOf(v.biome(v.t + d)) }));
  const across = (f: (q: Palette) => string): CanvasGradient => { const g = c.createLinearGradient(0, 0, v.w, 0); for (const s of stops) g.addColorStop(s.x, f(s.p)); return g; };
  const mist = clamp(w[CLARINET] * 0.75 + Math.max(0, v.depth - 0.55) * 0.9);
  const step = v.w > 900 ? 9 : 6, all = v.seen(v.t - (v.now + 60) / v.speed, v.t + (v.w - v.now + 60) / v.speed);
  for (let k = 3; k >= 0; k--) {
    const tAt = (x: number) => v.t + (x - v.now) / v.speed, fill = across((q) => css(q[5 - k]));
    c.fillStyle = fill;
    const pools: Array<[number, number, number]> = [];
    if (k < 3) for (const { thing: q, alpha } of all) {
      if (q.hill !== k) continue;
      const x = v.now + (q.t - v.t) * v.speed, z = v.size * SCALE[k] * q.size, foot = (a: number) => edgeOf(v, k, q.t + (a * z) / v.speed) + 1;
      if (q.kind === 'pool') { pools.push([x, z, alpha]); continue; }
      c.globalAlpha = alpha; c.fillStyle = fill;
      stand(c, q.kind, x, z, q.seed, foot, p[6], v.glow, k < 2);
    }
    c.globalAlpha = 1; c.fillStyle = fill;
    c.beginPath(); c.moveTo(-2, v.h + 2);
    let top = v.h;
    const ys: number[] = [];
    for (let x = -step; x <= v.w + step; x += step) { const y = edgeOf(v, k, tAt(x)); ys.push(y); if (y < top) top = y; c.lineTo(x, y); }
    c.lineTo(v.w + step, v.h + 2); c.closePath(); c.fill();
    // the crest catches a little light, and the foot sinks into haze
    const body = c.createLinearGradient(0, top, 0, top + v.px * 15);
    const crest = mixRgb(p[6], p[1], 0.6); body.addColorStop(0, css(crest, 0.13)); body.addColorStop(1, css(crest, 0));
    c.fillStyle = body; c.fill();
    if (mist > 0.04 && k > 0) {
      const foot = heightOf(v, [0, 40, 50, 57][k]), g = c.createLinearGradient(0, foot - v.px * 9, 0, foot + v.px * 5);
      g.addColorStop(0, css(p[1], 0)); g.addColorStop(0.6, css(mixRgb(p[1], p[6], 0.2), 0.3 * mist)); g.addColorStop(1, css(p[1], 0));
      c.fillStyle = g; c.fillRect(0, foot - v.px * 9, v.w, v.px * 14);
    }
    for (const [x, z, alpha] of pools) { // still water just under the crest, catching the light
      const y = edgeOf(v, k, tAt(x)) + 9 * z;
      c.fillStyle = css(p[6], (0.13 + 0.16 * v.glow) * alpha); c.beginPath(); c.ellipse(x, y, 19 * z, 2.7 * z, 0, 0, TAU); c.fill();
      c.fillStyle = css(p[6], (0.1 + 0.14 * v.glow) * alpha); c.beginPath(); c.ellipse(x + 3 * z, y - 0.4 * z, 9 * z, 1 * z, 0, 0, TAU); c.fill();
    }
    // the edge itself is the voice: clearest at the bar, fading both ways
    c.beginPath(); ys.forEach((y, i) => c[i ? 'lineTo' : 'moveTo']((i - 1) * step, y));
    const rim = c.createLinearGradient(0, 0, v.w, 0), mid = clamp(v.now / v.w, 0.01, 0.99), tone: Rgb = k === 3 ? [255, 216, 143] : [244, 238, 226];
    rim.addColorStop(0, css(tone, 0.14)); rim.addColorStop(mid, css(tone, k === 3 ? 0.85 : 0.7)); rim.addColorStop(Math.min(1, mid + 0.35), css(tone, 0.26)); rim.addColorStop(1, css(tone, 0.16));
    c.strokeStyle = rim; c.lineWidth = v.h < 200 ? 0.8 : 1.5; c.lineJoin = 'round'; c.stroke();
    if (k === 3) posts(c, v, p);
  }
  fireflies(c, v, p, w);
  // struck notes leave the bar as birds over warm country and as small lights over dark
  const warm = w[CATHEDRAL] * 0.6 + w[CLARINET] + w[SUNLIT] + w[SALON] > 0.5, far = v.speed * 0.72;
  for (const l of v.lights) {
    const age = v.t - l.at, x = v.now - age * far;
    if (age < 0 || x < -10) continue;
    const y = heightOf(v, l.midi) - (warm ? age * 1.6 : age * 0.7), a = clamp(1 - age / 13) * (0.45 + 0.5 * l.loud), fresh = clamp(1 - age / 1.1), z = Math.max(0.6, v.size);
    if (fresh > 0) halo(c, x, y, (8 + 10 * (1 - fresh)) * z, p[6], 0.45 * fresh);
    if (warm) {
      const f = 2.4 * z * (0.75 + 0.35 * Math.sin(age * 5 + l.midi));
      c.strokeStyle = css(p[6], a); c.lineWidth = 1.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x - 5.5 * z, y - f); c.quadraticCurveTo(x - 2.4 * z, y - f * 1.3, x, y); c.quadraticCurveTo(x + 2.4 * z, y - f * 1.3, x + 5.5 * z, y - f); c.stroke();
    } else { c.fillStyle = css(p[6], a); disc(c, x, y, (1.4 + 0.9 * fresh) * z); }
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
