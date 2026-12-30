/**
 * What the things on the land look like: flat shapes in the colour of the hill they stand on. The seed decides the version,
 * so two oaks are never the same oak. Everything is drawn in small units (a house is 20 wide), upright, with its feet on the slope.
 */
import { css, type Rgb } from './places';
import { hash, type Kind } from './sow';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
type Line = Array<[number, number]>;
/** `foot` is the ground under a point beside the middle, `light` the colour of a window, or null where none is lit. */
export interface Spot { x: number; z: number; seed: number; foot: (a: number) => number; light: Rgb | null }

/** Things that lie on the face of a hill and are painted after it. */
export const LYING = new Set<Kind>(['pool', 'path']);

export function stand(c: Ctx, kind: Kind, { x, z, seed, foot, light }: Spot): void {
  const ink = c.fillStyle, r = (k: number) => hash(seed * 91, k), y = foot(0), m = r(90) > 0.5 ? 1 : -1; // half of them look the other way
  const X = (a: number) => x + a * m * z, Y = (h: number) => y - h * z, G = (a: number) => foot(a * m);
  /** A body from the ground up: its feet follow the slope and run on below it. */
  const wall = (a: number, b: number, top: Line) => { c.beginPath(); c.moveTo(X(a), G(a) + 5 * z); for (const [q, h] of top) c.lineTo(X(q), Y(h)); c.lineTo(X(b), G(b) + 5 * z); c.closePath(); c.fill(); };
  const shape = (l: Line) => { c.beginPath(); l.forEach(([a, h], i) => c[i ? 'lineTo' : 'moveTo'](X(a), Y(h))); c.closePath(); c.fill(); };
  /** A stem that starts at the ground under `a`. */
  const blade = (a: number, h: number, lean: number, w: number) => { const f = G(a); c.lineWidth = w * z; c.beginPath(); c.moveTo(X(a), f + 2 * z); c.quadraticCurveTo(X(a + lean * 0.2), f - h * 0.6 * z, X(a + lean), f - h * z); c.stroke(); };
  const limb = (a: number, h: number, a2: number, h2: number, w: number, bend = 0) => { c.lineWidth = w * z; c.beginPath(); c.moveTo(X(a), Y(h)); c.quadraticCurveTo(X((a + a2) / 2 + bend), Y((h + h2) / 2), X(a2), Y(h2)); c.stroke(); };
  /** Round heads that grow into one another, filled as one. */
  const heads = (l: Array<[number, number, number, number]>) => { c.beginPath(); for (const [a, h, w, t] of l) { c.moveTo(X(a) + w * z, Y(h)); c.ellipse(X(a), Y(h), w * z, t * z, 0, 0, TAU); } c.fill(); };
  /** A crown of leaves, `w` and `t` to each side of its middle, uneven at the edge and flatter below. */
  const crown = (a: number, h: number, w: number, t: number, n: number, k: number) => heads([[a, h, w * 0.74, t * 0.74], ...Array.from({ length: n }, (_, i): [number, number, number, number] => {
    const u = ((i + 0.7 * r(k + i)) / n) * TAU, s = 0.3 + 0.2 * r(k + i + 20), up = Math.sin(u); return [a + Math.cos(u) * w * (1 - s), h + up * t * (up < 0 ? 0.42 : 1 - s), w * s, t * s * 1.05];
  })]);
  const lit = (a: number, h: number, w: number, t: number) => { if (!light) return; c.fillStyle = css(light, 0.82); c.fillRect(X(a) - (w / 2) * z, Y(h + t / 2), w * z, t * z); c.fillStyle = ink; };
  c.strokeStyle = ink; c.lineCap = 'round'; c.lineJoin = 'round';
  switch (kind) {
    // ---- low
    case 'grass': for (let i = 0, n = 4 + Math.floor(r(1) * 5); i < n; i++) blade((i - n / 2) * 2.1 + r(i), 3 + r(i + 9) * 6, (r(i + 20) - 0.4) * 5, 0.9); break;
    case 'wheat': for (let i = 0, n = 5 + Math.floor(r(1) * 6); i < n; i++) { const a = (i - n / 2) * 2.4 + r(i + 30), h = 7 + r(i + 9) * 6, l = 2 + r(i + 20) * 3; blade(a, h, l, 0.8); c.lineWidth = 1.9 * z; c.beginPath(); c.moveTo(X(a + l), G(a) - h * z); c.lineTo(X(a + l + 0.7), G(a) - (h + 2.6) * z); c.stroke(); } break;
    case 'reeds': for (let i = 0, n = 3 + Math.floor(r(1) * 4); i < n; i++) { const a = (i - n / 2) * 3.4 + r(i) * 3, h = 9 + r(i + 9) * 16, l = (r(i + 20) - 0.35) * 7; blade(a, h, l, 1); if (r(i + 40) > 0.45) { c.lineWidth = 2.4 * z; c.beginPath(); c.moveTo(X(a + l), G(a) - h * z); c.lineTo(X(a + l * 0.86), G(a) - (h - 5) * z); c.stroke(); } } break;
    case 'fern': for (let i = 0, n = 4 + Math.floor(r(1) * 3); i < n; i++) { const l = ((i + 0.5) / n - 0.5) * 20 + (r(i + 9) - 0.5) * 3; blade(0, 9 - Math.abs(l) * 0.55 + r(i + 20) * 2, l, 1.2); } break;
    case 'flowers': for (let i = 0, n = 3 + Math.floor(r(1) * 4); i < n; i++) { const a = (i - n / 2) * 3.2 + r(i) * 2.4, h = 4 + r(i + 9) * 6, l = (r(i + 20) - 0.5) * 3; blade(a, h, l, 0.8); if (light) c.fillStyle = css(light, 0.5); c.beginPath(); c.arc(X(a + l), G(a) - h * z, 1.1 * z, 0, TAU); c.fill(); c.fillStyle = ink; } break;
    case 'shrub': { const w = 5 + 4 * r(1), t = 4 + 2.6 * r(2); wall(-w * 0.9, w * 0.9, [[-w * 0.8, 1.5], [w * 0.8, 1.5]]); heads([[-w * 0.5, t * 0.55, w * 0.6, t * 0.6], [w * 0.25, t * 0.8, w * 0.62, t * 0.72], [w * 0.75, t * 0.4, w * 0.4, t * 0.5]]); break; }
    case 'stone': { const w = 4 + 3 * r(1), h = 3 + 4 * r(2); wall(-w, w, [[-w * 0.92, h * 0.45], [-w * (0.2 + 0.4 * r(3)), h], [w * (0.2 + 0.3 * r(4)), h * (0.75 + 0.2 * r(5))], [w * 0.9, h * 0.3]]); break; }
    case 'log': { const w = 7 + 4 * r(1); c.lineWidth = 3.4 * z; c.beginPath(); c.moveTo(X(-w), G(-w) - 1.2 * z); c.lineTo(X(w), G(w) - 1.5 * z); c.stroke(); blade(w * 0.3, 6, 2, 0.9); if (r(2) > 0.5) blade(-w * 0.5, 4.6, -1.6, 0.8); break; }
    case 'stump': wall(-2.4, 2.6, [[-1.7, 4], [-0.4, 3.4], [0.6, 5], [1.7, 3.8]]); break;
    case 'mushrooms': for (let i = 0, n = 2 + Math.floor(r(1) * 3); i < n; i++) { const a = (i - (n - 1) / 2) * 4.6 + r(i + 5), h = 3.4 + 5 * r(i + 9), w = 1.9 + 1.2 * r(i + 15); blade(a, h, 0.4, 1.1); c.beginPath(); c.arc(X(a + 0.4), G(a) - (h - 0.6) * z, w * z, Math.PI, TAU); c.fill(); } break;
    // ---- trees
    case 'sapling': { const h = 11 + 7 * r(1), l = (r(2) - 0.5) * 3; blade(0, h * 0.8, l * 0.8, 0.9); heads([[l, h * 0.7, 2.1 + r(3), h * 0.27], [l - 1.2, h * 0.6, 1.8, h * 0.17], [l + 1.1, h * 0.56 + 2 * r(4), 1.7, h * 0.15]]); break; }
    case 'oak': { const w = 11 + 4 * r(1), h = 13 + 4 * r(2); wall(-1.9, 1.9, [[-1.1, h * 0.7], [1.1, h * 0.7]]); limb(0, h * 0.4, -w * 0.5, h * 0.95, 1.4, -1); limb(0, h * 0.46, w * 0.45, h, 1.3, 1); crown((r(3) - 0.5) * 3, h + 1.5, w, 7.5 + 2.5 * r(4), 7, 30); break; }
    case 'elm': { const h = 23 + 8 * r(1), l = (r(2) - 0.5) * 4, w = 7 + 2.4 * r(3); blade(0, h * 0.7, l * 0.6, 1.7); limb(l * 0.4, h * 0.45, l - w * 0.5, h * 0.75, 1.1); limb(l * 0.4, h * 0.42, l + w * 0.5, h * 0.72, 1.1); crown(l, h * 0.8, w, h * 0.22, 7, 30); crown(l - 2 + 4 * r(4), h * 0.62, w * 0.66, h * 0.13, 5, 50); break; }
    case 'birch': for (let i = 0, n = 1 + Math.floor(r(1) * 2.6); i < n; i++) { const a = (i - (n - 1) / 2) * 5, h = 20 + 8 * r(i + 3), l = a * 0.5 + (r(i + 6) - 0.5) * 3; blade(a, h * 0.85, l, 0.9); crown(a + l * 0.8, h * 0.68, 3.4 + 1.3 * r(i + 9), h * 0.32, 6, 30 + 7 * i); } break;
    case 'olive': { const h = 9 + 5 * r(1), l = (r(2) - 0.5) * 6, w = 4.4 + 1.8 * r(3); limb(-0.5, -2, l * 0.5, h * 0.62, 2.4, 1.4); limb(l * 0.3, h * 0.42, l + 6, h * 0.95, 1.4, 1); limb(l * 0.3, h * 0.42, l - 6, h * 0.85, 1.4, -1); crown(l + 5.5, h + 3 * r(4), w + 0.8, 4, 6, 30); crown(l - 5.5, h + 3 * r(5) - 1, w, 3.6, 6, 45); crown(l * 0.6, h + 2.6, w + 1, 4.4, 6, 60); break; }
    case 'umbrella': { const h = 20 + 8 * r(1), l = (r(2) - 0.5) * 7, w = 9 + 4 * r(3); blade(0, h, l, 1.5); limb(l * 0.75, h * 0.78, l - w * 0.55, h, 1); limb(l * 0.75, h * 0.8, l + w * 0.5, h + 0.5, 1); heads([[l, h + 1.6, w, 2.9], [l - w * 0.38, h + 3, w * 0.45, 2.6], [l + w * 0.3, h + 3.4, w * 0.52, 2.9]]); break; }
    case 'pine': { // tiers of hanging boughs, ragged, some with a bare foot or a lost top
      const h = 21 + 15 * r(1), w = h * (0.17 + 0.09 * r(2)), n = 4 + Math.floor(h / 7), low = 2.5 + 4 * r(3); wall(-0.9, 0.9, [[-0.6, low + 4], [0.6, low + 4]]);
      const side = (s: number): Line => Array.from({ length: n }, (_, i) => { const u = i / n, q = w * (1 - u) ** 0.85 * (0.8 + 0.4 * hash(seed * 57 + s, i)), at = low + (h - low) * u; return [[s * q, at - 0.7], [s * q * 0.42, at + (h - low) / n * 0.8]] as Line; }).flat();
      shape([...side(-1), [0, r(4) > 0.9 ? h * 0.93 : h], ...side(1).reverse()]); break;
    }
    case 'scots': { const h = 25 + 9 * r(1), l = (r(2) - 0.5) * 7; blade(0, h * 0.96, l, 1.5); for (let i = 0, n = 3 + Math.floor(r(3) * 2); i < n; i++) { const u = 0.56 + (0.42 * i) / (n - 1), d = (i % 2 ? 1 : -1) * (6.5 * (1.1 - u) + 1.6) * (0.8 + 0.5 * r(i + 5)), w = 4 + 3 * (1.2 - u) + 1.6 * r(i + 8); limb(l * u * u, h * (u - 0.07), l * u * u + d, h * u, 0.9); heads([[l * u * u + d, h * u + 0.6, w, 1.9], [l * u * u + d * 0.7, h * u + 1.8, w * 0.62, 1.9]]); } break; }
    case 'cypress': case 'poplar': { // a flame or a column, now and then with a second tip
      const tall = kind === 'poplar', h = (tall ? 24 : 18) + 13 * r(1), w = h * (tall ? 0.05 + 0.025 * r(2) : 0.07 + 0.04 * r(2)), l = (r(3) - 0.5) * 2.4, fat = 0.1 + 0.24 * r(4);
      wall(-0.9, 0.9, [[-0.7, 4], [0.7, 4]]); c.beginPath(); c.moveTo(X(-w * 0.45), Y(1.6)); c.bezierCurveTo(X(-w * 1.9), Y(h * fat), X(-w + l * 0.5), Y(h * 0.72), X(l), Y(h)); c.bezierCurveTo(X(w * 1.1 + l * 0.5), Y(h * 0.7), X(w * 1.9), Y(h * (fat + 0.04)), X(w * 0.45), Y(1.6)); c.closePath(); c.fill();
      if (r(5) > 0.72) { c.beginPath(); c.moveTo(X(w * 0.3), Y(h * 0.3)); c.bezierCurveTo(X(w * 0.2), Y(h * 0.6), X(w * 1.1), Y(h * 0.7), X(w * 1.35), Y(h * (0.78 + 0.1 * r(6)))); c.bezierCurveTo(X(w * 1.9), Y(h * 0.6), X(w * 1.6), Y(h * 0.4), X(w * 0.3), Y(h * 0.3)); c.fill(); } break;
    }
    case 'willow': { // long twigs that hang from a round crown almost to the ground, parted where the trunk is
      const h = 18 + 6 * r(1), w = 10 + 3.5 * r(2), l = (r(3) - 0.5) * 3; blade(0, h * 0.75, l, 2.6); crown(l, h * 0.8, w * 0.8, h * 0.22, 6, 30);
      for (let i = 0, n = 11; i < n; i++) { const u = (i / (n - 1)) * 2 - 1, a = l + u * w * 1.06, low = h * (0.1 + 0.3 * r(i + 5) + 0.34 * Math.max(0, 1 - Math.abs(u) * 2.4)); c.beginPath(); c.moveTo(X(l + u * w * 0.5), Y(h * 0.96)); c.bezierCurveTo(X(a * 1.02), Y(h * 0.92), X(a + u), Y(h * 0.6), X(a), Y(low)); c.bezierCurveTo(X(a - 1.7 * Math.sign(u || 1)), Y(h * 0.5), X(l + u * w * 0.62), Y(h * 0.7), X(l + u * w * 0.3), Y(h * 0.7)); c.closePath(); c.fill(); } break;
    }
    case 'palm': for (let i = 0, n = r(1) > 0.6 ? 2 : 1; i < n; i++) { const h = (20 + 9 * r(i + 2)) * (i ? 0.72 : 1), l = (i ? -1 : 1) * (3 + 6 * r(i + 4)); blade(i * 2, h, l, 1.5); const tx = X(i * 2 + l), ty = G(i * 2) - h * z; for (let j = 0; j < 8; j++) { const u = Math.PI * (-0.12 + (1.24 * (j + 0.35 * r(j + 10))) / 7.35), s = 8 + 2.6 * r(j + 20), ex = tx + Math.cos(u) * s * z, ey = ty - (Math.sin(u) * s * 0.62 - 3.4 * Math.abs(Math.cos(u))) * z, qx = tx + Math.cos(u) * s * 0.55 * z, qy = ty - (Math.sin(u) * s * 0.95 + 2.2) * z; c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(qx, qy - 1.1 * z, ex, ey); c.quadraticCurveTo(qx, qy + 1.5 * z, tx, ty); c.fill(); } } break;
    case 'bare': { // forks and forks again
      const h = 13 + 9 * r(1); let k = 5; c.lineCap = 'round';
      const grow = (a: number, b: number, u: number, s: number, w: number, deep: number) => { const e = a + Math.sin(u) * s, f = b + Math.cos(u) * s; limb(a, b, e, f, w, (r(k++) - 0.5) * s * 0.3); if (deep) for (const d of deep > 2 && r(k + 40) > 0.6 ? [-0.62, 0.05, 0.6] : [-0.5, 0.45]) grow(e, f, u + d + (r(k++) - 0.5) * 0.5, s * (0.58 + 0.2 * r(k++)), w * 0.62, deep - 1); };
      limb(0, -2, 0, 1, 1.9); grow(0, 0, (r(2) - 0.5) * 0.3, h * 0.5, 1.7, 3); break;
    }
    case 'snag': { const h = 11 + 8 * r(1), l = (r(2) - 0.5) * 4; blade(0, h, l, 1.8); limb(l * 0.4, h * 0.6, l * 0.4 + 5, h * 0.82, 0.9, 1); limb(l * 0.25, h * 0.42, l * 0.25 - 3.6, h * 0.56, 0.8, -0.6); break; }
    // ---- built
    case 'house': {
      const v = Math.floor(r(1) * 4);
      if (v === 0) { wall(-10, 10, [[-10, 9], [-11.5, 8.6], [-5, 16.5], [5, 16.5], [11.5, 8.6], [10, 9]]); wall(4, 6.6, [[4, 20], [6.6, 20]]); lit(-3, 5.4, 2.6, 3); } // a cottage
      else if (v === 1) { wall(-16, 9, [[-16, 7.5], [-17.2, 7], [-13, 13], [6, 13], [10.2, 7], [9, 7.5]]); wall(8.4, 17, [[8.4, 8], [9, 9.5], [13, 13.6], [18, 8], [17, 8.4]]); wall(-9, -6.8, [[-9, 16.4], [-6.8, 16.4]]); lit(-8, 4.6, 2.4, 2.6); if (r(2) > 0.5) lit(2, 4.6, 2.4, 2.6); } // a long farm
      else if (v === 2) { wall(-6.5, 6.5, [[-6.5, 15], [-7.8, 14.4], [0, 23], [7.8, 14.4], [6.5, 15]]); wall(-14, -6, [[-14, 6.4], [-14.8, 6], [-6, 11.3]]); wall(2.6, 4.8, [[2.6, 24], [4.8, 24]]); lit(0, 11.4, 2.2, 2.8); if (r(2) > 0.5) lit(-10, 3.6, 2.2, 2.2); } // tall with a shed
      else { wall(-8, 8, [[-8, 6], [-10, 4.8], [0, 14.6], [10, 4.8], [8, 6]]); wall(-6, -4, [[-6, 14.6], [-4, 14.6]]); lit(1.6, 4.6, 2.4, 2.6); } // a cabin
      break;
    }
    case 'barn': wall(-9, 9, [[-9, 9], [-10, 8.4], [-6.6, 14], [0, 17], [6.6, 14], [10, 8.4], [9, 9]]); if (r(1) > 0.4) wall(12, 17, [[12, 17], [12.6, 19], [14.5, 20], [16.4, 19], [17, 17]]); break;
    case 'chapel': if (r(1) > 0.5) { wall(-12, 5, [[-12, 10.5], [-4, 16.5], [5, 12]]); wall(4.5, 11, [[4.5, 19], [7.8, 31], [11, 19]]); lit(-4, 6, 1.8, 3.6); } else { wall(-7, 7, [[-7, 10], [-8, 9.4], [0, 18], [8, 9.4], [7, 10]]); wall(-1.8, 1.8, [[-1.8, 19], [-1.8, 22], [0, 25], [1.8, 22], [1.8, 19]]); lit(0, 7, 2, 4); } break;
    case 'windmill': { wall(-4.6, 4.6, [[-3, 18], [-2.4, 20.4], [0, 21.8], [2.4, 20.4], [3, 18]]); const u = r(1) * 1.5; for (let i = 0; i < 4; i++) { const q = u + (i * TAU) / 4, s = Math.sin(q), o = Math.cos(q); limb(0, 18.6, s * 12, 18.6 + o * 12, 0.7); shape([[s * 3.4, 18.6 + o * 3.4], [s * 12, 18.6 + o * 12], [s * 12 + o * 2.2, 18.6 + o * 12 - s * 2.2], [s * 3.4 + o * 2.2, 18.6 + o * 3.4 - s * 2.2]]); } lit(0, 6.6, 1.8, 2.4); break; }
    case 'tower': { const h = 20 + 9 * r(1); if (r(2) > 0.5) { wall(-3.8, 3.8, [[-3.1, h], [3.1, h]]); shape([[-4.8, h - 0.4], [0, h + 9], [4.8, h - 0.4]]); } else wall(-4.2, 4.2, [[-3.4, h * 0.92], [-2.2, h], [-0.8, h * 0.9], [0.6, h * 0.94], [1.4, h * 0.8], [3.2, h * 0.74]]); if (r(2) > 0.5) lit(0, h * 0.62, 1.5, 2.8); break; } // with a roof, or fallen in
    case 'dome': { wall(-8, 8, [[-8, 7], [8, 7]]); c.beginPath(); c.arc(X(0), Y(6.6), 7.4 * z, Math.PI, TAU); c.fill(); limb(1.4, 9, 8, 18, 1.9); wall(-15, -7.5, [[-15, 5.4], [-7.5, 5.4]]); lit(-11.6, 3, 2, 1.8); break; } // an observatory
    case 'ruin': { // the end of a hall, with its empty window, and what is left of a wall
      const t = 17 + 5 * r(1), b = 4 + 5 * r(2); c.beginPath(); ([[-9, -4], [-9, t * 0.62], [-7.6, t * 0.66], [-6.8, t * 0.84], [-4, t], [-2.6, t * 0.96], [0, t + 2.6], [2.4, t * 0.92], [4.4, t * 0.9], [5, t * 0.66], [7, t * 0.6], [8.4, b], [8.4, -4]] as Line).forEach(([a, q], i) => c[i ? 'lineTo' : 'moveTo'](X(a), Y(q))); c.closePath();
      c.moveTo(X(-3.4), Y(3)); c.lineTo(X(-3.4), Y(t * 0.46)); c.quadraticCurveTo(X(-3), Y(t * 0.68), X(-0.6), Y(t * 0.76)); c.quadraticCurveTo(X(1.8), Y(t * 0.68), X(2.2), Y(t * 0.46)); c.lineTo(X(2.2), Y(3)); c.closePath(); c.fill('evenodd');
      wall(8, 19, [[8, b], [10.4, b * 0.9], [11.4, b * 0.55], [14, b * 0.7], [15.4, 2.4], [19, 1.2]]); break;
    }
    case 'stones': for (let i = 0, n = 2 + Math.floor(r(1) * 3); i < n; i++) { const a = (i - (n - 1) / 2) * 9 + 2 * r(i + 4), w = 1.9 + 1.2 * r(i + 8), h = 7 + 11 * r(i + 12), q = (r(i + 16) - 0.5) * 3; wall(a - w, a + w, [[a - w * 0.8 + q, h], [a + w * 0.6 + q, h + 1.4]]); } break;
    case 'dolmen': wall(-8, -5, [[-7.4, 9], [-5, 9]]); wall(4, 7, [[4.4, 9.4], [6.6, 9.4]]); shape([[-11, 9], [-9.6, 12.4], [6, 13.6], [10.4, 11.6], [9.6, 9.2]]); break;
    case 'fence': { const n = 3 + Math.floor(r(1) * 3), at = (i: number) => (i - n / 2) * 7.4; for (let i = 0; i <= n; i++) blade(at(i), 5.6 + 1.8 * r(i + 5), (r(i + 12) - 0.5) * 1.6, 1.2); for (const h of [2.6, 4.9]) { c.lineWidth = 0.8 * z; c.beginPath(); for (let i = 0; i <= n - (h > 4 && r(3) > 0.6 ? 1 : 0); i++) c[i ? 'lineTo' : 'moveTo'](X(at(i)), G(at(i)) - h * z); c.stroke(); } break; }
    case 'dyke': { const w = 13 + 8 * r(1); c.beginPath(); c.moveTo(X(-w), G(-w) + 3 * z); for (let a = -w, i = 0; a <= w; a += 3.6, i++) c.lineTo(X(a), G(a) - (3 + 1.5 * r(i + 5)) * z); c.lineTo(X(w + 2), G(w + 2) + 3 * z); c.closePath(); c.fill(); break; } // a dry stone wall
    case 'hay': for (let i = 0, n = 1 + Math.floor(r(1) * 2.5); i < n; i++) { const a = i * 10 + 6 * r(i + 4), s = 2.7 + 1.9 * r(i + 8); if (r(2) > 0.5) { c.beginPath(); c.ellipse(X(a), G(a) - (s - 0.8) * z, s * 1.12 * z, s * z, 0, 0, TAU); c.fill(); } else wall(a - s, a + s, [[a - s * 1.1, s * 0.9], [a - s * 0.5, s * 2], [a, s * 2.5], [a + s * 0.5, s * 2], [a + s * 1.1, s * 0.9]]); } break;
    case 'lamp': wall(-0.7, 0.7, [[-0.45, 22], [0.45, 22]]); shape([[-1.9, 26.4], [-1.4, 22], [1.4, 22], [1.9, 26.4], [0, 28.2]]); lit(0, 24.2, 1.7, 2.6); break;
    case 'post': blade(0, 13, 0.4, 1.3); shape([[-1, 12.6], [7, 12.2], [8.6, 10.8], [7, 9.4], [-1, 9.8]]); if (r(1) > 0.5) shape([[1, 8.4], [-6, 8.2], [-7.4, 7], [-6, 5.8], [1, 6]]); break;
    case 'boat': c.beginPath(); c.moveTo(X(-11), Y(6.4)); c.quadraticCurveTo(X(0), Y(3.4), X(10), Y(5)); c.quadraticCurveTo(X(9), Y(-1), X(3), Y(-2)); c.lineTo(X(-6), Y(-2)); c.quadraticCurveTo(X(-10), Y(1), X(-11), Y(6.4)); c.fill(); if (r(1) > 0.5) limb(-1, 3, 7, 9.4, 0.8); break;
    // ---- alive
    case 'sheep': { const eat = r(1) > 0.4; heads([[0, 4.8, 3.9, 2.5], [-1.6, 5.2, 2.2, 2.1], [1.8, 5.1, 2.1, 2]]); for (const a of [-2.4, -1.2, 1.6, 2.7]) blade(a, 3, 0, 0.7); limb(3, 5, eat ? 4.7 : 4.4, eat ? 3 : 6.4, 1.4); c.beginPath(); c.ellipse(X(eat ? 4.8 : 4.8), Y(eat ? 2.4 : 6.6), 1.05 * z, 1.6 * z, eat ? 0.3 * m : 1.1 * m, 0, TAU); c.fill(); break; }
    case 'deer': { c.beginPath(); c.ellipse(X(0), Y(9.4), 4.6 * z, 2 * z, 0, 0, TAU); c.fill(); for (const a of [-3.6, -2.7, 2.8, 3.7]) blade(a, 8.6, a > 0 ? 0.3 : -0.4, 0.75); shape([[2.6, 10.8], [5.6, 16.4], [7.2, 16], [4.8, 8.8]]); shape([[5, 17.2], [9.4, 15.4], [9, 14.6], [5.4, 15.2]]); if (r(1) > 0.4) { limb(5.6, 17, 4.6, 21.6, 0.55, -1); limb(5.6, 17, 7.6, 21.4, 0.55, 1); limb(5, 19.4, 6.4, 20.8, 0.45); } else shape([[5, 16.6], [3.6, 18.6], [5.8, 17.4]]); break; }
    case 'heron': blade(-0.4, 7, 0.2, 0.55); blade(0.8, 7, -0.2, 0.55); shape([[-5.4, 6.4], [-1, 9.6], [2.2, 9.4], [2.2, 7], [-1, 6.2]]); c.lineWidth = 1 * z; c.beginPath(); c.moveTo(X(1.8), Y(8.4)); c.bezierCurveTo(X(5), Y(10.4), X(0.4), Y(13), X(2.6), Y(15.6)); c.stroke(); shape([[1.8, 16.6], [3.4, 16.6], [7.4, 15], [2.6, 14.8]]); break;
    case 'pool': case 'path': break;
  }
}

/** Water, and the way down from a door. They lie on the hill, so they come after it, in the colour of the light. */
export function lie(c: Ctx, kind: Kind, { x, z, seed, foot }: Spot, light: Rgb, alpha: number): void {
  const r = (k: number) => hash(seed * 91, k), m = r(90) > 0.5 ? 1 : -1;
  if (kind === 'pool') {
    const w = 15 + 8 * r(1), y = foot(0) + 8 * z;
    c.fillStyle = css(light, 0.22 * alpha); c.beginPath(); c.ellipse(x, y, w * z, w * 0.14 * z, 0, 0, TAU); c.moveTo(x + w * 1.25 * m * z, y + 0.8 * z); c.ellipse(x + w * 0.6 * m * z, y + 0.8 * z, w * 0.65 * z, w * 0.09 * z, 0, 0, TAU); c.fill();
    c.fillStyle = css(light, 0.2 * alpha); c.beginPath(); c.ellipse(x + 3 * z, y - 0.4 * z, w * 0.45 * z, z * 0.9, 0, 0, TAU); c.fill();
    return;
  }
  // it widens as it comes nearer and is lost in the grass
  const y = foot(0), sway = 5 + 9 * r(1), long = 24 + 14 * r(2), g = c.createLinearGradient(0, y, 0, y + long * z);
  g.addColorStop(0, css(light, 0.14 * alpha)); g.addColorStop(1, css(light, 0));
  const side = (s: number): Line => Array.from({ length: 9 }, (_, i) => { const u = i / 8; return [m * (sway * Math.sin(u * 2.7 + 0.5 * r(3)) * u + 6 * r(4) * u) + s * (0.9 + 3.4 * u * u), long * u]; }), l = side(-1), q = side(1).reverse();
  c.fillStyle = g; c.beginPath(); [...l, ...q].forEach(([a, d], i) => c[i ? 'lineTo' : 'moveTo'](x + a * z, y + d * z)); c.closePath(); c.fill();
}
