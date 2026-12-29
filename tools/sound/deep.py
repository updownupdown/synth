"""How much of a piece has deep bass, and how long it ever stays: the upper limit a song's bass is given.

  deep.py FILE.wav ...        share of time, longest and usual stay in seconds, how far under the music it lies to the ear (dB)

Deep is 30 to 110 Hz, weighted roughly as an ear hears it. It counts as there while it is within 9 dB of its
own usual strongest and not more than 24 dB under the music.
"""
import os
import sys

import numpy as np
import soundfile


def weight(f):
    f = np.maximum(f, 1.)
    return 12194**2 * f**3 / ((f**2 + 20.6**2) * np.sqrt(f**2 + 158.5**2) * (f**2 + 12194**2)) * 1.02


def curves(x, sr, win=0.5):
    n = int(win * sr)
    f = np.fft.rfftfreq(n * 2, 1 / sr)
    w = weight(f)**2
    lo, hi = (f >= 30) & (f < 110), (f >= 110) & (f < 8000)
    h = np.hanning(n * 2)[:, None]
    a = []
    for i in range(0, len(x) - 2 * n, n):
        s = (np.abs(np.fft.rfft(x[i:i + 2 * n] * h, axis=0))**2).sum(1) * w
        a.append((s[lo].sum(), s[hi].sum()))
    return np.array(a).T


def limit(x, sr):
    lo, hi = curves(x, sr)
    d = lambda v: 10 * np.log10(v + 1e-9)
    k = np.ones(3) / 3
    lo, hi = np.convolve(lo, k, 'same'), np.convolve(hi, k, 'same')
    alive = d(lo + hi) > d(lo + hi).max() - 35
    top, usual = np.percentile(d(lo)[alive], 92), np.median(d(hi)[alive])
    on = (d(lo) > top - 9) & (d(lo) > usual - 24) & alive
    runs, n, gap = [], 0, 0
    for v in on:  # a hole of a second is no rest
        if v: n += 1 + gap; gap = 0
        elif n:
            gap += 1
            if gap > 2: runs.append(n); n = gap = 0
    if n: runs.append(n)
    runs = [r / 2 for r in runs if r >= 3] or [0]
    return dict(share=round(float(on.sum() / alive.sum()), 2), stay=max(runs), usual=float(np.median(runs)), under=round(float(top - np.percentile(d(hi)[alive], 75)), 1))


if __name__ == '__main__':
    for p in sys.argv[1:]:
        x, sr = soundfile.read(p, always_2d=True, stop=600 * 44100)
        r = limit(x, sr)
        print(f"{os.path.basename(p)[:-4]:22} share {r['share']:.2f}  longest {r['stay']:5.1f}  usual {r['usual']:5.1f}  under the music {r['under']:5.1f}", flush=True)
