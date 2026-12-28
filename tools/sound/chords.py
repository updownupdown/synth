"""Reads the harmonies a recording dwells on: which notes, how long each stays, and which tends to
follow which. No rhythm, voicing or melody is kept.

  chords.py SRC.wav SCENES.json OUT.json     SCENES holds [{t0, t1}, ...]
"""
import json
import sys

import numpy as np

from analyse import LFR, NN, kmeans, notes_of
from features import load, loudness_gain


def harmonies(N, a, b):
    t = max(1, int(LFR * 0.5))
    n0, n1 = int(a * LFR), min(int(b * LFR), len(N))
    Q = np.add.reduceat(N[n0:n1], np.arange(0, n1 - n0, t), 0) / t
    quiet = Q.sum(1) < 0.04 * np.percentile(Q.sum(1), 90)
    ch = Q.reshape(len(Q), 6, 12)[:, 1:].sum(1)
    sm = np.array([ch[max(0, q - 1):q + 2].mean(0) for q in range(len(ch))])
    sm = np.sqrt(sm / (sm.sum(1, keepdims=True) + 1e-9))
    low = np.array([Q[max(0, q - 1):q + 2, :27].mean(0) for q in range(len(Q))])
    bs = np.zeros((len(sm), 12))
    for q in range(len(sm)):
        if low[q].max() > 0.12 * Q[q].max() + 1e-9:
            bs[q, int(low[q].argmax()) % 12] = 1
    k = min(8 if b - a > 90 else 6 if b - a > 40 else 4, max(1, len(sm) // 6))
    lab, _ = kmeans(np.hstack([sm, 0.9 * bs]), k)
    lab = np.array([np.bincount(lab[max(0, q - 2):q + 3]).argmax() for q in range(len(lab))])
    found = {}
    for c in range(k):
        s = (lab == c) & ~quiet
        if s.mean() < 0.04:
            continue
        pc = (sm[s] ** 2).mean(0)
        bb = bs[s].sum(0)
        bass = int(bb.argmax()) if bb.sum() > 0.4 * s.sum() else None
        keep = [int(n) for n in np.argsort(-pc)[:5] if pc[n] > 0.24 * pc.max()]
        if bass is None:
            bass = keep[0]
        out = [bass]
        for n in keep:  # strongest first: a neighbour a semitone away needs to be nearly as strong to count
            if n == bass:
                continue
            rub = [m for m in out if (n - m) % 12 in (1, 11)]
            if any(pc[n] < 0.55 * max(pc[m], 0.5 * pc.max()) for m in rub):
                continue
            out.append(n)
        found[c] = (bass, tuple(sorted(set(out) - {bass})))
    # clusters that came out as the same harmony are one
    kinds = list(dict.fromkeys(found.values()))
    seq = [kinds.index(found[c]) for c in lab if c in found]
    if not seq:
        return []
    cut = np.flatnonzero(np.concatenate([[True], np.diff(seq) != 0, [True]]))
    runs = [(seq[i], (j - i) * t / LFR) for i, j in zip(cut[:-1], cut[1:])]
    out = []
    for i, (bass, notes) in enumerate(kinds):
        mine = [d for n, d in runs if n == i]
        if not mine:
            out.append(None)
            continue
        to = np.zeros(len(kinds))
        for (p, _), (q, _) in zip(runs[:-1], runs[1:]):
            if p == i:
                to[q] += 1
        to = to / to.sum() if to.sum() else to
        out.append({'bass': bass, 'notes': list(notes), 'w': round(sum(mine) / sum(d for _, d in runs), 2), 'sec': round(float(np.median(mine)), 1), 'n': len(mine), 'to': [round(float(v), 2) for v in to]})
    return out


def main():
    src, scenes, dst = sys.argv[1:4]
    x = load(src)
    x = x * loudness_gain(x)
    N, _, cents = notes_of(x.mean(0))
    out = [harmonies(N, s['t0'], s['t1']) for s in json.load(open(scenes))]
    json.dump(out, open(dst, 'w'))
    print(src.split('/')[-1])
    for h in out:
        print('   ' + ' | '.join(f"{i}:{NN[c['bass']]}[{' '.join(NN[n] for n in c['notes'])}] {c['sec']}s x{c['n']} >{int(np.argmax(c['to']))}({max(c['to']):.1f})" if c else '-' for i, c in enumerate(h)))


if __name__ == '__main__':
    main()
