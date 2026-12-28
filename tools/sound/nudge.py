"""Small, bounded corrections to a song whose parts are already right: room, one tone for the whole song, balance.
Tries a step, keeps it when both judges together like it better. Notes, chords and instruments stay as they are.

  nudge.py SONG.json REF_FEAT REF_SECOND RENDER.mjs OUT.json [TRIES]
"""
import copy, json, os, sys
import numpy as np
import fit, second
from score import Ruler, load_dir


def knobs(s):
    k = [(('space', 'level'), 1.5, s['space']['level'] - 4, s['space']['level'] + 3), (('space', 'decay'), .15, s['space']['decay'] * .65, s['space']['decay'] * 1.3, 'log'), (('space', 'damp'), .3, 700, 9000, 'log')]
    base = (s['tape']['eq'] + [0] * 6)[:6]
    k += [(('tape', 'eq', i), 1.5, max(-12, base[i] - 6), min(6, base[i] + 6)) for i in range(6)]
    for i, l in enumerate(s['layers']):
        if l['level'] < -40: continue
        k += [(('layers', i, 'level'), 2.0, l['level'] - 7, l['level'] + 7), (('layers', i, 'cut'), .3, 250, 9000, 'log'), (('layers', i, 'room'), .12, 0, 1.4)]
        if (l.get('hand') or {}).get('tune'): k.append((('layers', i, 'hand', 'tune', 'lo'), 2, l['hand']['tune']['lo'] - 6, l['hand']['tune']['lo'] + 3, 'int'))
    return k


def get(s, p):
    for q in p: s = s[q]
    return s


def put(s, p, v):
    for q in p[:-1]: s = s[q]
    s[p[-1]] = v


def main():
    src, feat, sec, rend, dst = sys.argv[1:6]
    tries = int(sys.argv[6]) if len(sys.argv) > 6 else 60
    s = json.load(open(src))
    s['tape']['eq'] = (s['tape']['eq'] + [0] * 6)[:6]
    R, J = Ruler(load_dir(feat)), second.Judge(second.load_dir(sec))
    r = fit.Renderer(rend, 'n' + str(os.getpid()))

    def worth(q, seed):
        a = np.mean([fit.evaluate(q, r, R, seed + d)[0] for d in (0,)])
        b = J.score(second.describe(r(fit.parts_of(q, 12), seed=seed)), q['id'])
        return a, b, a + .6 * b

    K, rng = knobs(s), np.random.default_rng(3)
    step = np.ones(len(K))
    best, first = worth(s, 101), None
    first = best
    for n in range(tries):
        t = copy.deepcopy(s)
        used = rng.choice(len(K), size=min(len(K), int(rng.integers(1, 4))), replace=False)
        for i in used:
            p, d, lo, hi, *kind = K[i]
            v, z = get(t, p), rng.normal() * step[i]
            v = v * np.exp(z * d) if 'log' in kind else v + z * d
            v = float(np.clip(v, lo, hi))
            if 'int' in kind:
                w = get(t, p[:-1])['hi'] - get(t, p)
                put(t, p, int(round(v))); get(t, p[:-1])['hi'] = int(round(v)) + w
            else: put(t, p, round(v, 3))
        now = worth(t, 101)
        if now[2] > best[2] + .3: s, best = t, now; step[used] *= 1.25
        else: step[used] *= .93
    check = worth(s, 900)
    old = worth(json.load(open(src)), 900)
    r.close()
    json.dump(s, open(dst, 'w'))
    print(f"{s['id']:22s} tuned on {first[0]:.0f}/{first[1]:.0f} -> {best[0]:.0f}/{best[1]:.0f}   fresh notes {old[0]:.0f}/{old[1]:.0f} -> {check[0]:.0f}/{check[1]:.0f}", flush=True)


if __name__ == '__main__': main()
