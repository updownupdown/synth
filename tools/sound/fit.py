"""Tunes a song's layers until a render measures like the recording.

Step 1 solves the level of every layer in every scene, and the tape tone, from solo renders.
Step 2 searches the remaining settings against the score.
Usage: fit.py BASE.json REF_FEATURES_DIR RENDER.mjs OUT_DIR SONG [--evals N] [--from FITTED.json] [--seed N]
"""
import copy
import json
import os
import subprocess
import sys
import time

import numpy as np

from features import BANDS, CENTERS, FREQ, GROUPS, SR, WIDEI, _frames, describe
from score import Ruler, W, load_dir, total

LOUD = 46.0  # the reference scale to full scale, chosen so songs average about -20 LUFS


class Renderer:
    def __init__(self, path, tag):
        self.p = subprocess.Popen(['node', path], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        self.out = f'/dev/shm/fit_{tag}_{os.getpid()}.f32'

    def __call__(self, parts, warm=5.0, seed=7):
        self.p.stdin.write(json.dumps({'out': self.out, 'seed': seed, 'warm': warm, 'parts': parts}) + '\n')
        self.p.stdin.flush()
        r = self.p.stdout.readline()
        if not r.startswith('ok'):
            raise RuntimeError(r)
        return np.fromfile(self.out, np.float32).reshape(-1, 2).T.astype(np.float64)

    def close(self):
        self.p.stdin.close()
        self.p.wait()
        if os.path.exists(self.out):
            os.remove(self.out)


def moment(song, i):
    s = song['scenes'][i]
    return {'harmony': {**song['harmony'], **s['harmony']}, 'space': song['space'], 'tape': song['tape'],
            'layers': [{**l, 'level': l['level'] + s['on'][l['id']]} for l in song['layers'] if s['on'].get(l['id'], -99) > -60]}


def bands(x):
    p = (np.abs(_frames(x[0])) ** 2 + np.abs(_frames(x[1])) ** 2) / 2 + 1e-9
    return 10 * np.log10(np.array([p[:, b].mean() * len(b) for b in BANDS]) + 1e-9)


def eq_basis():
    f = CENTERS
    bell = lambda c, w: np.exp(-(np.log2(f / c) / w) ** 2)
    return np.stack([1 / (1 + (f / 95) ** 2.2), bell(240, 1.1), bell(700, 1.1), bell(2200, 1.1), 1 / (1 + (5200 / f) ** 2.2)])


def solve_levels(song, render, seed=7, tie=0.25, eq_cost=0.5, ruler=None):
    from scipy.optimize import minimize
    L, S = song['layers'], song['scenes']
    nl, ns = len(L), len(S)
    solo = np.full((nl, ns, len(BANDS)), -90.0)
    flat = copy.deepcopy(song)
    flat['tape'] = {**song['tape'], 'eq': [0] * 5, 'hiss': -90, 'drive': 0}
    for l in range(nl):
        parts = []
        for s in range(ns):
            m = moment({**flat, 'layers': [{**L[l], 'level': 0}], 'scenes': [{**S[s], 'on': {L[l]['id']: 0}}]}, 0)
            parts.append({'moment': m, 'sec': 14})
        x = render(parts, seed=seed)
        n = x.shape[1] // ns
        for s in range(ns):
            solo[l, s] = bands(x[:, s * n:(s + 1) * n])
    R = np.array([r['band'] for r in song['refs']]) + LOUD
    Q = eq_basis()
    top = R.max(1, keepdims=True)
    w = np.clip(1 + (R - top + 34) / 45, 0.12, 1)
    if ruler is not None:  # count each band by how much the score cares about it
        k = len(BANDS)
        care = np.sqrt(ruler.weight['timbre'][:k]) / ruler.scale['timbre'][:k]
        w = w ** 0.5 * (care / care.mean())[None]
    hiss = 10 * np.log10(np.array([len(b) for b in BANDS]) * 1.0) - 6  # a floor under everything
    prior = np.array([[l['level'] + S[s]['on'][l['id']] for s in range(ns)] for l in L]) if song.get('fitted') else None

    def unpack(v):
        return v[:nl], v[nl:nl + nl * ns].reshape(nl, ns), v[nl + nl * ns:]

    def loss(v):
        g, d, eq = unpack(v)
        lev = g[:, None] + d
        P = 10 ** ((solo + lev[:, :, None]) / 10)
        tot = P.sum(0) + 10 ** (hiss / 10)
        e = 10 * np.log10(tot) + eq @ Q - R
        hub = np.where(np.abs(e) < 6, e ** 2 / 2, 6 * np.abs(e) - 18)
        f = (w * hub).sum() / (w.sum())
        # gradient
        dh = np.clip(e, -6, 6) * w / w.sum()
        gl = (dh[None] * P / tot[None]).sum(2)
        reg = tie * (np.minimum(np.abs(d), 40) ** 2).mean() * 0.02 + eq_cost * (eq ** 2).mean() * 0.05
        gd = gl + tie * 0.02 * 2 * d / d.size
        ge = (dh.sum(0) * Q).sum(1) + eq_cost * 0.05 * 2 * eq / 5
        return f + reg, np.concatenate([gl.sum(1), gd.ravel(), ge])

    best = None
    rng = np.random.default_rng(1)
    for k in range(4):
        g0 = np.median(R.max(1) - solo.max(2), 1) - 6 + rng.normal(0, 4, nl) * (k > 0) if prior is None or k else prior.mean(1)
        v0 = np.concatenate([g0, np.zeros(nl * ns), np.zeros(5)])
        r = minimize(loss, v0, jac=True, method='L-BFGS-B', bounds=[(-60, 30)] * nl + [(-45, 20)] * (nl * ns) + [(-14, 14)] * 5, options={'maxiter': 600})
        if best is None or r.fun < best.fun:
            best = r
    g, d, eq = unpack(best.x)
    out = copy.deepcopy(song)
    lev = g[:, None] + d
    # a layer that never matters in a scene is silent there
    P = 10 ** ((solo + lev[:, :, None]) / 10)
    share = (P / (P.sum(0) + 1e-9)).max(2)
    for l in range(nl):
        m = lev[l].max()
        out['layers'][l]['level'] = round(float(m), 1)
        for s in range(ns):
            out['scenes'][s]['on'][L[l]['id']] = -99 if share[l, s] < 0.04 else round(float(lev[l, s] - m), 1)
    out['tape']['eq'] = [round(float(q), 1) for q in eq]
    out['fitted'] = True
    return out, float(best.fun)


# name, log scale?, step, low, high
KNOBS = [('attack', 1, .4, .002, 9), ('release', 1, .35, .08, 14), ('cut', 1, .4, 120, 14000), ('open', 0, .5, 0, 3), ('waver', 1, .5, .05, 14), ('depth', 0, .15, 0, .95), ('grit', 0, .12, 0, 1),
         ('width', 0, .2, 0, 1), ('room', 0, .25, 0, 1.6), ('echo', 0, .15, 0, .9), ('drive', 0, .12, 0, .8), ('busy', 0, .18, .05, 1), ('every', 1, .25, .4, 40), ('colour', 0, .2, 0, 1), ('level', 0, 2.5, -60, 34)]
SPACE = [('decay', 1, .35, .6, 22), ('size', 1, .2, .4, 1.6), ('damp', 1, .4, 500, 12000), ('low', 1, .3, .3, 1.8), ('level', 0, 2.5, -30, 10), ('shimmer', 0, .1, 0, .7), ('width', 0, .2, 0, 1), ('echoBack', 0, .15, 0, .85)]
TAPE = [('side', 0, .2, .2, 2), ('wow', 0, .15, 0, 1), ('drive', 0, .1, 0, .6), ('hiss', 0, 5, -90, -22)]
STRUCK = {'piano', 'pan', 'marimba', 'wood', 'bar', 'glock', 'chime', 'guitar', 'harp', 'drum'}


def knobs(song):
    out = []
    for i, l in enumerate(song['layers']):
        for k in KNOBS:
            if k[0] == 'attack' and l['inst'] in STRUCK and l['role'] != 'swell':
                continue
            if k[0] == 'every' and (l['every'] == 0 or l['role'] in ('chords', 'hits')):
                continue
            if k[0] == 'busy' and l['role'] == 'air':
                continue
            if k[0] == 'colour' and l['inst'] not in ('sub', 'drum', 'air'):
                continue
            if k[0] == 'waver' and l['depth'] < .02:
                continue
            out.append(('layers', i, *k))
        for s in range(len(song['scenes'])):
            if song['scenes'][s]['on'][l['id']] > -60:
                out.append(('on', s, l['id'], 0, 2.5, -50, 0))
    for i, l in enumerate(song['layers']):
        if l['role'] in ('drone', 'swell', 'chords', 'pulse'):
            out += [('int', i, 'voices', 0, 1.2, 1, 9)]
        if l['follow'] and l['role'] not in ('hits', 'air', 'bass'):
            out += [('int', i, 'lo', 0, 3, 24, l['hi'] - 7), ('int', i, 'hi', 0, 3, l['lo'] + 7, 100)]
    out += [('hold', None, None, 1, .3, 1.8, 24)]
    out += [('space', None, *k) for k in SPACE] + [('tape', None, *k) for k in TAPE] + [('eq', i, None, 0, 1.5, -14, 14) for i in range(5)]
    return out


def get(song, k):
    if k[0] == 'int':
        return song['layers'][k[1]][k[2]]
    if k[0] == 'hold':
        return 5.0
    if k[0] == 'layers':
        return song['layers'][k[1]][k[2]]
    if k[0] == 'on':
        return song['scenes'][k[1]]['on'][k[2]]
    if k[0] == 'eq':
        return song['tape']['eq'][k[1]]
    return song[k[0]][k[2]]


def put(song, k, v):
    if k[0] == 'int':
        song['layers'][k[1]][k[2]] = int(np.clip(round(v), k[5], k[6]))
        return
    if k[0] == 'hold':
        for c in song['scenes']:
            c['harmony']['hold'] = [round(float(np.clip(h * v / 5.0, 1.8, 24)), 2) for h in c['harmony']['hold']]
        return
    v = float(np.clip(v, k[5], k[6]))
    v = float(f'{v:.3g}') if abs(v) < 1000 else float(round(v))
    if k[0] == 'layers':
        song['layers'][k[1]][k[2]] = v
    elif k[0] == 'on':
        song['scenes'][k[1]]['on'][k[2]] = v
    elif k[0] == 'eq':
        song['tape']['eq'][k[1]] = v
    else:
        song[k[0]][k[2]] = v


def sweep(song, rng):
    """One change to every layer at once: wider, wetter, darker, slower, livelier."""
    name, log, step, lo, hi = [('width', 0, .25, 0, 1), ('room', 0, .25, 0, 1.6), ('cut', 1, .35, 120, 14000), ('attack', 1, .4, .002, 9), ('release', 1, .4, .08, 14),
                               ('depth', 0, .2, 0, .95), ('grit', 0, .15, 0, 1), ('open', 0, .5, 0, 3), ('busy', 0, .15, .05, 1), ('echo', 0, .15, 0, .9), ('waver', 1, .5, .05, 14)][rng.integers(11)]
    z = rng.normal() * step
    for l in song['layers']:
        if name == 'attack' and l['inst'] in STRUCK:
            continue
        v = l[name] * np.exp(z) if log else l[name] + z
        l[name] = float(f'{float(np.clip(v, lo, hi)):.3g}')


def parts_of(song, sec=15):
    return [{'moment': moment(song, i), 'sec': sec + 0.02} for i in range(len(song['scenes']))]


def evaluate(song, render, ruler, seed=7, sec=15):
    x = render(parts_of(song, sec), seed=seed)
    pk = np.abs(x).max()
    f = describe(x)
    if len(f['timbre']) == 0:
        return -200, {}
    s = ruler.score(f, song['id'])
    return total(s) - (3 if pk > 0.97 else 0), s


def main():
    base, refdir, rend, outdir, name = sys.argv[1:6]
    arg = lambda k, d: type(d)(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
    evals, seed = arg('--evals', 120), arg('--seed', 7)
    song = next(s for s in json.load(open(arg('--from', base))) if s['id'] == name) if arg('--from', '') == '' or not arg('--from', '').endswith(name + '.json') else json.load(open(arg('--from', '')))
    song['tape'].setdefault('side', 1)
    if not any(l['id'] == 'air-rumble' for l in song['layers']):
        fresh = next(s for s in json.load(open(base)) if s['id'] == name)
        song['layers'].append(next(l for l in fresh['layers'] if l['id'] == 'air-rumble'))
        for c in song['scenes']:
            c['on']['air-rumble'] = -99
    for l in song['layers']:
        if 'grit' not in l:
            l['grit'] = 0.08
            if l['role'] == 'drone':
                l['busy'] = 1
    ruler = Ruler(load_dir(refdir))
    render = Renderer(rend, name)
    t0 = time.time()
    seeds = (seed, seed + 31)

    def judge(c, bar=None):
        """Mean score over two performances. The second is skipped when the first is already worse."""
        a, d = evaluate(c, render, ruler, seeds[0])
        if bar is not None and a <= bar[0] - 1.5:
            return (a, a), -999, d
        b_, d2 = evaluate(c, render, ruler, seeds[1])
        return (a, b_), (a + b_) / 2, {g: (d[g] + d2[g]) / 2 for g in GROUPS if g in d and g in d2}

    if not song.get('fitted'):
        song, _ = solve_levels(song, render, seed, ruler=ruler)
        each, best, detail = judge(song)
    else:
        each, best, detail = judge(song)
        if evals:  # start a new round from fresh levels if they are better
            c, _ = solve_levels(song, render, seed, ruler=ruler)
            e2, v, d = judge(c, each)
            if v > best:
                song, each, best, detail = c, e2, v, d
    start = best
    rng = np.random.default_rng(seed + len(name))
    ks = knobs(song)
    gain = np.ones(len(ks))
    scale = 1.0
    for e in range(evals):
        if e and e % 40 == 0:  # moved filters change the balance, so solve levels again and keep it if it helps
            c, _ = solve_levels(song, render, seed, ruler=ruler)
            e2, v, d = judge(c, each)
            if v > best:
                song, each, best, detail = c, e2, v, d
                ks = knobs(song)
                gain = np.ones(len(ks))
        c = copy.deepcopy(song)
        n = 1 + rng.poisson(max(1.0, len(ks) * 0.05))
        pick = rng.choice(len(ks), size=min(n, len(ks)), replace=False, p=gain / gain.sum())
        if rng.random() < 0.3:
            sweep(c, rng)
            pick = pick[:rng.integers(0, 3)]
        for i in pick:
            k = ks[i]
            v = get(c, k)
            z = rng.normal() * k[4] * scale
            put(c, k, v * np.exp(z) if k[3] else v + z)
        e2, v, d = judge(c, each)
        if v > best:
            song, each, best, detail = c, e2, v, d
            gain[pick] *= 1.5
            scale = min(1.6, scale * 1.15)
        else:
            gain[pick] *= 0.96
            scale = max(0.4, scale * 0.985)
    check, cd = evaluate(song, render, ruler, seed + 100)
    render.close()
    song['score'] = {'fit': round(best, 1), 'check': round(check, 1), **{g: round(cd[g]) for g in GROUPS}}
    json.dump(song, open(os.path.join(outdir, name + '.json'), 'w'))
    print(f"{name:22s} start {start:6.1f} fit {best:6.1f} new-seed {check:6.1f} | " + ' '.join(f'{g} {cd[g]:.0f}' for g in GROUPS) + f" | {time.time() - t0:.0f}s", flush=True)


if __name__ == '__main__':
    main()
