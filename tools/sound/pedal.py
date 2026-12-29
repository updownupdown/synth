"""How much of a piece holds its lowest note while what lies above it changes, measured the same way in any recording.

  pedal.py SECONDS_PER_WINDOW FILE.wav ...      (a window about as long as the song's chords)
Only shares leave this file, never the notes.
"""
import os
import sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import decimate


def look(path, w):
    r, x = wavfile.read(path)
    x = np.asarray(x, np.float64)
    x = decimate(x.mean(1) if x.ndim > 1 else x, 8, ftype='fir')
    r /= 8
    n = 1 << 14
    f = np.fft.rfftfreq(n * 2, 1 / r)
    m = 69 + 12 * np.log2(np.maximum(f, 1e-3) / 440)
    bins = [np.where(abs(m - s) < 0.4)[0] for s in range(28, 86)]
    rows = []
    for a in np.arange(0, min(len(x) / r, 420) - w, w):
        y = x[int(a * r):int((a + w) * r)]
        p = sum(np.abs(np.fft.rfft(y[i:i + n] * np.hanning(len(y[i:i + n])), n * 2)) ** 2 for i in range(0, max(1, len(y) - n + 1), n // 2))
        e = 10 * np.log10(np.array([p[b].max() if len(b) else 0 for b in bins]) + 1e-9)
        e -= e.max()
        # overtones of something louder further down are no notes of their own
        e = np.array([v if all(i < d or v > e[i - d] - 9 for d in (12, 19, 24, 28)) else -99 for i, v in enumerate(e)])
        low = next((i for i in range(26) if e[i] > -14), None)
        up = np.zeros(12)
        for i in range(20, len(e)):
            if e[i] > -26:
                up[(i + 28) % 12] = max(up[(i + 28) % 12], 26 + e[i])
        rows.append((None if low is None else (low + 28) % 12, up))
    moved = kept = 0
    for (a, u), (b, v) in zip(rows, rows[1:]):
        if a is None or b is None:
            continue
        # a note clearly there on one side and gone on the other. Likeness of the whole picture would call it a
        # change whenever nothing but overtones of the bass is left
        if a != b or (((u > 11) & (v < 3)) | ((v > 11) & (u < 3))).any():
            moved += 1
            kept += a == b
    return moved, kept, len(rows)


for p in sys.argv[2:]:
    moved, kept, n = look(p, float(sys.argv[1]))
    print(f'{os.path.basename(os.path.dirname(p)):8} {os.path.basename(p)[:-4]:18} windows {n:3}  something moves {moved:3}  over a held low note {100 * kept / max(1, moved):3.0f}%')
