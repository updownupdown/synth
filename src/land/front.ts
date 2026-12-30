/** What grows right in front of us: large, dark and low, so it stays out of the way. It passes faster than the land, and sways a little more after the harmony changes. */
import { css, mixRgb, type Palette } from './places';
import { CATHEDRAL, CLARINET, FELT, ORBITAL, ORGAN, SALON, SUNLIT, VAULT, type SceneView } from './scene';
import { hash } from './sow';

type Ctx = CanvasRenderingContext2D;
type Plant = 'grass' | 'reed' | 'wheat' | 'blade' | 'twig' | 'bloom';
const kits = (): Record<number, Plant[]> => ({ [CATHEDRAL]: ['grass', 'twig', 'grass', 'bloom'], [ORBITAL]: ['blade', 'grass', 'blade'], [FELT]: ['grass', 'twig', 'grass', 'grass'], [CLARINET]: ['reed', 'reed', 'grass'], [SUNLIT]: ['bloom', 'grass', 'wheat', 'bloom'], [VAULT]: ['twig', 'grass', 'blade'], [ORGAN]: ['grass', 'reed', 'grass'], [SALON]: ['wheat', 'wheat', 'grass'] });
/** How much faster than the land it passes. */
const FAST = 2.1;
/** What each plant is, settled when it comes into view, so none turns into another while we look. */
const known = new WeakMap<object, Map<number, Plant>>();

export function inFront(c: Ctx, v: SceneView, p: Palette, w: number[]): void {
  const slip = v.drift * v.speed * FAST, unit = v.size * 2.05, every = 25 * unit, foot = v.h - 4, ink = css(mixRgb(p[5], [0, 0, 0], 0.5));
  let plants = known.get(c.canvas); if (!plants) known.set(c.canvas, plants = new Map());
  c.fillStyle = ink; c.strokeStyle = ink; c.lineCap = 'round'; c.globalAlpha = 1;
  // the bank they grow on, never quite down to the edge, where the controls begin
  const bank = (x: number) => foot - (4.5 + 3.2 * Math.sin(((x + slip) / (90 * unit)) * 2 + 1) + 1.3 * Math.sin((x + slip) / (31 * unit))) * unit;
  c.beginPath(); c.moveTo(-4, v.h + 2); for (let x = -4; x <= v.w + 12; x += 12) c.lineTo(x, bank(x)); c.lineTo(v.w + 12, v.h + 2); c.fill();
  const first = Math.floor((slip - 40 * unit) / every), last = Math.ceil((slip + v.w + 40 * unit) / every);
  for (const n of plants.keys()) if (n < first || n > last) plants.delete(n);
  for (let n = first; n <= last; n++) {
    if ((((n + Math.floor(3 * hash(Math.floor(n / 5), 81))) % 5) + 5) % 5 > 2) continue; // clumps, and gaps between them
    const r = (k: number) => hash(n * 3.7, k), x = (n + r(1)) * every - slip, y = bank(x) + 2 * unit, z = unit * (0.75 + 0.6 * r(2)), wind = 0.5 + 0.9 * (v.stir ?? 0.2);
    let kind = plants.get(n); if (!kind) { const kit = kits()[w.indexOf(Math.max(...w))]; plants.set(n, kind = kit[Math.floor(r(3) * kit.length)]); }
    const sway = (h: number, k: number) => wind * h * 0.07 * Math.sin(v.live * (0.7 + 0.3 * r(k)) + n + k);
    /** One stem: where it stands beside the middle, its height, how far it leans and half its width. Gives back its tip. */
    const stem = (a: number, h: number, lean: number, half: number, k: number): [number, number] => {
      const l = lean + sway(h, k), X = x + (a + l) * z, Y = y - h * z, m = x + (a + l * 0.25) * z, my = y - h * 0.6 * z;
      c.beginPath(); c.moveTo(x + (a - half) * z, y); c.quadraticCurveTo(m - half * z, my, X, Y); c.quadraticCurveTo(m + half * z, my, x + (a + half) * z, y); c.fill();
      return [X, Y];
    };
    const leaf = (lx: number, ly: number, a: number, b: number, turn: number) => { c.beginPath(); c.ellipse(lx, ly, a * z, b * z, turn, 0, 7); c.fill(); };
    if (kind === 'grass') for (let i = 0; i < 7; i++) stem((i - 3) * 2.2, 11 + 13 * r(i + 10), (r(i + 20) - 0.45) * 13, 0.55, i + 30);
    else if (kind === 'reed') for (let i = 0; i < 5; i++) {
      const [X, Y] = stem((i - 2) * 4, 17 + 15 * r(i + 10), (r(i + 20) - 0.4) * 7, 0.5, i + 30);
      if (r(i + 40) > 0.4) { c.lineWidth = 2.3 * z; c.beginPath(); c.moveTo(X, Y + z); c.lineTo(X - 0.3 * z, Y + 7 * z); c.stroke(); }
    } else if (kind === 'wheat') for (let i = 0; i < 6; i++) {
      const [X, Y] = stem((i - 2.5) * 3.2, 15 + 9 * r(i + 10), 3 + 5 * r(i + 20), 0.4, i + 30);
      for (let j = 0; j < 4; j++) for (const s of [-1, 1]) leaf(X + (s * 0.9 - 0.5 * j) * z, Y + j * 1.9 * z, 0.75, 1.5, s * 0.5);
    } else if (kind === 'bloom') {
      for (let i = 0; i < 4; i++) { const [X, Y] = stem((i - 1.5) * 4.4, 13 + 12 * r(i + 10), (r(i + 20) - 0.5) * 7, 0.42, i + 30); for (let j = 0; j < 5; j++) { const u = j * 1.2566 + r(i); leaf(X + Math.cos(u) * 1.8 * z, Y + Math.sin(u) * 1.5 * z, 1.35, 1.2, 0); } }
      for (let i = 0; i < 4; i++) stem((i - 1.5) * 4, 7 + 6 * r(i + 50), (r(i + 55) - 0.5) * 9, 0.6, i + 60);
    } else if (kind === 'twig') {
      const h = 22 + 8 * r(5);
      for (let i = 0; i < 3; i++) {
        const hh = h * (0.7 + 0.3 * r(i + 10)), a = (i - 1) * 1.4, l = (i - 1) * 8 + 3 * r(i + 20), [X] = stem(a, hh, l, 0.5, i + 30), m = X - x - a * z; // leaves sit along the same curve
        for (let j = 0; j < 7; j++) { const u = 0.25 + j * 0.11, q = 1 - u, s = j % 2 ? 1 : -1; leaf(x + a * z + m * (u * u + 0.5 * u * q) + s * 1.9 * z, y - hh * z * (u * u + 1.2 * u * q) - 0.7 * z, 1.9, 0.95, s * -0.5); }
      }
    } else for (let i = 0; i < 6; i++) stem((i - 2.5) * 1.2, (15 + 11 * r(i + 10)) * (1 - 0.05 * (i - 2.5) ** 2), (i - 2.5) * 6 + (r(i + 20) - 0.5) * 5, 1.5, i + 30);
  }
}
