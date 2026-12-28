"""Matches the tone and loudness of each part of a song to the same part of its recording, with six broad
tone controls. The instruments keep their balance.

  tint.py SONG.json REF_DIR REF_WAV_DIR RENDER.mjs OUT.json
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
from inhale import play
from mend import LOUD, heard
from score import Ruler, load_dir


def main():
    src, refdir, wav, rend, dst = sys.argv[1:6]
    s = json.load(open(src))
    ruler = Ruler(load_dir(refdir))
    render = fit.Renderer(rend, f"tint-{s['id']}-{os.getpid()}")
    y, sr = soundfile.read(os.path.join(wav, s['id'] + '.wav'), always_2d=True, dtype='float32')
    y = y.T
    n = len(fit.BANDS)
    Q = fit.eq_basis()
    care = np.sqrt(ruler.weight['timbre'][:n]) / ruler.scale['timbre'][:n]
    score = lambda q: float(np.mean([fit.evaluate(q, render, ruler, k)[0] for k in (4242, 77, 11)]))
    was = score(s)
    t = copy.deepcopy(s)
    s['tape']['eq'] = t['tape']['eq'] = (t['tape']['eq'] + [0])[:6]
    at, loud, mine = 0.0, [], []
    for k, c in enumerate(t['scenes']):
        ref = y[:, int(at * sr):int((at + c['dur']) * sr)]
        at += c['dur']
        c['eq'] = [0.0] * 6
        want = describe(ref)['timbre']
        if want.ndim < 2 or not len(want):  # next to silent
            loud.append(heard(ref) if ref.shape[1] > 88200 else -40.0)
            mine.append(heard(render([{'moment': fit.moment(t, k), 'sec': 20}], seed=6)))
            continue
        want = np.median(want[:, :n], 0)
        for _ in range(2):
            x = render([{'moment': fit.moment(t, k), 'sec': 32}], seed=5)
            e = want - np.median(describe(x)['timbre'][:, :n], 0)
            room = np.array(c['eq'])
            r = lsq_linear(np.vstack([Q.T * care[:, None], np.eye(6) * 0.08]), np.concatenate([e * care, np.zeros(6)]),
                           bounds=(-12 - room - 1e-6, np.array([5, 5, 5, 4, 2.5, 2.5]) - room + 1e-6))
            c['eq'] = [round(float(a + b), 1) for a, b in zip(c['eq'], r.x)]
        x = render([{'moment': fit.moment(t, k), 'sec': 32}], seed=6)
        loud.append(heard(ref))
        mine.append(heard(x))
    loud, mine = np.array(loud), np.array(mine)
    off = np.clip((loud - loud.max()) * 0.8 - (mine - mine.max()), -9, 6)
    for c, o in zip(t['scenes'], off):
        c['on'] = {k: round(v + float(o), 1) if v > -60 else v for k, v in c['on'].items()}
    now = score(t)
    if now > was - 1:
        s = t
    x = play(s, render, 8)
    gain = float(min(LOUD - heard(x), -4.5 - 20 * np.log10(np.abs(x).max())))
    for l in s['layers']:
        l['level'] = round(l['level'] + gain, 1)
    render.close()
    json.dump(s, open(dst, 'w'))
    print(f"{s['id']:22s} {was:.0f} -> {now:.0f} {'kept' if s is t else 'left as it was'} | " + ' '.join(str([round(v) for v in c.get('eq', [])]) for c in t['scenes']) + f' | parts {[round(float(o)) for o in off]}', flush=True)


if __name__ == '__main__':
    main()
