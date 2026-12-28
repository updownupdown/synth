"""Reads what a recording is made of, as statistics: its sections, tone, width, and the set of
harmonies it dwells on with how long each lasts. Order and melody are deliberately not kept.

Usage: analyse.py SRC OUT.json
"""
import json
import sys

import numpy as np

from features import BANDS, EDGES, FREQ, FR, SR, WIDEI, _frames, load, loudness_gain

NN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
MODES = {'ionian': [0, 2, 4, 5, 7, 9, 11], 'dorian': [0, 2, 3, 5, 7, 9, 10], 'phrygian': [0, 1, 3, 5, 7, 8, 10],
         'lydian': [0, 2, 4, 6, 7, 9, 11], 'mixolydian': [0, 2, 4, 5, 7, 9, 10], 'aeolian': [0, 2, 3, 5, 7, 8, 10],
         'harmonic': [0, 2, 3, 5, 7, 8, 11]}
DS = 4
LSR = SR / DS
LN = 8192
LF = np.fft.rfftfreq(LN, 1 / LSR)
LH = 1024
LFR = LSR / LH


def notes_of(m):
    """Strength of each note from C1 to B6 over time, from spectral peaks only, with the
    overtones of lower notes discounted. Also the recording's tuning offset in cents."""
    from scipy.signal import decimate
    y = decimate(m, DS, ftype='fir').astype(np.float32)
    w = np.hanning(LN).astype(np.float32)
    P = np.concatenate([np.abs(np.fft.rfft(f * w, axis=1)).astype(np.float32) for f in
                        np.array_split(np.lib.stride_tricks.sliding_window_view(y, LN)[::LH], 24)])
    lo, hi = 20, int(2050 / (LSR / LN))
    X = P[:, :hi + 1]
    pk = np.zeros_like(X, bool)
    pk[:, lo:hi] = (X[:, lo:hi] > X[:, lo - 1:hi - 1]) & (X[:, lo:hi] >= X[:, lo + 1:hi + 1]) & (X[:, lo:hi] > X[:, lo - 2:hi - 2] * 1.3)
    f, b = np.nonzero(pk)
    A, B, C = np.log(X[f, b - 1] + 1e-9), np.log(X[f, b] + 1e-9), np.log(X[f, b + 1] + 1e-9)
    hz = (b + 0.5 * (A - C) / (A - 2 * B + C - 1e-9)) * LSR / LN
    amp = X[f, b]
    st = 69 + 12 * np.log2(hz / 440)
    ok = st > 45
    ph = np.angle((amp[ok] * np.exp(2j * np.pi * st[ok])).sum()) / (2 * np.pi)
    n = np.round(st - ph).astype(int)
    good = (np.abs(st - ph - n) < 0.36) & (n >= 24) & (n < 96)
    K = np.zeros((len(P), 72), np.float32)
    np.maximum.at(K, (f[good], n[good] - 24), amp[good])
    o = K.copy()
    for iv, g in ((12, 0.4), (19, 0.33), (24, 0.25), (28, 0.18), (31, 0.15)):
        o[:, iv:] -= g * K[:, :-iv]
    return np.maximum(o, 0), K, ph * 100


def segments(D, fr, n):
    k = max(1, int(fr * 2))
    S = np.add.reduceat(D, np.arange(0, len(D), k), 0) / k
    cuts = [0, len(S)]
    sse = lambda a, b: ((S[a:b] - S[a:b].mean(0)) ** 2).sum()
    while len(cuts) - 1 < n:
        best = None
        for a, b in zip(cuts[:-1], cuts[1:]):
            for c in range(a + 6, b - 6):
                g = sse(a, b) - sse(a, c) - sse(c, b)
                if best is None or g > best[0]:
                    best = (g, c)
        if not best:
            break
        cuts = sorted(cuts + [best[1]])
    return [(a * k / fr, b * k / fr) for a, b in zip(cuts[:-1], cuts[1:])]


def kmeans(X, k, seed=0):
    rng = np.random.default_rng(seed)
    C = [X[rng.integers(len(X))]]
    for _ in range(k - 1):
        d = np.min([((X - c) ** 2).sum(1) for c in C], 0)
        C.append(X[rng.choice(len(X), p=d / d.sum())])
    C = np.array(C)
    for _ in range(30):
        a = ((X[:, None] - C[None]) ** 2).sum(-1).argmin(1)
        C = np.array([X[a == i].mean(0) if (a == i).any() else C[i] for i in range(k)])
    return a, C


def analyse(path):
    x = load(path)
    x = x * loudness_gain(x)
    m = x.mean(0)
    N, Kraw, cents = notes_of(m)
    M4 = _frames(m)[::4]
    B = np.stack([(np.abs(M4[:, q]) ** 2).sum(1) for q in BANDS], 1)
    segs = segments(10 * np.log10(B + 1e-6), FR / 4, 7)
    del M4
    A = _frames(x[0]), _frames(x[1])
    Pw = (np.abs(A[0]) ** 2 + np.abs(A[1]) ** 2) / 2 + 1e-9
    out = {'dur': len(m) / SR, 'cents': round(float(cents), 1), 'scenes': []}
    allpc = np.zeros(12)
    lvl = []
    for a, b in segs:
        i, j = int(a * FR), min(int(b * FR), len(Pw))
        e = 10 * np.log10(Pw[i:j].sum(1).mean())
        lvl.append(e)
    top = max(lvl)
    for (a, b), e in zip(segs, lvl):
        if b - a < 12 or e < top - 32:
            continue
        i, j = int(a * FR), min(int(b * FR), len(Pw))
        band = np.array([Pw[i:j][:, q].mean() * len(q) for q in BANDS])
        side = []
        for q in WIDEI:
            mm = (np.abs(A[0][i:j][:, q] + A[1][i:j][:, q]) ** 2).sum()
            ss = (np.abs(A[0][i:j][:, q] - A[1][i:j][:, q]) ** 2).sum()
            side.append(round(float(10 * np.log10(ss / mm)), 1))
        # harmonies: cluster smoothed pitch classes together with the bass
        t = int(LFR * 0.5)
        n0, n1 = int(a * LFR), min(int(b * LFR), len(N))
        Q = np.add.reduceat(N[n0:n1] ** 1.0, np.arange(0, n1 - n0, t), 0) / t
        ch = Q.reshape(len(Q), 6, 12)[:, 1:].sum(1)
        sm = np.array([ch[max(0, q - 1):q + 2].mean(0) for q in range(len(ch))])
        sm = np.sqrt(sm / (sm.sum(1, keepdims=True) + 1e-9))
        low = np.array([Q[max(0, q - 1):q + 2, :25].mean(0) for q in range(len(Q))])
        bs = np.zeros((len(sm), 12))
        for q in range(len(sm)):
            if low[q].max() > 0.12 * Q[q].max() + 1e-9:
                bs[q, int(low[q].argmax()) % 12] = 1
        k = 5 if b - a > 45 else 3
        lab, C = kmeans(np.hstack([sm, 0.8 * bs]), k)
        chords = []
        for c in range(k):
            s = lab == c
            if s.mean() < 0.06:
                continue
            pc = (sm[s] ** 2).mean(0)
            allpc += pc * s.sum()
            order = np.argsort(-pc)
            notes = [int(n) for n in order[:5] if pc[n] > 0.2 * pc[order[0]]]
            if not notes:
                continue
            bb = bs[s].sum(0)
            bass = int(bb.argmax()) if bb.sum() > 0.4 * s.sum() else notes[0]
            chords.append({'bass': bass, 'notes': sorted(set(notes) | {bass}), 'w': round(float(s.mean()), 2)})
        merged = {}
        for c in chords:
            key = (c['bass'], tuple(c['notes']))
            merged[key] = merged.get(key, 0) + c['w']
        chords = [{'bass': k_[0], 'notes': list(k_[1]), 'w': round(v, 2)} for k_, v in sorted(merged.items(), key=lambda z: -z[1])]
        lab = np.array([np.bincount(lab[max(0, q - 2):q + 3]).argmax() for q in range(len(lab))])
        runs = np.diff(np.flatnonzero(np.concatenate([[True], lab[1:] != lab[:-1], [True]]))) * t / LFR
        md = 20 * np.log10(np.sqrt((Kraw[n0:n1] ** 2).mean(0)) + 1e-9)
        md -= md.max()
        reg = {NN[n % 12] + str(n // 12 + 1): int(round(md[n])) for n in range(72) if md[n] > -20}
        out['scenes'].append({'t0': round(a, 1), 't1': round(b, 1), 'level': round(float(e - top), 1), 'band': [round(float(v), 2) for v in 10 * np.log10(band)],
                              'side': side, 'chords': chords, 'hold': [round(float(np.percentile(runs, 30)), 1), round(float(np.percentile(runs, 80)), 1)], 'strong': reg})
    # key: the mode that explains most energy, with weight on home, fifth and bass
    basspc = np.zeros(12)
    for s in out['scenes']:
        for c in s['chords']:
            basspc[c['bass']] += c['w'] * (s['t1'] - s['t0'])
    allpc /= allpc.sum()
    basspc /= basspc.sum()
    best = max(((sum(allpc[(t + s) % 12] for s in sc) + 0.5 * allpc[t] + 0.25 * allpc[(t + 7) % 12] + 0.35 * basspc[t] - (0.02 if name in ('phrygian', 'lydian', 'harmonic') else 0), t, name)
                for t in range(12) for name, sc in MODES.items()))
    out['tonic'], out['mode'] = best[1], best[2]
    return out


if __name__ == '__main__':
    r = analyse(sys.argv[1])
    json.dump(r, open(sys.argv[2], 'w'))
    print(sys.argv[1].split('/')[-1], NN[r['tonic']], r['mode'], f"{r['cents']:+.0f} cents")
    for s in r['scenes']:
        print(f"  {s['t0']:.0f}-{s['t1']:.0f} lv {s['level']} hold {s['hold']} | " + ' '.join(f"{NN[c['bass']]}[{' '.join(NN[n] for n in c['notes'])}]{c['w']}" for c in s['chords']) + '\n        ' + ' '.join(f'{k}{v}' for k, v in s['strong'].items()) + f"  side {s['side']}")
