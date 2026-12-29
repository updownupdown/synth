/**
 * Clouds, and what they say about the room: soft banks grow and climb with its size, high wisps come with the shimmer.
 * They are worked out once, as light and shade without colour (cloudforms.ts), and after that only drawn as pictures,
 * so a frame costs a handful of drawImage calls. Colours come from the land, light from the moon.
 *
 *   Banks   long low clouds seen from the side, thick below and lit along the top
 *   Wisps   thin high strands
 */
import { form, NAMES, type Raw } from './cloudforms';
import { css, mixRgb, type Palette, type Rgb } from './places';
import { hash } from './sow';

type Ctx = CanvasRenderingContext2D;
/** Makes an empty canvas. Set from outside so the pictures can also be made without a browser. */
export let blank = (w: number, h: number): HTMLCanvasElement => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const setBlank = (f: typeof blank): void => { blank = f; };

const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
const step = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** A cloud in the colours of a land. */
interface Dyed { of: Shape; key: string; el: HTMLCanvasElement }
let tray: HTMLCanvasElement | null = null;
/** Colours a cloud. Given the canvas it was drawn on before it uses that again, so a slow change of colour doesn't fill the memory. */
function dye(s: Shape, shade: Rgb, light: Rgb, much: number, el = blank(s.w, s.h)): HTMLCanvasElement {
  const c = el.getContext('2d')!;
  if (!tray || tray.width < s.w || tray.height < s.h) tray = blank(Math.max(s.w, tray?.width ?? 0), Math.max(s.h, tray?.height ?? 0));
  const t = tray, q = t.getContext('2d')!;
  c.globalAlpha = 1; c.clearRect(0, 0, el.width, el.height);
  const one = (m: HTMLCanvasElement, col: Rgb, a: number) => {
    q.globalCompositeOperation = 'copy'; q.drawImage(m, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = css(col); q.fillRect(0, 0, t.width, t.height);
    c.globalAlpha = a; c.drawImage(t, 0, 0, s.w, s.h, 0, 0, s.w, s.h);
  };
  one(s.mass, shade, 1); one(s.lit, light, much);
  return el;
}

// ---- the sky they stand in

/** The room decides them: `big` how large the banks are and how high they climb, `shine` how many wisps there are. */
export interface Air { w: number; line: number; live: number; drift: number; p: Palette; moon: { x: number; y: number; r: number }; room: { big: number; shine: number } }

/** A cloud without colour, as two pictures of see-through white. All views share them. */
interface Shape { mass: HTMLCanvasElement; lit: HTMLCanvasElement; w: number; h: number }
const shapes = new Map<string, Shape>();
function keep(name: string, raw: Raw): void {
  const put = (a: Raw['mass']) => { const el = blank(raw.w, raw.h), c = el.getContext('2d')!, d = c.createImageData(raw.w, raw.h); d.data.set(a); c.putImageData(d, 0, 0); return el; };
  shapes.set(name, { w: raw.w, h: raw.h, mass: put(raw.mass), lit: put(raw.lit) });
}
export const ready = (): boolean => shapes.size === NAMES.length;
let asked = false;
/** Has the clouds worked out, once. Until all are there the sky has none, and then they come in softly. */
export function askClouds(): void {
  if (asked) return;
  asked = true;
  const here = () => { const next = NAMES.find((n) => !shapes.has(n)); if (next) { keep(next, form(next)); setTimeout(here, 60); } };
  try {
    const w = new Worker(new URL('./clouds.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ name: string; raw: Raw }>) => keep(e.data.name, e.data.raw);
    w.onerror = here;
  } catch { here(); }
}
/** The same at once, for pictures made without a browser. */
export const makeClouds = (): void => NAMES.forEach((n) => { if (!shapes.has(n)) keep(n, form(n)); });

export class Clouds {
  private readonly dyed = new Map<string, Dyed>();
  private air: HTMLCanvasElement | null = null;
  private made = '';
  private at = -1e9;
  private since = 0;

  private coloured(key: string, s: Shape, shade: Rgb, light: Rgb, much: number): HTMLCanvasElement {
    const k = [shade, light].flat().map((v) => Math.round(v / 4)).join() + much, d = this.dyed.get(key);
    if (d && d.key === k && d.of === s) return d.el;
    const el = dye(s, shade, light, much, d?.of === s ? d.el : undefined); this.dyed.set(key, { of: s, key: k, el });
    return el;
  }

  /** Paints the clouds of a moment between the top of the picture and the horizon at `line`. */
  paint(c: Ctx, a: Air): void {
    const fine = a.w > 900 ? 1 : 1.5, W = Math.ceil(a.w * fine), H = Math.ceil(a.line * fine), key = `${W},${H},${a.p.flat().map((v) => v | 0).join()},${a.room.big.toFixed(3)},${a.room.shine.toFixed(3)}`;
    // they move a pixel or two in a second, so their layer is renewed ten times a second and simply shown in between
    if (!this.air || this.made !== key || a.live - this.at > 0.1 || a.live < this.at) {
      if (!this.air || this.air.width !== W || this.air.height !== H) this.air = blank(W, H);
      this.made = key; this.at = a.live;
      const q = this.air.getContext('2d')!;
      q.setTransform(fine, 0, 0, fine, 0, 0); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; q.clearRect(0, 0, a.w, a.line);
      this.wisps(q, a); this.banks(q, a);
      this.moonlight(q, a);
    }
    this.since ||= a.live || 0.001; // they come in over four seconds
    c.globalAlpha = clamp((a.live - this.since) / 4); c.drawImage(this.air, 0, 0, W, H, 0, 0, a.w, a.line); c.globalAlpha = 1;
  }

  /** Clouds near the moon catch its light, and thin out in front of it so its notes stay clear. */
  private moonlight(q: Ctx, a: Air): void {
    const { x, y, r } = a.moon, far = Math.max(a.w * 0.36, a.line * 0.75), light = mixRgb(a.p[6], a.p[1], 0.12);
    const g = q.createRadialGradient(x, y, r, x, y, far);
    g.addColorStop(0, css(light, 0.5)); g.addColorStop(0.35, css(light, 0.2)); g.addColorStop(1, css(light, 0));
    q.globalCompositeOperation = 'source-atop'; q.fillStyle = g; q.fillRect(0, 0, a.w, a.line);
    // where the sound shimmers, thin cloud round the moon turns to mother-of-pearl, as real cloud does
    const { shine } = a.room;
    if (shine > 0.03) {
      const o = q.createRadialGradient(x, y, r * 2, x, y, far * 0.95), hue: Rgb[] = [[255, 226, 196], [255, 176, 178], [196, 186, 255], [150, 220, 226], [198, 240, 190], [255, 206, 170], [246, 170, 200], [180, 190, 255]];
      hue.forEach((col, i) => o.addColorStop(i / hue.length, css(col, 0.2 * shine * (1 - 0.5 * (i / hue.length))))); o.addColorStop(1, css(hue[7], 0));
      q.fillStyle = o; q.fillRect(0, 0, a.w, a.line);
    }
    const h = q.createRadialGradient(x, y, r * 1.2, x, y, r * 5.4);
    h.addColorStop(0, 'rgba(0,0,0,.8)'); h.addColorStop(0.5, 'rgba(0,0,0,.62)'); h.addColorStop(1, 'rgba(0,0,0,0)');
    q.globalCompositeOperation = 'destination-out'; q.fillStyle = h; q.fillRect(x - r * 5.4, y - r * 5.4, r * 10.8, r * 10.8);
    q.globalCompositeOperation = 'source-over';
  }

  private banks(q: Ctx, a: Air): void {
    // three depths: near ones high, large and rare; far ones low, small and pale. A small room has only the low small ones.
    const { p, line } = a, slim = a.w < 640, { big } = a.room, grow = 0.58 + 0.6 * big;
    for (const [d, up, tall, alpha, pace, gap] of [[2, 0.93, 0.13, 0.5, 0.35, 0.62], [1, 0.72, 0.24, 0.62, 0.75, 1.05], [0, 0.4, 0.36, 0.5, 1.35, 1.9]] as const) {
      const there = d === 0 ? step(0.3, 0.6, big) : d === 1 ? step(0.02, 0.3, big) : 1;
      if (there < 0.01) continue;
      const high = Math.max(26, line * tall * grow * (slim ? 0.78 : 1)), wide = high * 3.64, every = Math.max(wide * 1.25, a.w * gap), off = a.live * pace * 1.6 + a.drift * 0.5 * pace;
      const air = mixRgb(p[0], p[1], clamp(up) ** 1.4), shade = mixRgb(mixRgb(air, p[2], 0.42 - d * 0.1), p[0], 0.12), light = mixRgb(p[1], p[6], 0.5 - d * 0.08);
      const n0 = Math.floor((off - wide) / every);
      for (let n = n0; n * every - off < a.w + wide; n++) {
        const id = Math.floor(hash(n, 40 + d) * 5), key = `b${id}`, s = shapes.get(key)!, el = this.coloured(`${key}.${d}`, s, shade, light, 0.92);
        const k = 0.75 + 0.5 * hash(n, 50 + d), x = n * every - off + hash(n, 60 + d) * every * 0.4, y = line * (up - (d === 2 ? 0.09 * (1 - big) : 0) + 0.1 * (hash(n, 70 + d) - 0.5));
        q.globalAlpha = there * alpha * (0.7 + 0.3 * hash(n, 80 + d));
        q.save(); q.translate(x + (wide * k) / 2, y); if (hash(n, 90 + d) > 0.5) q.scale(-1, 1);
        q.drawImage(el, (-wide * k) / 2, -high * k * 0.72, wide * k, high * k); q.restore();
      }
    }
    q.globalAlpha = 1;
  }

  private wisps(q: Ctx, a: Air): void {
    const { p, line } = a, slim = a.w < 640, light = mixRgb(p[1], p[6], 0.55), there = step(0.03, 0.75, a.room.shine);
    if (there < 0.01) return;
    for (const [d, up, tall, alpha, pace] of [[1, 0.66, 0.34, 0.34, 0.6], [0, 0.34, 0.6, 0.46, 1]] as const) {
      const high = line * tall * (slim ? 0.7 : 1), wide = high * 3.6, every = Math.max(wide * 1.05, a.w * 0.9), off = a.live * pace * 1.5 + a.drift * 0.5 * pace;
      for (let n = Math.floor((off - wide * 1.3) / every); n * every - off < a.w + wide * 0.3; n++) {
        const id = Math.floor(hash(n, 140 + d) * 4), key = `w${id}`, s = shapes.get(key)!, el = this.coloured(`${key}.${d}`, s, mixRgb(p[1], p[6], 0.25), light, 0.9);
        const k = 0.8 + 0.4 * hash(n, 150 + d);
        q.globalAlpha = there * alpha * (0.6 + 0.4 * hash(n, 180 + d));
        q.save(); q.translate(n * every - off + (wide * k) / 2, line * (up + 0.16 * (hash(n, 170 + d) - 0.5))); q.rotate(-0.09 + 0.1 * (hash(n, 175 + d) - 0.5));
        q.drawImage(el, (-wide * k) / 2, (-high * k) / 2, wide * k, high * k); q.restore();
      }
    }
    q.globalAlpha = 1;
  }

}

const on = new WeakMap<object, Clouds>();
/** Paints the clouds of a moment, once their shapes are ready. Every canvas keeps its own layer. */
export function paintClouds(c: Ctx, a: Air): void {
  if (!ready()) return;
  let q = on.get(c.canvas);
  if (!q) on.set(c.canvas, q = new Clouds());
  q.paint(c, a);
}
