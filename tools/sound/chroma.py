"""Checks a song's harmony against its recording in the plainest way: which of the twelve notes the recording
holds overall, tuned to the recording first, against how long the song's chords hold each of them.

  chroma.py SONGS.json REF_WAV_DIR [song ...]
Prints the recording's tuning in cents, how alike the two profiles are (1 = the same), the notes the song holds
and the recording hardly has, and the ones it lacks. The key is not touched: this only points at mistakes.
"""
import json
import os
import sys

import numpy as np
from scipy.signal import decimate
from scipy.io import wavfile

NAMES = 'C Db D Eb E F Gb G Ab A Bb B'.split()


def profile(path):
    r, x = wavfile.read(path)
    x = np.asarray(x, np.float64)
    x = decimate(x.mean(1) if x.ndim > 1 else x, 8, ftype='fir')
    r /= 8
    n = 16384
    f = np.fft.rfftfreq(n, 1 / r)
    keep = (f > 60) & (f < 1400)
    m = 69 + 12 * np.log2(f[keep] / 440)
    peaks = []
    for i in range(0, len(x) - n, n // 2):
        s = np.abs(np.fft.rfft(x[i:i + n] * np.hanning(n)))[keep]
        top = s.max() * 0.03
        k = np.where((s[1:-1] > s[:-2]) & (s[1:-1] > s[2:]) & (s[1:-1] > top))[0] + 1
        a, b, c = np.log(s[k - 1] + 1e-9), np.log(s[k] + 1e-9), np.log(s[k + 1] + 1e-9)
        d = 0.5 * (a - c) / (a - 2 * b + c)
        hz = (np.where(keep)[0][k] + d) * r / n
        peaks += list(zip(69 + 12 * np.log2(hz / 440), np.sqrt(s[k] / s.max())))
    p = np.array(peaks)
    high = p[p[:, 0] > 50]
    turn = (high[:, 1] * np.exp(2j * np.pi * high[:, 0])).sum()
    cents = np.angle(turn) / (2 * np.pi)
    sure = abs(turn) / high[:, 1].sum()
    c = np.zeros(12)
    for midi, w in p:
        q = midi - cents
        if abs(q - round(q)) < 0.3:
            c[int(round(q)) % 12] += w
    return cents * 100, sure, c / c.sum()


def held(song):
    c = np.zeros(12)
    t = song['harmony']['tonic']
    for sc in song['scenes']:
        h = sc.get('harmony') or song['harmony']
        total = sum(q.get('weight', 1) for q in h['chords'])
        for q in h['chords']:
            w = sc['dur'] * q.get('weight', 1) / total
            for n in {q['bass'], *q['notes']}:
                c[(h.get('tonic', t) + n) % 12] += w
    return c / c.sum()


if __name__ == '__main__':
    songs = json.load(open(sys.argv[1]))
    for s in songs:
        ref = os.path.join(sys.argv[2], s['id'] + '.wav')
        if (sys.argv[3:] and s['id'] not in sys.argv[3:]) or not os.path.exists(ref):
            continue
        cents, sure, a = profile(ref)
        b = held(s)
        best = max(range(12), key=lambda k: np.dot(np.roll(b, k), a))
        cos = np.dot(a, b) / np.linalg.norm(a) / np.linalg.norm(b)
        wrong = [NAMES[i] for i in range(12) if b[i] > 0.07 and a[i] < 0.045]
        miss = [NAMES[i] for i in range(12) if a[i] > 0.11 and b[i] < 0.04]
        print(f"{s['id']:22} tuning {cents:+4.0f} ({sure:.2f})  like {cos:.2f}  best shift {best if best < 7 else best - 12:+d}  held but absent {' '.join(wrong) or '-'}  missing {' '.join(miss) or '-'}")
