"""Puts the harmonies from chords.py into songs: rechord.py SONGS.json CHORDS_DIR OUT.json"""
import json
import sys


def main():
    songs = json.load(open(sys.argv[1]))
    for s in songs:
        found = json.load(open(f"{sys.argv[2]}/{s['id']}.json"))
        assert len(found) == len(s['scenes']), s['id']
        t = s['harmony']['tonic']
        for c, h in zip(s['scenes'], found):
            keep = [i for i, q in enumerate(h) if q and q['w'] >= 0.03]
            if not keep:
                continue
            out = []
            for i in keep:
                q = h[i]
                bass = (q['bass'] - t) % 12
                notes = sorted((n - t) % 12 for n in q['notes']) or [(bass + 7) % 12]
                e = {'bass': bass, 'notes': notes, 'weight': q['w'], 'sec': max(1.4, q['sec'])}
                to = [q['to'][j] for j in keep]
                if sum(to) > 0 and len(keep) > 1:
                    e['to'] = [round(v / sum(to), 2) for v in to]
                out.append(e)
            secs = sorted(e['sec'] for e in out)
            c['harmony'] = {'chords': out, 'hold': [secs[0], max(secs[-1], secs[0] + 0.5)]}
        s['harmony']['chords'] = s['scenes'][0]['harmony']['chords']
        s['harmony']['hold'] = s['scenes'][0]['harmony']['hold']
    json.dump(songs, open(sys.argv[3], 'w'))


main()
