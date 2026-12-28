"""Finds held parts that switch on and off: plays each bowed, blown or held layer of a song alone, where it is most to the front, and reads its loudness.

  gaps.py RENDER.mjs SONG.json...

quiet = share of the time it is 12 dB or more under its usual level, drop = how fast it lets go
(dB in one second, the steepest twentieth), step = largest change of its level from one part to the next.
Songs that breathe as a whole do this on purpose; they are marked.
"""
import copy
import json
import os
import sys
from multiprocessing import Pool

import numpy as np

import fit

HELD = {'strings', 'violins', 'horn', 'organ', 'reed', 'clarinet', 'glass', 'bowed', 'choir', 'saw', 'hollow', 'warm'}


def one(job):
    rend, p = job
    s = json.load(open(p))
    t = copy.deepcopy(s)
    t['layers'] = [l for l in t['layers'] if l['inst'] in HELD and l['role'] != 'chords']
    if not t['layers']:
        return dict(id=s['id'])
    r = fit.Renderer(rend, f"gaps-{s['id']}-{os.getpid()}")
    rows = []
    for l in t['layers']:
        # where this part is most to the front
        front = [l['level'] + c['on'].get(l['id'], -99) - max(q['level'] + c['on'].get(q['id'], -99) for q in s['layers']) for c in s['scenes']]
        k = int(np.argmax(front))
        if front[k] < -16:
            continue
        one = copy.deepcopy(s)
        c = one['scenes'][k]
        c['on'] = {i: (v if i == l['id'] else -99) for i, v in c['on'].items()}
        x = r([{'moment': fit.moment(one, k), 'sec': 45}], seed=31)
        n = 11025
        m = x.shape[1] // n
        e = 10 * np.log10((x[:, :m * n].reshape(2, m, n) ** 2).mean((0, 2)) + 1e-9)
        near = [q['level'] + c2['on'].get(q['id'], -99) for c2 in s['scenes'] for q in [l] if q['level'] + c2['on'].get(q['id'], -99) > -60]
        rows.append(dict(part=l['id'], quiet=round(float(np.mean(e < np.percentile(e, 75) - 12)), 2), drop=round(float(-np.percentile(e[4:] - e[:-4], 5)), 1),
                         step=round(max([abs(a - b) for a, b in zip(near, near[1:])], default=0), 1)))
    r.close()
    return dict(id=s['id'], breathes=(s.get('breath') or {}).get('depth', 0), parts=rows)


def main():
    with Pool(4) as p:
        for q in p.imap(one, [(sys.argv[1], f) for f in sys.argv[2:]]):
            for a in q.get('parts', []):
                off = a['quiet'] > 0.08 or a['drop'] > 9
                print(f"{q['id']:22s} {a['part']:16s} quiet {a['quiet']:.2f} drop {a['drop']:4.1f} step {a['step']:4.1f}{'  breathes' if q['breathes'] >= 5 else '  <- on and off' if off else ''}", flush=True)


if __name__ == '__main__':
    main()
