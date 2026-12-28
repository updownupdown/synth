"""Checks that a blend of two songs lands between them: between.py SONGS.json REF_DIR RENDER_BLEND.mjs"""
import json
import sys

import fit
from features import describe
from score import Ruler, load_dir, total

PAIRS = [('first-sleep', 'impermanence'), ('atomos', 'caden-cotard'), ('broken-harbors', 'midwayer'), ('gateroom', 'all-farewells'), ('noumenon', 'first-sleep'), ('dont-bother', 'ballade-alain')]


def main():
    songs = {s['id']: s for s in json.load(open(sys.argv[1]))}
    ruler = Ruler(load_dir(sys.argv[2]))
    names = [n for n in ruler.refs if n != 'puppet-wide']
    render = fit.Renderer(sys.argv[3], 'between')
    good = 0
    for a, b in PAIRS:
        row, ranks = [], []
        for w in (0, .25, .5, .75, 1):
            ms = [fit.moment(songs[n], i) for n in (a, b) for i in (1, 2)]
            parts = [{'blend': [ms[i], ms[2 + i]], 'weights': [1 - w, w], 'sec': 15.02} for i in (0, 1)]
            f = describe(render(parts, seed=5))
            t = {n: total(ruler.score(f, n)) for n in names}
            row.append((t[a], t[b]))
            order = sorted(names, key=lambda n: -t[n])
            ranks.append((order.index(a) + 1, order.index(b) + 1))
        good += min(ranks[2]) <= 5
        print(f'{a} > {b}: ' + '  '.join(f'{w}: {x:.0f}/{y:.0f} (#{r[0]}/#{r[1]})' for w, (x, y), r in zip((0, .25, .5, .75, 1), row, ranks)), flush=True)
    render.close()


main()
