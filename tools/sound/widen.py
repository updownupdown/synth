"""Sets how loud the difference between left and right is in four regions, so that it matches the recording: widen.py SONG.json REF_DIR RENDER.mjs OUT.json"""
import json
import os
import sys

import numpy as np

import fit
from features import describe


def main():
    src, refdir, rend, dst = sys.argv[1:5]
    s = json.load(open(src))
    want = np.median(np.load(f"{refdir}/{s['id']}.npz")['space'], 0)[0::2]
    render = fit.Renderer(rend, f"wide-{s['id']}-{os.getpid()}")
    s['tape'].setdefault('sides', [0, 0, 0, 0])
    was = None
    for _ in range(3):
        have = np.median(np.concatenate([describe(render(fit.parts_of(s, 15), seed=k))['space'] for k in (5, 6)]), 0)[0::2]
        was = have if was is None else was
        s['tape']['sides'] = [round(float(np.clip(a + 0.9 * (w - h), -30, 9)), 1) for a, w, h in zip(s['tape']['sides'], want, have)]
    render.close()
    json.dump(s, open(dst, 'w'))
    print(s['id'], 'want', want.round(1), 'was', was.round(1), 'last', have.round(1), 'sides', s['tape']['sides'], flush=True)


if __name__ == '__main__':
    main()
