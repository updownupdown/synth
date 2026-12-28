"""Measures how a piece of ambient music sounds, as numbers that can be compared.

A file is loudness-normalised, cut into 15 s excerpts, and each excerpt is described
by five groups of measures. Nothing here can recreate the audio or its melody.
"""
import subprocess
import sys

import numpy as np

SR = 44100
SEG = 15.0
N, H = 4096, 1024
FR = SR / H
FREQ = np.fft.rfftfreq(N, 1 / SR)
WIN = np.hanning(N)
_e = lambda f: 21.4 * np.log10(1 + 0.00437 * f)
_i = lambda e: (10 ** (e / 21.4) - 1) / 0.00437
EDGES = _i(np.linspace(_e(35), _e(14000), 29))
BANDS = [np.where((FREQ >= lo) & (FREQ < max(hi, lo + 11)))[0] for lo, hi in zip(EDGES[:-1], EDGES[1:])]
CENTERS = np.sqrt(EDGES[:-1] * EDGES[1:])
WIDE = [(35, 200), (200, 700), (700, 2500), (2500, 10000)]
WIDEI = [np.where((FREQ >= a) & (FREQ < b))[0] for a, b in WIDE]
MOD = [(0.15, 0.5), (0.5, 1.5), (1.5, 4), (4, 9), (9, 20)]
GROUPS = ["timbre", "movement", "attack", "space", "harmony"]


def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).T.astype(np.float64)


def _frames(x):
    n = 1 + max(0, (len(x) - N) // H)
    idx = np.lib.stride_tricks.sliding_window_view(x, N)[::H][:n]
    return np.fft.rfft(idx * WIN, axis=1)


_kw = None


def loudness_gain(x):
    """Gain that brings gated loudness to a fixed level (close to BS.1770, spectral version)."""
    global _kw
    if _kw is None:
        f = np.maximum(FREQ, 1)
        hp = (f / 38) ** 4 / ((f / 38) ** 4 + 1)
        shelf = 1 + (10 ** 0.4 - 1) * (f / 1700) ** 2 / (1 + (f / 1700) ** 2)
        _kw = hp * shelf
    p = 0
    for c in x:
        p = p + (np.abs(_frames(c)[::4]) ** 2 * _kw).sum(1)
    g = p[p > p.max() * 1e-5]
    g = g[g > g.mean() * 0.1]
    return 1 / np.sqrt(g.mean() + 1e-12)


def excerpt(L, R):
    """Five groups of measures for one excerpt (already normalised)."""
    M, S = _frames((L + R) / 2), _frames((L - R) / 2)
    A, B = _frames(L), _frames(R)
    P = (np.abs(A) ** 2 + np.abs(B) ** 2) / 2 + 1e-9
    db = lambda v: 10 * np.log10(v + 1e-9)
    band = np.stack([P[:, b].mean(1) * len(b) for b in BANDS], 1)
    lt = db(band.mean(0))
    lvl = db(band.mean(0).sum())
    out = {}
    bt = db(band)
    tilt = np.maximum(lt - lvl, -62)
    # timbre: average colour, plus how far each region's noise floor sits under its partials
    flat = []
    for i in WIDEI:
        q = P[:, i]
        flat.append(np.mean(db(np.exp(np.log(q).mean(1))) - db(q.mean(1))))
    out["timbre"] = np.concatenate([tilt, np.array(flat) * 1.0])
    # movement: how strongly each region pulses, by speed
    wide = np.stack([P[:, i].sum(1) for i in WIDEI], 1)
    env = np.sqrt(wide)
    mv = []
    for k in range(4):
        e = env[:, k] / (env[:, k].mean() + 1e-9)
        F = np.abs(np.fft.rfft((e - e.mean()) * np.hanning(len(e)))) ** 2 / (len(e) ** 2 * 0.094)
        mf = np.fft.rfftfreq(len(e), 1 / FR)
        for lo, hi in MOD:
            mv.append(10 * np.log10(F[(mf >= lo) & (mf < hi)].sum() + 1e-5))
    out["movement"] = np.array(mv)
    # attack: onsets, and how fast sound rises compared with how fast it falls
    d = np.diff(np.maximum(bt, lt.max() - 60), axis=0)
    flux = np.maximum(d, 0).mean(1)
    med = np.median(flux)
    pk = [i for i in range(2, len(flux) - 2) if flux[i] == flux[i - 2:i + 3].max() and flux[i] > med * 1.6 + 0.55]
    wd = np.diff(np.maximum(db(wide), db(wide).max(0) - 45), axis=0) * FR
    rise = np.array([np.percentile(wd[:, k], 98) for k in range(4)])
    fall = np.array([-np.percentile(wd[:, k], 25) for k in range(4)])
    out["attack"] = np.concatenate([[np.log2(len(pk) / (len(flux) / FR) + 0.12), np.percentile(flux, 98), flux.std()],
                                    np.log2(rise + 4), np.log2(np.maximum(fall, 0) + 2)])
    # space: width and left/right agreement per region
    sp = []
    for i in WIDEI:
        m, s = (np.abs(M[:, i]) ** 2).sum(), (np.abs(S[:, i]) ** 2).sum()
        sp.append(np.clip(10 * np.log10((s + 1e-9) / (m + 1e-9)), -35, 12))
        c = np.real((A[:, i] * np.conj(B[:, i])).sum())
        sp.append(8 * c / np.sqrt((np.abs(A[:, i]) ** 2).sum() * (np.abs(B[:, i]) ** 2).sum() + 1e-9))
    out["space"] = np.array(sp)
    # harmony: which intervals sound together (key removed), how busy, how fast it changes, register
    K = pitch_map(P)
    ch = K.reshape(len(K), -1, 12).sum(1)
    t = max(1, int(FR / 2))
    ch = np.add.reduceat(ch, np.arange(0, len(ch), t), 0)
    ch = ch / (np.linalg.norm(ch, axis=1, keepdims=True) + 1e-9)
    ac = np.array([(ch * np.roll(ch, k, 1)).sum(1).mean() for k in range(1, 7)])
    lag = [1 - (ch[l:] * ch[:-l]).sum(1).mean() for l in (2, 8)]
    pm = K.mean(0) / (K.mean() * K.shape[1] + 1e-12)
    note = np.arange(len(pm)) + 24
    cen = (pm * note).sum()
    spread = np.sqrt((pm * (note - cen) ** 2).sum())
    c = ch.mean(0) / (ch.mean(0).sum() + 1e-9)
    ent = -(c * np.log2(c + 1e-9)).sum()
    out["harmony"] = np.concatenate([ac * 6, np.array(lag) * 8, [cen / 4, spread / 3, ent * 2.5]])
    tot = db(band.sum(1))
    swell = [np.percentile(tot, 95) - np.percentile(tot, 10), np.std(np.convolve(tot, np.ones(43) / 43, "valid")) * 1.5]
    out["movement"] = np.concatenate([out["movement"], swell])
    return out


def _build_map():
    rows = []
    for m in range(24, 96):
        f = 440 * 2 ** ((m - 69) / 12)
        rows.append((FREQ >= f * 2 ** (-0.6 / 12)) & (FREQ <= f * 2 ** (0.6 / 12)) | (np.abs(FREQ - f) < 6))
    return np.array(rows, float) / np.maximum(1, np.array(rows).sum(1, keepdims=True))


_MAP = _build_map()


def pitch_map(P):
    """Energy near each note C1..B6, whitened, with the 2nd to 4th partials of lower notes discounted."""
    x = np.sqrt(P)
    k = 41
    c = np.cumsum(np.pad(x, ((0, 0), (k // 2 + 1, k // 2)), mode="edge"), 1)
    loc = (c[:, k:] - c[:, :-k]) / k
    y = np.maximum(x - 1.3 * loc, 0)
    K = np.sqrt(y) @ _MAP.T
    o = K.copy()
    for iv, w in ((12, 0.45), (19, 0.35), (24, 0.25), (28, 0.15)):
        o[:, iv:] -= w * K[:, :-iv]
    return np.maximum(o, 0) ** 2


def describe(x, seg=SEG, hop=None):
    x = x * loudness_gain(x) * 1.0
    n, h = int(seg * SR), int((hop or seg) * SR)
    segs = []
    for a in range(0, x.shape[1] - n + 1, h):
        y = x[:, a:a + n]
        if np.sqrt((y ** 2).mean()) < 1e-3 * np.sqrt((x ** 2).mean()) * 30:
            continue
        segs.append(excerpt(y[0], y[1]))
    return {g: np.array([s[g] for s in segs]) for g in GROUPS}


if __name__ == "__main__":
    src, dst = sys.argv[1:3]
    np.savez(dst, **describe(load(src)))
