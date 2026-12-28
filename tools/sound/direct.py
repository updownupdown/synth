"""Tunes a hand-made song in small steps without changing what it is made of: no layer comes or goes, no note moves.

  direct.py SONG.json REF_DIR REF_WAV_DIR RENDER.mjs OUT.json [--evals N]
"""
import copy
import json
import os
import sys

import numpy as np
import soundfile

import fit
from long import facts
from score import Ruler, load_dir

LAYER = [('level', 0, 2, -40, 12), ('attack', 1, .35, .004, 6), ('release', 1, .35, .1, 8), ('cut', 1, .4, 200, 14000), ('open', 0, .4, 0, 3), ('waver', 1, .5, .08, 7), ('depth', 0, .08, 0, .35),
         ('width', 0, .2, 0, 1), ('room', 0, .2, 0, 1.4), ('beat', 1, .25, 1, 40), ('busy', 0, .15, 0, 1), ('colour', 0, .15, 0, 1)]
ROOM = [('decay', 1, .3, .5, 14), ('level', 0, 2, -30, 4), ('damp', 1, .4, 600, 12000), ('width', 0, .2, 0, 1), ('low', 1, .2, .4, 1.6)]


def step(s, rng):
    c = copy.deepcopy(s)
    for _ in range(1 + rng.poisson(1.6)):
        w = rng.random()
        if w < .5:
            l = c['layers'][rng.integers(len(c['layers']))]
            k, log, d, lo, hi = LAYER[rng.integers(len(LAYER))]
            if k not in l or (k == 'busy' and l['role'] in ('pad', 'drone')):
                continue
            z = rng.normal() * d
            v = l[k] * np.exp(z) if log else l[k] + z
            l[k] = float(f'{float(np.clip(v, lo, hi)):.3g}')
        elif w < .68:
            l = c['layers'][rng.integers(len(c['layers']))]
            if l.get('tone'):
                i = int(rng.integers(1, len(l['tone'])))
                l['tone'][i] = round(float(np.clip(l['tone'][i] + rng.normal() * 5, -80, 6)), 1)
                if rng.random() < .3:
                    t = rng.normal() * 1.5
                    l['tone'] = [round(float(np.clip(v + t * np.log2(i + 1), -80, 6)), 1) for i, v in enumerate(l['tone'])]
        elif w < .8:
            q = c['scenes'][rng.integers(len(c['scenes']))]['on']
            k = list(q)[rng.integers(len(q))]
            q[k] = round(float(np.clip(q[k] + rng.normal() * 2, -30, 0)), 1)
        elif w < .92:
            k, log, d, lo, hi = ROOM[rng.integers(len(ROOM))]
            z = rng.normal() * d
            v = c['space'][k] * np.exp(z) if log else c['space'][k] + z
            c['space'][k] = float(f'{float(np.clip(v, lo, hi)):.3g}')
        elif w < .96:
            c['tape']['hiss'] = round(float(np.clip(c['tape']['hiss'] + rng.normal() * 4, -90, -50)), 1)
        else:
            i = rng.integers(4)
            c['tape']['sides'][i] = round(float(np.clip(c['tape']['sides'][i] + rng.normal() * 2.5, -30, 9)), 1)
    return c


def main():
    src, refdir, wav, rend, dst = sys.argv[1:6]
    n = int(sys.argv[sys.argv.index('--evals') + 1]) if '--evals' in sys.argv else 80
    s = json.load(open(src))
    ruler = Ruler(load_dir(refdir))
    render = fit.Renderer(rend, 'direct-' + s['id'] + str(os.getpid()))
    y, sr = soundfile.read(os.path.join(wav, s['id'] + '.wav'), always_2d=True, frames=44100 * 300)
    want = facts(y.T, sr)

    def judge(c):
        v = []
        for seed in (7, 38):
            x = render(fit.parts_of(c, 15), seed=seed)
            r = ruler.score(fit.describe(x), c['id'])
            f = facts(x)
            # the raw distances, so that a group far below the floor still pulls, but only gently
            t = sum(w * (r[g] if r[g] > -50 else -50 - 25 * np.log1p((-50 - r[g]) / 25)) for g, w in fit.W.items())
            v.append(t - 6 * max(0, f['jump'] - want['jump'] - .5) - 3 * max(0, f['peak over usual'] - want['peak over usual'] - 1) - 3 * max(0, f['rough'] - want['rough'] - 1))
        return float(np.mean(v))

    rng = np.random.default_rng(3)
    best = judge(s)
    first = best
    for _ in range(n):
        c = step(s, rng)
        v = judge(c)
        if v > best:
            s, best = c, v
    render.close()
    json.dump(s, open(dst, 'w'))
    print(f"{s['id']} {first:.1f} -> {best:.1f}")


if __name__ == '__main__':
    main()
