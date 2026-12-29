#!/usr/bin/env python3
"""For a track without count-in ticks: search tempo (quarters/min) and start of measure 1 with the written pitches.
Usage: tempofind.py ID [LO HI] -> best candidates for syncfit.py --bpm/--m1"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, syncfit as s
_, p = s.load_piece(sys.argv[1]); ft = s.features(os.path.join(s.ROOT, 'app/public', p['audio']['file']))
ev, st, tot = s.events(p); lo, hi = (float(x) for x in (sys.argv[2:4] or (50, 220)))
O = ft['O'] - ft['O'].mean(axis=1, keepdims=True); q = np.array([e['q'] for e in ev]); m = np.array([e['n']['midi'] - 23 for e in ev]); n = O.shape[1]
res = []
for b in np.exp(np.arange(np.log(lo), np.log(hi), .0015)):
    o = np.arange(0, int(14 * s.FR), 2); i = o[:, None] + np.rint(q * 60 / b * s.FR).astype(int)[None]
    if (i[:, -1] >= n).all(): continue
    ok = i < n; v = (O[m[None], np.clip(i, 0, n - 1)] * ok).mean(axis=1); j = int(v.argmax()); res.append((round(float(v[j]), 3), round(float(b), 2), round(o[j] / s.FR, 3)))
for r in sorted(res, reverse=True)[:6]: print(r, 'einde', round(r[2] + tot * 60 / r[1], 1), 'van', round(ft['dur'], 1))
