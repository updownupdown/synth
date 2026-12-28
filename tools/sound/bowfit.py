"""Finds how much bow, breath and felt noise a song's notes carry: first the held ones, then the struck ones.

  bowfit.py SONG.json REF_DIR RENDER.mjs OUT.json
"""
import json
import os
import sys

import numpy as np

import fit
from score import Ruler, load_dir

STRUCK = {'piano', 'pan', 'marimba', 'wood', 'bar', 'glock', 'chime', 'guitar', 'harp', 'log'}


def main():
    src, refdir, rend, dst = sys.argv[1:5]
    s = json.load(open(src))
    ruler = Ruler(load_dir(refdir))
    render = fit.Renderer(rend, f"bow-{s['id']}-{os.getpid()}")
    score = lambda: float(np.mean([fit.evaluate(s, render, ruler, k, 12)[0] for k in (4242, 77)]))
    was = best = score()
    note = []
    for kind in ('held', 'struck'):
        L = [l for l in s['layers'] if l['role'] not in ('air', 'hits', 'roll') and l['inst'] not in ('synth', 'sub', 'drum', 'air') and (l['inst'] in STRUCK) == (kind == 'struck')]
        if not L:
            continue
        pick = 0
        for v in (0.05, 0.1, 0.15):  # more than this turns to grit, whatever the score says
            for l in L:
                l['bow'] = v
            q = score()
            if q > best + 0.7:
                best, pick = q, v
            elif q < best - 6:
                break
        for l in L:
            l['bow'] = pick
        note.append(f'{kind} {pick}')
    render.close()
    json.dump(s, open(dst, 'w'))
    print(f"{s['id']:22s} {was:.0f} -> {best:.0f} | {', '.join(note)}", flush=True)


if __name__ == '__main__':
    main()
