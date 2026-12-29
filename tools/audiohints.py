#!/usr/bin/env python3
"""Per piece the hints of the recording for the check against the scan (from syncfit.py --json): the notes that
do not sound in the recording while a neighbouring pitch does. Usage: audiohints.py FIT.json -> content/work/review/hints/<id>.txt"""
import collections, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(ROOT, 'content/work/review/hints'); os.makedirs(out, exist_ok=True)
N = 'C C# D Eb E F F# G Ab A Bb B'.split()
MID = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
for r in json.load(open(sys.argv[1])):
    if r.get('error'): continue
    L = [f"{r['title']}: track {r['dur']} s, tempo kwart = {r['bpm']}, aftellen {r['N']} tellen; laatste noot volgens de app op {r['last_note']} s, laatste aanslag in de opname {r['last_on']} s.",
         f"De melodie is {'goed' if r['mel'] and r['mel'] > .7 else 'deels' if r['mel'] and r['mel'] > .45 else 'nauwelijks'} hoorbaar op de juiste plaats (treffers {r['mel']})."]
    if r['notes']: L.append('MELDINGEN: ' + '; '.join(r['notes']))
    if r['mel'] and r['mel'] > .55:
        g = collections.OrderedDict(); cnt = collections.Counter()
        for x in r['rows']:
            key = (x['m'], cnt[(x['k'],)], x['note']); cnt[(x['k'],)] += 1
            g.setdefault(key, []).append(x)
        for (m, i, note), xs in g.items():
            if all(x['on'] < .25 and x['altv'] > .5 for x in xs) and len({x['alt'] for x in xs}) == 1:
                a = {'#': 1, 'b': -1}.get(note[1], 0); mid = 12 * (int(note[-1]) + 1) + MID[note[0]] + a + xs[0]['alt']
                L.append(f"  verdacht: maat {m}, noot {i + 1} ({note}): de opname heeft daar {N[mid % 12]}{mid // 12 - 1}")
    open(os.path.join(out, r['id'] + '.txt'), 'w').write('\n'.join(L) + '\n')
