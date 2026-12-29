#!/usr/bin/env python3
"""Measure the time map of a book track (count-in, start of every measure, end) and check the piece against it.

The recordings of the book are built in a fixed way (found 2026-12-29):
  - a count-in with one and the same stick sample: two bars, minus the beats of a pickup. In 4/4:
    "half half quarter quarter quarter quarter"; in 3/4 six quarters; in 6/8 it depends on the tempo. The accented
    ticks are the starts of the (half) bars. The first tick serves as template, so every tick is found to the ms;
  - measure 1 (or the pickup) starts exactly one beat after the last tick;
  - many tracks hold only the accompaniment, so looking for the melody in the recording (the old
    trackcheck.py --write) finds chords instead of notes and gives a wrong count-in and start.

Steps: 1. ticks -> beat, count-in, start; 2. straight tempo line, refined on the attacks of the whole track;
3. drift per window of 4 bars; when the recording leaves the line (rit., fermata, tempo change) the beats are
followed by dynamic programming from there; 4. checks: count-in = 2 bars - pickup, the last note near the last
attack in the recording, and equal measures of the play order sound equal (repeats, D.C., D.S.).

Needs tools/bpcache.py once (basic-pitch). Usage:
  syncfit.py ID ... | --all [deel3 ...]  [--write] [--dp] [--line] [--notes] [--json OUT]
             [--anchors "k=t,k=t"]  fixed start times (s) of measures of the play order (e.g. after a fermata)
             [--end T] [--count-in N] [--m1 T] [--bpm Q]
"""
import argparse, glob, json, os, sys
from fractions import Fraction as F
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR, HOP = 22050, 256
FR = SR / HOP
P0, NP = 48, 42  # sounding midi range used


def find_ticks(mp3, seconds=20):
    """[(time, gain)] of the stick sample at the start: normalized correlation with the first tick."""
    import librosa
    from scipy.signal import butter, sosfilt, fftconvolve
    y, sr = librosa.load(mp3, sr=44100, mono=True, duration=seconds)
    x = sosfilt(butter(4, 1500, 'high', fs=sr, output='sos'), y)
    e = np.convolve(x * x, np.ones(220) / 220, 'same')
    a = max(0, int(np.argmax(e > 0.08 * e[:sr * 2].max())) - 100)
    T = x[a:a + int(.035 * sr)]
    c = fftconvolve(x, T[::-1], 'valid')
    en = np.sqrt(np.maximum(1e-12, np.convolve(x * x, np.ones(len(T)), 'valid')) * np.sum(T * T)) + 1e-9
    r, g = c / en, c / np.sum(T * T)
    out, rr = [], r.copy()
    while len(out) < 40:
        j = int(np.argmax(rr))
        if rr[j] < .9: break
        out.append((j / sr + 0.0023, float(g[j]))); rr[max(0, j - 4000):j + 4000] = 0  # 100 samples lead
    return sorted(out)


def features(mp3):
    import librosa
    from scipy.ndimage import gaussian_filter1d
    y, _ = librosa.load(mp3, sr=SR, mono=True)
    env = librosa.onset.onset_strength(y=y, sr=SR, hop_length=HOP, lag=1)
    env = env / (env.std() + 1e-9)
    m = len(y) // HOP + 1
    z = np.load(os.path.join(ROOT, 'content/work/bp', '{}-{:03d}.npz'.format(os.path.basename(os.path.dirname(mp3)), int(os.path.basename(mp3)[5:-4]))))
    nf = z['note'].shape[0]; fi = np.arange(nf)
    tt = (fi // 142) * (43844 - 30 * 256) / SR + (fi % 142) * 256 / SR  # windows of 2 s, 30 overlapping frames cut off
    ix = np.clip(np.searchsorted(tt, np.arange(m) / FR), 0, nf - 1)
    N = z['note'][ix].T.astype(np.float32); O = z['onset'][ix].T.astype(np.float32)
    env = np.convolve(env, [0.25, 0.5, 0.25], 'same')
    rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=HOP)[0]
    return dict(y=y, dur=len(y) / SR, N=N, On=O, O=gaussian_filter1d(O, 1.2, axis=1), env=env, rms=rms)


def events(piece):
    T, ev, starts = F(0), [], []
    by = {}
    for n in piece['notes']: by.setdefault(n['measure'], []).append(n)
    for k, mi in enumerate(piece['playOrder']):
        starts.append(T)
        for n in by.get(mi, []):
            if n['tieStop']:
                if ev: ev[-1]['dur'] += float(F(n['dur']))
                continue
            ev.append(dict(k=k, mi=mi, n=n, q=float(T + F(n['pos'])), dur=float(F(n['dur']))))
        T += F(piece['measures'][mi]['length'])
    return ev, [float(s) for s in starts], float(T)


def count_in(ticks, first, total=0, dur=0):
    """(cost, beat in s of the time signature's beat unit, number of beats, start of measure 1, bars)."""
    t = np.array([x[0] for x in ticks])
    bar, have = first['beats'], (float(F(first['length'])) * first['beatType'] / 4 if first['pickup'] else 0)
    if len(t) < 2: return None
    gaps = np.diff(t); bu = first['beatType']
    best = None
    for bars in ((4, 2) if bar == 2 else (2, 1)):
        N = bars * bar - have
        # candidates for the beat: the ticks are 1, 2 or 3 beats apart
        for g in gaps:
            if g < 0.05: continue
            for mul in (1, 2, 3) + ((0.5,) if bu == 2 else ()):
                u = g / mul
                if u < 0.97 * gaps.min() * (0.45 if bu == 8 else 1): continue
                # fine value from all ticks on whole beats
                pos = (t - t[0]) / u; near = np.abs(pos - np.round(pos)) < 0.12
                if near.sum() < 2 or not near[1:].any(): continue
                u = float(np.polyfit(np.round(pos[near]), t[near], 1)[0]); pos = (t - t[0]) / u
                off = np.abs(pos - np.round(pos)) * u > 0.035
                third = np.abs(pos * 3 - np.round(pos * 3)) * u < 0.045  # swing: ticks on the last third of a beat
                half = bu == 2 and np.abs(pos * 2 - np.round(pos * 2)).max() * u < 0.03  # 2/2 counted in quarters
                if half: off[:] = False
                jit = float(np.abs(pos - np.round(pos))[~off].mean()) * u if (~off).any() else 1
                if (off & ~third).any() or not np.isfinite(u): continue
                left = N - pos[-1]  # beats from the last tick to the music
                if left < 0.3 or left > 3.05: continue
                tail = dur - (t[0] + N * u + total / (4 / bu) * u) if dur else 5  # the recording goes on 3 to 9 s after the last note
                cost = 8 * jit + (0 if bars == 2 or bar == 2 else 1.2) + 0.25 * off.sum() + (0 if min(abs(left * u - g2) for g2 in gaps) < 0.03 else 0.8) + (0.3 if left > 1.4 and bu != 8 else 0)
                # accents on the first beat of a bar
                gain = np.array([x[1] for x in ticks]); acc = [i for i in range(len(t)) if abs((pos[i] % bar)) < 0.1 or abs(pos[i] % bar - bar) < 0.1]
                if len(acc) and gain[acc].min() < 0.65 * gain.max(): cost += 1
                cost += max(0, 1.5 - tail) * 0.6 + max(0, tail - 11) * 0.25
                if best is None or cost < best[0] - 1e-6: best = (cost, u, int(N) if abs(N - round(N)) < 1e-6 else N, t[0] + N * u, bars)
    return best


def grid_score(env, times):
    i = np.rint(times * FR).astype(int); ok = (i >= 1) & (i < len(env) - 1)
    i = i[ok]
    return float(np.mean(np.minimum(6, np.maximum(np.maximum(env[i - 1], env[i]), env[i + 1])))) if len(i) else 0


def refine_tempo(ft, q, bpm, m1, w=0.012):
    """Tempo (quarters/min) and start on the attacks of the whole track, close to the values of the ticks."""
    env = ft['env']; fr = np.arange(len(env))
    best = (-1, bpm, m1)
    for b in np.linspace(bpm * (1 - w), bpm * (1 + w), 241):
        for d in np.arange(-0.03, 0.031, 0.005):
            s = float(np.minimum(6, np.interp((m1 + d + q * 60 / b) * FR, fr, env)).mean())
            if s > best[0]: best = (s, b, m1 + d)
    return best


def drift(ft, q, line, win_q):
    """Best shift (s) of the grid per window: [(q centre, shift, how sure)]."""
    env = ft['env']; fr = np.arange(len(env))
    out = []
    sh = np.arange(-0.24, 0.241, 0.006)
    for a in np.arange(0, q.max() + 1e-6, win_q / 2):
        qq = q[(q >= a) & (q < a + win_q)]
        if len(qq) < 4: continue
        s = np.array([np.minimum(6, np.interp((line(qq) + d) * FR, fr, env)).mean() for d in sh]) - 1.2 * np.abs(sh)
        j = int(np.argmax(s)); i0 = len(sh) // 2
        out.append((float(a + win_q / 2), float(sh[j]), float(s[j] - s[i0 - 3:i0 + 4].max())))
    return out


def local_fit(ft, inner, B, per, t0, lam=40.0, width=3.0):
    """Viterbi over the beats: time of every beat. inner[b] = [(fraction, sounding pitch or None, weight)]."""
    env = ft['env']; n = len(env)
    E = 0.4 * (np.minimum(env, 6) - env.mean())
    line = t0 * FR + np.concatenate([[0], np.cumsum(per)])
    pos = np.arange(-int(0.1 * FR), int(width * FR) + 1) if width > 0 else np.arange(-20, 21)
    pos = np.arange(-int(width * FR), int(width * FR) + 1)
    score = -((pos / FR / 0.02) ** 2)
    back = []
    src_all = np.arange(len(pos))
    for b in range(B):
        P = per[b]; shift = line[b + 1] - line[b]
        new = np.full(len(pos), -1e18); bk = np.zeros(len(pos), int)
        ti = line[b] + pos
        for dl in range(int(-0.4 * P), int(1.2 * P) + 1):
            pr = shift + dl
            if pr < 2: continue
            g = np.full(len(pos), -4 * lam * np.log(pr / P) ** 2)
            for f_, p, w in inner[b]:
                i = np.clip(np.rint(ti + f_ * pr).astype(int), 0, n - 1)
                v = E[i]
                if p is not None and 0 <= p < 88: v = v + 1.5 * ft['O'][p, i]
                g = g + w * v
            cand = score + g
            dst = src_all + dl; m = (dst >= 0) & (dst < len(pos)); m &= cand > new[np.clip(dst, 0, len(pos) - 1)]
            new[dst[m]] = cand[m]; bk[dst[m]] = src_all[m]
        back.append(bk); score = new
    j = int(np.argmax(score)); path = [j]
    for bk in reversed(back): j = int(bk[j]); path.append(j)
    return (line + pos[np.array(path[::-1])]) / FR


def load_piece(pid):
    deel = f'deel{pid[1]}' if pid[0] == 'd' and pid[2] == '-' else 'deel1'
    return deel, json.load(open(os.path.join(ROOT, 'app/public/content', deel, pid + '.json')))


def fit(pid, o):
    deel, piece = load_piece(pid)
    mp3 = os.path.join(ROOT, 'app/public', piece['audio']['file'])
    ft = features(mp3)
    for m in piece['measures']:  # `equalbeat: yes` in the .hls: a dotted quarter of 6/8 lasts as long as a quarter of 2/4
        if m.get('stretch') and not m.get('_s'):
            x = F(m['stretch']); m['_s'] = x; m['length'] = str(F(m['length']) * x)
            for n in piece['notes']:
                if n['measure'] == m['idx']: n['pos'] = str(F(n['pos']) * x); n['dur'] = str(F(n['dur']) * x)
    ev, starts, total = events(piece)
    tk0 = find_ticks(mp3)
    # the attack curve peaks a bit after the attack: calibrate it on the ticks, whose times are exact
    e = ft['env']; bias = []
    for t, g in tk0[:6]:
        i = int(t * FR); seg = e[i:i + 8]; j = int(np.argmax(seg))
        if 0 < j < 7:
            a_, b_, c_ = seg[j - 1:j + 2]; bias.append((i + j + 0.5 * (a_ - c_) / (a_ - 2 * b_ + c_)) / FR - t)
    bias = float(np.median(bias)) if bias else 0.02
    x = np.arange(len(e)); ft['env'] = np.interp(x + bias * FR, x, e)
    S = np.array(starts + [total])
    order = piece['playOrder']; ms = piece['measures']; first = ms[order[0]]
    unit = 4 / first['beatType']
    ticks = tk0
    # echo tracks: the stick goes on through the piece; the count-in is the first two bars of ticks
    ci = None; notes = []
    for upto in range(len(ticks), 1, -1):
        c = count_in(ticks[:upto], first, total, ft['dur'])
        if c: c = (c[0] + 0.5 * min(3, len([1 for t, _ in ticks[upto:] if t < c[3] - 0.5 * c[1]])),) + c[1:]
        if c and (ci is None or c[0] < ci[0] - 0.05): ci = c; used = ticks[:upto]
    if ci is None: notes.append('AFTELLEN?'); used = ticks; ci = (9, 60 / (piece.get('tempo') or 100) * unit, 0, ticks[0][0] if ticks else 0.3, 0)
    _, u, N, m1, bars = ci
    if o.get('count_in') is not None: N = o['count_in']
    if o.get('bpm'): u = 60 / o['bpm'] * unit
    if o.get('count_in') is not None: m1 = (ticks[0][0] if ticks else 0) + N * u
    if o.get('m1'): m1 = o['m1']
    if bars != 2 and first['beats'] != 2: notes.append(f'aftellen {bars} maten')
    bpm0 = 60 / u * unit
    if o.get('bpm'): bpm0 = o['bpm']; u = 60 / bpm0 * unit
    # grid of the metronome: every beat of every measure, and the notes
    gq = []
    for k, mi in enumerate(order):
        m = ms[mi]; bu = 4 / m['beatType'] * float(m.get('_s', 1))
        gq += [starts[k] + j * bu for j in range(int(round(float(F(m['length'])) / bu)))]
    q = np.array(sorted(set(np.round(gq + [e['q'] for e in ev], 5))))
    s_, bpm, m1r = refine_tempo(ft, q[q < 0.94 * total + 1], bpm0, m1)
    # sequenced accompaniment: whole beats per minute (0.02 % slower on the CD); the counted unit decides
    cnt = bpm / (1.5 if first['beatType'] == 8 and first['beats'] % 3 == 0 else 2 if first['beatType'] == 2 else 1)
    snap = round(cnt) * 0.9998
    if abs(cnt - snap) < 0.12 and abs(cnt / snap - 1) < 0.0025: bpm *= snap / cnt
    if abs(m1r - m1) > 0.02: notes.append(f'begin {m1r - m1:+.3f}')
    m1l = m1 + 0.5 * (m1r - m1) if abs(m1r - m1) <= 0.02 else m1
    line = lambda x: m1l + 60 / bpm * np.asarray(x, float)
    barq = first['beats'] * unit
    dr = drift(ft, q, line, max(8, 2 * barq))
    bad = [d for d in dr if abs(d[1]) > 0.035 and d[2] > 0.25]
    off = [abs(d[1]) > 0.035 and d[2] > 0.1 for d in dr]
    # one odd window in the middle (syncopation, a fill) is no tempo change: the next windows are on the line again
    first_off = next((i for i in range(len(dr)) if off[i] and all(off[i:i + 3])), None)
    if first_off is None: bad = []
    from_q = dr[first_off][0] - max(8, 2 * barq) / 2 if bad else 0
    straight = not bad
    out = line(S)
    rit = None
    env = ft['env']; pk = [i for i in range(2, len(env) - 2) if env[i] > 1.2 and env[i] == env[i - 2:i + 3].max() and ft['rms'][min(i + 3, len(ft['rms']) - 1)] > 0.06 * ft['rms'].max()]
    ft['_last'] = pk[-1] / FR if pk else 0
    if (bad or o.get('dp')) and not o.get('line') or o.get('anchors'):
        # follow the beats
        step = unit if unit * 60 / bpm > 0.28 else unit * (3 if first['beats'] % 3 == 0 and unit == 0.5 else 2)
        # knots at every measure start so that measures begin on a knot
        kn = []
        for k in range(len(order)):
            L = S[k + 1] - S[k]; nn = max(1, int(round(L / step))); kn += [S[k] + L * j / nn for j in range(nn)]
        kn = np.array(kn + [total]); B = len(kn) - 1
        inner = [[] for _ in range(B)]
        nq = {round(e['q'], 5): e['n']['midi'] - 2 - 21 for e in ev}
        for x in q:
            b = int(np.searchsorted(kn, x + 1e-6) - 1)
            if 0 <= b < B: inner[b].append(((x - kn[b]) / (kn[b + 1] - kn[b]), nq.get(round(float(x), 5)), 1.0))
        spq = np.full(B, 60 / bpm * FR)
        anch = o.get('anchors') or {}
        base = None
        if anch:
            aq = [0.0] + [S[k] for k in sorted(anch)]; at = [m1l] + [anch[k] for k in sorted(anch)]
            lastspq = (at[-1] - at[-2]) / (aq[-1] - aq[-2]) if len(at) > 1 else 60 / bpm
            if o.get('end'): aq.append(total); at.append(o['end'])
            else: aq.append(total); at.append(at[-1] + (total - aq[-2]) * (60 / bpm))
            base = np.interp(kn, aq, at)
        if base is not None and o.get('line'):
            out = np.interp(S, kn, base)
        else:
            per = np.diff(base) * FR if base is not None else spq * np.diff(kn)
            t = local_fit(ft, inner, B, per, m1l)
            from scipy.ndimage import median_filter
            rate = np.diff(t) * FR / np.diff(kn)
            ref = median_filter(rate, size=min(7, len(rate)), mode='nearest')
            t = local_fit(ft, inner, B, ref * np.diff(kn), m1l)
            tl = line(kn)
            # as long as the piece is on the line, keep the line
            offl = (np.abs(t - tl) > 0.045) & (kn >= from_q)
            lead = next((i for i in range(len(kn)) if offl[i:i + 4].sum() >= 3 or (i > len(kn) - 4 and offl[i])), len(kn))
            tt = np.where(np.arange(len(kn)) < lead, tl, t)
            out = np.interp(S, kn, tt)
            g_line, g_dp = grid_score(ft['env'], line(q)), grid_score(ft['env'], np.interp(q, S, out))
            e_line, e_dp = [abs(x - ft['_last']) for x in (float(line(ev[-1]['q'])), float(np.interp(ev[-1]['q'], S, out)))] if ev else (0, 0)
            if not o.get('dp') and not anch and g_line > 0.97 * g_dp and e_line < e_dp + 0.1: out = line(S); lead = len(kn)
            notes.append(f'aanzetten lijn {g_line:.2f} / gevolgd {g_dp:.2f}')
            rit = round(float(kn[lead]), 1) if lead < len(kn) else None
            straight = rit is None
        q_t = lambda x: np.interp(x, S, out)
    if o.get('end'): out[-1] = o['end']
    q_t = lambda x: np.interp(x, S, out)
    last_on = ft['_last']
    last_note = float(q_t(ev[-1]['q'])) if ev else 0
    # equal measures sound equal: compare every later pass with the first, at shifts of whole beats
    N12 = ft['N'][15:70]
    seen, shifts = {}, {}
    nb = int(round(4 * barq / unit))
    def vec(a, b):
        t = np.linspace(a, b, 25)[:-1] + (b - a) / 48
        return N12[:, np.clip((t * FR).astype(int), 0, N12.shape[1] - 1)].ravel()
    cs = lambda a, b: float(np.corrcoef(a, b)[0, 1])
    rep = []
    for k, mi in enumerate(order):
        if mi in seen and not ms[mi]['intro']:
            k0 = seen[mi]; v0 = vec(out[k0], out[k0 + 1])
            d = (out[k + 1] - out[k]) / (S[k + 1] - S[k]) * unit
            r = {j: cs(v0, vec(out[k] + j * d, out[k + 1] + j * d)) if abs(out[k] + j * d - out[k0]) > 0.6 * (out[k + 1] - out[k]) else np.nan for j in range(-nb, nb + 1)}
            rep.append(r)
        else: seen[mi] = k
    if len(rep) >= 2:
        mean = {j: float(np.nanmean([r[j] for r in rep])) if np.isfinite([r[j] for r in rep]).any() else -1.0 for j in rep[0]}
        jb = max(mean, key=mean.get)
        repeat = (round(mean[0], 2), jb, round(mean[jb], 2))
        if mean[jb] > mean[0] + 0.08: notes.append(f'HERHALING? beter {jb:+d} tellen')
    else: repeat = None
    # does the written melody (or its harmony) fit best here, not some beats further?
    fitb = {}
    if ev and piece['type'] not in ('klapduet', 'klapoefening'):
        O = ft['O'] - ft['O'].mean(axis=1, keepdims=True); Nn = ft['N'] - ft['N'].mean(axis=1, keepdims=True)
        p = np.array([e['n']['midi'] - 23 for e in ev]); qe = np.array([e['q'] for e in ev]); du = np.array([e['dur'] for e in ev])
        beat = 60 / bpm * unit
        for j in range(-nb, nb + 1):
            t = q_t(qe) + j * beat
            i = np.clip(np.rint(t * FR).astype(int), 0, O.shape[1] - 1); i2 = np.clip(i + np.minimum(15, (du * 60 / bpm * FR * .4)).astype(int), 0, O.shape[1] - 1)
            fitb[j] = float((O[p, i] + 0.5 * Nn[p, i2]).mean())
        jb = max(fitb, key=fitb.get)
        if jb and fitb[jb] > fitb[0] * 1.25 + 0.03: notes.append(f'MELODIE? beter {jb:+d} tellen ({fitb[0]:.2f}/{fitb[jb]:.2f})')
    if last_on - last_note > 1.2 * barq * 60 / bpm: notes.append(f'EINDE? nog {(last_on - last_note) / (60 / bpm * barq):.1f} maten muziek')
    if last_on < last_note - 0.3: notes.append(f'EINDE? laatste noot {last_note - last_on:.1f}s na de muziek')
    # sounding melody? the pitches one semitone off as a baseline
    mel = None
    rows = []
    if ev:
        hits = []
        for e in ev:
            t = float(q_t(e['q'])); p = e['n']['midi'] - 23; i = int(t * FR)
            seg = ft['On'][:, max(0, i - 4):i + 7]
            if seg.shape[1] == 0: continue
            h = float(seg[p].max()); near = {x: float(seg[p + x].max()) for x in (-3, -2, -1, 1, 2, 3)}
            alt = max(near, key=near.get)
            hits.append(h > 0.3)
            rows.append(dict(k=e['k'], m=ms[e['mi']]['number'], note=e['n']['step'] + {1: '#', -1: 'b'}.get(e['n']['alter'], '') + str(e['n']['octave']), t=round(t, 3), on=round(h, 2), alt=alt, altv=round(near[alt], 2)))
        mel = round(float(np.mean(hits)), 2) if hits else None
    tm = piece['audio'].get('timemap') or {}
    dold = [round(float(a - b), 3) for a, b in zip(tm.get('starts', []), out)] if tm.get('starts') and len(tm['starts']) == len(out) - 1 else None
    if dr:
        dd = sorted(abs(d[1]) for d in dr)
    return dict(id=pid, title=piece['title'], type=piece['type'], time=piece['time'], N=N, ticks=[(round(a, 3), round(b, 1)) for a, b in used], beat=60 / bpm * unit, bpm=round(bpm, 2),
                m1=round(float(out[0]), 3), starts=[round(float(x), 3) for x in out[:-1]], end=round(float(out[-1]), 3), dur=round(ft['dur'], 2), straight=straight, dev_from_q=rit,
                drift=[(round(a, 1), round(b, 3), round(c, 2)) for a, b, c in dr], last_on=round(last_on, 2), last_note=round(last_note, 2), repeat=repeat, fit0=round(fitb.get(0, 0), 2),
                mel=mel, notes=notes, rows=rows, total=total, oldN=tm.get('countIn', {}).get('beats'), oldstart=tm.get('countIn', {}).get('start'), dold=dold)


def report(r):
    d = r['dold']
    old = f"oud {r['oldN']}t max {max(map(abs, d)):.2f}" if d else 'oud -'
    return (f"{r['id'][:34]:34} {r['time']:4} aftel {r['N']:2} m1 {r['m1']:6.3f} bpm {r['bpm']:6.2f} {'lijn' if r['straight'] else 'volgt vanaf kwart ' + str(r['dev_from_q'])} "
            f"| slot {r['last_note']:.1f}/{r['last_on']:.1f}/{r['dur']:.1f} mel {r['mel']} herh {r['repeat']} | {old} | {'; '.join(r['notes'])}")


def _one(a):
    try: return fit(*a)
    except Exception:
        import traceback
        return dict(id=a[0], error=traceback.format_exc())


def write_sync(r):
    deel, piece = load_piece(r['id'])
    out = os.path.join(ROOT, 'content', deel, 'sync', f"{piece['track']:03d}.json")
    first = r['ticks'][0][0] if r['ticks'] else r['m1']
    n = r['N']
    json.dump(dict(comment=f"{n} tellen aftellen; tools/syncfit.py: {'vast tempo' if r['straight'] else 'tempo gevolgd'}, kwart = {r['bpm']}",
                   countInBeats=n, countInStart=round(r['m1'] - n * r['beat'], 3) if n else r['m1'], beatPeriod=round(r['beat'], 5),
                   overrides={str(k): v for k, v in enumerate(r['starts'])}, end=r['end']), open(out, 'w'), indent=1)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('ids', nargs='*'); ap.add_argument('--all', action='store_true')
    for f in ('--dp', '--line', '--write', '--notes'): ap.add_argument(f, action='store_true')
    ap.add_argument('--json'); ap.add_argument('--anchors'); ap.add_argument('--end', type=float); ap.add_argument('--m1', type=float); ap.add_argument('--bpm', type=float)
    ap.add_argument('--count-in', type=int)
    a = ap.parse_args()
    ids = a.ids
    if a.all:
        ids = []
        for d in a.ids or ['deel3', 'deel2', 'deel1']:
            for f in sorted(glob.glob(os.path.join(ROOT, 'app/public/content', d, '*.json'))):
                p = json.load(open(f))
                if isinstance(p, dict) and p.get('audio') and p.get('notes'): ids.append(p['id'])
    o = dict(dp=a.dp, line=a.line, end=a.end, m1=a.m1, bpm=a.bpm, count_in=a.count_in,
             anchors={int(x.split('=')[0]): float(x.split('=')[1]) for x in a.anchors.split(',')} if a.anchors else None)
    jobs = [(i, o) for i in ids]
    if len(jobs) > 1:
        from concurrent.futures import ProcessPoolExecutor
        ex = ProcessPoolExecutor(12); it = ex.map(_one, jobs)
    else: it = map(_one, jobs)
    out = []
    for r in it:
        out.append(r)
        if r.get('error'): print(r['id'], 'FOUT', r['error']); continue
        print(report(r))
        if a.notes:
            print('  tikken', r['ticks']); print('  verloop', r['drift'])
            for n in r['rows']: print(f"  k{n['k']:3} m{n['m']:>3} {n['note']:4} {n['t']:7.3f} {n['on']:5.2f}" + (f"   <-- eerder {n['alt']:+d} ({n['altv']})" if n['on'] < 0.3 and n['altv'] > 0.5 else ''))
        if a.write: print('  geschreven:', write_sync(r))
    if a.json: json.dump(out, open(a.json, 'w'))


if __name__ == '__main__':
    os.environ.setdefault('OMP_NUM_THREADS', '2')
    main()
