/**
 * The moon's light on the land: it lies below the moon, brightest along the tops of the hills, and is lost to both sides
 * and further down each hill. There is no glow round the moon itself. How strong it is James chose on a slider.
 */
import { blank } from './canvas';
import { css, mixRgb, paletteOf, type Palette, type Rgb } from './places';
import { clamp, edgeOf, type SceneView } from './scene';

type Ctx = CanvasRenderingContext2D;
const STRENGTH = 0.25;
/** How far down each hill it reaches, in semitones, and how bright it is along the top. */
const DEEP = [13.5, 9.9, 9, 8.1], TOP = 0.41;
/** The moon's own colour, a little cooler. */
const silver = (p: Palette): Rgb => mixRgb(p[6], [205, 220, 255], 0.45);
/** Weaker with a thin moon and under a bright sky. */
function strengthOf(v: SceneView): number {
  const sky = paletteOf(v.biome(v.t))[1], day = (0.3 * sky[0] + 0.59 * sky[1] + 0.11 * sky[2]) / 255;
  return 1.5 * STRENGTH * (1 - 0.55 * clamp(v.away / 5)) * (1.25 - 0.75 * day);
}
const reach = (v: SceneView): number => Math.max(150, Math.min(v.w * 0.3, 260));
/** How much of the light arrives this far from the moon. */
const fall = (v: SceneView, off: number): number => Math.exp(-((off / reach(v)) ** 2));

/** The light of one hill on a stretch of land that will be kept: thin layers on top of each other, so it has no lower edge. */
export function lightOnto(c: Ctx, v: SceneView, k: number, tAt: (x: number) => number, p: Palette): void {
  const l: Array<[number, number]> = [], n = 26;
  for (let x = -6; x <= v.w + 6; x += 6) l.push([x, edgeOf(v, k, tAt(x))]);
  c.globalAlpha = 1; c.fillStyle = css(silver(p), 1 - (1 - TOP) ** (1 / n));
  for (let j = 1; j <= n; j++) {
    const d = DEEP[k] * v.px * (j / n) ** 1.5, q = new Path2D();
    l.forEach(([x, y], i) => q[i ? 'lineTo' : 'moveTo'](x, y));
    for (let i = l.length - 1; i >= 0; i--) q.lineTo(l[i][0], l[i][1] + d);
    q.closePath(); c.fill(q);
  }
}
/** The same at once onto the screen, in narrow columns, for land that is changing. */
export function lightNow(c: Ctx, v: SceneView, k: number, tAt: (x: number) => number, p: Palette): void {
  const deep = DEEP[k] * v.px, one = TOP * Math.min(1, strengthOf(v)), far = reach(v) * 1.8, d = v.dpr ?? 1, wide = Math.round(10 * d) / d, col = silver(p); // whole pixels, so no seams show
  let x = Math.max(0, Math.floor((v.now - far) / wide)) * wide, y = edgeOf(v, k, tAt(x));
  for (; x < Math.min(v.w, v.now + far); x += wide) {
    const to = edgeOf(v, k, tAt(x + wide)), top = (y + to) / 2, a = one * fall(v, x + wide / 2 - v.now), g = c.createLinearGradient(0, top, 0, top + deep);
    for (const u of [0, 0.1, 0.3, 0.6, 1]) g.addColorStop(u, css(col, a * (1 - u ** (2 / 3))));
    c.fillStyle = g; c.beginPath(); c.moveTo(x, y); c.lineTo(x + wide, to); c.lineTo(x + wide, top + deep); c.lineTo(x, top + deep); c.fill();
    y = to;
  }
}

/** The light on land that lies still. It is made anew when the land has slid a few pixels, and slides along in between. */
export class Moonlight {
  /** The whole kept stretch, and the part on the screen as bright as the moon makes it. At most one pixel to one of ours: light has no sharp edges. */
  private all: HTMLCanvasElement | null = null;
  private part: HTMLCanvasElement | null = null;
  private of = '';
  private at = 0;
  private scale = 1;
  /** An empty stretch to paint on. */
  fresh(w: number, h: number, top: number, s: number): Ctx {
    this.scale = Math.min(1, s); this.of = '';
    const W = Math.ceil(w * this.scale), H = Math.ceil(h * this.scale);
    if (this.all?.width !== W || this.all.height !== H) this.all = blank(W, H);
    const q = this.all.getContext('2d')!;
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; q.clearRect(0, 0, W, H); q.setTransform(this.scale, 0, 0, this.scale, 0, -top * this.scale);
    return q;
  }
  show(c: Ctx, v: SceneView, off: number, top: number, high: number): void {
    const s = this.scale, w = Math.ceil((v.w + 4) * s), h = Math.ceil(high * s), of = [w, h, v.now].join();
    if (!this.part || this.part.width !== w || this.part.height !== h) { this.part = blank(w, h); this.of = ''; }
    if (this.of !== of || off < this.at || off - this.at > 3) {
      this.of = of; this.at = off;
      const q = this.part.getContext('2d')!, g = q.createLinearGradient(0, 0, w, 0);
      for (let i = 0; i <= 40; i++) g.addColorStop(i / 40, `rgba(0,0,0,${fall(v, (i / 40) * (v.w + 4) - v.now).toFixed(4)})`);
      q.globalCompositeOperation = 'copy'; q.drawImage(this.all!, off * s, 0, w, h, 0, 0, w, h);
      q.globalCompositeOperation = 'destination-in'; q.fillStyle = g; q.fillRect(0, 0, w, h);
    }
    const was = c.globalAlpha; c.globalAlpha = Math.min(1, strengthOf(v));
    c.drawImage(this.part, (off - this.at) * s, 0, v.w * s, high * s, 0, top, v.w, high); c.globalAlpha = was;
  }
}
