"""Scores renders against reference recordings on a scale that means something.

100 = as close to the song as another passage of the same recording usually is.
  0 = as far from it as a typical different song in the set.
Usage: score.py REF_DIR RENDER_DIR [--json out.json]   (both hold the .npz files from features.py)
"""
import glob
import json
import os
import sys

import numpy as np

from features import GROUPS


def load_dir(d):
    out = {}
    for f in sorted(glob.glob(os.path.join(d, "*.npz"))):
        z = np.load(f)
        out[os.path.basename(f)[:-4]] = {g: z[g] for g in GROUPS}
    return out


class Ruler:
    """Learns, from the recordings alone, how much each measure varies inside a song and between songs."""

    def __init__(self, refs):
        self.refs = refs
        names = list(refs)
        self.scale, self.weight = {}, {}
        for g in GROUPS:
            within = np.sqrt(np.mean([refs[n][g].var(0) for n in names if len(refs[n][g]) > 2], 0))
            means = np.array([refs[n][g].mean(0) for n in names])
            between = means.std(0)
            s = np.sqrt(within ** 2 + (0.15 * between) ** 2) + 1e-3
            self.scale[g] = s
            w = between / s
            self.weight[g] = w / w.sum()
        self.floor, self.ceil = {}, {}
        for g in GROUPS:
            same, diff = [], []
            for n in names:
                F = refs[n][g]
                if len(F) >= 4:
                    h = len(F) // 2
                    same += [self.gap(F[::2], F[1::2], g)]
                diff += [self.gap(refs[m][g], F, g) for m in names if m != n and m[:6] != n[:6]]
            self.floor[g], self.ceil[g] = float(np.median(same)), float(np.median(diff))

    def gap(self, X, Y, g):
        """How far excerpts X are from the nearest excerpts of Y, and the reverse."""
        D = np.sqrt((((X[:, None] - Y[None]) / self.scale[g]) ** 2 * self.weight[g]).sum(-1))
        return 0.65 * D.min(1).mean() + 0.35 * D.min(0).mean()

    def score(self, X, name):
        out = {}
        for g in GROUPS:
            d = self.gap(X[g], self.refs[name][g], g)
            out[g] = float(100 * (1 - (d - self.floor[g]) / (self.ceil[g] - self.floor[g])))
        out["all"] = float(np.mean([min(out[g], 100) for g in GROUPS]))
        return out


W = {"timbre": .32, "movement": .18, "attack": .18, "space": .14, "harmony": .18}


def total(s):
    return sum(W[g] * np.clip(s[g], -150, 100) for g in GROUPS)


if __name__ == "__main__":
    refs, rend = load_dir(sys.argv[1]), load_dir(sys.argv[2])
    r = Ruler(refs)
    hit = 0
    for n in refs:  # does the ruler recognise a song from half of it?
        half = {g: refs[n][g][::2] for g in GROUPS}
        rest = Ruler.__new__(Ruler); rest.__dict__.update(r.__dict__)
        rest.refs = {m: ({g: refs[m][g][1::2] for g in GROUPS} if m == n else refs[m]) for m in refs}
        best = max(refs, key=lambda m: total(rest.score(half, m)))
        hit += best[:6] == n[:6]
    print(f"ruler check: recognises {hit}/{len(refs)} songs from half their excerpts\n")
    print(f"{'song':18s}{'total':>7s} " + "".join(f"{g:>10s}" for g in GROUPS) + "   sounds most like")
    res = {}
    for n in rend:
        base = n.split("@")[0]
        if base not in refs:
            continue
        s = r.score(rend[n], base)
        s["total"] = float(total(s))
        near = max(refs, key=lambda m: total(r.score(rend[n], m)))
        s["nearest"] = near
        res[n] = s
        print(f"{n:18s}{s['total']:7.0f} " + "".join(f"{s[g]:10.0f}" for g in GROUPS) + f"   {near}")
    if res:
        print(f"{'mean':18s}{np.mean([s['total'] for s in res.values()]):7.0f} " +
              "".join(f"{np.mean([s[g] for s in res.values()]):10.0f}" for g in GROUPS) +
              f"   own song nearest: {sum(s['nearest'][:6] == n[:6] for n, s in res.items())}/{len(res)}")
    if "--json" in sys.argv:
        json.dump(res, open(sys.argv[sys.argv.index("--json") + 1], "w"), indent=1)
