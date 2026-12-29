"""Makes the felt piano from a softly recorded grand.   felt.py OSIRIS_PIANO_FOLDER OUT_FOLDER

Source: the Osiris Piano (Versilian Studios and Karoryfer Samples, CC0-1.0, github.com/sfzinstruments/Osiris_Piano at 18c6afc):
a worn Yamaha C2 played very softly, soft pedal down, dampers half up. James chose it by ear out of four pianos.

One rule from the lowest to the highest note, measured on the pianos of ten recordings: how loud each overtone is at the strike
(tone), how fast each fades (fall: the higher the faster, never slower than the note itself) and how softly a note begins (rise).
led() leads the recording part of the way there, so it stays a recording. What creaked goes out: calm() puts back whatever stands
out for a moment while a note rings (keys coming back up) and holds the ring of the other strings under a falling line, settle()
takes the thud of the hammer a tenth of a second after the strike.
"""
import os, subprocess, sys
import numpy as np
from scipy.io import wavfile
R = 44100
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
db = lambda x: 20 * np.log10(np.maximum(np.abs(x), 1e-9))
lin = lambda d: 10 ** (np.asarray(d) / 20)
NOTE = [29, 41, 50, 59, 68, 80, 90]
QUICK, SHARE = [18, 26, 30, 36, 42, 52, 60], [.38, .48, .53, .55, .55, .52, .5]


def tone(m, k):
    """dB of overtone k against the fundamental just after the strike."""
    k = np.asarray(k, float); at = [1, 2, 3, 4, 5, 6, 8, 12, 20]
    rows = [[0, 3, 0, -4, -8, -11, -18, -30, -46],
            [0, -2.5, -6, -10, -14, -17, -24, -38, -56],
            [0, -6, -13, -19, -23, -27, -34, -50, -70],
            [0, -11, -19, -27, -32, -38, -47, -64, -84],
            [0, -16, -25, -34, -40, -46, -58, -76, -96],
            [0, -22, -33, -43, -52, -60, -74, -92, -110],
            [0, -26, -39, -50, -62, -70, -84, -100, -120]]
    each = np.array([np.interp(np.log2(k), np.log2(at), r) for r in rows])
    f = hz(m) * k; body = 4.0 * np.clip(np.log2(np.maximum(f, 1) / 420) / 1.6, 0, 1) - 4.0 * np.clip(np.log2(hz(m) / 420) / 1.6, 0, 1)
    return np.array([np.interp(m, NOTE, each[:, i]) for i in range(each.shape[1])]) + body


def fall(m, k, t):
    """dB of overtone k against its own strike after t seconds: loud and quick at first, then it sings on."""
    quick = np.interp(m, NOTE, QUICK) * (1 + .12 * (k - 1))
    slow = np.interp(m, NOTE, [2.6, 3.2, 3.8, 5, 7, 12, 18]) * (1 + .16 * (k - 1))
    share = np.interp(m, NOTE, SHARE)
    return db(share * lin(-quick * t) + (1 - share) * lin(-slow * t))


def rise(m, t):
    """The hammer sinks in: gain while the note begins."""
    tau = np.interp(m, NOTE, [.019, .018, .0165, .0145, .0135, .012, .010])
    return (1 - np.exp(-np.maximum(t, 0) / tau)) ** 2.2


LONG = lambda m: float(np.interp(m, [29, 45, 60, 72, 90], [9.5, 9, 7.5, 6, 3.6]))


def board(f, seed=5):
    """What wood does to a tone: small hills and dips over the frequencies, the same for every note of one piano."""
    g = np.random.default_rng(seed); x = np.log2(np.maximum(f, 20)); y = np.zeros_like(x)
    for per in (1.1, .63, .37, .21): y += g.normal(0, .8) * np.sin(2 * np.pi * x / per + g.uniform(0, 6.3))
    return y


def smooth(v, sec):
    n = int(sec * R) | 1; k = np.hanning(n + 2)[1:-1]; k /= k.sum(); p = n // 2
    y = np.pad(v, p, 'edge'); N = 1 << int(np.ceil(np.log2(len(y) + n)))
    return np.fft.irfft(np.fft.rfft(y, N) * np.fft.rfft(k, N), N)[2 * p:2 * p + len(v)]


def pitch(x, m):
    n = 1 << 18; a = x[int(.1 * R):int(2.6 * R)]; S = np.abs(np.fft.rfft(a * np.hanning(len(a)), n)); f = np.arange(-70, 71) / 1200
    s = [sum(np.log(S[int(round(hz(m) * 2 ** c * k * n / R))] + 1e-9) for k in (1, 2, 3)) for c in f]
    f0 = hz(m) * 2 ** f[int(np.argmax(s))]; P = []
    B = 0; prev = f0
    for k in range(1, 25):  # follow the overtones: a stiff string stretches them
        g = k * f0 * np.sqrt(1 + B * k * k)
        if g > 7000: break
        b = np.arange(int((g - .28 * f0) * n / R), int((g + .28 * f0) * n / R)); w = np.exp(-((b * R / n - g) / (.12 * f0)) ** 2); j = b[np.argmax(S[b] * w)] * R / n
        P.append(j)
        if k >= 4: q = [(p / (i + 1) / P[0]) ** 2 - 1 for i, p in enumerate(P) if i > 2]; B = float(np.clip(np.median([v / ((i + 4) ** 2 - 1) for i, v in enumerate(q)]), 0, 2e-3))
    ks = np.arange(1, 41); return P[0], P[0] * ks * np.sqrt((1 + B * ks ** 2) / (1 + B)), B


def load(p):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '2', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).reshape(-1, 2).T.astype(float)


def start(x):
    e = np.convolve((x ** 2).mean(0), np.ones(96) / 96, 'same'); on = int(np.argmax(e > e[:R].max() * .01)); return max(0, on - int(.004 * R))


def bands(x, fk):
    """Splits a note into one signal per overtone that add up to the note again."""
    N = 1 << int(np.ceil(np.log2(x.shape[1] + 8192))); X = np.fft.rfft(x, N); f = np.fft.rfftfreq(N, 1 / R); out = []
    mid = np.concatenate([[0], (fk[:-1] + fk[1:]) / 2, [1e9]]); w = fk[0] * .22
    edge = lambda c: np.clip((f - c) / (2 * w) + .5, 0, 1)
    ramp = lambda c: np.sin(np.pi / 2 * edge(c)) ** 2 if c > 0 else np.ones_like(f)
    for i in range(len(fk)):
        g = ramp(mid[i]) - (ramp(mid[i + 1]) if mid[i + 1] < 1e8 else 0); out.append(np.fft.irfft(X * g, N)[:, :x.shape[1]])
    return out


def level(y, sec): return 10 * np.log10(smooth((y ** 2).mean(0), sec) + 1e-14)


def led(x, m, much, hold, most):
    """The recording led towards the rule: each overtone's level by `much`, the way it fades by `hold` (0 to 1), never by more than `most` dB."""
    n = int(LONG(m) * R); x = x[:, start(x):]; x = np.pad(x, ((0, 0), (0, max(0, n - x.shape[1]))))[:, :n]; t = np.arange(n) / R
    _, fk, _ = pitch(x.mean(0), m); fk = fk[fk < 8000]; K = len(fk); B = bands(x, fk); w = slice(int(.05 * R), int(.4 * R))
    seen = [level(b, .16 if m > 50 else .24) for b in B]; have = np.array([s[w].mean() for s in seen]); base = have[0]
    ks = np.arange(1, K + 1); want = tone(m, ks) + board(fk) - board(fk[:1]) + np.array([fall(m, k, t[w]).mean() for k in ks]); want -= want[0]
    out = np.zeros_like(x); first = None
    for i, k in enumerate(ks):
        shape = fall(m, k, t); shape = shape - shape[w].mean()
        own = seen[i] - have[i]
        lead = np.clip(shape - own, -most, most * .8) * (max(hold, .85) if i == 0 else hold) * np.interp(t, [0, .08, 4, 7], [.4, 1, 1, .5])
        now = own + lead
        if i == 0: first = now
        else: lead -= np.maximum(0, now - first - 1.5) * .9  # an overtone never outlives the note
        fix = np.clip((want[i] - (have[i] - base)) * much, -26, 16)
        out += B[i] * lin(smooth(lead, .12) + fix)
    return out, fk


def quiet(x, fk, most=10):
    """Turns down what lies between the overtones once the strike is over, a little and smoothly: the air of the studio, not the strings."""
    n = 8192; hop = n // 4; w = np.sin(np.pi * (np.arange(n) + .5) / n); f = np.fft.rfftfreq(n, 1 / R)
    d = np.min(np.abs(f[:, None] - fk[None, :]) / (22 + .006 * fk[None, :]), axis=1); g = np.clip(d - 1, 0, 1)
    y = np.pad(x, ((0, 0), (n, n))); out = np.zeros_like(y)
    for i in range(0, y.shape[1] - n, hop):
        t = (i - n / 2) / R; cut = most * np.clip((t - .25) / 1.2, 0, 1)
        out[:, i:i + n] += np.fft.irfft(np.fft.rfft(y[:, i:i + n] * w) * lin(-cut * g), n) * w / 2
    return out[:, n:n + x.shape[1]]


def calm(x, fk, m, wood):
    """Takes the creaks out of a recorded note and lets the rest of the piano answer more quietly.
    A creak (the key coming up, the hammer falling back, a chair) is short and lies between the overtones. So whatever stands out for a moment
    from what sounded there just before and after goes back to that level, and what rings between the overtones stays under a line that falls.
    wood: dB by which that line, and the knock at the strike, may lie higher."""
    from scipy.ndimage import median_filter, gaussian_filter1d
    x = x.copy(); S = np.sqrt((x[:, int(.05 * R):int(.25 * R)] ** 2).mean())
    # below 1.6 kHz: only between the overtones
    n = 8192 if m < 64 else 4096 if m < 76 else 2048; hop = n // 8; w = np.sin(np.pi * (np.arange(n) + .5) / n) ** 2; f = np.fft.rfftfreq(n, 1 / R)
    d = np.min(np.abs(f[:, None] - fk[None, :]), axis=1); near = max(2.2 * R / n, 0); free = np.clip((d - near) / (1.2 * R / n), 0, 1)
    y = np.pad(x, ((0, 0), (n, n))); T = (y.shape[1] - n) // hop; X = np.stack([np.fft.rfft(y[:, i * hop:i * hop + n] * w) for i in range(T)])
    t = (np.arange(T) * hop - n / 2) / R; mag = np.sqrt((np.abs(X) ** 2).mean(1)) + 1e-9; L = 20 * np.log10(mag)
    span = int(.55 * R / hop) | 1; bed = median_filter(L, size=(span, 1), mode='nearest'); late = np.clip((t - .07) / .06, 0, 1)[:, None]
    # third-octave groups so that a creak is judged as a whole
    edge = 50 * 2 ** (np.arange(0, 26) / 3); G = np.zeros_like(L); unit = 10 * np.log10((w ** 2).sum() * n / 2)
    for a, b in zip(edge[:-1], edge[1:]):
        c = np.flatnonzero((f >= a) & (f < b)); v = c[free[c] > .5]
        if len(v) == 0: continue
        e = 10 * np.log10((mag[:, v] ** 2).sum(1) + 1e-12); m0 = median_filter(e, size=span, mode='nearest')
        cut = np.maximum(0, e - m0 - 1.5) * late[:, 0]
        mid = np.sqrt(a * b); line = 20 * np.log10(S) + unit + wood - 39 - 8 * max(0, np.log2(mid / 420)) - 3 * max(0, np.log2(130 / mid)) + np.interp(t, [0, .08, .25, 1, 3, 8], [6, 3, -9, -21, -33, -50]) + 10 * np.log10(len(v) / max(1, len(c)))
        cut = np.maximum(cut, np.maximum(0, e - line) * np.clip((t + .02) / .06, 0, 1))
        G[:, c] = -cut[:, None]
    G = gaussian_filter1d(G, .012 * R / hop, axis=0) * free; hi = f > 1600; G[:, hi] = 0
    # above 1.6 kHz: overtones there only fade, so nothing may jump
    out = np.zeros_like(y); Y = X * lin(G)[:, None, :]; norm = np.zeros(y.shape[1])
    for i in range(T): out[:, i * hop:i * hop + n] += np.fft.irfft(Y[i], n) * w; norm[i * hop:i * hop + n] += w ** 2
    y = out / np.maximum(norm, 1e-3); n = 1024; hop = 128; w = np.sin(np.pi * (np.arange(n) + .5) / n) ** 2; f = np.fft.rfftfreq(n, 1 / R); T = (y.shape[1] - n) // hop
    X = np.stack([np.fft.rfft(y[:, i * hop:i * hop + n] * w) for i in range(T)]); pad = (y.shape[1] - x.shape[1]) // 2; t = (np.arange(T) * hop + n / 2 - pad) / R
    L = 20 * np.log10(np.sqrt((np.abs(X) ** 2).mean(1)) + 1e-9); span = int(.35 * R / hop) | 1; G = np.zeros_like(L)
    for a, b in zip(range(1400, 14000, 130), range(1530, 14130, 130)):
        c = (f >= a) & (f < b); e = 10 * np.log10((10 ** (L[:, c] / 10)).sum(1)); q = median_filter(e, size=span, mode='nearest'); q = np.minimum(q, np.minimum.accumulate(np.where(t < .1, 99, q)) + 2)
        G[:, c] = (-np.maximum(0, e - q - 1) * np.clip((t - .06) / .05, 0, 1))[:, None]
    G = gaussian_filter1d(G, 1.5, axis=0); Y = X * lin(G)[:, None, :]; out = np.zeros_like(y); norm = np.zeros(y.shape[1])
    for i in range(T): out[:, i * hop:i * hop + n] += np.fft.irfft(Y[i], n) * w; norm[i * hop:i * hop + n] += w ** 2
    y = out / np.maximum(norm, 1e-3); return y[:, pad:pad + x.shape[1]]


def settle(x, fk, m, slack=1.0):
    """The hammer and key falling back, a tenth or two after the strike: between the overtones a note may only grow quieter from then on."""
    from scipy.ndimage import gaussian_filter1d, median_filter
    n = 2048 if m >= 64 else 4096; hop = n // 8; w = np.sin(np.pi * (np.arange(n) + .5) / n) ** 2; f = np.fft.rfftfreq(n, 1 / R)
    d = np.min(np.abs(f[:, None] - fk[None, :]), axis=1); free = np.clip((d - 2.2 * R / n) / (1.2 * R / n), 0, 1); free[f > 9000] = 0
    y = np.pad(x, ((0, 0), (n, n))); T = (y.shape[1] - n) // hop; X = np.stack([np.fft.rfft(y[:, i * hop:i * hop + n] * w) for i in range(T)]); t = (np.arange(T) * hop - n / 2) / R
    P = (np.abs(X) ** 2).mean(1); G = np.zeros((T, len(f))); edge = 50 * 2 ** (np.arange(0, 16) / 2); a0 = int(np.argmax(t > (.085 if m < 74 else .07))); z = .3 if m < 74 else .14
    for a, b in zip(edge[:-1], edge[1:]):
        c = np.flatnonzero((f >= a) & (f < b)); v = c[free[c] > .5]
        if len(v) < 1: continue
        e = 10 * np.log10(P[:, v].sum(1) + 1e-12);
        calmest = np.percentile(e[(t > .3) & (t < .6)], 60); line = np.interp(t, [t[a0], z], [max(e[a0], calmest), calmest]); top = np.where((t < t[a0]) | (a > 2300), 99, line)
        late = median_filter(e, size=int(.4 * R / hop) | 1, mode='nearest'); top = np.where(t > .3, late + (4 if b < 1700 else 0), top)
        G[:, c] = -np.maximum(0, e - top - slack)[:, None]
    G = gaussian_filter1d(G, .008 * R / hop, axis=0) * free; Y = X * lin(G)[:, None, :]; out = np.zeros_like(y); norm = np.zeros(y.shape[1])
    for i in range(T): out[:, i * hop:i * hop + n] += np.fft.irfft(Y[i], n) * w; norm[i * hop:i * hop + n] += w ** 2
    return (out / np.maximum(norm, 1e-3))[:, n:n + x.shape[1]]


def finish(y, m):
    t = np.arange(y.shape[1]) / R; y = y * rise(m, t)
    n = y.shape[1]; f = int(1.6 * R); q = int(.9 * R); y[:, n - q:] = 0; y[:, n - f:n - q] *= np.cos(np.linspace(0, np.pi / 2, f - q)) ** 2
    lead = int(.003 * R); y = np.pad(y, ((0, 0), (lead, 0)))
    return y / np.abs(y).max() * .7


# The recorded notes and their names in the source, whose C3 is middle C.
OSIRIS = {28: 'E0', 33: 'A0', 36: 'C1', 40: 'E1', 43: 'G1', 47: 'B1', 50: 'D2', 53: 'F2', 57: 'A2', 60: 'C3', 64: 'E3', 67: 'G3', 71: 'B3', 74: 'D4', 77: 'F4', 81: 'A4', 84: 'C5', 88: 'E5'}


def note(job):
    src, dst, m = job
    x = sum(load(f'{src}/UC-Sus/{c}/Piano_UC-Sus_Mic{c}_{OSIRIS[m]}_vl2.flac') * g for c, g in (('B', 1.0), ('C', .7)))
    y, fk = led(x, m, .75, .55, 12); y = finish(settle(calm(quiet(y, fk), fk, m, 9), fk, m), m)
    w = os.path.join(dst, f'felt_{m}.wav'); wavfile.write(w, R, (y.T * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-q:a', '5', w[:-3] + 'mp3'], check=True)
    os.remove(w); return m, os.path.getsize(w[:-3] + 'mp3') // 1024


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
    with ProcessPoolExecutor(4) as ex: r = list(ex.map(note, [(src, dst, m) for m in OSIRIS]))
    print(r, sum(k for _, k in r), 'KB')
