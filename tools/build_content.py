#!/usr/bin/env python3
"""Build app content from content/<deel>/src/*.hls (+ optional sync/<track>.json).

For each piece:
  - compile .hls -> MusicXML (content/<deel>/xml/)
  - extract notes, measures, play order, suggested phrases
  - if a track is linked: compute a time map (measure start times in the mp3)
Writes app/public/content/<deel>/<id>.musicxml, <id>.json and index.json,
and copies the linked mp3 to app/public/audio/<deel>/.

Usage: build_content.py [deel1|demo] [--no-sync] [--only 16,19]
  demo           : the app's own example piece for the demo (demo/src in this public repo, no book
                   material, no track) -> app/.demo-content/demo (tools/build_demo.sh)
  --only LES,LES : build only the pieces of those lessons (the other, already built pieces stay in the
                   index); handy when pieces of other lessons are still being converted
"""
import json, os, shutil, sys, glob
import xml.etree.ElementTree as ET
from fractions import Fraction

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import hls2musicxml  # noqa: E402

AUDIO_DIRS = {f'deel{n}': f'/mnt/netwerkdrive/Muziekschool/Trompet/Horen, lezen en spelen {n} Trompet' for n in (1, 2, 3)}


def deel_no(deel):
    """'deel2' -> 2 (the demo counts as deel 1)."""
    return int(deel[4:]) if deel.startswith('deel') and deel[4:].isdigit() else 1


def piece_id(deel, name):
    """Lessons and tracks start again at 1 in every part (SPEC §4.1): from deel 2 on, the id starts with
    d2-, d3- (the id is also the key of the stored data and the week plan); deel 1 keeps its ids."""
    n = deel_no(deel)
    return name if n == 1 or name.startswith(f'd{n}-') else f'd{n}-{name}'
STEP_SEMI = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def parse_musicxml(path, part_no=0):
    root = ET.parse(path).getroot()
    parts = root.findall('part')
    if part_no >= len(parts): return None, None
    part = parts[part_no]
    div = 12
    beats, beat_type = 4, 4
    measures, notes = [], []
    for idx, m in enumerate(part.findall('measure')):
        attr = m.find('attributes')
        if attr is not None:
            if attr.find('divisions') is not None: div = int(attr.find('divisions').text)
            t = attr.find('time')
            if t is not None: beats, beat_type = int(t.find('beats').text), int(t.find('beat-type').text)
        mi = dict(idx=idx, number=m.get('number'), intro=m.get('number', '').startswith('X'),
                  repeatStart=False, repeatEnd=False, ending=None, endingStop=None,
                  segno=False, toCoda=False, coda=False, fine=False, jump=None,
                  beats=beats, beatType=beat_type, breathEnd=False, dynamics=[])
        for bl in m.findall('barline'):
            rep = bl.find('repeat')
            if rep is not None:
                if rep.get('direction') == 'forward': mi['repeatStart'] = True
                else:
                    mi['repeatEnd'] = True
                    if rep.get('times'): mi['repeatTimes'] = int(rep.get('times'))  # "4x"
            end = bl.find('ending')
            if end is not None and end.get('type') == 'start':
                mi['ending'] = [int(x) for x in end.get('number').split(',')]
        pos = 0
        for el in m:
            if el.tag == 'direction':
                snd = el.find('sound')
                if snd is not None:
                    if snd.get('segno'): mi['segno'] = True
                    if snd.get('tocoda'): mi['toCoda'] = True
                    if snd.get('coda'): mi['coda'] = True
                    if snd.get('fine'): mi['fine'] = True
                    if snd.get('dalsegno'): mi['jump'] = 'ds'
                    if snd.get('dacapo'): mi['jump'] = 'dc'
                    if (snd.get('dalsegno') or snd.get('dacapo')) and 'herhaling' in ''.join(el.itertext()):
                        mi['jumpRepeats'] = True
                dyn = el.find('direction-type/dynamics')
                if dyn is not None and len(dyn):
                    mi['dynamics'].append(dict(pos=str(Fraction(pos, div)), mark=dyn[0].tag))
            if el.tag != 'note': continue
            dur = int(el.find('duration').text)
            if el.find('chord') is not None: continue
            if el.find('rest') is not None:
                pos += dur; continue
            p = el.find('pitch')
            step, octave = p.find('step').text, int(p.find('octave').text)
            alter = int(p.find('alter').text) if p.find('alter') is not None else 0
            midi = 12 * (octave + 1) + STEP_SEMI[step] + alter
            nots = el.find('notations')
            arts = [a.tag for a in (nots.find('articulations') if nots is not None and nots.find('articulations') is not None else [])]
            n = dict(id=el.get('id'), measure=idx, pos=str(Fraction(pos, div)), dur=str(Fraction(dur, div)),
                     step=step, alter=alter, octave=octave, midi=midi,
                     accidental=el.find('accidental').text if el.find('accidental') is not None else None,
                     staccato='staccato' in arts, accent='accent' in arts or 'strong-accent' in arts, tenuto='tenuto' in arts,
                     breath='breath-mark' in arts,
                     tieStart=any(t.get('type') == 'start' for t in el.findall('tie')),
                     tieStop=any(t.get('type') == 'stop' for t in el.findall('tie')),
                     slurStart=nots is not None and any(s.get('type') == 'start' for s in nots.findall('slur')),
                     slurStop=nots is not None and any(s.get('type') == 'stop' for s in nots.findall('slur')),
                     fermata=nots is not None and nots.find('fermata') is not None)
            if el.get('hls-mark'): n['mark'] = True  # `!` in the .hls (answer of an exercise, or a thick note)
            notes.append(n)
            pos += dur
        if notes and notes[-1]['measure'] == idx and notes[-1]['breath']:
            mi['breathEnd'] = True
        full = Fraction(beats * 4, beat_type)          # in quarters
        actual = Fraction(pos, div) if pos else full    # pickup / incomplete last measure
        if mi['intro']: actual = full
        mi['length'] = str(actual)
        mi['beatsActual'] = int(actual * beat_type / 4) if actual * beat_type % 4 == 0 else float(actual * beat_type / 4)
        # only an incomplete measure 0 is an anacrusis (missing beats at the start);
        # an incomplete last measure / volta completes it (missing beats at the end)
        mi['pickup'] = actual < full and mi['number'] == '0'
        measures.append(mi)
    # a volta can span several measures: mark every measure up to the one where the bracket closes
    closes = [m.find("barline/ending[@type='stop']") is not None or m.find("barline/ending[@type='discontinue']") is not None
              for m in part.findall('measure')]
    # measures to fill in yourself (an improvised solo): a multi-measure rest with the text "solo";
    # the app lets David write notes in them (SPEC §4.16)
    fill_left = 0
    for m, mi in zip(part.findall('measure'), measures):
        mr = m.find('attributes/measure-style/multiple-rest')
        words = ' '.join((w.text or '') for w in m.findall('direction/direction-type/words')).lower()
        if mr is not None and 'solo' in words.split():
            fill_left = int(mr.text)
        mi['fill'] = fill_left > 0
        fill_left = max(0, fill_left - 1)
    for i, mi in enumerate(measures):
        if mi['ending'] and True in closes[i:]:
            for later in measures[i + 1:closes.index(True, i) + 1]:
                later['ending'] = mi['ending']
    return measures, notes


def play_order(measures):
    """Sequence of measure indices as performed (repeats, voltas, D.S./D.C., Coda, Fine)."""
    n = len(measures)
    order, i, rs, pass_no, jumped, again = [], 0, 0, 1, False, False  # again: repeats played after the jump
    repeated = {}  # measure with :| -> how many times it was taken
    segno = next((m['idx'] for m in measures if m['segno']), 0)
    coda = next((m['idx'] for m in measures if m['coda']), None)
    guard = 0
    while i < n and guard < 10000:
        guard += 1
        m = measures[i]
        if m['repeatStart'] and i != rs:
            rs, pass_no = i, 1
        if m['ending']:
            # after a jump, only the last ending of the group is taken
            grp_last = max(e for mm in measures if mm['ending'] for e in mm['ending'])
            take = (grp_last in m['ending']) if jumped and not again else (pass_no in m['ending'])
            if not take:
                i += 1; continue
        order.append(i)
        if jumped and m['toCoda'] and coda is not None:
            i = coda; continue
        if jumped and m['fine']:
            break
        if m['repeatEnd'] and (not jumped or again) and repeated.get(i, 0) < m.get('repeatTimes', 2) - 1:
            repeated[i] = repeated.get(i, 0) + 1; pass_no += 1; i = rs; continue
        if m['jump'] and not jumped:
            jumped = True
            again = bool(m.get('jumpRepeats'))
            if again: repeated.clear()
            i = segno if m['jump'] == 'ds' else 0
            rs, pass_no = i, 1
            continue
        i += 1
    return order


def suggest_phrases(measures, order):
    """Split the play order into phrases of max 4 measures at breaths and jumps; drop duplicates."""
    phrases, cur = [], []
    def flush():
        nonlocal cur
        if cur:
            seq = [order[k] for k in cur]
            dup = any(_contains([order[k] for k in p], seq) for p in phrases)
            if not dup: phrases.append(cur)
        cur = []
    for k, mi in enumerate(order):
        if measures[mi]['intro']:
            continue
        cur.append(k)
        nxt = order[k + 1] if k + 1 < len(order) else None
        full_measures = sum(1 for kk in cur if not measures[order[kk]]['pickup'])
        split = (measures[mi]['breathEnd'] or full_measures >= 4 or nxt is None
                 or (nxt != mi + 1 and not measures[nxt]['ending']))
        if split: flush()
    flush()
    # merge a one-measure phrase into the following phrase when they are adjacent in the play order
    merged = []
    for p in phrases:
        if (merged and len(merged[-1]) == 1 and merged[-1][-1] + 1 == p[0]
                and order[merged[-1][-1]] + 1 == order[p[0]]):
            merged[-1] = merged[-1] + p
        else:
            merged.append(p)
    out = []
    for p in merged:
        labels = [measures[order[k]]['number'] for k in p]
        out.append(dict(start=p[0], end=p[-1], label='maat ' + _range_label(labels), measures=labels))
    return out


def _range_label(labels):
    """['5','6','7','9'] -> '5–7, 9'"""
    parts, run = [], [labels[0]]
    for a in labels[1:]:
        if a.isdigit() and run[-1].isdigit() and int(a) == int(run[-1]) + 1: run.append(a)
        else: parts.append(run); run = [a]
    parts.append(run)
    return ', '.join(r[0] if len(r) == 1 else f'{r[0]}–{r[-1]}' for r in parts)


def _contains(big, small):
    return any(big[i:i + len(small)] == small for i in range(len(big) - len(small) + 1))


TEMPO_WORDS = {'lento': 60, 'adagio': 66, 'andante': 84, 'moderato': 100, 'allegro': 120, 'vivace': 132, 'presto': 152,
               'swing': 120, 'shuffle': 120, 'rock': 116, 'sostenuto': 76}


def word_tempo(head):
    """Quarters per minute for a piece without track and without a printed number, from its tempo word (else None)."""
    t = next((v for w, v in TEMPO_WORDS.items() if w in head.get('tempotext', '').lower()), None)
    if t and head.get('time', '4/4').endswith('/8'): t = round(t * 1.2)  # felt in dotted quarters
    return t


def timemap(mp3, measures, order, sync):
    # everything measured with tools/syncfit.py: no beat tracking needed
    if len(sync.get('overrides', {})) == len(order) and sync.get('beatPeriod') and sync.get('countInStart') is not None and sync.get('end'):
        unit = 4 / measures[order[0]]['beatType']
        return dict(countIn=dict(start=sync['countInStart'], beats=sync['countInBeats']), beatPeriod=sync['beatPeriod'],
                    bpm=round(60 / sync['beatPeriod'] * unit, 1), starts=[sync['overrides'][str(k)] for k in range(len(order))], end=sync['end'])
    print(f'  LET OP: {os.path.basename(mp3)}: tijdskaart onvolledig ({len(sync.get("overrides", {}))} van {len(order)} maten), beat-tracking')
    import librosa, numpy as np
    y, sr = librosa.load(mp3, sr=22050, mono=True)
    oenv = librosa.onset.onset_strength(y=y, sr=sr)
    _, beats = librosa.beat.beat_track(onset_envelope=oenv, sr=sr, tightness=400)
    bt = list(librosa.frames_to_time(beats, sr=sr))
    first = sync.get('firstBeatIndex', 0)
    count_in = sync.get('countInBeats', 0)
    starts, b = [], first + count_in
    for k, mi in enumerate(order):
        key = str(k)
        if key in sync.get('overrides', {}):
            starts.append(sync['overrides'][key])
        elif b < len(bt):
            starts.append(round(float(bt[b]), 3))
        else:
            starts.append(None)
        b += measures[mi]['beatsActual']
    end = sync.get('end')
    # fill missing by extrapolation
    period = float(np.median(np.diff(bt))) if len(bt) > 2 else 0.6
    if sync.get('beatPeriod'):
        period = float(sync['beatPeriod'])  # measured with tools/trackcheck.py
    for k in range(len(starts)):
        if starts[k] is None:
            starts[k] = round(starts[k - 1] + period * measures[order[k - 1]]['beatsActual'], 3)
    count_start = float(bt[first]) if len(bt) > first else 0.0
    if sync.get('countInStart') is not None:
        count_start = float(sync['countInStart'])
    # bpm = quarters per minute (the app's tempo); beatPeriod = one beat of the time signature (an eighth in 6/8)
    unit = 4 / measures[order[0]]['beatType']
    return dict(countIn=dict(start=round(count_start, 3), beats=count_in),
                beatPeriod=round(period, 5), bpm=round(60 / period * unit, 1), starts=starts,
                end=end if end else round(starts[-1] + period * measures[order[-1]]['beatsActual'], 3))


def main():
    deel = next((a for a in sys.argv[1:] if not a.startswith('--')), 'deel1')
    no_sync = '--no-sync' in sys.argv
    only = set(int(x) for x in sys.argv[sys.argv.index('--only') + 1].split(',')) if '--only' in sys.argv else None
    demo = deel == 'demo'
    src_dir = os.path.join(ROOT, 'demo', 'src') if demo else os.path.join(ROOT, 'content', deel, 'src')
    out_dir = os.path.join(ROOT, 'app', '.demo-content', 'demo') if demo else os.path.join(ROOT, 'app', 'public', 'content', deel)
    audio_out = os.path.join(ROOT, 'app', '.demo-content', 'audio') if demo else os.path.join(ROOT, 'app', 'public', 'audio', deel)
    os.makedirs(out_dir, exist_ok=True); os.makedirs(audio_out, exist_ok=True)
    index = []
    for src in sorted(glob.glob(os.path.join(src_dir, '*.hls'))):
        pid = piece_id(deel, os.path.splitext(os.path.basename(src))[0])
        head, xml = hls2musicxml.compile_piece(src)
        if only is not None and int(head['les']) not in only:
            continue
        xml_path = os.path.join(out_dir, pid + '.musicxml')
        open(xml_path, 'w', encoding='utf-8').write(xml)
        if not demo:
            shutil.copy(xml_path, os.path.join(ROOT, 'content', deel, 'xml', pid + '.musicxml'))
        measures, notes = parse_musicxml(xml_path)
        order = play_order(measures)
        if head.get('equalbeat', '').lower() in ('yes', 'ja'):
            # "quarter = dotted quarter" at a change between 2/4 and 6/8: a measure of 6/8 lasts as long as one of 2/4
            for m in measures:
                if m['beatType'] == 8 and m['beats'] % 3 == 0: m['stretch'] = '2/3'
        piece = dict(id=pid, title=head.get('title'), deel=deel_no(deel), les=int(head['les']),
                     track=int(head['track']) if head.get('track') else None, page=int(head.get('page', 0)) or None,
                     type=head.get('type', 'melodie'), composer=head.get('composer'),
                     key=int(head.get('key', 0)), time=head.get('time', '4/4'),
                     tempo=float(head['tempo']) if head.get('tempo') else word_tempo(head) if not head.get('track') else None,
                     newNotes=[s.strip() for s in head.get('newnotes', '').split(',') if s.strip()],
                     trackTranspose=int(head['tracktranspose']) if head.get('tracktranspose') else None,  # the track is in another key than the staff
                     tones=[s.strip() for s in head.get('tones', '').replace(',', ' ').split() if s.strip()],
                     exercises=[s.strip() for s in head.get('exercise', '').replace(',', ' ').split() if s.strip()],
                     partner=parse_musicxml(xml_path, 1)[1],  # the other voice of a duet (or None)
                     measures=measures, notes=notes, playOrder=order,
                     phrases=suggest_phrases(measures, order), audio=None)
        sync_path = os.path.join(ROOT, 'content', deel, 'sync', f'{piece["track"]:03d}.json') if piece['track'] else None
        if piece['track']:
            mp3 = os.path.join(AUDIO_DIRS[deel], f'track{piece["track"]:02d}.mp3')
            dst = os.path.join(audio_out, os.path.basename(mp3))
            if not os.path.exists(dst): shutil.copy(mp3, dst)
            piece['audio'] = dict(file=f'audio/{deel}/{os.path.basename(mp3)}')
            if sync_path and os.path.exists(sync_path) and not no_sync:
                sync = json.load(open(sync_path))
                piece['audio']['timemap'] = timemap(mp3, measures, order, sync)
        json.dump(piece, open(os.path.join(out_dir, pid + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        index.append(dict(id=pid, title=piece['title'], deel=piece['deel'], les=piece['les'], track=piece['track'], page=piece['page'],
                          type=piece['type'], hasSync=bool(piece['audio'] and piece['audio'].get('timemap'))))
        print(f'{pid}: {len(measures)} maten, speelvolgorde {len(order)}, {len(piece["phrases"])} zinnen'
              + (', tijdskaart' if index[-1]['hasSync'] else ''))
    if only is not None:
        # pieces that were built before and are not rebuilt now stay in the index
        for f in glob.glob(os.path.join(out_dir, '*.json')):
            pid = os.path.splitext(os.path.basename(f))[0]
            if pid in ('index', 'lessen') or any(p['id'] == pid for p in index):
                continue
            try:
                pc = json.load(open(f, encoding='utf-8'))
            except Exception:
                continue
            index.append(dict(id=pid, title=pc['title'], deel=pc.get('deel', 1), les=pc['les'], track=pc['track'], page=pc['page'],
                              type=pc['type'], hasSync=bool(pc.get('audio') and pc['audio'].get('timemap'))))
    index.sort(key=lambda p: (p['les'], p['page'] or 0, p['track'] or 0))
    lessen_src = os.path.join(ROOT, 'demo', 'lessen.json') if demo else os.path.join(ROOT, 'content', deel, 'lessen.json')
    if os.path.exists(lessen_src):
        shutil.copy(lessen_src, os.path.join(out_dir, 'lessen.json'))
        # the tracks of the echo exercises (SPEC §4.11): no notation, only the track and the questions
        for les in json.load(open(lessen_src, encoding='utf-8')).get('lessen', []):
            for ec in les.get('echo', []):
                mp3 = os.path.join(AUDIO_DIRS.get(deel, ''), f'track{ec["track"]:02d}.mp3')
                dst = os.path.join(audio_out, os.path.basename(mp3))
                if os.path.exists(mp3) and not os.path.exists(dst):
                    shutil.copy(mp3, dst)
    json.dump(dict(deel=deel, pieces=index), open(os.path.join(out_dir, 'index.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    if not demo:
        # the parts the app loads (main.ts): every built deel
        base = os.path.join(ROOT, 'app', 'public', 'content')
        delen = sorted(d for d in os.listdir(base) if d.startswith('deel') and os.path.exists(os.path.join(base, d, 'index.json')))
        json.dump(dict(delen=delen), open(os.path.join(base, 'delen.json'), 'w', encoding='utf-8'), indent=1)


if __name__ == '__main__':
    main()
