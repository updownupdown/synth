"""Sets songs to the same loudness, with room above the peaks: even.py RENDER.mjs SONG.json..."""
import json
import os
import sys

import numpy as np

import fit
from inhale import play
from mend import LOUD, heard

for p in sys.argv[2:]:
    s = json.load(open(p))
    render = fit.Renderer(sys.argv[1], f"even-{s['id']}-{os.getpid()}")
    x = play(s, render, 8, 24)
    render.close()
    gain = float(min(LOUD - heard(x), -4.5 - 20 * np.log10(np.abs(x).max())))
    for l in s['layers']:
        l['level'] = round(l['level'] + gain, 1)
    json.dump(s, open(p, 'w'))
    print(f"{s['id']} {gain:+.1f}", flush=True)
