"""A second judge that shares nothing with features.py: a network trained to tag music (musicnn, MSD model,
ISC licence, by Jordi Pons), run here with numpy alone. It has heard hundreds of thousands of songs and
knows nothing about ours. Never tune against it, or it stops being a second opinion.

  second.py measure IN.wav OUT.npz        what the network makes of each 15 s
  second.py check REF_DIR                 how often a recording is recognised from half its excerpts
  second.py score REF_DIR SONGS.json RENDER.mjs [OUT.json [DIR for the measures]]

Weights: MUSICNN=/path/to/msd.npz, made once from the musicnn package with TensorFlow (docs/SOUND_PLAN.md).
"""
import glob
import json
import os
import sys

import numpy as np
from scipy.signal import resample_poly

SR, HOP, FFT, MELS, T = 16000, 256, 512, 96, 187
W = None


def weights():
    global W
    if W is None:
        z = np.load(os.environ.get('MUSICNN', '/mnt/project-files/sound/musicnn-msd.npz'))
        W = {k.replace('|', '/'): z[k].astype(np.float32) for k in z.files}
    return W


def mel_filters():
    hz = lambda m: np.where(m < 15, m * 200 / 3, 1000 * np.exp((m - 15) * np.log(6.4) / 27))
    p = hz(np.linspace(0, 15 + np.log(8000 / 1000) / (np.log(6.4) / 27), MELS + 2))
    f = np.linspace(0, SR / 2, FFT // 2 + 1)
    up = (f[None] - p[:-2, None]) / (p[1:-1] - p[:-2])[:, None]
    down = (p[2:, None] - f[None]) / (p[2:] - p[1:-1])[:, None]
    return (np.maximum(0, np.minimum(up, down)) * (2 / (p[2:] - p[:-2]))[:, None]).astype(np.float32)


MEL = mel_filters()
WIN = np.hanning(FFT + 1)[:-1]


def spectrogram(x):
    """Log-mel picture of mono 16 kHz audio, as the network was trained on."""
    y = np.pad(x, FFT // 2)
    fr = np.lib.stride_tricks.sliding_window_view(y, FFT)[::HOP] * WIN
    return np.log10(10000 * (np.abs(np.fft.rfft(fr, axis=1)) ** 2).astype(np.float32) @ MEL.T + 1)


def norm(x, k):
    w = weights()
    n = f'batch_normalization{k}'
    return (x - w[n + '/moving_mean']) / np.sqrt(w[n + '/moving_variance'] + 1e-3) * w[n + '/gamma'] + w[n + '/beta']


def conv_time(x, name):
    """Filters that span every feature and seven frames: (time, features) to (time, filters)."""
    w = weights()
    k = w[name + '/kernel'][:, :, 0]
    v = np.lib.stride_tricks.sliding_window_view(np.pad(x, ((3, 3), (0, 0))), 7, axis=0)
    return np.maximum(np.einsum('tfk,kfo->to', v, k, optimize=True) + w[name + '/bias'], 0)


def embed(S):
    """What the network has in mind for one three-second picture."""
    w = weights()
    x = norm(S[:, :, None], '')[:, :, 0]
    front = []
    for i, (name, wide) in enumerate((('conv2d', 38), ('conv2d_1', 67))):
        k = w[name + '/kernel'][:, :, 0]
        v = np.lib.stride_tricks.sliding_window_view(np.pad(x, ((3, 3), (0, 0))), (7, wide))
        y = np.maximum(v.reshape(v.shape[0], v.shape[1], -1) @ k.reshape(-1, k.shape[2]) + w[name + '/bias'], 0)
        front.append(norm(y, f'_{i + 1}').max(1))
    for i, (name, n) in enumerate((('conv2d_2', 128), ('conv2d_3', 64), ('conv2d_4', 32))):
        v = np.lib.stride_tricks.sliding_window_view(np.pad(x, (((n - 1) // 2, n // 2), (0, 0))), n, axis=0)
        y = np.maximum(v @ w[name + '/kernel'][:, 0, 0] + w[name + '/bias'], 0)
        front.append(norm(y, f'_{i + 3}').max(1))
    a = np.concatenate(front, 1)
    b = norm(conv_time(a, 'conv2d_5'), '_6')
    c = norm(conv_time(b, 'conv2d_6'), '_7') + b
    d = norm(conv_time(c, 'conv2d_7'), '_8') + c
    m = np.concatenate([a, b, c, d], 1)
    flat = np.stack([m.max(0), m.mean(0)], 1).reshape(-1)
    pool = norm(flat, '_9')
    dense = norm(np.maximum(pool @ w['dense/kernel'] + w['dense/bias'], 0), '_10')
    tags = 1 / (1 + np.exp(-(dense @ w['dense_1/kernel'] + w['dense_1/bias'])))
    return dense, a.mean(0), tags


def describe(x, sr=44100, sec=15):
    m = x.mean(0)
    m = resample_poly(m, 160, 441) if sr == 44100 else resample_poly(m, SR // 100, sr // 100)
    m = m * 0.1 / (np.sqrt((m ** 2).mean()) + 1e-9)
    out = []
    for a in range(0, len(m) - sec * SR + 1, sec * SR):
        S = spectrogram(m[a:a + sec * SR])
        e = [embed(S[i:i + T]) for i in range(0, len(S) - T + 1, T)]
        out.append([np.mean([q[j] for q in e], 0) for j in range(3)])
    return {'mind': np.array([o[0] for o in out]), 'colour': np.array([o[1] for o in out]), 'tags': np.array([o[2] for o in out])}


class Judge:
    """Same idea as score.Ruler: 100 = another passage of the same recording, 0 = a typical different song."""

    def __init__(self, refs, kinds=('mind', 'colour')):
        self.refs, self.kinds = refs, kinds
        names = list(refs)
        self.map, self.floor, self.ceil = {}, {}, {}
        for g in kinds:
            within = np.sqrt(np.mean([refs[n][g].var(0) for n in names if len(refs[n][g]) > 2], 0))
            means = np.array([refs[n][g].mean(0) for n in names])
            # units that no recording ever wakes would otherwise count without limit
            within = np.sqrt(within ** 2 + (0.15 * means.std(0)) ** 2) + 0.5 * np.median(within)
            means = means / within
            # directions in which songs differ, after counting each unit by how steady it is inside a song
            _, s, V = np.linalg.svd(means - means.mean(0), full_matrices=False)
            self.map[g] = (V[:16] / within)
            same, diff = [], []
            for n in names:
                F = refs[n][g]
                if len(F) >= 4:
                    same.append(self.gap(F[::2], F[1::2], g))
                diff += [self.gap(refs[m][g], F, g) for m in names if m[:6] != n[:6]]
            self.floor[g], self.ceil[g] = np.median(same), np.median(diff)

    def gap(self, X, Y, g):
        a, b = X @ self.map[g].T, Y @ self.map[g].T
        D = np.sqrt(((a[:, None] - b[None]) ** 2).sum(-1))
        return 0.65 * D.min(1).mean() + 0.35 * D.min(0).mean()

    def score(self, X, name, part=slice(None)):
        return float(np.mean([100 * (1 - (self.gap(X[g], self.refs[name][g][part], g) - self.floor[g]) / (self.ceil[g] - self.floor[g])) for g in self.kinds]))


def load_dir(d):
    return {os.path.basename(f)[:-4]: dict(np.load(f)) for f in sorted(glob.glob(os.path.join(d, '*.npz')))}


def main():
    if sys.argv[1] == 'measure':
        import soundfile
        x, sr = soundfile.read(sys.argv[2], always_2d=True)
        np.savez(sys.argv[3], **describe(x.T, sr))
        return
    refs = load_dir(sys.argv[2])
    judge = Judge(refs)
    names = list(refs)
    if sys.argv[1] == 'check':
        hit = 0
        for n in names:
            X = {g: refs[n][g][::2] for g in judge.kinds}
            best = max(names, key=lambda m: judge.score(X, m, slice(1, None, 2) if m == n else slice(None)))
            hit += best[:6] == n[:6]
            if best[:6] != n[:6]:
                print(n, 'taken for', best)
        print(f'recognised {hit} of {len(names)}')
        return
    from concurrent.futures import ThreadPoolExecutor

    import fit
    songs = json.load(open(sys.argv[3]))

    def one(job):
        i, song = job
        song['tape'].setdefault('sides', [0, 0, 0, 0])
        r = fit.Renderer(sys.argv[4], f'second{i}')
        X = [describe(r(fit.parts_of(song, 15), seed=s)) for s in (4242, 777)]
        r.close()
        if len(sys.argv) > 6:
            np.savez(os.path.join(sys.argv[6], song['id'] + '.npz'), **{g: np.concatenate([x[g] for x in X]) for g in X[0]})
        X = {g: np.concatenate([x[g] for x in X]) for g in X[0]}
        near = sorted(names, key=lambda m: -judge.score(X, m))
        return song['id'], {'score': round(judge.score(X, song['id'])), 'rank': [m[:6] for m in near].index(song['id'][:6]) + 1, 'nearest': near[0]}

    with ThreadPoolExecutor(4) as pool:
        res = dict(pool.map(one, enumerate(songs)))
    for k, v in sorted(res.items(), key=lambda t: -t[1]['score']):
        print(f"{k:22s} {v['score']:5d}  rank {v['rank']:2d}  nearest {v['nearest']}")
    print(f"mean {np.mean([np.clip(v['score'], -150, 100) for v in res.values()]):.0f}, nearest to itself {sum(v['rank'] == 1 for v in res.values())} of {len(res)}, in the first three {sum(v['rank'] <= 3 for v in res.values())}")
    if len(sys.argv) > 5:
        json.dump(res, open(sys.argv[5], 'w'), indent=1)


if __name__ == '__main__':
    main()
