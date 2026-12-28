"""Joins harmonies that are only one held chord with a note coming or going, which the chord reader had counted as changes.

  calm.py IN_DIR GRAMMAR.json OUT_DIR SONG...

A harmony goes into another of the same scene when its notes are all in it, or when the two share all but one note and
the shorter one lasts under four seconds. The time each harmony stays then moves halfway to a second, independent reading.
"""
import copy
import json
import os
import sys

import numpy as np

tones = lambda c: {c['bass'] % 12, *(n % 12 for n in c['notes'])}
usual = lambda q: float(sum(c.get('weight', 1) * c['sec'] for c in q) / sum(c.get('weight', 1) for c in q))


def join(q):
    q = [dict(copy.deepcopy(c), n=c.get('weight', 1) / c['sec'], i=k) for k, c in enumerate(q)]
    where = {k: k for k in range(len(q))}
    while len(q) > 1:
        best = None
        for a in q:
            for b in q:
                if a is b or b.get('weight', 1) < a.get('weight', 1):
                    continue
                A, B = tones(a), tones(b)
                extra = len(A - B)
                if extra == 0 or (extra == 1 and a['sec'] < 4 and len(A & B) >= 2) or (extra == 1 and a['sec'] < 2.2):
                    d = (extra, a['weight'], a, b)
                    if best is None or d[:2] < best[:2]:
                        best = d
        if best is None:
            break
        _, _, a, b = best
        q = [c for c in q if c is not a]
        for k, v in where.items():
            if v == a['i']:
                where[k] = b['i']
        b['weight'] = round(b['weight'] + a['weight'], 2)
        b['sec'] = b['sec'] + a['sec'] * min(1, a['n'] / b['n'])  # it now lasts through what was a detour
        b['notes'] = sorted((tones(b) | (tones(a) - tones(b) if len(tones(b)) < 4 else set())) - {b['bass'] % 12})
    return q, where


def main():
    src, gram, dst, *names = sys.argv[1:]
    G = json.load(open(gram))
    for n in names:
        s = json.load(open(f'{src}/{n}.json'))
        note = []
        for k, c in enumerate(s['scenes']):
            h = c['harmony']
            old = h['chords']
            q, where = join(old)
            ids = [c['i'] for c in q]
            for a in q:
                to = np.zeros(len(q))
                for j, o in enumerate(old):
                    if where[j] == a['i'] and o.get('to'):
                        for m, v in enumerate(o['to']):
                            if where[m] != a['i']:
                                to[ids.index(where[m])] += v * o.get('weight', 1)
                a.pop('to', None)
                if to.sum() > 0:
                    a['to'] = [round(float(v), 2) for v in to / to.sum()]
            was, now = usual(old), usual(q)
            g = G.get(n, {}).get('scenes', [])
            if k < len(g) and g[k]['chords']:
                f = float(np.clip(np.sqrt(usual(g[k]['chords']) / now), 1, 1.8))
                for a in q:
                    a['sec'] *= f
            for a in q:
                a['sec'] = round(float(min(a['sec'], 40)), 1)
                a.pop('n'), a.pop('i')
            h['chords'] = q
            h['hold'] = [round(min(a['sec'] for a in q), 1), round(max(a['sec'] for a in q), 1)]
            note.append(f'{len(old)}x{was:.0f}->{len(q)}x{usual(q):.0f}')
        if s['scenes']:
            s['harmony'] = {**s['harmony'], **{k: s['scenes'][0]['harmony'][k] for k in ('chords', 'hold')}}
        os.makedirs(dst, exist_ok=True)
        json.dump(s, open(f'{dst}/{n}.json', 'w'))
        print(f'{n:22s}', ' '.join(note))


if __name__ == '__main__':
    main()
