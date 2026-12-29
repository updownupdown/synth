/**
 * The moon as a round body, lit point by point. Its shadow is the harmony's way from home: full on the home chord, thinner
 * the further it goes. The side its light comes from is the kind of chord: from above in major, from below in minor, from
 * the right where a chord is open, and from the left, with some copper, where it is tense. The light is worked out again
 * only when something of that changes, at most eight times a second; otherwise the same small picture is shown.
 */
import { blank } from './canvas';
import { H, makeSkin, soft, W, type Skin } from './moonskin';
import { css, mixRgb, type Palette, type Rgb } from './places';

type Ctx = CanvasRenderingContext2D;
export type ChordKind = 'major' | 'minor' | 'open' | 'tense';
export const KINDS: ChordKind[] = ['major', 'minor', 'open', 'tense'];
const ROOT: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** The kind of a chord from its name and its notes: tense with a flat fifth, a flat ninth, or the pull of a dominant seventh. */
export function kindOf(name: string, notes: number[]): ChordKind {
  const root = ROOT[name[0]] + (name[1] === '♯' ? 1 : name[1] === '♭' ? -1 : 0), has = (n: number) => notes.some((q) => (((q - root - n) % 12) + 12) % 12 === 0);
  if ((has(6) && !has(7)) || has(1) || (has(4) && has(10)) || (has(8) && has(4) && !has(7))) return 'tense';
  return has(4) ? 'major' : has(3) ? 'minor' : 'open';
}

const TAU = Math.PI * 2, COPPER: Rgb = [206, 122, 88], WHITE: Rgb = [255, 255, 255], EVERY = 0.12;
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);

let skin: Skin | null = null, asked = false;
/** Has the moon's ground worked out, once. Until it is there the moon is a plain disc. */
export function askMoon(): void {
  if (asked) return;
  asked = true;
  const here = () => { skin ??= makeSkin(); };
  try {
    const w = new Worker(new URL('./moon.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<Skin>) => { skin = e.data; };
    w.onerror = here;
  } catch { here(); }
}
/** The same at once, for pictures made without a browser. */
export const makeMoon = (): void => { skin ??= makeSkin(); };

/** `lit` is how much of it is in the light, `kinds` how much of each kind of chord there is, `air` the sky behind it. */
export interface Lit { lit: number; kinds: number[]; p: Palette; air: Rgb; live: number }

export class Moon {
  private size = 0;
  private made = '';
  private at = -9;
  private since = 0;
  private pic: HTMLCanvasElement | null = null;
  private img: ImageData | null = null;
  /** For every point: how much of it is covered, the way it faces, its place on the map, and east and south there. */
  private g = new Float32Array(0);

  private measure(size: number): void {
    this.size = size; this.pic = blank(size, size); this.img = this.pic.getContext('2d')!.createImageData(size, size);
    const R = size / 2 - 1, C = Math.cos(0.1), S = Math.sin(0.1), g = (this.g = new Float32Array(size * size * 12));
    for (let j = 0, o = 0; j < size; j++) for (let i = 0; i < size; i++, o += 12) {
      const dx = i + 0.5 - size / 2, dy = j + 0.5 - size / 2, d = Math.hypot(dx, dy), cover = clamp(R + 0.5 - d);
      if (!cover) continue;
      const m = d > R ? (0.999 * R) / d : 1, x = (dx / R) * m, y = (dy / R) * m, z = Math.sqrt(Math.max(1e-4, 1 - x * x - y * y));
      const X = x * C + y * S, Y = -x * S + y * C, q = Math.max(1e-3, Math.hypot(X, z)), ex = z / q, ez = -X / q, sx = -Y * (X / q), sz = -Y * (z / q);
      g.set([cover, x, y, z, (Math.atan2(X, z) / TAU + 1) * W, clamp((Math.asin(clamp(Y, -1, 1)) / Math.PI + 0.5) * H - 0.5, 0, H - 1.001), ex * C, ex * S, ez, sx * C - q * S, sx * S + q * C, sz], o);
    }
  }

  private light({ tone, east, north }: Skin, q: Lit): void {
    const { p, air, kinds: k4 } = q, out = this.img!.data, g = this.g, bend = Math.acos(2 * clamp(q.lit, 0.1, 0.93) - 1);
    const ax = 0.34 * k4[0] + 0.34 * k4[1] + k4[2] - k4[3], ay = k4[1] - k4[0], al = Math.hypot(ax, ay) || 1, lx = (Math.sin(bend) * ax) / al, ly = (Math.sin(bend) * ay) / al, lz = Math.cos(bend);
    const lamp = mixRgb(mixRgb(p[6], WHITE, 0.34), COPPER, 0.55 * k4[3]), night = mixRgb(air, p[6], 0.07), low = mixRgb(mixRgb(lamp, p[0], 0.62), [104, 100, 112], 0.4), high = mixRgb(lamp, WHITE, 0.12);
    const turn = (((6 * Math.sin(q.live * 0.012)) % W) + W) % W;
    for (let o = 0, k = 0; o < g.length; o += 12, k += 4) {
      const cover = g[o];
      if (!cover) { out[k + 3] = 0; continue; }
      const nz = g[o + 3], u = (g[o + 4] + turn) % W, v = g[o + 5], i0 = u | 0, j0 = v | 0, fu = u - i0, fv = v - j0, i1 = (i0 + 1) % W, r0 = j0 * W, r1 = r0 + W;
      const c0 = (1 - fu) * (1 - fv), c1 = fu * (1 - fv), c2 = (1 - fu) * fv, c3 = fu * fv, a = r0 + i0, b = r0 + i1, c = r1 + i0, d = r1 + i1;
      const t = tone[a] * c0 + tone[b] * c1 + tone[c] * c2 + tone[d] * c3, e = east[a] * c0 + east[b] * c1 + east[c] * c2 + east[d] * c3, n = north[a] * c0 + north[b] * c1 + north[c] * c2 + north[d] * c3;
      const face = g[o + 1] * lx + g[o + 2] * ly + nz * lz, sun = Math.max(0, face - 1.15 * (e * (g[o + 6] * lx + g[o + 7] * ly + g[o + 8] * lz) + n * (g[o + 9] * lx + g[o + 10] * ly + g[o + 11] * lz)));
      const day = Math.min(1.12, (sun / (sun + 0.55 * nz + 0.12)) * 1.42 * soft(-0.05, 0.12, face)), in_ = day > 1 ? 1 : day, more = day > 1 ? (day - 1) * 60 : 0;
      for (let i = 0; i < 3; i++) out[k + i] = night[i] + (low[i] + (high[i] - low[i]) * t - night[i]) * in_ + more;
      out[k + 3] = 255 * cover;
    }
    this.pic!.getContext('2d')!.putImageData(this.img!, 0, 0);
  }

  /** `fine` is how many pixels of the screen one pixel is. */
  paint(c: Ctx, x: number, y: number, r: number, q: Lit, fine: number): void {
    const size = 2 * Math.ceil(r * fine) + 2;
    if (!skin) { plainMoon(c, x, y, r, q.lit, q.p); this.since = q.live; return; }
    if (!this.pic || Math.abs(this.size - size) > 2) { this.measure(size); this.made = ''; }
    const key = [q.lit.toFixed(2), ...q.kinds.map((v) => Math.round(v * 40)), ...q.p.flat().map((v) => v >> 2), ...q.air.map((v) => v >> 2), Math.floor(q.live * 0.25)].join();
    if (key !== this.made && (!this.made || q.live - this.at > EVERY || q.live < this.at)) { this.light(skin, q); this.made = key; this.at = q.live; }
    const s = (r * this.size) / (this.size - 2), come = clamp((q.live - this.since) / 0.8);
    if (come < 1) plainMoon(c, x, y, r, q.lit, q.p);
    c.globalAlpha = come; c.drawImage(this.pic!, x - s, y - s, 2 * s, 2 * s); c.globalAlpha = 1;
  }
}

/** A flat disc that gets thinner: for the small still pictures, and for the moment before the ground is worked out. */
export function plainMoon(c: Ctx, x: number, y: number, r: number, lit: number, p: Palette): void {
  c.fillStyle = css(p[6], 0.14); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.fillStyle = css(mixRgb(p[6], WHITE, 0.25)); c.beginPath(); c.arc(x, y, r, -Math.PI / 2, Math.PI / 2); c.ellipse(x, y, r * Math.abs(2 * lit - 1), r, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5); c.fill();
}
const moons = new WeakMap<object, Moon>();
/** Every canvas keeps its own moon. */
export const moonOf = (c: Ctx): Moon => { let m = moons.get(c.canvas); if (!m) moons.set(c.canvas, m = new Moon()); return m; };
