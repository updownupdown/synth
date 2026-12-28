"""Takes the faults out of a tuned song and leaves the rest of it alone.

  mend.py BASE.json REF_DIR REF_WAV_DIR RENDER.mjs OUT_DIR song

- Noise no longer comes and goes: it lies still, and no louder than the noise floor of the recording.
- Flutter and saturation are turned down until the sound is no rougher than the recording.
- The bass plays its note and nothing on top of it. The loudness of whole swells stays within what the recording does.
- Where the whole recording clearly swells and falls back as one, the song does too, if that brings it closer.
- Every song ends up equally loud, with room above the peaks.
"""
import copy
import json
import os
import sys

import numpy as np
import soundfile

import fit
from breath import breath
from inhale import play
from long import facts
from score import Ruler, load_dir

LOUD = -23.0
GO = 0.0


def floor(x, lo, hi, loud, sr=44100):
    """Level of what never stops between lo and hi Hz, against the loudness of the music, dB."""
    m = x.mean(0)
    n = 16384 if hi < 700 else 4096
    w = np.hanning(n)
    F = np.lib.stride_tricks.sliding_window_view(m, n)[::n]
    e = (F ** 2).mean(1)
    F = F[e > min(loud, np.median(e) * 2) * 1e-3]
    P = np.abs(np.fft.rfft(F * w, axis=1)) ** 2 / (w ** 2).sum() / n
    f = np.fft.rfftfreq(n, 1 / sr)
    k = (f >= lo) & (f < hi)
    return float(10 * np.log10(np.percentile(np.percentile(P[:, k], 10, axis=0) / 0.105, 30) * k.sum() * 2 / loud + 1e-13))


def heard(y):
    e = 10 * np.log10((y[:, :y.shape[1] // 4410 * 4410].reshape(2, -1, 4410) ** 2).mean((0, 2)) + 1e-9)
    return 10 * np.log10(np.mean(10 ** (e[e > np.percentile(e, 40)] / 10)))


def main():
    base, refdir, wav, rend, out, name = sys.argv[1:7]
    s = copy.deepcopy(next(q for q in json.load(open(base)) if q['id'] == name))
    ruler = Ruler(load_dir(refdir))
    render = fit.Renderer(rend, f'mend-{name}-{os.getpid()}')
    y, sr = soundfile.read(os.path.join(wav, name + '.wav'), always_2d=True, frames=44100 * 300, dtype='float32')
    ref = y.T
    want = facts(ref, sr)
    loud = (ref ** 2).mean()
    note = []
    s['tape'].setdefault('sides', [0, 0, 0, 0])
    s['tape']['eq'] = (s['tape']['eq'] + [0])[:6]
    s['tape']['drive'] = min(s['tape']['drive'], 0.1)
    score = lambda q: float(np.mean([fit.evaluate(q, render, ruler, k)[0] for k in (4242, 77)]))
    air = [l for l in s['layers'] if l['role'] == 'air']
    ids = {l['id'] for l in air}
    rest = copy.deepcopy(s)
    rest['layers'] = [l for l in s['layers'] if l['id'] not in ids]
    mine = (play(rest, render, 3) ** 2).mean()
    keep = []
    for l in air:
        l['busy'], l['depth'], l['grit'], l['drive'] = 0, 0, 0, 0
        hz = 440 * 2 ** (((l['lo'] + l['hi']) / 2 - 69) / 12)
        lo, hi = (45, 220) if hz < 150 else (150, 1200) if hz < 500 else (1500, 6000)
        on = max(c['on'].get(l['id'], -99) for c in s['scenes'])
        if on < -60 or l['level'] < -40:
            continue
        only = {**s, 'layers': [l], 'scenes': [{**s['scenes'][0], 'dur': 20, 'on': {l['id']: 0}}]}
        a, b = floor(ref, lo, hi, loud), floor(play(only, render, 3), lo, hi, mine)
        l['level'] = round(l['level'] + a - b, 1)
        for c in s['scenes']:  # one still bed all through
            c['on'][l['id']] = 0
        note.append(f"{l['id']} {a:.0f} was {b + on:.0f}")
        if a > -58:
            keep.append(l['id'])
    s['layers'] = [l for l in s['layers'] if l['id'] not in ids or l['id'] in keep]
    live = {l['id'] for l in s['layers']}
    for c in s['scenes']:
        c['on'] = {k: v for k, v in c['on'].items() if k in live}
    for l in s['layers']:
        if l['role'] == 'bass':
            l['busy'] = 0
        l['depth'] = round(min(l['depth'], 0.35), 2)
    # roughness
    first = {l['id']: (l['grit'], l['drive'], l['depth']) for l in s['layers']}
    for g in (1, 0.5, 0.2, 0):
        for l in s['layers']:
            a, b, d = first[l['id']]
            l['grit'] = round(a * g, 3)
            l['drive'] = round(min(b, 0.1 + 0.25 * g), 3)
            if l['waver'] > 2:
                l['depth'] = round(d * max(g, 0.3), 2)
        got = facts(play(s, render, 5))
        if got['rough'] <= want['rough'] + 0.5:
            break
    note.append(f'flutter x{g}')
    # swells that jump further than the recording ever does
    for _ in range(3):
        if got['jump'] <= want['jump'] + 0.6:
            break
        for l in s['layers']:
            if l['role'] == 'swell':
                l['busy'] = round(l['busy'] * 0.5, 2)
        for c in s['scenes']:
            c['on'] = {k: round(v * 0.8, 1) if v > -30 else v for k, v in c['on'].items()}
        got = facts(play(s, render, 5))
    v = score(s)
    w = breath(ref, sr)
    if w['depth'] >= 9 and w['rate'] > 0.065:
        was = breath(play(s, render, 3))
        if w['step'] > was['step'] * 1.25:
            often = 1 / w['rate']
            every = w['every'] if w.get('still', 0) < 0.35 else float(np.sqrt(w['every'] * often))
            sh = np.clip(np.array(w['share']) / max(1, max(w['share'])), 0.25, 1)
            b = dict(every=round(float(np.clip(every, 3, 26)), 2), depth=0.0, rise=round(float(np.clip(w['rise'] + 0.06, 0.15, 0.6)), 2),
                     loose=round(float(np.clip(1.1 - w['even'], 0.15, 0.9)), 2), share=[round(float(q), 2) for q in sh])
            best = None
            for d in (0.6 * w['depth'], w['depth'], 1.4 * w['depth']):
                t = {**copy.deepcopy(s), 'breath': {**b, 'depth': round(float(min(26, d)), 1)}}
                e = abs(np.log(breath(play(t, render, 3))['step'] / w['step']))
                if best is None or e < best[0]:
                    best = (e, t)
            u = score(best[1])
            note.append(f"breath {best[1]['breath']['every']}s {best[1]['breath']['depth']}dB {v:.0f}->{u:.0f}")
            if u > v - 4:
                s, v = best[1], u
    # width by register, then tone, each kept only if it helps
    t = fit.solve_sides(copy.deepcopy(s), render, ruler, 7)
    t['tape']['sides'] = [float(np.clip(q, -30, 9)) for q in t['tape']['sides']]
    u = score(t)
    if u > v:
        s, v = t, u
        note.append(f'width ->{u:.0f}')
    x = play(s, render, 8)
    pk = 20 * np.log10(np.abs(x).max())
    gain = float(min(LOUD - heard(x), -4.5 - pk))
    for l in s['layers']:
        l['level'] = round(l['level'] + gain, 1)
    got = facts(play(s, render, 9))
    render.close()
    s.pop('fitted', None)
    json.dump(s, open(os.path.join(out, name + '.json'), 'w'))
    print(f"{name:20s} score {v:5.1f} gain {gain:5.1f} | {', '.join(note)} | " + ', '.join(f'{k} {got[k]:.1f}/{want[k]:.1f}' for k in ('peak over usual', 'jump', 'low peak', 'low jump', 'rough')), flush=True)


if __name__ == '__main__':
    main()
