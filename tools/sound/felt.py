"""Makes the felt piano from a recorded upright (VSCO 2 CE "Upright Piano", CC0).

Usage: felt.py FOLDER_OF_WAVS OUT_FOLDER     (files end in _000 .. _044, four semitones apart from A0)

A piano with a strip of felt over the hammers has one plain property that a low-pass filter does not
give: counted from its own fundamental, every note falls by about 18 dB for each octave of overtones,
low notes as much as high ones. The recorded upright's low notes do the opposite, their second and
third overtones are the loudest. So each recording is voiced overtone by overtone, as a technician
does with the hammers, evened out in how long it rings, and given the faint ring of the open strings.
"""
import os, subprocess, sys
import numpy as np
from scipy.io import wavfile

R = 44100
FIRST, STEP = 21, 4
HALO = -13  # the open strings, dB under the note's first second
KNOCK = (-25, -23, -20)  # hammer and wood, dB under the first eighth of a second: low, middle, high
hz = lambda m: 440 * 2 ** ((m - 69) / 12)


def slope(m):
    """dB per octave of overtones."""
    return np.interp(m, [29, 41, 52, 60, 69, 81, 89], [11, 16, 17, 18.5, 23, 28.5, 31])


def fade(m):
    """A struck string is loud and dies fast, then sings on quietly: dB a second of both, and the share of the first."""
    return (np.interp(m, [29, 45, 57, 69, 85], [18, 28, 42, 50, 62]), np.interp(m, [29, 45, 57, 69, 85], [3, 4.5, 6, 8, 15]),
            np.interp(m, [29, 45, 57, 69], [.45, .55, .62, .62]))


def pitch_of(x, m):
    n = 1 << 18
    S = np.abs(np.fft.rfft(x[int(.08 * R):int(2.5 * R)] * np.hanning(int(2.5 * R) - int(.08 * R)), n))
    best = 0, hz(m)
    for c in np.arange(-60, 61, 1.0):
        f = hz(m) * 2 ** (c / 1200)
        v = sum(np.log(S[int(round(f * k * n / R))] + 1e-9) for k in (1, 2, 3))
        if v > best[0] or best[0] == 0: best = v, f
    return best[1]


def minimum_phase(gain):
    """Impulse response for a gain curve (linear, rfft bins), without anything ahead of the strike."""
    n = 2 * (len(gain) - 1)
    c = np.fft.irfft(np.log(np.maximum(gain, 1e-6)), n)
    w = np.zeros(n); w[0] = 1; w[1:n // 2] = 2; w[n // 2] = 1
    return np.fft.irfft(np.exp(np.fft.rfft(c * w)), n)


def convolve(x, h):
    n = 1 << int(np.ceil(np.log2(len(x) + len(h))))
    return np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(h, n), n)[:len(x)]


def voice(x, m, f0):
    """Sets the overtones to the felt slope; between them the correction runs smoothly."""
    n = 1 << 17
    a, b = int(.03 * R), int(.33 * R)
    mono = x.mean(0)
    S = np.abs(np.fft.rfft(mono[a:b] * np.hanning(b - a), n))
    f = np.arange(n // 2 + 1) * R / n
    ks = np.arange(1, 41)
    ks = ks[ks * f0 < 9000]
    have = np.array([20 * np.log10(S[(f > k * f0 * .985) & (f < k * f0 * (1.015 + .0004 * k))].max() + 1e-9) for k in ks])
    want = -slope(m) * np.log2(ks)
    want = np.where(ks > 8, want - (ks - 8) * .8, want)
    fix = want - have
    fix -= np.interp(2.0, ks, fix) if len(ks) > 1 else fix[0]
    fix = np.clip(fix, -34, 22)
    curve = np.interp(f, ks * f0, fix)
    curve[f < f0 * .7] = fix[0] - 60 * np.log2(np.maximum(f0 * .7, 1) / np.maximum(f[f < f0 * .7], 5))
    curve[f > 9000] = curve[f <= 9000][-1] - 24 * np.log2(f[f > 9000] / 9000)
    h = minimum_phase(10 ** (np.maximum(curve, -100) / 20))[:16384]
    h[-2000:] *= np.linspace(1, 0, 2000)
    return np.stack([convolve(c, h) for c in x])


def clean(x, m, f0):
    """Voicing lifts what lies between the overtones as well: the hiss of the old recording. After the strike only the
    overtones may sound on; the hammer comes back separately in knock()."""
    n = 16384 if m < 41 else 8192 if m < 62 else 4096
    hop = n // 4
    w = np.sin(np.pi * (np.arange(n) + .5) / n)
    f = np.fft.rfftfreq(n, 1 / R)
    k = np.maximum(np.round(f / f0), 1)
    k = np.where(f < f0 * .6, 1, k)
    off = np.minimum(np.abs(f - k * f0), np.abs(f - k * f0 * np.sqrt(1 + 4e-4 * np.minimum(k, 25) ** 2)))
    near = 1.6 * R / n + .004 * k * f0
    keep = np.clip(1 - (off - near) / (1.2 * R / n), 0, 1)
    keep = np.where(k > 24, keep * .5, keep)
    gate = 10 ** (-34 * (1 - keep) / 20)
    out = np.zeros((2, x.shape[1] + 2 * n))
    y = np.pad(x, ((0, 0), (n, n)))
    for i in range(0, y.shape[1] - n, hop):
        out[:, i:i + n] += np.fft.irfft(np.fft.rfft(y[:, i:i + n] * w) * gate, n) * w / 2
    out = out[:, n:n + x.shape[1]]
    early = np.interp(np.arange(x.shape[1]) / R, [0, .012, .05], [1, 1, 0])
    return x * early + out * (1 - early)


def even_ring(x, m):
    """Leads the loudness of a note most of the way to a smooth line: a soft strike, a quick first fade and a long
    second one. What is left of its own movement is the beating of real strings."""
    sq = (x ** 2).mean(0)
    t = np.arange(x.shape[1]) / R
    fine, wide = (np.convolve(sq, np.hanning(n) / np.hanning(n).sum(), 'same') for n in (int(.05 * R), int(.4 * R)))
    late = np.clip((t - .3) / .4, 0, 1)
    env = 10 * np.log10(fine * (1 - late) + wide * late + 1e-12)
    quick, slow, share = fade(m)
    strike = 20 * np.log10(1 - np.exp(-(t + .004) / np.interp(m, [29, 60, 89], [.022, .014, .008])))
    line = strike + 20 * np.log10(share * 10 ** (-quick * t / 20) + (1 - share) * 10 ** (-slow * t / 20))
    k = slice(int(.05 * R), int(2 * R))
    gap = line - env - (line - env)[k].mean()
    gap = np.clip(gap, -14, 12) * np.interp(t, [0, .6, 3.5, 5.5], [.92, .85, .7, .2])
    gap = np.convolve(np.pad(gap, 1100, 'edge'), np.hanning(2201) / np.hanning(2201).sum(), 'same')[1100:-1100]
    return x * 10 ** (gap / 20)


def knock(x, f0):
    """The hammer, the felt and the wood: what the first tenth of a second holds between the overtones."""
    n = int(.16 * R)
    w = np.interp(np.arange(n) / R, [0, .002, .05, .16], [0, 1, .7, 0])
    X = np.fft.rfft(x[:, :n] * w, 1 << 15)
    f = np.fft.rfftfreq(1 << 15, 1 / R)
    k = np.maximum(np.round(f / f0), 1)
    away = np.clip((np.abs(f - k * f0) - 14 - .004 * f) / 10, 0, 1)
    shape = np.interp(np.log2(f + 1), np.log2([40, 90, 400, 1500, 4000, 9000]), [0, 1, .8, .5, .25, 0])
    y = np.fft.irfft(X * away * shape, 1 << 15)[:, :n] * np.interp(np.arange(n) / R, [0, .06, .16], [1, .5, 0])
    return np.pad(y, ((0, 0), (0, x.shape[1] - n)))


def open_strings(rng):
    """How the other strings answer while the pedal is down: every string's first overtones, very faintly."""
    n = int(4.5 * R)
    t = np.arange(n) / R
    out = np.zeros((2, n))
    for m in range(28, 89):
        for k in (1, 2, 3):
            f = hz(m) * k * (1 + rng.normal(0, .0006))
            if f > 2500: continue
            ring = np.exp(-t * (.6 + f / 650)) * (1 - np.exp(-t / .03)) / k ** 1.2 / (1 + f / 700)
            side = np.interp(m, [28, 88], [-.6, .6]) + rng.normal(0, .15)
            for c, g in enumerate((np.sqrt(.5 - .5 * side), np.sqrt(.5 + .5 * side))):
                out[c] += g * ring * np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28))
    return out / np.sqrt((out ** 2).sum(1).mean())


def main():
    src, dst = sys.argv[1:3]
    os.makedirs(dst, exist_ok=True)
    rng = np.random.default_rng(7)
    halo = open_strings(rng)
    for name in sorted(os.listdir(src)):
        if not name.endswith('.wav'): continue
        i = int(name[:-4].split('_')[-1]) // 2
        m = FIRST + STEP * i
        if not 29 <= m <= 89: continue
        r, x = wavfile.read(os.path.join(src, name))
        assert r == R
        x = x.astype(float).T / 32768
        e = np.convolve((x ** 2).mean(0), np.ones(64) / 64, 'same')
        on = max(0, int(np.argmax(e > e.max() * .004)) - int(.004 * R))
        x = x[:, on:]
        sec = float(np.interp(m, [29, 57, 89], [7.0, 6.0, 3.6]))
        x = np.pad(x, ((0, 0), (0, max(0, int(sec * R) - x.shape[1]))))[:, :int(sec * R)]
        f0 = pitch_of(x.mean(0), m)
        y = even_ring(clean(voice(x, m, f0), m, f0), m)
        wet = np.stack([convolve(y.mean(0), halo[c]) for c in (0, 1)])
        wet *= np.sqrt((y[:, :R] ** 2).mean() / (wet[:, :R] ** 2).mean()) * 10 ** (HALO / 20)
        hit = knock(x, f0)
        near = slice(0, int(.12 * R))
        hit *= np.sqrt((y[:, near] ** 2).mean() / ((hit[:, near] ** 2).mean() + 1e-12)) * 10 ** (np.interp(m, [29, 57, 81], KNOCK) / 20)
        y = y + wet + hit
        y *= .7 / np.abs(y).max()
        y[:, -int(.5 * R):] *= np.linspace(1, 0, int(.5 * R)) ** 2
        tmp = os.path.join(dst, f'felt_{m}.wav')
        wavfile.write(tmp, R, (y.T * 32767).astype(np.int16))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-q:a', '4', tmp[:-3] + 'mp3'], check=True)
        print(m, 'cents off', round(1200 * np.log2(f0 / hz(m))), os.path.getsize(tmp[:-3] + 'mp3') // 1024, 'KB')


main()
