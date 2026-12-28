"""A score made only of things James has pointed out by ear, each of which can be named and read:
how many notes begin, how fast, how evenly and how loud (runs, struck or not), in which register and in
which steps, how deep and how often the whole song breathes, loudness that jumps, a low end that hits,
roughness and clicks.

  heard.py refs REF_WAV_DIR OUT.json                     # measures the recordings, three stretches of 40 s each
  heard.py songs REFS.json RENDER.mjs SONG.json...       # score per song and what is furthest off

100 = another stretch of the same recording, 0 = a typical other song. Use it to check, not to tune.
"""
import json
import os
import sys
from multiprocessing import Pool

import numpy as np

import strikes
from breath import breath
from long import facts

SEC = 40
# name: how it is read
SAYS = {'rate': 'notes begin', 'struck': 'struck notes', 'quick': 'share of quick ones', 'even': 'evenness', 'fall': 'how sharply notes start', 'low': 'lowest notes', 'mid': 'middle', 'high': 'highest notes',
        'step': 'steps between notes', 'together': 'chords', 'depth': 'depth of the swells', 'swells': 'number of swells', 'jump': 'loudness jumps', 'low jump': 'jumps in the low end', 'loud part': 'loud moments',
        'clicks': 'clicks', 'rough': 'roughness'}


def measure(x):
    t = strikes.totals(strikes.strikes(x.mean(0)), x.shape[1] / 44100)
    b, f = breath(x), facts(x)
    v = {k: t[k] for k in ('rate', 'struck', 'quick', 'even', 'fall', 'low', 'mid', 'high', 'step', 'together')}
    v.update(depth=b['depth'], swells=b['rate'], jump=f['jump'], rough=f['rough'], clicks=np.sqrt(f['clicks']), **{k: f[k] for k in ('low jump', 'loud part')})
    v['rate'], v['struck'] = np.sqrt(v['rate']), np.sqrt(v['struck'])
    return [float(v[k]) for k in SAYS]


def ref(p):
    import soundfile
    n = soundfile.info(p).frames
    out = []
    for q in (0.2, 0.45, 0.7):
        a = max(0, int(min(n * q, n - SEC * 44100 - 1)))
        out.append(measure(soundfile.read(p, start=a, frames=SEC * 44100, always_2d=True, dtype='float32')[0].T))
    print(os.path.basename(p), flush=True)
    return os.path.basename(p)[:-4], out


class Ear:
    def __init__(self, refs):
        self.names = sorted(refs)
        A = np.array([refs[n] for n in self.names])
        self.mean = A.mean(1)
        within = np.sqrt(A.var(1, ddof=1).mean(0))
        self.unit = within + 0.25 * self.mean.std(0) + 1e-9
        w = np.clip(self.mean.std(0) / (within + 1e-9), 0, 3)  # what tells songs apart counts more
        self.w = w / w.sum()
        gap = lambda a, b: float((np.minimum(np.abs(a - b) / self.unit, 4) * self.w).sum())
        self.gap = gap
        self.floor = np.median([gap(A[i, j], np.delete(A[i], j, 0).mean(0)) for i in range(len(A)) for j in range(3)])
        self.ceil = np.median([gap(self.mean[i], self.mean[j]) for i in range(len(A)) for j in range(len(A)) if i != j])

    def score(self, v, name):
        return 100 * (1 - (self.gap(np.array(v), self.mean[self.names.index(name)]) - self.floor) / (self.ceil - self.floor))

    def off(self, v, name, n=3):
        d = (np.array(v) - self.mean[self.names.index(name)]) / self.unit
        k = np.argsort(-np.abs(d) * self.w)[:n]
        return ', '.join(f"{list(SAYS.values())[i]} {'too high' if d[i] > 0 else 'too low'} ({v[i]:.1f}, recording {self.mean[self.names.index(name)][i]:.1f})" for i in k)


def one(job):
    refs, rend, p = job
    import fit
    ear = Ear(json.load(open(refs)))
    s = json.load(open(p))
    r = fit.Renderer(rend, f"heard-{s['id']}-{os.getpid()}")
    x = r([{'moment': fit.moment(s, k), 'sec': 24} for k in range(len(s['scenes']))], seed=909)
    r.close()
    n = x.shape[1] // 3
    v = np.mean([measure(x[:, i * n:(i + 1) * n]) for i in range(3)], 0)
    rank = sorted(ear.names, key=lambda m: -ear.score(v, m)).index(s['id']) + 1
    return dict(id=s['id'], heard=round(ear.score(v, s['id'])), rank=rank, off=ear.off(v, s['id']))


def main():
    if sys.argv[1] == 'refs':
        d, out = sys.argv[2:4]
        with Pool(4) as p:
            r = dict(p.map(ref, [os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith('.wav')], 1))
        json.dump(r, open(out, 'w'))
        return
    with Pool(4) as p:
        for q in p.imap_unordered(one, [(sys.argv[2], sys.argv[3], f) for f in sys.argv[4:]]):
            print(json.dumps(q), flush=True)


if __name__ == '__main__':
    main()
