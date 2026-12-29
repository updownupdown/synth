/** Draws the parts of the chords as lines in time. */
import { pitchName } from '../audio/naming';
import { keyHasSharps, type Score } from './score';

const GOLD = '#ffd88f', INK = '#f6f0e4';

/** The chord as parts, moving past the line that marks now: a held note runs flat and quiet, one that moves steps up or down in gold. */
export function paintParts(c: CanvasRenderingContext2D, w: number, h: number, score: Score, t: number, speed: number): void {
  const now = Math.round(w * 0.36), X = (at: number) => now + (at - t) * speed, a = Math.max(0, score.indexAt(t - now / speed) - 1), b = Math.min(score.chords.length - 1, score.indexAt(t + (w - now) / speed) + 1), all = score.parts;
  c.clearRect(0, 0, w, h);
  // the pitches in view fill the height, the bass a little apart at the bottom
  let lo = 200, hi = 0, bl = 200, bh = 0;
  for (let i = a; i <= b; i++) for (const v of all[i]) if (v.bass) { bl = Math.min(bl, v.midi); bh = Math.max(bh, v.midi); } else { lo = Math.min(lo, v.midi); hi = Math.max(hi, v.midi); }
  const many = hi >= lo, up = many ? Math.max(5, hi - lo) : 0, down = Math.max(5, bh - bl), unit = (h - (many ? 62 : 36)) / (up + down), floor = h - 18;
  const Y = (midi: number, bass: boolean) => (bass ? floor - (midi - bl) * unit : floor - (down + midi - lo) * unit - 26);
  c.lineCap = 'butt'; c.lineJoin = 'round';
  // where the chord changes
  c.fillStyle = 'rgba(255,250,240,.1)';
  for (let i = a + 1; i <= b; i++) c.fillRect(Math.round(X(score.chords[i].at)), 6, 1, h - 12);
  for (let i = a; i <= b; i++) {
    const q = score.chords[i], x0 = X(q.at), x1 = X(q.at + q.sec), bend = Math.min(11, (x1 - x0) * 0.35), then = all[i + 1];
    for (const v of all[i]) {
      const y = Y(v.midi, v.bass), moved = v.from !== null && v.from !== v.midi, last = !then || !then.some((n) => n.id === v.id);
      c.strokeStyle = moved ? GOLD : INK; c.lineWidth = v.bass ? 3.4 : 2.4; c.globalAlpha = (moved ? 0.95 : 0.5) * (x1 < now ? 0.45 : 1);
      c.beginPath();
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
  const sharps = keyHasSharps(q.key), names = [...all[k]].sort((m, n) => m.midi - n.midi).map((v) => ({ v, y: Y(v.midi, v.bass) }));
  for (let n = 0; n < 6; n++) for (let i = 0; i + 1 < names.length; i++) { const over = 21 - (names[i].y - names[i + 1].y); if (over > 0) { names[i].y += over / 2; names[i + 1].y -= over / 2; } }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const { v, y } of names) {
    const moved = v.from !== null && v.from !== v.midi, s = pitchName(v.midi, sharps);
    c.fillStyle = moved ? GOLD : '#d9d3de'; c.beginPath(); c.arc(now, y, 10, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#18141f'; c.font = `600 ${s.length > 1 ? 11.5 : 13}px "Outfit Variable", system-ui, sans-serif`; c.fillText(s, now, y + 0.8);
  }
}
