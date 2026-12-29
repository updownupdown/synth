"""Can the struck notes be heard through what is held? Note by note, in the note's own range, as an ear would.

  masked.py STRUCK.wav HELD.wav TRACE.json ROLES_OR_IDS [seconds from, to]

The two sounds are the same music with only the struck or only the held parts let through (SOLO in the clip tool),
at one gain. For each struck note: how far the note's first three overtones stand over the held sound within a third
of an octave around each, in the first 0.6 s, best of the three, in dB. Under about 0 a note is hard to pick out.
"""
import json
import sys

import numpy as np
import soundfile


def measure(struck, held, trace, who, a=0, b=1e9):
    x, sr = soundfile.read(struck, always_2d=True)
    y, _ = soundfile.read(held, always_2d=True)
    n = int(0.6 * sr)
    f = np.fft.rfftfreq(n, 1 / sr)
    w = np.hanning(n)[:, None]
    out = []
    for t, part, midi, _, vel in trace['notes']:
        i = int((t + 0.03) * sr)
        if part not in who or t < a or t > b or i + n > min(len(x), len(y)) or t < 1:
            continue
        p = (np.abs(np.fft.rfft(x[i:i + n] * w, axis=0))**2).sum(1)
        q = (np.abs(np.fft.rfft(y[i:i + n] * w, axis=0))**2).sum(1)
        f0 = 440 * 2**((midi - 69) / 12)
        best = -99
        for k in (1, 2, 3):
            near = (f > f0 * k * 0.975) & (f < f0 * k * 1.025)
            band = (f > f0 * k * 0.89) & (f < f0 * k * 1.12)
            best = max(best, 10 * np.log10(p[near].sum() + 1e-12) - 10 * np.log10(q[band].sum() + 1e-9))
        out.append((t, best))
    return np.array(out)


if __name__ == '__main__':
    tr = json.load(open(sys.argv[3]))
    m = measure(sys.argv[1], sys.argv[2], tr, sys.argv[4].split(','), *map(float, sys.argv[5:7]))
    print(f'{len(m)} notes, usual {np.median(m[:, 1]):.1f} dB, a tenth under {np.percentile(m[:, 1], 10):.1f}, hard to hear {np.mean(m[:, 1] < 0) * 100:.0f}%')
