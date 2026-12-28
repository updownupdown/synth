"""How a held note moves: follows the clear partials of a piece of sound that last two seconds or more and says
how much their loudness wanders (slow, middle, quick), how far their pitch does, and how they begin.

  held.py FILE.wav...
"""
import os
import sys

import numpy as np
import soundfile
from scipy.signal import decimate

R = 11025
N = 2048
H = 256
FPS = R / H


def partials(x):
    """x at 44.1 kHz, mono."""
    y = decimate(x, 4, ftype='fir')
    w = np.hanning(N)
    F = np.lib.stride_tricks.sliding_window_view(y, N)[::H]
    S = np.concatenate([np.abs(np.fft.rfft(f * w, axis=1)).astype(np.float32) for f in np.array_split(F, 8)])
    lo, hi = 20, int(2600 * N / R)
    A = S[:, 1:hi + 1]
    X = S[:, :hi + 2]
    pk = (X[:, 1:-1] > X[:, :-2]) & (X[:, 1:-1] >= X[:, 2:])
    pk[:, :lo] = False
    top = np.percentile(X.max(1), 80)
    pk &= X[:, 1:-1] > top * 10 ** (-38 / 20)
    live, done = [], []
    for t in range(len(X)):
        b = np.flatnonzero(pk[t]) + 1
        a0, a1, a2 = (np.log(X[t, b + d] + 1e-9) for d in (-1, 0, 1))
        f = b + 0.5 * (a0 - a2) / (a0 - 2 * a1 + a2 - 1e-9)
        amp = 20 * np.log10(X[t, b] + 1e-9)
        free = np.ones(len(b), bool)
        keep = []
        for tr in live:
            j = int(np.argmin(np.abs(f - tr[1][-1]))) if len(f) else -1
            if j >= 0 and free[j] and abs(f[j] - tr[1][-1]) < max(0.6, 0.012 * f[j]):
                free[j] = False
                tr[1].append(f[j]); tr[2].append(amp[j]); tr[3] = 0
                keep.append(tr)
            elif tr[3] < 2:
                tr[3] += 1
                tr[1].append(tr[1][-1]); tr[2].append(tr[2][-1] - 3)
                keep.append(tr)
            elif len(tr[1]) > 2 * FPS:
                done.append(tr)
        live = keep + [[t, [f[j]], [amp[j]], 0] for j in np.flatnonzero(free)]
    return done + [tr for tr in live if len(tr[1]) > 2 * FPS]


def movement(x):
    P = partials(x)
    if len(P) < 5:
        return {}
    out = []
    for t, f, a, _ in P:
        f, a = np.array(f), np.array(a)
        n = len(a)
        k = np.arange(n) / FPS
        d = a - np.polyval(np.polyfit(k, a, min(3, 1 + n // 100)), k)
        S = np.abs(np.fft.rfft(d * np.hanning(n))) ** 2 / n ** 2 * 5.33
        q = np.fft.rfftfreq(n, 1 / FPS)
        band = lambda u, v: np.sqrt(S[(q >= u) & (q < v)].sum())
        c = 1200 * np.log2(f / np.median(f))
        c = c[np.abs(c) < 60]
        c = c - np.convolve(np.pad(c, 21, 'edge'), np.ones(43) / 43, 'valid')[:len(c)]
        out.append((band(.2, 1), band(1, 4), band(4, 12), c.std() if len(c) > 20 else 0, n / FPS, 10 ** (np.median(a) / 20)))
    o = np.array(out)
    w = np.sqrt(o[:, 4] * o[:, 5])
    m = (o * w[:, None]).sum(0) / w.sum()
    return dict(slow=m[0], middle=m[1], quick=m[2], pitch=m[3], lasts=float(np.median(o[:, 4])), count=len(o) / (len(x) / 44100))


if __name__ == '__main__':
    for p in sys.argv[1:]:
        x, sr = soundfile.read(p, always_2d=True, dtype='float32', frames=44100 * 150)
        print(f"{os.path.basename(p)[:-4]:22s}", ' '.join(f'{k} {v:5.2f}' for k, v in movement(x.mean(1)).items()), flush=True)
