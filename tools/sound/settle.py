"""Takes out what the ear objects to and sets the balance again, without any search:

  settle.py BASE.json REF_DIR REF_WAV_DIR RENDER.mjs OUT_DIR song

- No noise layers (they come and go like waves), no flutter except a trace on bowed strings, little drive.
- Slow swells inside held notes stay shallow. How far whole swells fall is set from the recording.
- The bass plays its note and nothing on top of it.
- Every song ends up equally loud, with room above the peaks.
"""
import copy
import json
import os
import sys

import numpy as np
import soundfile

import fit
from features import describe
from long import facts
from score import Ruler, load_dir

BOWED = {'strings', 'violins'}
LOUD = -24.0


def clean(s):
    s = copy.deepcopy(s)
    s['layers'] = [l for l in s['layers'] if l['role'] != 'air']
    live = {l['id'] for l in s['layers']}
    for c in s['scenes']:
        c['on'] = {k: v for k, v in c['on'].items() if k in live}
    for l in s['layers']:
        l['grit'] = round(min(l['grit'], 0.06), 2) if l['inst'] in BOWED else 0
        l['depth'] = round(min(l['depth'], 0.18 if l['waver'] < 2 else 0.25), 2)
        l['drive'] = round(min(l['drive'], 0.12), 2)
        if l['role'] == 'bass':
            l['busy'] = 0
    t = s['tape']
    t['drive'] = min(t['drive'], 0.04)
    t['hiss'] = min(t['hiss'], -62)
    t['eq'] = [float(np.clip(q, -7, 5)) for q in (t['eq'] + [0])[:6]]
    t.setdefault('sides', [0, 0, 0, 0])
    return s


def full(s):
    return [{'moment': fit.moment(s, k), 'sec': float(np.clip(c['dur'], 15, 40))} for k, c in enumerate(s['scenes'])]


def main():
    base, refdir, wav, rend, out, name = sys.argv[1:7]
    s = clean(next(q for q in json.load(open(base)) if q['id'] == name))
    refs = next(q for q in json.load(open(os.environ.get('REFS', '/root/lab/fit/base2.json'))) if q['id'] == name)
    s['refs'], s['fitted'] = refs['refs'], True
    ruler = Ruler(load_dir(refdir))
    render = fit.Renderer(rend, 'settle-' + name)
    y, sr = soundfile.read(os.path.join(wav, name + '.wav'), always_2d=True, frames=44100 * 300)
    want = facts(y.T, sr)
    swells = [l for l in s['layers'] if l['role'] == 'swell']
    if swells:  # how far the sound falls back between swells
        best = None
        for b in (0.0, 0.35, 0.7, 1.0):
            for l in swells:
                l['busy'] = b
            f = facts(render(full(s), seed=5))
            e = abs(f['jump'] - want['jump']) + 0.5 * max(0, f['peak over usual'] - want['peak over usual'])
            if best is None or e < best[0]:
                best = (e, b)
        for l in swells:
            l['busy'] = best[1]
    fit.EQ_LIMIT = (-7, 5)
    s, _ = fit.solve_levels(s, render, 7, ruler=ruler)
    s = fit.solve_sides(s, render, ruler, 7)
    s['tape']['sides'] = [float(np.clip(q, -30, 9)) for q in s['tape']['sides']]
    x = render(full(s), seed=8)
    gain = LOUD - 10 * np.log10((x ** 2).mean())
    pk = 20 * np.log10(np.abs(x).max())
    gain = min(gain, -5.5 - pk)
    for l in s['layers']:
        l['level'] = round(l['level'] + float(gain), 1)
    got = facts(render(full(s), seed=9))
    v, d, _ = fit.evaluate(s, render, ruler, 4242)
    render.close()
    json.dump(s, open(os.path.join(out, name + '.json'), 'w'))
    print(f"{name:20s} score {v:5.1f} swell {swells and best[1]} gain {gain:5.1f} | " + ', '.join(f'{k} {got[k]:.1f}/{want[k]:.1f}' for k in want), flush=True)


if __name__ == '__main__':
    main()
