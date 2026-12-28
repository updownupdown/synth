/**
 * Draws the landscape. Four hills are the four lines of the harmony, everything else is rare and small.
 * Plain canvas calls and no state, so the live view and the small pictures share it.
 */
import { WORLDS } from '../../audio/worlds';
import { css, mixRgb, paletteOf, type Palette, type Rgb } from './places';

export interface Light { at: number; midi: number; loud: number }
export interface SceneView {
  w: number;
  h: number;
  /** Where now is, in pixels from the left. */
  now: number;
  /** The landscape's clock, in seconds. */
  t: number;
  /** Pixels per second of the nearest hill. */
  speed: number;
  /** Pixels per semitone, and the height of pitch 34. */
  px: number;
  floor: number;
  /** Size of what stands on the land. */
  size: number;
  pitch: (voice: number, t: number) => number;
  /** How much of each world the land has at a time. */
  biome: (t: number) => number[];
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
}

/** Far hills pass more slowly. At the bar every hill shows the same moment. */
const PACE = [1, 0.8, 0.64, 0.5];
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
const hash = (a: number, b = 0): number => { const s = Math.sin(a * 127.1 + b * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s); };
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
  if (w[ORBITAL] > 0.3) { // a ringed planet, barely there
    const a = clamp((w[ORBITAL] - 0.3) * 1.4), r = Math.min(v.w, line) * 0.075, x = v.w * 0.86, y = line * 0.42;
    c.globalAlpha = a * 0.55; c.fillStyle = css(mixRgb(p[1], p[6], 0.22)); disc(c, x, y, r);
    c.strokeStyle = css(p[6]); c.lineWidth = Math.max(0.8, r * 0.05); c.globalAlpha = a * 0.4;
    c.beginPath(); c.ellipse(x, y, r * 1.75, r * 0.38, -0.28, 0, TAU); c.stroke(); c.globalAlpha = 1;
  }
  // the moon crosses once in an evening; it is full on the home chord
  const e = clamp(v.evening), mx = v.w * (0.46 + 0.42 * e), top = v.clear ?? 0, my = top + (line - top) * (0.55 - 0.3 * Math.sin(Math.PI * (0.12 + 0.76 * e))), r = Math.max(4, Math.min(v.w * 0.052, (line - top) * 0.09, 26));
  halo(c, mx, my, r * 5, p[6], 0.3);
  c.fillStyle = css(p[6], 0.14); disc(c, mx, my, r);
  const lit = 1 - Math.min(5, v.away) * 0.16, k = r * Math.abs(2 * lit - 1);
  c.fillStyle = css(mixRgb(p[6], [255, 255, 255], 0.25));
  c.beginPath(); c.arc(mx, my, r, -Math.PI / 2, Math.PI / 2); c.ellipse(mx, my, k, r, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5); c.fill();
  // hills beyond the music
  for (const [q, up, lean] of [[0.16, 9.4, 0.3], [0.26, 6.4, 0.55]] as const) {
    c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= v.w + 12; x += 12) {
      const u = (v.t * v.speed * q + x) / (v.px * 26);
      c.lineTo(x, heightOf(v, 66) - v.px * (up - 5 + 1.7 * Math.sin(u + q * 40) + 0.9 * Math.sin(u * 2.3 + q * 9)));
    }
    c.lineTo(v.w + 12, h); c.fillStyle = css(mixRgb(p[1], p[2], lean)); c.fill();
  }
}

/** One small thing on a hill. Drawn in the hill's own colour, so it belongs to the ground. */
function stand(c: CanvasRenderingContext2D, biome: number, x: number, y: number, z: number, s: number, light: Rgb, glow: number, near: boolean): void {
  const P = (...pts: number[]) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c[i ? 'lineTo' : 'moveTo'](x + pts[i] * z, y + pts[i + 1] * z); c.closePath(); c.fill(); };
  const window = (a: number, b: number, ww: number, hh: number) => { if (!near) return; const f = c.fillStyle; halo(c, x + a * z, y + b * z, 16 * z, light, 0.34 * glow); c.fillStyle = css(light, 0.45 + 0.5 * glow); c.fillRect(x + (a - ww / 2) * z, y + (b - hh / 2) * z, ww * z, hh * z); c.fillStyle = f; };
  const cypress = (a: number, h: number) => { c.beginPath(); c.moveTo(x + (a - h * 0.09) * z, y + 3 * z); c.bezierCurveTo(x + (a - h * 0.2) * z, y - h * 0.4 * z, x + (a - h * 0.05) * z, y - h * 0.8 * z, x + a * z, y - h * z); c.bezierCurveTo(x + (a + h * 0.06) * z, y - h * 0.75 * z, x + (a + h * 0.19) * z, y - h * 0.38 * z, x + (a + h * 0.09) * z, y + 3 * z); c.fill(); };
  const v = Math.floor(s * 97) % 3;
  switch (biome) {
    case CATHEDRAL:
      if (v === 0) { P(-15, 4, -15, -13, -4, -20, 6, -13, 6, 4); P(6, 4, 6, -23, 10, -39, 14, -23, 14, 4); window(-5, -7, 3, 6); } else { cypress(-4, 30); cypress(6, 22); }
      break;
    case ORBITAL:
      if (v === 0) { c.beginPath(); c.moveTo(x - 20 * z, y + 4 * z); c.bezierCurveTo(x - 17 * z, y - 13 * z, x + 11 * z, y - 15 * z, x + 19 * z, y + 4 * z); c.fill(); } else { // a still pool that catches the light, round as a steelpan
        if (near) { c.fillStyle = css(light, 0.16 + 0.2 * glow); c.beginPath(); c.ellipse(x, y + 9 * z, 20 * z, 3 * z, 0, 0, TAU); c.fill(); }
      }
      break;
    case FELT: {
      const pine = (a: number, h: number) => { P(a - h * 0.2, 3, a - h * 0.07, -h * 0.42, a - h * 0.12, -h * 0.4, a, -h, a + h * 0.12, -h * 0.4, a + h * 0.07, -h * 0.42, a + h * 0.2, 3); };
      if (v === 0) { P(-14, 4, -14, -14, 0, -24, 14, -14, 14, 4); P(5, -18, 5, -27, 9, -27, 9, -14); window(-4, -7, 5, 6); } else { pine(-5, 30); if (v === 1) pine(9, 21); }
      break;
    }
    case CLARINET:
      c.strokeStyle = c.fillStyle; c.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const a = -9 + i * 6 + hash(s, i) * 3, h = 17 + hash(s, i + 9) * 17, b = a + (hash(s, i + 20) - 0.35) * 8;
        c.lineWidth = 1.1 * z; c.beginPath(); c.moveTo(x + a * z, y + 3 * z); c.quadraticCurveTo(x + a * z, y - h * 0.6 * z, x + b * z, y - h * z); c.stroke();
        if (i % 2) { c.lineWidth = 2.6 * z; c.beginPath(); c.moveTo(x + b * z, y - h * z); c.lineTo(x + (b - (b - a) * 0.12) * z, y - (h - 6) * z); c.stroke(); }
      }
      break;
    case SUNLIT: {
      const r = v ? 11 : 8, h = v ? 24 : 15;
      P(-1.4, 3, -1, -h, 1, -h, 1.4, 3);
      c.beginPath(); c.ellipse(x, y - h * z, r * 1.12 * z, r * z, 0, 0, TAU); c.ellipse(x + r * 0.6 * z, y - (h - 3) * z, r * 0.72 * z, r * 0.62 * z, 0, 0, TAU); c.fill();
      break;
    }
    case VAULT:
      P(-9, 4, -5, -19, -1, -21, 3, 4); P(1, 4, 6, -11, 9, -12, 12, 4);
      if (near && v === 0) halo(c, x + 2 * z, y - 2 * z, 20 * z, light, 0.4 * glow);
      break;
    case ORGAN: // standing stones, stepped like a few pipes
      P(-12, 4, -11, -12, -7, -13, -6, 4); P(-3, 4, -2.4, -22, 2.4, -23, 3, 4); if (v) P(6, 4, 6.6, -16, 10.4, -15, 11, 4);
      break;
    case SALON:
      if (v === 0) { P(-0.9, 3, -0.7, -36, 0.7, -36, 0.9, 3); P(-7, -32, 7, -32, 7, -30.6, -7, -30.6); P(-5, -27, 5, -27, 5, -25.8, -5, -25.8); } else {
        c.strokeStyle = c.fillStyle; c.lineWidth = 1.2 * z; c.lineCap = 'round';
        for (let i = 0; i < 6; i++) { const a = -8 + i * 3; c.beginPath(); c.moveTo(x + a * 0.6 * z, y + 2 * z); c.quadraticCurveTo(x + a * 0.8 * z, y - 6 * z, x + a * 1.5 * z, y - (8 + hash(s, i) * 7) * z); c.stroke(); }
      }
      break;
  }
}

/** Seconds between places where something may stand, for the three nearest hills, and how big it is there. */
const PLOT = [15, 13, 12];
const SCALE = [1, 0.62, 0.4];

export function paintScene(c: CanvasRenderingContext2D, v: SceneView): void {
  const w = v.biome(v.t), p = paletteOf(w), end = (v.w - v.now) / v.speed;
  sky(c, v, p, w);
  const stops = [-v.now / v.speed, 0, end * 0.5, end].map((d) => ({ x: clamp((v.now + d * v.speed) / v.w), p: d === 0 ? p : paletteOf(v.biome(v.t + d)) }));
  const across = (f: (q: Palette) => string): CanvasGradient => { const g = c.createLinearGradient(0, 0, v.w, 0); for (const s of stops) g.addColorStop(s.x, f(s.p)); return g; };
  const mist = clamp(w[CLARINET] * 0.75 + Math.max(0, v.depth - 0.55) * 0.9);
  const step = v.w > 900 ? 9 : 6;
  for (let k = 3; k >= 0; k--) {
    const speed = v.speed * PACE[k], tAt = (x: number) => v.t + (x - v.now) / speed, fill = across((q) => css(q[5 - k]));
    c.fillStyle = fill;
    if (k < 3) {
      const z = v.size * SCALE[k], a = Math.floor(tAt(-40) / PLOT[k]), b = Math.ceil(tAt(v.w + 40) / PLOT[k]);
      for (let n = a; n <= b; n++) {
        const sd = n * 10 + k * 1000 + 3;
        if (hash(sd, 5) > 0.5) continue;
        const t = (n + 0.2 + 0.6 * hash(sd, 1)) * PLOT[k], x = v.now + (t - v.t) * speed, here = v.biome(t);
        let u = hash(sd, 3), i = 0;
        const sq = here.map((q) => q * q), sum = sq.reduce((m, q) => m + q, 0);
        while (i < 7 && (u -= sq[i] / sum) > 0) i++;
        c.fillStyle = fill;
        stand(c, i, x, edgeOf(v, k, t) + 1, z * (0.85 + 0.35 * hash(sd, 7)), hash(sd, 9), p[6], v.glow, k < 2);
      }
      c.fillStyle = fill;
    }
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
    // the edge itself is the voice: clearest at the bar, fading both ways
    c.beginPath(); ys.forEach((y, i) => c[i ? 'lineTo' : 'moveTo']((i - 1) * step, y));
    const rim = c.createLinearGradient(0, 0, v.w, 0), mid = clamp(v.now / v.w, 0.01, 0.99), tone: Rgb = k === 3 ? [255, 216, 143] : [244, 238, 226];
    rim.addColorStop(0, css(tone, 0.14)); rim.addColorStop(mid, css(tone, k === 3 ? 0.85 : 0.7)); rim.addColorStop(Math.min(1, mid + 0.35), css(tone, 0.26)); rim.addColorStop(1, css(tone, 0.16));
    c.strokeStyle = rim; c.lineWidth = v.h < 200 ? 0.8 : 1.5; c.lineJoin = 'round'; c.stroke();
  }
  // struck notes leave the bar as birds over warm country and as small lights over dark
  const warm = w[CATHEDRAL] * 0.6 + w[CLARINET] + w[SUNLIT] + w[SALON] > 0.5, far = v.speed * PACE[2];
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
  const t = 40 + (seed % 7) * 31, base = [40, 51, 58, 65];
  paintScene(c, {
    w, h, now: w * 0.5, t, speed: h * 0.105, px: h * 0.0142, floor: h * 0.94, size: Math.max(0.42, h / 170), biome: () => biome, away: 1, evening: 0.55, shimmer: 0.6, depth: 0.4, lights: [], glow: 0.8,
    pitch: (v, q) => base[v] + 2.6 * Math.sin(q * 0.23 + v * 1.9 + seed) + 1.4 * Math.sin(q * 0.51 + v),
  });
}
