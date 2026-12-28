"""Faults a 15-second score cannot see, over a whole pass through a song: loudness that jumps, a low end
that booms, clicks, roughness. Each is compared with the recording.

  long.py REF_WAV_DIR SONGS.json RENDER.mjs [song ...]
"""
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import soundfile
from scipy.signal import butter, sosfilt, sosfiltfilt

import fit
from features import loudness_gain


def levels(x, sr, sec=1.5):
    n = int(sr * sec)
    m = x.shape[1] // n
    p = (x[:, :m * n] ** 2).mean(0).reshape(m, n).mean(1)
    return 10 * np.log10(p + 1e-7)


def clicks(x, sr):
    """Jumps per minute: moments when the top of the spectrum leaps far above its surroundings for under 3 ms."""
    y = sosfilt(butter(4, 7000, 'high', fs=sr, output='sos'), x.mean(0))
    n = int(sr * 0.0015)
    m = len(y) // n
    e = 10 * np.log10((y[:m * n] ** 2).reshape(m, n).mean(1) + 1e-11)
    k = 24
    near = np.lib.stride_tricks.sliding_window_view(np.pad(e, k, mode='edge'), 2 * k + 1)
    mid = np.median(near, 1)
    hit = (e > mid + 16) & (np.roll(e, 3) < mid + 8) & (np.roll(e, -3) < mid + 8) & (e > -75)
    return hit.sum() / (len(y) / sr / 60)


def rough(x, sr):
    """Strength of 12 to 60 Hz flutter in the loudness of the middle register, in dB under the level."""
    y = sosfilt(butter(2, [300, 3000], 'band', fs=sr, output='sos'), x.mean(0))
    n = sr // 400
    m = len(y) // n
    e = np.sqrt((y[:m * n] ** 2).reshape(m, n).mean(1))
    f = sosfiltfilt(butter(2, [12, 60], 'band', fs=sr / n, output='sos'), e)
    w = 400
    q = len(e) // w
    r = np.sqrt((f[:q * w] ** 2).reshape(q, w).mean(1)) / (e[:q * w].reshape(q, w).mean(1) + 1e-6)
    return 20 * np.log10(np.median(r[e[:q * w].reshape(q, w).mean(1) > 1e-4]) + 1e-6)


def facts(x, sr=44100):
    x = x * loudness_gain(x)
    a = levels(x, sr)
    low = levels(sosfilt(butter(3, 140, 'low', fs=sr, output='sos'), x), sr)
    a, low = a[a > np.median(a) - 30], low[low > np.median(low) - 30]
    q = lambda v, p: np.percentile(v, p)
    return {'peak over usual': a.max() - q(a, 50), 'loud part': q(a, 95) - q(a, 50), 'jump': q(np.abs(np.diff(a)), 95),
            'low peak': low.max() - q(low, 50), 'low jump': q(np.abs(np.diff(low)), 95), 'clicks': clicks(x, sr), 'rough': rough(x, sr)}


def main():
    ref, songs, rend = sys.argv[1:4]
    want = sys.argv[4:]
    songs = [s for s in json.load(open(songs)) if not want or s['id'] in want]

    def one(job):
        i, s = job
        s['tape'].setdefault('sides', [0, 0, 0, 0])
        r = fit.Renderer(rend, f'long{i}')
        x = r([{'moment': fit.moment(s, k), 'sec': float(np.clip(c['dur'], 20, 60))} for k, c in enumerate(s['scenes'])], seed=99)
        r.close()
        y, sr = soundfile.read(os.path.join(ref, s['id'] + '.wav'), always_2d=True, frames=44100 * 300)
        return s['id'], facts(x), facts(y.T, sr)

    with ThreadPoolExecutor(4) as pool:
        rows = list(pool.map(one, enumerate(songs)))
    keys = list(rows[0][1])
    print(f"{'song':20s}" + ''.join(f'{k:>18s}' for k in keys))
    for n, a, b in rows:
        print(f'{n:20s}' + ''.join(f"{a[k]:8.1f} ({b[k]:6.1f}){'*' if a[k] > b[k] + (3 if k not in ('clicks',) else 5) else ' '}" for k in keys))


if __name__ == '__main__':
    main()
