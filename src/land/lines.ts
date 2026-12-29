/** Draws the parts of the chords as lines in time. */
import { RANGE } from './parts';
import type { Score } from './score';

const GOLD = '#ffd88f', PALE = '#ded8e4', INK = '#f6f0e4';

/**
 * The chord as parts, moving past the line that marks now: a held note runs flat and quiet, one that moves steps up or
 * down, bright and a little stronger. Gold is the home chord, as around the moon and on the posts, and nothing else.
 */
export function paintParts(c: CanvasRenderingContext2D, w: number, h: number, score: Score, t: number, speed: number): void {
  const now = Math.round(w * 0.36), X = (at: number) => now + (at - t) * speed, a = Math.max(0, score.indexAt(t - now / speed) - 1), b = Math.min(score.chords.length - 1, score.indexAt(t + (w - now) / speed) + 1), all = score.parts;
  c.clearRect(0, 0, w, h);
  // one scale for all music: it never stretches, so the same step always looks the same. The bass stands a little apart.
  const [bl, bh] = RANGE.bass, [lo, hi] = RANGE.above, unit = (h - 56) / (hi - lo + bh - bl), floor = h - 16;
  const Y = (midi: number, bass: boolean) => (bass ? floor - (midi - bl) * unit : floor - (bh - bl + midi - lo) * unit - 24);
  c.lineCap = 'butt'; c.lineJoin = 'round';
  // where the chord changes
  c.fillStyle = 'rgba(255,250,240,.1)';
  for (let i = a + 1; i <= b; i++) c.fillRect(Math.round(X(score.chords[i].at)), 6, 1, h - 12);
  for (let i = a; i <= b; i++) {
    const q = score.chords[i], x0 = X(q.at), x1 = X(q.at + q.sec), bend = Math.min(11, (x1 - x0) * 0.35), then = all[i + 1];
    for (const v of all[i]) {
      const y = Y(v.midi, v.bass), moved = v.from !== null && v.from !== v.midi, last = !then || !then.some((n) => n.id === v.id);
      c.lineWidth = (v.bass ? 3.2 : 2.2) + (moved ? 0.7 : 0); c.globalAlpha = (moved ? 1 : 0.42) * (x1 < now ? 0.45 : 1);
      c.strokeStyle = INK; c.beginPath();
      if (moved) { const y0 = Y(v.from!, v.bass); c.moveTo(x0 - bend, y0); c.bezierCurveTo(x0, y0, x0, y, x0 + bend, y); } else c.moveTo(v.from === null ? x0 + 3 : x0, y);
      const next = then?.find((n) => n.id === v.id);
      c.lineTo(next && next.midi !== v.midi ? x1 - Math.min(11, (score.chords[i + 1].sec * speed) * 0.35) : last ? x1 - 5 : x1, y);
      c.stroke();
    }
  }
  c.globalAlpha = 1;
  const line = c.createLinearGradient(0, 0, 0, h);
  for (const [p, al] of [[0, 0], [0.15, 0.8], [0.85, 0.8], [1, 0]]) line.addColorStop(p, `rgba(255,250,240,${al})`);
  c.fillStyle = line; c.fillRect(now - 0.8, 0, 1.6, h);
  // the letters stand on the line, like the names on the hills
  const k = score.indexAt(t), q = score.chords[k];
  if (!q) return;
  const names = [...all[k]].sort((m, n) => m.midi - n.midi).map((v) => ({ v, y: Y(v.midi, v.bass) }));
  for (let n = 0; n < 6; n++) for (let i = 0; i + 1 < names.length; i++) { const over = 18.5 - (names[i].y - names[i + 1].y); if (over > 0) { names[i].y += over / 2; names[i + 1].y -= over / 2; } }
  const high = Math.min(0, ...names.map((q) => q.y - 11)); // none leaves the picture at the top
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const { v, y: at } of names) {
    const y = v.bass ? at : at - high;
    const pc = ((v.midi % 12) + 12) % 12, s = q.names[pc];
    c.fillStyle = q.home.includes(pc) ? GOLD : PALE; c.beginPath(); c.arc(now, y, 9.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#18141f'; c.font = `600 ${s.length > 1 ? 10.8 : 12.2}px "Outfit Variable", system-ui, sans-serif`; c.fillText(s, now, y + 0.8);
  }
}
