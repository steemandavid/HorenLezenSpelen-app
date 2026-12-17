#!/usr/bin/env python3
"""Check a converted piece against its book track, and write the sync file for the time map.

For a piece with a track (already built with build_content.py, with or without --no-sync):
  1. finds the onsets in the mp3, and the count-in ticks at the start (short, percussive);
  2. walks through the expected notes of the play order and matches each attack to an onset;
  3. estimates the sounding pitch of every matched note and compares it with the written one
     (a Bb trumpet sounds a major second lower);
  4. prints a table: measure, expected note, time, heard pitch, and what is wrong (rhythm or pitch);
  5. with --write, writes content/<deel>/sync/<track>.json: the count-in and the start time of every
     measure of the play order (so the time map does not depend on beat tracking).

Usage: trackcheck.py PIECE_ID [--write] [--deel deel1] [--count-in N] [--start T]
  --count-in N  number of count-in ticks (when not found correctly automatically)
  --start T     time (s) of the first note (when the first sustained onset is not the first note)
"""
import argparse
import re
import json
import os
import sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAMES = ['c', 'cis', 'd', 'dis', 'e', 'f', 'fis', 'g', 'gis', 'a', 'ais', 'b']


def name(m):
    m = int(round(m))
    return f'{NAMES[m % 12]}{m // 12 - 1}'


def frac(s):
    a, b = (s.split('/') + ['1'])[:2]
    return float(a) / float(b)


def build_audio_dir(deel):
    return f'/mnt/netwerkdrive/Muziekschool/Trompet/Horen, lezen en spelen {deel[4:]} Trompet'  # AUDIO_DIRS in build_content.py


def load(path):
    import librosa
    y, sr = librosa.load(path, sr=22050, mono=True)
    hop = 256
    oenv = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop, lag=1)
    onsets = librosa.onset.onset_detect(onset_envelope=oenv, sr=sr, hop_length=hop, units='time', backtrack=False, delta=0.03, wait=4)
    onsets = [float(t) for t in onsets]
    rms = librosa.feature.rms(y=y, frame_length=1024, hop_length=hop)[0]
    t_rms = librosa.frames_to_time(np.arange(len(rms)), sr=sr, hop_length=hop)
    S = np.abs(librosa.stft(y, n_fft=1024, hop_length=hop))
    freqs = librosa.fft_frequencies(sr=sr, n_fft=1024)
    hi = S[freqs > 3500].sum(axis=0)
    lo = S[(freqs > 150) & (freqs < 1200)].sum(axis=0)
    t_S = librosa.frames_to_time(np.arange(S.shape[1]), sr=sr, hop_length=hop)

    def at(arr, t_axis, t0, t1):
        i0, i1 = np.searchsorted(t_axis, [t0, t1])
        i1 = max(i1, i0 + 1)
        return float(arr[i0:i1].mean()) if i1 > i0 else 0.0

    feats = []
    for t in onsets:
        sustain = at(rms, t_rms, t + 0.10, t + 0.17) / max(1e-6, at(rms, t_rms, t + 0.015, t + 0.06))
        hishare = at(hi, t_S, t, t + 0.06) / max(1e-6, at(lo, t_S, t, t + 0.06))
        feats.append(dict(t=t, sustain=sustain, hi=hishare))
    return y, sr, feats


def pitch(y, sr, t0, t1, want, t_onset=None):
    """Sounding pitch of the note between t0 and t1, from the harmonics of the trumpet tone.
    pyin hears the bass of the accompaniment, so instead every candidate pitch gets a score: how much
    energy its first six harmonics have (relative to the loudest frequency, 40 dB range), 1/k weighted.
    Returns (heard midi, comment). An octave of the expected pitch counts as right: the trumpet's second
    harmonic is often its loudest, and an octave error in the reading is still reported by the caller."""
    import librosa
    seg = y[int(t0 * sr):int(t1 * sr)]
    if len(seg) < 3000:
        return None, ''
    S = np.abs(librosa.stft(seg, n_fft=8192, hop_length=2048)).mean(axis=1) ** 2
    f = librosa.fft_frequencies(sr=sr, n_fft=8192)
    db = 10 * np.log10(S / S.max() + 1e-12)
    rel = np.clip(db + 40, 0, 40) / 40
    if t_onset is not None:
        # what is new since just before the attack belongs to the note, not to the accompaniment that was
        # already sounding; a note that is held on (tied, slurred) keeps enough of its level
        b0 = max(0.0, t_onset - 0.16)
        pre = y[int(b0 * sr):int(max(b0 + 0.02, t_onset - 0.015) * sr)]
        if len(pre) > 2000:
            Sb = np.abs(librosa.stft(pre, n_fft=8192, hop_length=2048)).mean(axis=1) ** 2
            relb = np.clip(10 * np.log10(Sb / S.max() + 1e-12) + 40, 0, 40) / 40
            rel = np.maximum(rel - 0.8 * relb, 0.35 * rel)

    def score(m):
        # the trumpet keeps its high harmonics while the piano of the accompaniment has decayed
        f0 = 440 * 2 ** ((m - 69) / 12)

        def level(fr):
            lo, hi = fr * 2 ** (-0.3 / 12), fr * 2 ** (0.3 / 12)
            i0, i1 = np.searchsorted(f, [lo, hi])
            if i0 >= len(f):
                return 0.0
            return float(rel[i0:min(max(i1, i0 + 1), len(f))].max())

        fund = level(f0)
        if fund < 0.2:
            return 0.0
        return fund + sum(level(k * f0) / np.sqrt(k) for k in range(2, 9) if k * f0 < 3600)

    cand = np.arange(58, 97, 0.25)  # sounding range of the trumpet in this book (written c and higher)
    sc = np.array([score(m) for m in cand])
    best = float(cand[int(np.argmax(sc))])
    pcs = cand.round().astype(int) % 12
    want_pc = int(round(want)) % 12
    exp = float(sc[pcs == want_pc].max())
    other = sorted((float(sc[pcs == pc].max()), int(pc)) for pc in set(pcs) if pc != want_pc)
    if exp >= other[-1][0] * 0.85:
        return best, ''
    if exp >= other[-2][0] * 0.85:
        return best, '' if int(round(best)) % 12 == want_pc else f'TOON? (verwacht {name(want)}, sterkst {name(best)})'
    return best, f'TOON? (verwacht {name(want)}, sterkst {name(best)})'


def expected(piece):
    """Attacks of the play order: list of (k, measure idx, note, time in beats from the first measure)."""
    # everything in quarter notes first, then in beats of the piece's beat unit (what the count-in ticks count)
    unit = 4 / piece['measures'][piece['playOrder'][0]]['beatType']
    T = 0.0
    out = []
    by_measure = {}
    for n in piece['notes']:
        by_measure.setdefault(n['measure'], []).append(n)
    for k, mi in enumerate(piece['playOrder']):
        m = piece['measures'][mi]
        for n in by_measure.get(mi, []):
            out.append(dict(k=k, mi=mi, n=n, t=(T + frac(n['pos'])) / unit))
        T += frac(m['length'])
    return out, T / unit


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('piece')
    ap.add_argument('--write', action='store_true')
    ap.add_argument('--deel', default='deel1')
    ap.add_argument('--count-in', type=int, default=None)
    ap.add_argument('--start', type=float, default=None)
    ap.add_argument('--period', type=float, default=None, help='beat period in seconds (beat unit of the time signature), when the estimate is wrong')
    ap.add_argument('--sync-out', default=None, help='write the sync file here instead of content/<deel>/sync/<track>.json')
    a = ap.parse_args()
    m = re.match(r'^d(\d)-', os.path.basename(a.piece))
    if m and a.deel == 'deel1': a.deel = f'deel{m.group(1)}'  # d2-... is a piece of deel 2
    m = re.search(r'(?:^|/)content/(deel\d)/', a.piece)
    if m and a.deel == 'deel1': a.deel = m.group(1)  # a source file of another part
    if a.piece.endswith('.hls'):
        # straight from the source file, without a build (used while converting)
        sys.path.insert(0, os.path.join(ROOT, 'tools'))
        import hls2musicxml, build_content, tempfile
        head, xml = hls2musicxml.compile_piece(a.piece)
        tmp = tempfile.NamedTemporaryFile('w', suffix='.musicxml', delete=False, encoding='utf-8')
        tmp.write(xml)
        tmp.close()
        measures, notes = build_content.parse_musicxml(tmp.name)
        os.unlink(tmp.name)
        piece = dict(title=head.get('title'), track=int(head['track']), measures=measures, notes=notes,
                     playOrder=build_content.play_order(measures), audio=dict(file=f'audio/{a.deel}/track{int(head["track"]):02d}.mp3'))
    else:
        piece = json.load(open(os.path.join(ROOT, 'app', 'public', 'content', a.deel, a.piece + '.json')))
    if piece.get('track') and not os.path.exists(os.path.join(ROOT, 'app', 'public', piece['audio']['file'])):
        # the mp3 is not copied yet: take it from the NAS
        src = os.path.join(build_audio_dir(a.deel), f'track{piece["track"]:02d}.mp3')
        if os.path.exists(src):
            os.makedirs(os.path.dirname(os.path.join(ROOT, 'app', 'public', piece['audio']['file'])), exist_ok=True)
            import shutil
            shutil.copy(src, os.path.join(ROOT, 'app', 'public', piece['audio']['file']))
    if not piece.get('audio'):
        sys.exit('dit stuk heeft geen track')
    mp3 = os.path.join(ROOT, 'app', 'public', piece['audio']['file'])
    y, sr, feats = load(mp3)
    events, total_beats = expected(piece)

    # count-in: the first onsets are short ticks (one per beat), before the first sustained note
    first_sound = next((f['t'] for f in feats if f['sustain'] > 0.3), feats[0]['t'])
    if a.start is not None:
        first_sound = a.start
    forced_start = a.start is not None
    ticks = [f['t'] for f in feats if f['t'] < first_sound - 0.12 and f['sustain'] < 0.45]
    if ticks and ticks[-1] > first_sound - 0.25:
        ticks.pop()
    first_tick = ticks[0] if ticks else None
    # the beat period: candidates from the ticks and from beat tracking (both can be double or half),
    # the one that fits the length of the piece wins
    import librosa
    cands = []
    if len(ticks) >= 2:
        g = float(np.median(np.diff(ticks + [first_sound])))
        cands += [g / 2, g, g * 2]
    _, beats = librosa.beat.beat_track(onset_envelope=librosa.onset.onset_strength(y=y, sr=sr), sr=sr, tightness=400)
    bt = librosa.frames_to_time(beats, sr=sr)
    if len(bt) > 2:
        g = float(np.median(np.diff(bt)))
        cands += [g / 2, g, g * 2]
    target = len(y) / sr - first_sound - 2.5
    period = min(cands, key=lambda q: abs(q * (total_beats - events[0]['t']) - target))
    if a.period:
        period = a.period
    # where does the first attack of the melody sit? Try every onset as the first attack and keep the one
    # where the most of the following attacks (16 beats) have an onset at the expected distance
    lead = events[0]['t']  # beats before the first attack (intro rests)
    probe = [e for e in events if not e['n']['tieStop'] and e['t'] - lead <= 16]
    # a melody note is sustained: count-in ticks are not candidates for its first attack
    pool = [f['t'] for f in feats if f['sustain'] > 0.3 and (first_tick is None or f['t'] >= first_tick + 0.5 * period)]

    def score_at(o):
        return sum(1 for e in probe if any(abs(q - (o + (e['t'] - lead) * period)) <= 0.08 for q in pool))

    def pitch_score(o):
        # do the expected pitches sound at those times? (the accompaniment may have the same rhythm)
        tot = 0
        for e in probe[::2]:
            t = o + (e['t'] - lead) * period
            p, st = pitch(y, sr, t + 0.07, t + max(0.14, min(0.35, 0.7 * frac(e['n']['dur']) * period)), e['n']['midi'] - 2, t)
            tot += 1 if p is not None and int(round(p)) % 12 == (e['n']['midi'] - 2) % 12 else 0
        return tot

    # the first measure starts right after the count-in: at most 12 beats after the first tick
    # (a repeat or a D.C. later in the piece has the same notes and the same rhythm)
    lo = (first_tick if first_tick is not None else first_sound - 0.3) - 0.1
    pool = [o for o in pool if lo <= o - lead * period <= lo + 12 * period] or pool
    # the end of the last measure must be near the end of the audio (a few seconds of tail at most)
    def tail_ok(o):
        return -1.0 <= len(y) / sr - (o - lead * period + total_beats * period) <= 8.0
    if any(tail_ok(o) for o in pool):
        pool = [o for o in pool if tail_ok(o)]
    best = max(((pitch_score(o), score_at(o), -o) for o in pool), default=(0, 0, -first_sound))
    best = (best[1], -best[2])
    start = (first_sound - lead * period) if forced_start else best[1] - lead * period
    count_in = max(0, int(round((start - first_tick) / period))) if first_tick is not None else 0
    if a.count_in is not None:
        count_in = a.count_in
    ticks = list(range(count_in))
    first_tick = (start - count_in * period) if first_tick is not None else None
    bpm = 60 / period
    print(f'{bpm:.1f} bpm, periode {period:.4f} s | aftellen: {count_in} tikken' + (f' vanaf {first_tick:.3f} s' if first_tick is not None else '') + f' | maat 1 op {start:.3f} s | {total_beats:.0f} tellen in de speelvolgorde, {len(y) / sr:.1f} s audio')

    onsets = [f['t'] for f in feats]
    used = set()
    rows = []
    last_t, last_beats = start, 0.0
    for ei, e in enumerate(events):
        if e['n']['tieStop']:
            continue
        dur_beats = frac(e['n']['dur']) / (4 / piece['measures'][e['mi']]['beatType'])
        if not rows:
            # the first attack: on the grid, or on the onset closest to it
            want0 = start + e['t'] * period
            bi = min(range(len(onsets)), key=lambda i: abs(onsets[i] - want0))
            t = onsets[bi] if abs(onsets[bi] - want0) <= 0.12 else want0
            used.add(bi)
            weak = ''
        else:
            gap = e['t'] - last_beats
            want = last_t + gap * period
            tol = max(0.08, 0.14 * gap * period)
            cands = [(abs(onsets[i] - want), i) for i in range(len(onsets)) if i not in used and abs(onsets[i] - want) <= tol]
            if cands:
                d, bi = min(cands)
                t = onsets[bi]
                used.add(bi)
                if gap >= 1 and 0.9 < (t - last_t) / gap / period < 1.1:
                    period = 0.8 * period + 0.2 * (t - last_t) / gap
                weak = ''
            else:
                t, weak = want, 'zwak'
        last_t, last_beats = t, e['t']
        want_midi = e['n']['midi'] - 2  # a Bb trumpet sounds a major second lower than written
        p, status = pitch(y, sr, t + 0.07, t + max(0.14, min(0.40, 0.75 * dur_beats * period)), want_midi, t if weak == '' else None)
        if p is None:
            status = 'geen toon'
        elif not status:
            status = weak
        if status == '':
            status = 'ok'
        if p is not None and not status.startswith('TOON') and abs(int(round(p)) - want_midi) >= 3:
            status = f'octaaf? (verwacht {name(want_midi)}, sterkst {name(p)})'
        rows.append(dict(k=e['k'], mi=e['mi'], note=e['n'], t=t, p=p, status=status, dur=dur_beats, pos=e['t']))
    extra = [t for i, t in enumerate(onsets) if i not in used and start - 0.05 < t < rows[-1]['t'] + 0.5]

    # report
    bad = 0
    for r in rows:
        n = r['note']
        heard = name(r['p']) if r['p'] is not None else '-'
        flag = '' if r['status'] in ('ok', 'zwak') else ('   ' + r['status'] if r['status'].startswith('TOON') else f'   <-- {r["status"]}')
        if r['status'] == 'zwak':
            flag = '   (zwakke aanslag: tijd van het rooster)'
        if r['status'].startswith('TOON'):
            bad += 1
        if 0:
            bad += 1
        step = n['step'] + ('is' if n['alter'] == 1 else 'es' if n['alter'] == -1 else '') + str(n['octave'])
        print(f"maat {piece['measures'][r['mi']]['number']:>3} k={r['k']:2d}  {step:6s} {r['dur']:4.2f}t  @ {r['t']:7.3f}  gehoord {heard:6s}{flag}")
    if extra:
        print('aanvallen zonder noot:', ' '.join(f'{t:.3f}' for t in extra))
    print(f'{len(rows)} aanslagen, {bad} afwijkingen, {len(extra)} extra aanvallen | duur {len(y) / sr:.1f} s, laatste noot op {rows[-1]["t"]:.3f} s')

    if a.write:
        # the start of every measure of the play order: from its matched attacks, else interpolated in beats
        starts = [None] * len(piece['playOrder'])
        # measure starts in beats of the beat unit (2/2: halves), like the period (fix 2026-12-17)
        unit = 4 / piece['measures'][piece['playOrder'][0]]['beatType']
        meas_beats = {}
        T = 0.0
        for kk, mi in enumerate(piece['playOrder']):
            meas_beats[kk] = T
            T += frac(piece['measures'][mi]['length']) / unit
        for r in rows:
            if r['status'] == 'zwak':
                continue
            s_ = r['t'] - (r['pos'] - meas_beats[r['k']]) * period
            starts[r['k']] = s_ if starts[r['k']] is None else min(starts[r['k']], s_)
        known = [k for k, v in enumerate(starts) if v is not None]
        for k in range(len(starts)):
            if starts[k] is not None:
                continue
            prev = max((q for q in known if q < k), default=None)
            nxt = min((q for q in known if q > k), default=None)
            if prev is not None and nxt is not None:
                w = (meas_beats[k] - meas_beats[prev]) / (meas_beats[nxt] - meas_beats[prev])
                starts[k] = starts[prev] + w * (starts[nxt] - starts[prev])
            elif prev is not None:
                starts[k] = starts[prev] + (meas_beats[k] - meas_beats[prev]) * period
            else:
                starts[k] = start
        last = piece['playOrder'][-1]
        end = starts[-1] + frac(piece['measures'][last]['length']) / unit * period
        sync = dict(comment=f'track{piece["track"]}: {len(ticks)} tikken aftellen' + (f' vanaf {first_tick:.2f} s' if first_tick is not None else '') + '; start van elke maat en einde gemeten met tools/trackcheck.py',
                    countInBeats=len(ticks),
                    countInStart=round(float(first_tick if first_tick is not None else max(0.0, start - period)), 3),
                    beatPeriod=round(float(period), 4),
                    overrides={str(k): round(float(v), 3) for k, v in enumerate(starts)},
                    end=round(float(end + 0.4), 3))
        out = a.sync_out or os.path.join(ROOT, 'content', a.deel, 'sync', f'{piece["track"]:03d}.json')
        json.dump(sync, open(out, 'w'), indent=1)
        print(f'geschreven: {out} (start van alle {len(starts)} maten, einde {sync["end"]} s)')

if __name__ == '__main__':
    main()
