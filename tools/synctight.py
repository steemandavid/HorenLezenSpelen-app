#!/usr/bin/env python3
"""Last step after syncfit.py: put a time map that is right within a few hundredths of a second on the recording to a few ms.

The backings are sequenced at exactly whole beats per minute, so for a piece at a steady tempo only the exact bpm and one
offset are left; both come from all attacks in the recording (and the offset also from the count-in ticks). Where the
tempo is followed measure by measure, every measure start is moved to the attacks around it. The count-in is laid on
the ticks themselves. Usage: synctight.py [ID ...] [--write]   (reads app/public/content, writes content/deelN/sync)"""
import sys, os, json, glob, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from fractions import Fraction as F
from concurrent.futures import ProcessPoolExecutor
import syncfit as s
from synccheck import attacks


def score(a, q_of, spq_at, o, w):
    """Share of the attacks that fall on the grid of sixteenths, shifted by o seconds."""
    x = q_of(a - o); r = (x * 4 - np.round(x * 4)) / 4 * spq_at
    return np.exp(-(r / w) ** 2)


def tight(pid):
    try:
        deel, p = s.load_piece(pid); tm = p['audio']['timemap']; mp3 = os.path.join(s.ROOT, 'app/public', p['audio']['file'])
        L = np.array([float(F(p['measures'][m]['length']) * F(p['measures'][m].get('stretch') or 1)) for m in p['playOrder']])
        Q = np.concatenate([[0], np.cumsum(L)]); T = np.array(tm['starts'] + [tm['end']], float); c = tm['countIn']; bp = tm['beatPeriod']
        tk = np.array([t for t, _ in s.find_ticks(mp3) if t < T[0] - 0.1 * bp])
        at = attacks(mp3); a = at[(at > T[0] - 0.05) & (at < T[-1])]
        sp = np.diff(T) / L; inner = sp[:-1] if len(sp) > 2 else sp
        spq = float(np.median(inner)); steady = len(L) > 3 and inner.max() / inner.min() < 1.006
        first = p['measures'][p['playOrder'][0]]; unit = 4 / first['beatType']
        info = {}
        if steady:
            f = np.polyfit(Q[:-1], T[:-1], 1); bpm = 60 / f[0]; m1 = float(f[1])
            cands = sorted({round(bpm * k) / k for k in (1, 2, 2 / 3, 0.5)}, key=lambda b: abs(b - bpm))
            cands = [b for b in cands if abs(b / bpm - 1) < 0.0015]
            # the count-in ticks on the beats of that tempo: where measure 1 should begin according to the ticks
            def off_ticks(b):
                if not len(tk) or not c['beats']: return 0.0
                u = 60 / b * unit; x = (tk - m1) / u * 2; r = (x - np.round(x)) / 2 * u; r = r[np.abs(r) < 0.03]
                return float(np.median(r)) if len(r) else 0.0
            os_ = np.arange(-0.03, 0.0301, 0.001); n = len(a)
            def best(b, w):
                ot = off_ticks(b); sc = [score(a, lambda t: (t - m1) * b / 60, 60 / b, o, w).mean() if n else 0 for o in os_]
                tot = np.array(sc) * min(1, n / 40) + 0.12 * np.exp(-((os_ - ot) / 0.010) ** 2)
                j = int(np.argmax(tot)); return float(tot[j]), float(os_[j]), float(sc[j]), ot
            fine = [b for b in bpm * (1 + np.arange(-1.5e-3, 1.51e-3, 5e-5))]
            rf = max((best(b, 0.004) + (b,) for b in fine)); ri = max([best(b, 0.004) + (b,) for b in cands], default=None)
            use = ri if ri and (ri[0] > 0.85 * rf[0] or n < 25 or rf[2] < 0.24) else rf  # weak evidence: the whole number
            b = use[4]; o = use[1]
            if n:  # the middle of the attacks around the peak
                x = (a - m1 - o) * b / 60; r = (x * 4 - np.round(x * 4)) / 4 * 60 / b; r = r[np.abs(r) < 0.008]
                if len(r) >= 8: o += float(np.median(r))
            new = m1 + o + Q * 60 / b; new[-1] += T[-1] - (f[0] * Q[-1] + f[1]) if abs(T[-1] - (f[0] * Q[-1] + f[1])) > 0.05 else 0
            info = dict(bpm=round(float(b), 3), whole=use is ri, sc=round(use[2], 2), o=round(o * 1000, 1), tick=round(use[3] * 1000, 1))
        else:
            new = T.copy(); os_ = np.arange(-0.03, 0.0301, 0.001); sm = np.zeros((len(T), len(os_)))
            for i, o in enumerate(os_):
                x = np.interp(a - o, T, Q); k = np.clip(np.searchsorted(T, a - o, 'right') - 1, 0, len(L) - 1)
                v = np.exp(-(((x * 4 - np.round(x * 4)) / 4 * sp[k]) / 0.005) ** 2)
                for j in range(len(T)):
                    w = np.exp(-((a - T[j]) / (1.2 * spq * L.max())) ** 2); sm[j, i] = (w * v).sum() / (w.sum() + 1.5)
            pen = -0.02 * (os_ / 0.02) ** 2
            # a smooth series of shifts (Viterbi): neighbours differ little
            D = -((os_[:, None] - os_[None]) / 0.012) ** 2 * 0.05; V = sm[0] + pen; bk = []
            for j in range(1, len(T)):
                M = V[None] + D; bk.append(M.argmax(axis=1)); V = M.max(axis=1) + sm[j] + pen
            j = int(V.argmax()); path = [j]
            for x in reversed(bk): j = int(x[j]); path.append(j)
            d = os_[np.array(path[::-1])]; new = T + d
            def grid(U):
                x = np.interp(a, U, Q); k = np.clip(np.searchsorted(U, a, 'right') - 1, 0, len(L) - 1)
                return float(np.exp(-(((x * 4 - np.round(x * 4)) / 4 * sp[k]) / 0.005) ** 2).mean()) if len(a) else 0
            sf = grid(new)
            # followed without need? the line at a whole tempo, if it falls on the attacks as well as the followed one
            if len(L) > 5 and inner.max() / inner.min() < 1.12 and len(a) >= 25:
                lines = [(grid(T[0] + o + Q * 60 / b), b, o) for k in (1, 2, 2 / 3) for b in [round(60 / spq * k) / k] if abs(b * spq / 60 - 1) < 0.004 for o in os_]
                sl, b, o = max(lines, default=(0, 0, 0)); info['lijn'] = (round(sl, 2), round(sf, 2))
                if sl > 0.9 * sf and sl > 0.15: new = T[0] + o + Q * 60 / b; steady = True; info.update(bpm=round(b, 3))
            info.update(gevolgd=not steady, d=[int(round(x * 1000)) for x in d[:14]])
        # the count-in on its own ticks (some recordings count a few ms off the music)
        start, per = c['start'], bp; N = c['beats']
        if N:
            per = (new[1] - new[0]) / L[0] * unit if steady else bp
            start = new[0] - N * per
            if len(tk):
                x = (tk - start) / per * 2; r = (x - np.round(x)) / 2 * per; r = r[np.abs(r) < 0.035]
                if len(r): start += float(np.median(r)); info['tel'] = round(float(np.median(r)) * 1000, 1)
        return dict(id=pid, deel=deel, track=p['track'], n=len(a), max=round(float(np.abs(new - T)[:-1].max()) * 1000), new=[round(float(x), 4) for x in new], start=round(float(max(0, start)), 4), per=round(float(per), 5), N=N, **info)
    except Exception as e:
        return dict(id=pid, err=repr(e))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('ids', nargs='*'); ap.add_argument('--write', action='store_true'); o = ap.parse_args()
    ids = o.ids or [j['id'] for f in sorted(glob.glob(os.path.join(s.ROOT, 'app/public/content/deel*/*.json'))) for j in [json.load(open(f))] if isinstance(j, dict) and (j.get('audio') or {}).get('timemap')]
    with ProcessPoolExecutor(6) as ex:
        for r in ex.map(tight, ids):
            print({k: v for k, v in r.items() if k not in ('new', 'deel', 'track', 'start', 'per')})
            if o.write and 'err' not in r:
                f = os.path.join(s.ROOT, 'content', r['deel'], 'sync', f"{r['track']:03d}.json"); j = json.load(open(f))
                j.update(countInBeats=r['N'], countInStart=r['start'], beatPeriod=r['per'], overrides={str(k): v for k, v in enumerate(r['new'][:-1])}, end=r['new'][-1])
                j['comment'] = j['comment'].split('; fijn:')[0] + '; fijn: tools/synctight.py' + (f", kwart = {r['bpm']}" if 'bpm' in r else '')
                json.dump(j, open(f, 'w'), indent=1)
