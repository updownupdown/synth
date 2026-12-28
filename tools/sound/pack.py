"""Collects tuned songs into the file the app ships: pack.py FIT_DIR BASE.json OUT.json

Gives every scene a short name from what is new or gone, and drops the measurements.
"""
import json
import os
import sys

WORD = {'strings': 'Strings', 'violins': 'High strings', 'horn': 'Horn', 'organ': 'Organ', 'reed': 'Reeds', 'clarinet': 'Clarinet', 'glass': 'Glass', 'bowed': 'Bowed metal',
        'choir': 'Choir', 'saw': 'Synth pad', 'hollow': 'Hollow pad', 'warm': 'Warm pad', 'piano': 'Piano', 'pan': 'Steelpan', 'marimba': 'Marimba', 'wood': 'Wood', 'bar': 'Metal bar',
        'glock': 'Bells', 'chime': 'Chimes', 'guitar': 'Guitar', 'harp': 'Harp', 'sub': 'Bass', 'drum': 'Drums', 'air': 'Air', 'synth': 'Synth', 'log': 'Wood'}

# modelled sounds go by what they are meant to be
PART = {'synth-pipe': 'Pipes', 'synth-hum': 'Hum', 'synth-deep': 'Deep synth', 'synth-bell': 'Bells', 'synth-reed': 'Reeds', 'synth-voice': 'Sliding voice', 'synth-run': 'Quick notes',
        'log-roll': 'Wood', 'air-wind': 'Air'}


def names(song):
    L = {l['id']: l for l in song['layers']}
    lev = [{i: L[i]['level'] + d for i, d in s['on'].items() if d > -60} for s in song['scenes']]
    top = max(max(s.values()) for s in lev if s)
    seen, out = set(), []
    prev = set()
    for n, s in enumerate(lev):
        here = {PART.get(i, WORD[L[i]['inst']]) for i, v in s.items() if v > top - 24}
        rank = sorted(((v, PART.get(i, WORD[L[i]['inst']])) for i, v in s.items()), reverse=True)
        lead = next((w for v, w in rank if w not in ('Air', 'Bass')), rank[0][1] if rank else 'Quiet')
        new = [w for v, w in rank if w in here - prev and w != 'Air']
        gone = prev - here
        if n == 0:
            name = lead
        elif new:
            name = f'{new[0]} enter' + ('s' if not new[0].endswith('s') or new[0] in ('Bass', 'Glass') else '')
        elif len(gone) >= 1 and n == len(lev) - 1:
            name = 'Thins out'
        elif len(here) >= len(prev):
            name = 'Fuller'
        else:
            name = 'Thinner'
        more = {'Fuller': ['Full', 'Dense', 'Wide'], 'Thinner': ['Sparse', 'Quieter', 'Bare'], 'Thins out': ['Last light']}
        for alt in [name.replace('enters', 'returns').replace('enter', 'return')] + more.get(name, []) + [f'Part {n + 1}']:
            if name not in out:
                break
            name = alt
        out.append(name)
        prev = here
    return out


def main():
    fit, base, dst = sys.argv[1:4]
    songs, used = [], 0
    for s in json.load(open(base)):
        p = os.path.join(fit, s['id'] + '.json')
        if os.path.exists(p):
            s = json.load(open(p))
            used += 1
        for scene, name in zip(s['scenes'], names(s)):
            scene['name'] = name
            scene['on'] = {k: round(v, 1) for k, v in scene['on'].items() if v > -60}
        s['tape'].setdefault('side', 1)
        for l in s['layers']:
            if 'grit' not in l:
                l['grit'] = 0
                l['busy'] = 1 if l['role'] == 'drone' else l['busy']
        live = {i for c in s['scenes'] for i in c['on']}
        s['layers'] = [l for l in s['layers'] if l['id'] in live]
        songs.append({k: s[k] for k in ('id', 'harmony', 'layers', 'space', 'tape', 'breath', 'scenes') if k in s})
    with open(dst, 'w') as f:
        f.write('[\n' + ',\n'.join(json.dumps(s, separators=(',', ':')) for s in songs) + '\n]\n')
    print(f'{used}/{len(songs)} tuned, {os.path.getsize(dst) / 1024:.0f} KB')


if __name__ == '__main__':
    main()
