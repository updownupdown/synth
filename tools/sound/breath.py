"""How a recording breathes: how often its whole sound falls back and returns, how far it falls, how
evenly, and which registers go along. Totals only.

  breath.py FILE.wav...
"""
import os
import sys

import numpy as np
import soundfile
from scipy.signal import butter, find_peaks, sosfilt

STEP = 0.25
EDGE = (160, 500, 1600)


def contour(x, sr=44100):
    """Level in dB four times a second: all of it, then four registers."""
    h = int(STEP * sr)
    n = x.shape[-1] // h
    out = []
    for lo, hi in ((None, None), (None, EDGE[0]), (EDGE[0], EDGE[1]), (EDGE[1], EDGE[2]), (EDGE[2], None)):
        y = x
        if lo or hi:
            sos = butter(4, hi, 'low', fs=sr, output='sos') if not lo else butter(4, lo, 'high', fs=sr, output='sos') if not hi else butter(3, (lo, hi), 'band', fs=sr, output='sos')
            y = sosfilt(sos, x, axis=-1)
        e = 10 * np.log10((y[:, :n * h] ** 2).reshape(len(y), n, h).mean((0, 2)) + 1e-8)
        out.append(np.convolve(np.pad(e, 1, 'edge'), [.25, .5, .25], 'valid'))
    return np.array(out)


def breath(x, sr=44100):
    C = contour(x, sr)
    e = C[0]
    # start and end fades are no breathing
    live = np.flatnonzero(e > np.percentile(e, 90) - 30)
    C = C[:, live[0]:live[-1] + 1]
    e = C[0]
    lows, p = find_peaks(-e, prominence=5, distance=int(2.5 / STEP))
    sec = len(e) * STEP
    if len(lows) < 4:
        return dict(every=0.0, depth=0.0, even=0.0, rise=0.4, share=[0, 0, 0, 0], rate=len(lows) / sec, step=float(np.abs(np.diff(e[::4])).mean()))
    # depth from the lower of the two crests beside each dip
    depth, rise = [], []
    for a, b in zip(lows[:-1], lows[1:]):
        k = a + int(np.argmax(e[a:b + 1]))
        depth.append(e[k] - (e[a] + e[b]) / 2)
        c = e[a:b + 1]
        near = np.flatnonzero(c > c.max() - 3)
        rise.append(near[0] / len(c))
    gap = np.diff(lows) * STEP
    share = []
    total = e - np.convolve(np.pad(e, 40, 'edge'), np.ones(81) / 81, 'valid')
    for k in range(1, 5):
        q = C[k] - np.convolve(np.pad(C[k], 40, 'edge'), np.ones(81) / 81, 'valid')
        share.append(float(np.clip((q * total).sum() / (total ** 2).sum(), 0, 1.5)))
    med = float(np.median(gap))
    # the share of the time that is spent in ordinary breaths, so that long still stretches count
    still = float(np.sum(gap[gap > 2.2 * med]) / gap.sum())
    return dict(every=med, depth=float(np.median(depth)), even=float(np.mean(np.abs(gap - med) < 0.15 * med)), rise=float(np.median(rise)), share=[round(s, 2) for s in share],
                still=still, rate=len(lows) / sec, step=float(np.abs(np.diff(e[::4])).mean()))


if __name__ == '__main__':
    for f in sys.argv[1:]:
        x, sr = soundfile.read(f, always_2d=True, dtype='float32')
        b = breath(x.T, sr)
        print(f"{os.path.basename(f)[:-4]:22s}", ' '.join(f'{k} {v if isinstance(v, list) else round(v, 2)}' for k, v in b.items()), flush=True)
