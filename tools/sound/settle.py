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
from scipy.optimize import lsq_linear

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
    t['eq'] = [float(np.clip(q, -8, 6)) for q in (t['eq'] + [0])[:6]]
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
    s['tape']['sides'] = [0, 0, 0, 0]
    # tone: only the six broad controls move, the instruments keep their balance
    Q = fit.eq_basis()
    care = np.sqrt(ruler.weight['timbre'][:len(fit.BANDS)]) / ruler.scale['timbre'][:len(fit.BANDS)]
    ref = np.median(ruler.refs[name]['timbre'][:, :len(fit.BANDS)], 0)
    for _ in range(2):
        got = np.median(describe(render(full(s), seed=5))['timbre'][:, :len(fit.BANDS)], 0)
        e = ref - got
        r = lsq_linear(np.vstack([Q.T * care[:, None], np.eye(6) * 0.05]), np.concatenate([e * care, np.zeros(6)]),
                       bounds=([-8 - q for q in s['tape']['eq']], [6 - q + 1e-6 for q in s['tape']['eq']]))
        s['tape']['eq'] = [round(float(q + d), 1) for q, d in zip(s['tape']['eq'], r.x)]
    # parts: as loud beside each other as in the recording, but never more than it
    loud = np.array([10 * np.log10(np.mean([10 ** (v / 10) for v in r_['band']])) for r_ in s['refs']])
    x = render(fit.parts_of(s, 14), seed=6)
    n = x.shape[1] // len(s['scenes'])
    mine = np.array([10 * np.log10((x[:, i * n:(i + 1) * n] ** 2).mean() + 1e-9) for i in range(len(s['scenes']))])
    off = np.clip((loud - loud.max()) - (mine - mine.max()), -8, 8)
    for c, o in zip(s['scenes'], off):
        for k in c['on']:
            if c['on'][k] > -60:
                c['on'][k] = round(c['on'][k] + 0.7 * float(o), 1)
    swells = [l for l in s['layers'] if l['role'] == 'swell']
    best = None
    if swells:  # how far the sound falls back between swells
        for b in (0.0, 0.35, 0.7, 1.0):
            for l in swells:
                l['busy'] = b
            f = facts(render(full(s), seed=5))
            e = abs(f['jump'] - want['jump']) + 0.5 * max(0, f['peak over usual'] - want['peak over usual']) + 0.3 * b
            if best is None or e < best[0]:
                best = (e, b)
        for l in swells:
            l['busy'] = best[1]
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
