"""Scores the songs exactly as shipped, on performances the tuning never saw, and writes the
table in docs/SOUND_PLAN.md: report.py SONGS.json REF_DIR RENDER.mjs V11_SCORES.json DOC.md [OUT.json]"""
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np

import fit
from features import GROUPS, describe
from score import Ruler, load_dir, total


def main():
    songs = json.load(open(sys.argv[1]))
    ruler = Ruler(load_dir(sys.argv[2]))
    old = json.load(open(sys.argv[4]))

    def one(job):
        n, song = job
        render = fit.Renderer(sys.argv[3], f'report{n}')
        got = [describe(render(fit.parts_of(song, 15), seed=s)) for s in (4242, 777)]
        render.close()
        f = {g: np.concatenate([x[g] for x in got]) for g in GROUPS}
        s = {g: round(v) for g, v in ruler.score(f, song['id']).items() if g in GROUPS}
        s['total'] = round(total(s))
        s['nearest'] = max(ruler.refs, key=lambda m: total(ruler.score(f, m)))
        return song['id'], s

    with ThreadPoolExecutor(4) as pool:
        res = dict(pool.map(one, enumerate(songs)))
    rows = ['| song | v11 | now | timbre | movement | attack | space | harmony | nearest recording |', '|---|---|---|---|---|---|---|---|---|']
    for k, s in sorted(res.items(), key=lambda t: -t[1]['total']):
        near = 'itself' if s['nearest'][:6] == k[:6] else s['nearest']
        rows.append(f"| {k} | {round(old[k]['total']) if k in old else 'new'} | **{s['total']}** | " + ' | '.join(str(s[g]) for g in GROUPS) + f' | {near} |')
    both = [k for k in res if k in old]
    hit = sum(s['nearest'][:6] == k[:6] for k, s in res.items())
    rows.append(f"| **mean** | {np.mean([old[k]['total'] for k in both]):.0f} | **{np.mean([s['total'] for s in res.values()]):.0f}** | " +
                ' | '.join(f"{np.mean([s[g] for s in res.values()]):.0f}" for g in GROUPS) + f' | itself {hit} of {len(res)} |')
    doc = open(sys.argv[5]).read()
    block = '<!-- scores -->\n' + '\n'.join(rows) + '\n<!-- /scores -->'
    doc = re.sub(r'<!-- scores -->.*?<!-- /scores -->', lambda _: block, doc, flags=re.S)
    open(sys.argv[5], 'w').write(doc)
    print('\n'.join(rows))
    if len(sys.argv) > 6:
        json.dump(res, open(sys.argv[6], 'w'), indent=1)


if __name__ == '__main__':
    main()
