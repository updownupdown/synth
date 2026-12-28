"""Matches the tone of a song to its recording with six broad tone controls, one setting for the whole song,
and the loudness of each part to the same part. The instruments keep their balance.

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


SWAY = 1.2  # dB a part's tone may differ from the song's
SPAN = 3.5  # dB between the softest part and the loudest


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
    score = lambda q: float(np.mean([fit.evaluate(q, render, ruler, k)[0] for k in (4242, 77)]))
    was = score(s)
    t = copy.deepcopy(s)
    s['tape']['eq'] = t['tape']['eq'] = (t['tape']['eq'] + [0])[:6]
    # One tone for the whole song: a place keeps its sound, and its parts differ by who plays. A part may lean by SWAY.
    base = np.array(t['tape']['eq'], float)
    at, loud, mine, wants = 0.0, [], [], []
    for k, c in enumerate(t['scenes']):
        ref = y[:, int(at * sr):int((at + c['dur']) * sr)]
        at += c['dur']
        c['eq'] = [0.0] * 6
        want = describe(ref)['timbre']
        quiet = want.ndim < 2 or not len(want)  # next to silent
        wants.append(None if quiet else np.median(want[:, :n], 0))
        loud.append(heard(ref) if ref.shape[1] > 88200 else -40.0)
    use = [k for k, w in enumerate(wants) if w is not None]
    for _ in range(2):
        rows, rhs = [], []
        for a, k in enumerate(use):
            x = render([{'moment': fit.moment(t, k), 'sec': 28}], seed=5)
            w = care * np.sqrt(min(t['scenes'][k]['dur'], 120) / 60)
            e = (wants[k] - np.median(describe(x)['timbre'][:, :n], 0) + Q.T @ (np.array(t['scenes'][k]['eq']) + np.array(t['tape']['eq'])))
            M = np.zeros((n, 6 * (len(use) + 1)))
            M[:, :6] = M[:, 6 * (a + 1):6 * (a + 2)] = Q.T * w[:, None]
            rows.append(M); rhs.append(e * w)
        hold = np.eye(6 * (len(use) + 1)) * np.concatenate([[0.08] * 6, [0.5] * 6 * len(use)])
        goal = np.zeros(len(hold)); goal[:6] = 0.08 * base
        lift = np.array([5, 5, 5, 4, 2.5, 2.5])
        if any(l['inst'] == 'piano' for l in t['layers']):
            lift = np.array([3, 3, 3, 1, 0, 0])  # what a piano lacks up there is the hiss of the tape, and lifting it makes glass
        top = np.concatenate([base + lift, [SWAY] * 6 * len(use)])
        low = np.concatenate([base - 12, [-SWAY] * 6 * len(use)])
        r = lsq_linear(np.vstack(rows + [hold]), np.concatenate(rhs + [goal]), bounds=(low, top)).x
        t['tape']['eq'] = [round(float(v), 1) for v in r[:6]]
        for a, k in enumerate(use):
            t['scenes'][k]['eq'] = [round(float(v), 1) for v in r[6 * (a + 1):6 * (a + 2)]]
    for k in range(len(t['scenes'])):
        mine.append(heard(render([{'moment': fit.moment(t, k), 'sec': 28}], seed=6)))
    # Louder and softer parts stay, but as a hand would do it: a few dB, never a jump.
    loud, mine = np.array(loud), np.array(mine)
    goal = np.clip((loud - loud.max()) * 0.35, -SPAN, 0)
    off = goal - mine - np.average(goal - mine, weights=[c['dur'] for c in t['scenes']])
    for c, o in zip(t['scenes'], off):
        c['on'] = {k: round(v + float(o), 1) if v > -60 else v for k, v in c['on'].items()}
    now = score(t)
    if now > was - 6:  # a steady place is worth a little likeness
        s = t
    x = play(s, render, 8)
    gain = float(min(LOUD - heard(x), -4.5 - 20 * np.log10(np.abs(x).max())))
    for l in s['layers']:
        l['level'] = round(l['level'] + gain, 1)
    render.close()
    json.dump(s, open(dst, 'w'))
    print(f"{s['id']:22s} {was:.0f} -> {now:.0f} {'kept' if s is t else 'left as it was'} | " + str(t['tape']['eq']) + f' | parts {[round(float(o)) for o in off]}', flush=True)


if __name__ == '__main__':
    main()
