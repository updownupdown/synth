"""Counts the notes that begin in a piece of sound and says what kind they are: how many a second, how
close together, how quickly they fade, how far under the held sound they sit, where they lie, and what
steps they move in. Only these totals leave this file, never the notes in order.

  strikes.py FILE.wav [from to]
"""
import sys

import numpy as np
from scipy.signal import decimate

R = 11025
H = 220  # 20 ms
FPS = R / H
LO, HI = 40, 97
OVER = (12, 19, 24, 28, 31, 34, 36)


def levels(x, sr=44100):
    """Level in dB of every semitone from E2 to C7 every 20 ms."""
    m = decimate(np.asarray(x, np.float64), 4, ftype='fir') if sr == 44100 else x
    out = np.full((len(m) // H, HI - LO), -120.0, np.float32)
    for n, a, b in ((4096, 40, 57), (2048, 57, 72), (1024, 72, 97)):
        y = np.pad(m, (n // 2, n))
        w = np.hanning(n)
        w /= w.sum() / 2
        pad = 4 * n if n < 4096 else n
        hz = np.fft.rfftfreq(pad, 1 / R)
        k = [np.flatnonzero(np.abs(12 * np.log2(np.maximum(hz, 1) / (440 * 2 ** ((q - 69) / 12)))) < 0.4) for q in range(a, b)]
        k = [q if len(q) else None for q in k]
        for s in range(0, len(out), 1500):
            f = np.arange(s, min(s + 1500, len(out)))
            S = np.abs(np.fft.rfft(np.stack([y[i * H:i * H + n] for i in f]) * w, pad, axis=1))
            for j, q in enumerate(k):
                if q is not None:
                    out[f, a - LO + j] = 20 * np.log10(S[:, q].max(1) + 1e-6)
    return out


def strikes(x, sr=44100):
    """[time, note, level, fall in dB a second, under the loudest held note in dB]"""
    L = levels(x, sr)
    T = len(L)
    if T < 60:
        return np.zeros((0, 5))
    w = 4
    rise = np.zeros_like(L)
    before = np.minimum.reduce([np.roll(L, d, 0) for d in (3, 4, 5, 6)])
    rise[6:] = L[6:] - before[6:]
    peak = np.zeros_like(L, bool)
    top = np.maximum.reduce([np.roll(rise, d, 0) for d in range(-w, w + 1)])
    peak[8:T - 8] = (rise[8:T - 8] >= top[8:T - 8]) & (rise[8:T - 8] > 7)
    # louder than its neighbours in pitch: a real note, not the skirt of one
    nb = np.full_like(L, -200)
    nb[:, 1:] = L[:, :-1]
    nb[:, :-1] = np.maximum(nb[:, :-1], L[:, 1:])
    loud = np.percentile(L.max(1), 60)
    after = np.maximum.reduce([np.roll(L, -d, 0) for d in range(0, 5)])
    # beating dips and comes back to where it was; a new note goes past where the pitch has just been
    past = np.maximum.reduce([np.roll(L, d, 0) for d in range(4, 22)])
    long = np.maximum.reduce([np.roll(L, d, 0) for d in range(4, 75)])
    # and its overtones begin with it, unless it is far louder than that pitch has been for a while
    near = np.maximum.reduce([np.roll(rise, d, 0) for d in range(-2, 3)])
    also = np.zeros_like(L, bool)
    for o in (12, 19):
        also[:, :-o] |= (near[:, o:] > 6) & (np.roll(L, -2, 0)[:, o:] > loud - 60)
    ok = peak & (L > nb) & (after > loud - 36) & (after > past + 3.5) & ((also & (after > long + 1)) | (after > long + 7))
    out = []
    for n in range(L.shape[1]):
        for t in np.flatnonzero(ok[:, n]):
            lv = after[t, n]
            # an overtone starts together with the note below it
            if any(n - o >= 0 and (rise[max(0, t - 3):t + 4, n - o].max() > 5) and after[t, n - o] > lv - 6 for o in OVER):
                continue
            a = t + 4
            seg = L[a:min(T, a + 30), n]
            if len(seg) < 12:
                continue
            fall = -np.polyfit(np.arange(len(seg)) / FPS, seg, 1)[0]
            out.append((t / FPS, n + LO, lv, fall, L[max(0, t - 6)].max() - lv))
    out.sort()
    return np.array(out).reshape(-1, 5)


def totals(S, sec):
    if len(S) < 4:
        return dict(rate=len(S) / sec, struck=0.0, gap=9.0, quick=0.0, even=0.0, fall=0.0, under=30.0, low=60.0, mid=60.0, high=60.0, step=0.0, together=0.0)
    t = S[:, 0]
    g = np.diff(t)
    solo = g[g > 0.06]
    st = np.abs(np.diff(S[:, 1]))[g > 0.06]
    struck = S[:, 3] > 6
    q = solo[solo < 0.6]
    return dict(rate=len(S) / sec, struck=float(struck.sum() / sec), gap=float(np.median(solo)) if len(solo) else 9.0,
                quick=float(np.mean(solo < 0.35)) if len(solo) else 0.0,
                even=float(1 - min(1, np.std(q) / np.mean(q))) if len(q) > 4 else 0.0,
                fall=float(np.median(S[struck, 3])) if struck.any() else 0.0, under=float(np.median(S[:, 4])),
                low=float(np.percentile(S[:, 1], 15)), mid=float(np.median(S[:, 1])), high=float(np.percentile(S[:, 1], 85)),
                step=float(np.median(st)) if len(st) else 0.0, together=float(np.mean(g <= 0.06)))


if __name__ == '__main__':
    import soundfile
    a, b = (float(sys.argv[2]), float(sys.argv[3])) if len(sys.argv) > 3 else (0, 1e9)
    x, sr = soundfile.read(sys.argv[1], always_2d=True, start=int(a * 44100), stop=None if b > 1e8 else int(b * 44100))
    m = x.mean(1)
    S = strikes(m)
    print(sys.argv[1].split('/')[-1], f'{a:.0f}+', ' '.join(f'{k} {v:.2f}' for k, v in totals(S, len(m) / sr).items()))
