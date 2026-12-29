"""How much a struck part repeats itself: again.py TRACE.json...  (traces come from the listening page's clip tool)

For each player: the most common time between strikes and how many strikes keep exactly to it (even), and how often
the next four notes have been heard in the same order within the last minute (heard).
None of this says whether a pattern is pleasant. It finds the ones that never change.
"""
import json
import sys
from collections import Counter, defaultdict


def look(path):
    d = json.load(open(path))
    parts = defaultdict(list)
    for at, layer, midi, *_ in d['notes']:
        if layer.split('-')[0] in ('piano', 'pan', 'bar', 'glock', 'vibe', 'chime'):
            parts[layer].append((at, midi))
    for layer, n in parts.items():
        n.sort()
        if len(n) < 40:
            continue
        gaps = [round(b[0] - a[0], 2) for a, b in zip(n, n[1:]) if b[0] - a[0] > 0.05]
        gap, k = Counter(gaps).most_common(1)[0]
        near = sum(abs(g - gap) < 0.02 for g in gaps) / len(gaps)
        seen, hit = {}, 0
        for i in range(len(n) - 3):
            four = tuple(m for _, m in n[i:i + 4])
            if four in seen and n[i][0] - seen[four] < 60:
                hit += 1
            seen[four] = n[i][0]
        print(f"{d['id'][:26]:26} {layer:14} {len(n):5} strikes  gap {gap:.2f} s  even {near:4.0%}  heard {hit / (len(n) - 3):4.0%}")


for p in sys.argv[1:]:
    look(p)
