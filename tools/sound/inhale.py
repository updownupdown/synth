"""Gives a song the breathing measured in its recording, and evens out the loudness afterwards.

  inhale.py SONG.json REF_WAV_DIR RENDER.mjs OUT.json
"""
import json
import os
import sys

import numpy as np
import soundfile

import fit
from breath import breath

LOUD = -24.0


def play(s, render, seed, sec=36):
    return render([{'moment': fit.moment(s, k), 'sec': float(np.clip(c["dur"], 20, sec))} for k, c in enumerate(s['scenes'])], seed=seed)


def main():
    src, wav, rend, dst = sys.argv[1:5]
    s = json.load(open(src))
    x, sr = soundfile.read(os.path.join(wav, s['id'] + '.wav'), always_2d=True, dtype='float32')
    want = breath(x.T, sr)
    render = fit.Renderer(rend, f"inhale-{s['id']}-{os.getpid()}")
    s.pop('breath', None)
    was = breath(play(s, render, 3))
    note = 'none'
    if want['depth'] >= 9 and want['rate'] > 0.065 and want['step'] > was['step'] * 1.3:  # only where the whole sound clearly comes and goes
        often = 1 / want['rate']
        every = want['every'] if want.get('still', 0) < 0.35 else float(np.sqrt(want['every'] * often))
        sh = np.array(want['share'], float)
        sh = np.clip(sh / max(1, sh.max()), 0.25, 1)
        b = dict(every=round(float(np.clip(every, 3, 26)), 2), depth=0.0, rise=round(float(np.clip(want['rise'] + 0.06, 0.15, 0.6)), 2),
                 loose=round(float(np.clip(1.1 - want['even'], 0.15, 0.9)), 2), share=[round(float(v), 2) for v in sh])
        s['breath'] = b
        best = (abs(np.log(was['step'] / want['step'])), 0.0, was)
        for d in (0.6 * want['depth'], want['depth'], 1.4 * want['depth']):
            b['depth'] = round(float(min(26, d)), 1)
            got = breath(play(s, render, 3))
            e = abs(np.log(got['step'] / want['step'])) + 0.3 * abs(np.log(max(got['depth'], 1) / want['depth']))
            if e < best[0]:
                best = (e, b['depth'], got)
        b['depth'] = best[1]
        note = f"every {b['every']} depth {b['depth']} loose {b['loose']}, 1 s change {was['step']:.1f} -> {best[2]['step']:.1f} of {want['step']:.1f}"
        if b['depth'] == 0:
            del s['breath']
    y = play(s, render, 8)
    pk = 20 * np.log10(np.abs(y).max())
    # loudness as it is heard: of the full parts, not of the gaps
    e = 10 * np.log10((y[:, :y.shape[1] // 4410 * 4410].reshape(2, -1, 4410) ** 2).mean((0, 2)) + 1e-9)
    loud = 10 * np.log10(np.mean(10 ** (e[e > np.percentile(e, 40)] / 10)))
    gain = min(LOUD + 1 - loud, -4.5 - pk)
    for l in s['layers']:
        l['level'] = round(l['level'] + float(gain), 1)
    render.close()
    json.dump(s, open(dst, 'w'))
    print(f"{s['id']:22s} {note} | gain {gain:+.1f}", flush=True)


if __name__ == '__main__':
    main()
