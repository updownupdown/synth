/** The line that marks a moment on the land. Where it crosses a hill it says who plays there. */
import { PATHS } from '../ui/icons';
import type { Players } from './players';
import { edgeOf, heightOf, type SceneView } from './scene';

const INK = ['#d3e4dc', '#f6f0e4', '#f6f0e4', '#e3d9f3']; // none is gold: gold is the home chord
const shapes = new Map<string, Path2D>();
const shape = (name: keyof typeof PATHS): Path2D => { let p = shapes.get(name); if (!p) shapes.set(name, p = new Path2D(PATHS[name])); return p; };

/** `strong` is 1 for now and less for a moment being looked at. */
export function paintBar(c: CanvasRenderingContext2D, v: SceneView, players: Players, x: number, strong: number, names = true): void {
  const t = v.t + (x - v.now) / v.speed, r = v.h < 420 ? 11 : 14, gap = r * 2 + 2, at = INK.map((_, k) => edgeOf(v, k, t));
  // the line comes out of the sky and sinks into the ground
  const top = heightOf(v, 72) - v.px * 9, low = v.floor + v.px * 5, fade = c.createLinearGradient(0, top, 0, low);
  for (const [p, a] of [[0, 0], [0.22, 0.8], [0.8, 0.8], [1, 0]]) fade.addColorStop(p, `rgba(255,250,240,${a})`);
  c.globalAlpha = strong; c.strokeStyle = fade; c.lineWidth = strong < 1 ? 1.2 : 1.8;
  c.beginPath(); c.moveTo(x, top); c.lineTo(x, low); c.stroke();
  c.globalAlpha = 1;
  if (!names) return;
  const who = INK.map((_, k) => players.who(k, t)), on = [0, 1, 2, 3].filter((k) => who[k]);
  for (let n = 0; n < 6; n++) for (let i = 0; i + 1 < on.length; i++) { const over = gap - (at[on[i]] - at[on[i + 1]]); if (over > 0) { at[on[i]] += over / 2; at[on[i + 1]] -= over / 2; } }
  c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = `500 ${v.h < 420 ? 11.5 : 13}px "Outfit Variable", system-ui, sans-serif`; c.lineCap = 'round'; c.lineJoin = 'round';
  for (const k of on) {
    const p = who[k]!, y = at[k], left = x + r + 18 + c.measureText(p.name).width > v.w, a = strong * Math.min(1, 0.55 + 0.6 * players.loud(k, t));
    // the name sits beside its icon on one dark plate, so the hill's own line never runs through it
    const text = c.measureText(p.name).width, h = r * 0.82, far = r + 7 + text + 9, from = left ? x - far : x, plate = new Path2D();
    plate.roundRect(from, y - h, far, h * 2, h);
    c.globalAlpha = strong; c.fillStyle = 'rgba(18,16,26,.78)'; c.fill(plate);
    c.fillStyle = 'rgb(18,16,26)'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    c.globalAlpha = a; c.strokeStyle = INK[k]; c.lineWidth = 1.4; c.stroke();
    const z = (r * 1.45) / 24;
    c.save(); c.translate(x - 12 * z, y - 12 * z); c.scale(z, z); c.lineWidth = 1.45 / z; c.stroke(shape(p.icon)); c.restore();
    c.textAlign = left ? 'right' : 'left'; c.fillStyle = INK[k];
    c.fillText(p.name, left ? x - r - 7 : x + r + 7, y + 0.5);
  }
  c.globalAlpha = 1;
}
