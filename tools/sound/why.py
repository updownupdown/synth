"""Says which measures keep a tuned song from its recording: why.py REF_DIR RENDER.mjs SONG.json"""
import json
import sys

import numpy as np

import fit
from features import CENTERS, MOD, WIDE, describe
from score import Ruler, load_dir

R4 = ['low', 'lowmid', 'mid', 'high']
NAMES = {
    'timbre': [f'{c:.0f}Hz' for c in CENTERS] + [f'noise {r}' for r in R4],
    'movement': [f'{r} {a}-{b}Hz' for r in R4 for a, b in MOD] + ['range dB', 'swell'],
    'attack': ['onsets', 'flux98', 'flux sd'] + [f'rise {r}' for r in R4] + [f'fall {r}' for r in R4],
    'space': [x for r in R4 for x in (f'side {r}', f'corr {r}')],
    'harmony': [f'interval {k}' for k in range(1, 7)] + ['change fast', 'change slow', 'register', 'spread', 'notes'],
}
ruler = Ruler(load_dir(sys.argv[1]))
render = fit.Renderer(sys.argv[2], 'why')
for path in sys.argv[3:]:
    song = json.load(open(path))
    song['tape'].setdefault('side', 1)
    X = describe(render(fit.parts_of(song), seed=99))
    s = ruler.score(X, song['id'])
    print(song['id'], {g: round(s[g]) for g in NAMES})
    for g in NAMES:
        Y = ruler.refs[song['id']][g]
        D = ((X[g][:, None] - Y[None]) / ruler.scale[g])
        near = (D ** 2 * ruler.weight[g]).sum(-1).argmin(1)
        d = np.array([D[i, near[i]] for i in range(len(near))]).mean(0)
        cost = d ** 2 * ruler.weight[g]
        top = np.argsort(-cost)[:5]
        print(f'  {g:9s}', ', '.join(f'{NAMES[g][k]} {d[k] * ruler.scale[g][k]:+.1f}' for k in top))
render.close()
