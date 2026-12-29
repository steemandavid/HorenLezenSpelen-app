#!/usr/bin/env python3
"""How tightly the time maps in the built content fall on the recordings, in ms (after build_content.py).
  ticks : count-in ticks of the recording against the count-in of the map (median, largest)
  music : attacks in the music against the beats and notes of the map (median, spread, start and end of the piece)
Usage: synccheck.py [ID ...] [--limit MS]   (without ID: all pieces; --limit: only print what is off by more)"""
import sys, os, json, glob, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from fractions import Fraction as F
from concurrent.futures import ProcessPoolExecutor
import syncfit as s


def attacks(mp3):
    """Attack times on 0.7 ms: jumps of the energy of the second difference (as in app/.tests/avsync.mjs)."""
    import librosa
    y, sr = librosa.load(mp3, sr=44100, mono=True)
    d = np.diff(y, 2); w = 32; m = len(d) // w
    e = np.sqrt((d[:m * w].reshape(m, w) ** 2).mean(axis=1)); out = []; last = -999
    prev = np.array([e[max(0, i - 10):i].max() if i else 0 for i in range(m)])
    loc = np.convolve(e, np.ones(1400) / 1400, 'same')
    for i in np.where((e > 2.5 * prev) & (e > 0.7 * loc))[0]:
        if i - last > 0.05 * sr / w: out.append(i * w / sr + 0.0004); last = i
    return np.array(out)


def check(pid):
    try:
        _, p = s.load_piece(pid); tm = p['audio']['timemap']; mp3 = os.path.join(s.ROOT, 'app/public', p['audio']['file'])
        c = tm['countIn']; b = tm['beatPeriod']; m1 = tm['starts'][0]
        tk = np.array([t for t, _ in s.find_ticks(mp3) if t < m1 - 0.1 * b])
        x = (tk - c['start']) / b * 2; r = (x - np.round(x)) * b / 2 * 1000 if c['beats'] else np.array([])
        grid = []; ends = tm['starts'] + [tm['end']]
        for k, mi in enumerate(p['playOrder']):
            M = p['measures'][mi]; L = float(F(M['length'])); t0, t1 = ends[k], ends[k + 1]
            pos = {float(F(n['pos'])) for n in p['notes'] if n['measure'] == mi and not n['tieStop']}
            grid += [t0 + (t1 - t0) * q / L for q in pos | set(np.arange(0, L, 4 / M['beatType']))]
        g = np.array(sorted(set(grid))); a = attacks(mp3); a = a[a > m1 - 0.05]
        i = np.searchsorted(g, a); i0 = np.clip(i - 1, 0, len(g) - 1); i1 = np.clip(i, 0, len(g) - 1)
        d = np.where(np.abs(a - g[i0]) < np.abs(a - g[i1]), a - g[i0], a - g[i1]) * 1000; ok = np.abs(d) < 45
        a, d = a[ok], d[ok]; q = lambda z: float(np.median(z)) if len(z) else float('nan'); n = len(d)
        return dict(id=pid, tick=q(r), tmax=float(np.abs(r).max()) if len(r) else 0, music=q(d), iqr=float(np.subtract(*np.percentile(d, [75, 25]))) if n else 0, a=q(d[:n // 3]), z=q(d[-(n // 3):]), n=n, line=len(np.unique(np.round(np.diff(tm['starts']), 3))) <= 4)
    except Exception as e: return dict(id=pid, err=repr(e))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('ids', nargs='*'); ap.add_argument('--limit', type=float, default=0); o = ap.parse_args()
    ids = o.ids
    if not ids:
        for f in sorted(glob.glob(os.path.join(s.ROOT, 'app/public/content/deel*/*.json'))):
            j = json.load(open(f))
            if isinstance(j, dict) and (j.get('audio') or {}).get('timemap'): ids.append(j['id'])
    with ProcessPoolExecutor(6) as ex:
        for r in ex.map(check, ids):
            if 'err' in r: print(r['id'], 'FOUT', r['err']); continue
            if max(abs(r['tick']) if r['tick'] == r['tick'] else 0, abs(r['music'])) < o.limit: continue
            print(f"{r['id'][:36]:36s} tikken {r['tick']:+6.1f} (max {r['tmax']:5.1f})  muziek {r['music']:+6.1f} spreiding {r['iqr']:5.1f}  begin {r['a']:+6.1f} eind {r['z']:+6.1f}  n {r['n']:3d} {'vast' if r['line'] else 'gevolgd'}")
