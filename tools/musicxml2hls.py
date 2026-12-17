#!/usr/bin/env python3
"""Convert MusicXML (from Audiveris, a scanned piece) to the .hls format (README, tools/hls2musicxml.py).

The reverse of hls2musicxml.py, for one piece: notes and rests of voice 1 (a second part, or a second
staff in the same part, becomes the second voice of a duet after `=== stem 2`), ties, slurs,
articulations, breath marks, dynamics, repeats, voltas, segno/coda/Fine/D.C./D.S., multi-measure
rests and the book's system breaks (`//`).

Pitches are derived again from the printed accidentals and the key signature (as a musician reads
them), not taken from the OMR's <alter>: when the OMR missed the key signature (e.g. a clef cut off at
the binding), the key from the page layout (`--key`) is used instead, and every disagreement is
reported. For a klapduet / klapoefening every note becomes B4 (only the rhythm counts).

Usage: musicxml2hls.py IN.(mxl|musicxml) [--key N] [--time 3/4] [--type melodie] [--head k=v ...]
       prints the .hls to stdout, warnings to stderr.
"""
import argparse
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from fractions import Fraction

TYPE_LETTER = {'whole': 'w', 'half': 'h', 'quarter': 'q', 'eighth': 'e', '16th': 's'}
LETTER_Q = {'w': Fraction(4), 'h': Fraction(2), 'q': Fraction(1), 'e': Fraction(1, 2), 's': Fraction(1, 4)}
ACC_ALTER = {'sharp': 1, 'flat': -1, 'natural': 0, 'double-sharp': 2, 'flat-flat': -2, 'sharp-sharp': 2}
SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B']
DYN = ('pp', 'p', 'mp', 'mf', 'f', 'ff', 'fp', 'sfz')
HEAD_ORDER = ['title', 'deel', 'les', 'track', 'page', 'type', 'composer', 'key', 'time', 'tempo',
              'tempotext', 'newnotes', 'tones', 'exercise']


def load(path):
    if path.endswith('.mxl'):
        z = zipfile.ZipFile(path)
        name = next(n for n in z.namelist() if n.endswith(('.xml', '.musicxml')) and not n.startswith('META'))
        data = z.read(name)
    else:
        data = open(path, 'rb').read()
    data = re.sub(rb'<!DOCTYPE[^>]*>', b'', data)
    return ET.fromstring(data)


def key_alters(fifths):
    alt = {s: 0 for s in 'ABCDEFG'}
    for s in (SHARP_ORDER[:fifths] if fifths > 0 else list(reversed(SHARP_ORDER))[:-fifths]):
        alt[s] = 1 if fifths > 0 else -1
    return alt


def dur_token(typ, dots, triplet, duration_q):
    """The .hls duration (e.g. 'q.', 'te') for a note; falls back on the duration when <type> is missing."""
    letter = TYPE_LETTER.get(typ)
    if letter is None:
        # derive from the duration (in quarters)
        for l, q in LETTER_Q.items():
            for d in range(3):
                v = q * (2 - Fraction(1, 2 ** d))
                if v == duration_q: return l + '.' * d, v
                if v * Fraction(2, 3) == duration_q: return 't' + l + '.' * d, v * Fraction(2, 3)
        return None, duration_q
    v = LETTER_Q[letter] * (2 - Fraction(1, 2 ** dots))
    if triplet: v = v * Fraction(2, 3)
    return ('t' if triplet else '') + letter + '.' * dots, v


class Voice:
    """The measures of one voice: a list of lists of tokens, plus what was found per measure."""
    def __init__(self):
        self.measures = []


def staff_streams(part):
    """Split a part into streams per staff number (a two-staff part = a duet in one part)."""
    staves = set()
    for n in part.iter('note'):
        s = n.findtext('staff')
        staves.add(int(s) if s else 1)
    return sorted(staves) or [1]


def convert_part(part, staff, key_hint, time_hint, clap, warn, label):
    divisions = 1
    fifths = None
    time = None
    measures = []
    slur_open = False
    volta_open = False
    pending = []       # tokens waiting for the next note (dynamics, words)
    skip = 0           # measures still covered by a multi-measure rest
    for m in part.findall('measure'):
        if skip:
            skip -= 1
            for bl in m.findall('barline'):
                if bl.get('location', 'right') == 'right' and bl.find('repeat') is not None and measures:
                    measures[-1]['toks'].append(':|')
            continue
        toks = []
        end = []
        pos = Fraction(0)
        notes_in = 0
        pr = m.find('print')
        if pr is not None and pr.get('new-system') == 'yes' and measures:
            toks.append('//')
        for at in m.findall('attributes'):
            if at.findtext('divisions') and int(at.findtext('divisions')) > 0: divisions = int(at.findtext('divisions'))
            k = at.find('key/fifths')
            if k is not None and fifths is None: fifths = int(k.text)
            if at.find('time/beats') is not None and time is None:
                time = f"{at.findtext('time/beats')}/{at.findtext('time/beat-type')}"
            mr = at.findtext('measure-style/multiple-rest')
            if mr:
                toks.append(f'rest:{mr}'); skip = int(mr) - 1
        keyalt = key_alters(fifths if fifths is not None else (key_hint or 0))
        cur = dict(keyalt)     # as read: printed accidentals carry to the end of the measure
        hcur = dict(keyalt)    # as the .hls reader will assume (a token without accidental)
        multirest = any(t.startswith('rest:') for t in toks)
        width = float(m.get('width') or 0)
        codas = []
        for bl in m.findall('barline'):
            loc = bl.get('location', 'right')
            rep = bl.find('repeat')
            ending = bl.find('ending')
            if loc == 'left':
                if rep is not None and rep.get('direction') == 'forward': toks.append('|:')
                if ending is not None and ending.get('type') == 'start':
                    toks.append('[' + (ending.get('number') or '1').split(',')[0].strip()); volta_open = True
        last_note_tok = None
        for el in m:
            if el.tag == 'direction':
                st = el.findtext('staff')
                if st and int(st) != staff: continue
                for dt in el.findall('direction-type'):
                    dyn = dt.find('dynamics')
                    if dyn is not None:
                        for d in dyn:
                            if d.tag in DYN and d.tag not in ('fp', 'sfz'): pending.append(d.tag)
                    if dt.find('segno') is not None: toks.append('segno')
                    if dt.find('coda') is not None:
                        snd = el.find('sound')
                        x = float(el.get('default-x') or dt.find('coda').get('default-x') or 0)
                        if snd is not None and snd.get('tocoda'): codas.append('tocoda')
                        elif snd is not None and snd.get('coda'): codas.append('coda')
                        elif width and x > width / 2: codas.append('tocoda')
                        else: codas.append(('?', notes_in))
                    w = dt.find('wedge')
                    if w is not None and w.get('type') in ('crescendo', 'diminuendo'):
                        pending.append('cresc' if w.get('type') == 'crescendo' else 'dim')
                    wd = dt.find('words')
                    if wd is not None and (wd.text or '').strip():
                        t = wd.text.strip()
                        tl = t.lower().replace(' ', '')
                        if tl.startswith('d.c.') or tl.startswith('dc'):
                            end.append('dc-al-coda' if 'coda' in tl else 'dc-al-fine')
                        elif tl.startswith('d.s.') or tl.startswith('ds'):
                            end.append('ds-al-coda' if 'coda' in tl else 'ds-al-fine')
                        elif tl == 'fine': end.append('fine')
                        elif tl.startswith('rit') or tl.startswith('rall'): pending.append('rit')
                        elif tl.startswith('cresc'): pending.append('cresc')
                        elif tl.startswith('dim') or tl.startswith('decresc'): pending.append('dim')
                        elif tl == 'coda': codas.append('coda')
                        elif tl == 'intro' and multirest: toks.append('Intro')
                        elif multirest: toks.append('"' + t.replace('"', "'") + '"')
                continue
            if el.tag != 'note': continue
            if multirest: continue
            st = el.findtext('staff')
            if (int(st) if st else 1) != staff: continue
            if el.find('chord') is not None or el.find('grace') is not None or el.find('cue') is not None:
                continue
            v = el.findtext('voice') or '1'
            if v not in ('1', '5'):
                # Audiveris numbers voices per staff (staff 2 starts at 5); keep the first voice only
                continue
            typ = el.findtext('type')
            dots = len(el.findall('dot'))
            trip = el.find('time-modification') is not None
            dq = Fraction(int(el.findtext('duration') or 0), divisions)
            rest = el.find('rest')
            if rest is not None and rest.get('measure') == 'yes':
                toks.extend(pending); pending = []
                tm = time or time_hint or '4/4'
                toks.append('r:' + measure_rest_token(tm))
                b_, t_ = map(int, tm.split('/'))
                pos += Fraction(b_ * 4, t_); notes_in += 1
                continue
            d, val = dur_token(typ, dots, trip, dq)
            if d is None:
                warn(f'{label} maat {m.get("number")}: onbekende duur {dq}'); continue
            pos += val
            toks.extend(pending); pending = []
            if rest is not None:
                toks.append(f'r:{d}'); notes_in += 1; last_note_tok = None
                continue
            step = el.findtext('pitch/step'); octave = int(el.findtext('pitch/octave'))
            acc = el.findtext('accidental')
            if acc in ACC_ALTER:
                cur[step] = ACC_ALTER[acc]
            alter = cur[step]
            omr_alter = int(float(el.findtext('pitch/alter') or 0))
            if omr_alter != alter and fifths is not None:
                warn(f'{label} maat {m.get("number")}: {step}{octave} alter {omr_alter} in OMR, {alter} volgens voortekens')
            if clap:
                name = 'B4'
            else:
                accs = '' if alter == hcur[step] else {-2: 'bb', -1: 'b', 0: 'n', 1: '#', 2: '##'}[alter]
                hcur[step] = alter
                name = step + accs + str(octave)
            sfx = ''
            nots = el.find('notations')
            slur_start = slur_end = False
            if nots is not None:
                arts = nots.find('articulations')
                if arts is not None:
                    if arts.find('staccato') is not None: sfx += "'"
                    if arts.find('accent') is not None: sfx += '>'
                    if arts.find('tenuto') is not None: sfx += '-'
                if nots.find('fermata') is not None: sfx += '^'
                for sl in nots.findall('slur'):
                    if sl.get('type') == 'start': slur_start = True
                    if sl.get('type') == 'stop': slur_end = True
            if any(t.get('type') == 'start' for t in el.findall('tie')): sfx += '~'
            tok = name + ':' + d + sfx
            if slur_start and not slur_open: tok = '(' + tok; slur_open = True
            elif slur_end and slur_open: tok = tok + ')'; slur_open = False
            toks.append(tok); last_note_tok = len(toks) - 1; notes_in += 1
            if nots is not None and nots.find('articulations/breath-mark') is not None:
                toks.append(',')
        for bl in m.findall('barline'):
            if bl.get('location', 'right') != 'right': continue
            rep = bl.find('repeat'); ending = bl.find('ending')
            if rep is not None and rep.get('direction') == 'backward':
                end.append(':|'); volta_open = False
            elif bl.findtext('bar-style') == 'light-heavy':
                end.append('||'); volta_open = False
            elif ending is not None and ending.get('type') in ('stop', 'discontinue') and volta_open:
                end.append(']'); volta_open = False
        for c in codas:
            if c == 'coda': toks.insert(0, 'coda')
            elif c == 'tocoda': end.insert(0, 'tocoda')
            else: (toks.insert(0, 'coda') if c[1] < notes_in else end.insert(0, 'tocoda'))
        allt = []
        for t in toks + end:
            if t in ('coda', 'segno', 'fine', 'tocoda') and t in allt: continue
            allt.append(t)
        measures.append(dict(toks=allt, pos=pos, number=m.get('number')))
    if slur_open and measures:
        # close a slur left open at the end of the piece (the app needs pairs)
        for i in range(len(measures[-1]['toks']) - 1, -1, -1):
            if ':' in measures[-1]['toks'][i] and not measures[-1]['toks'][i].startswith('r:'):
                measures[-1]['toks'][i] += ')'; break
    return measures, fifths, time


def measure_rest_token(time):
    b, t = map(int, time.split('/'))
    q = Fraction(b * 4, t)
    for l, v in LETTER_Q.items():
        if v == q: return l
        if v * Fraction(3, 2) == q: return l + '.'
    return 'w'


def check_lengths(measures, time, warn, label):
    if not time: return
    b, t = map(int, time.split('/'))
    full = Fraction(b * 4, t)
    empty = []
    for i, m in enumerate(measures):
        if any(x.startswith('rest:') for x in m['toks']): continue
        if m['pos'] == 0:
            if 0 < i < len(measures) - 1: empty.append(str(m['number']))
            continue
        if m['pos'] == full: continue
        if m['pos'] < full and i in (0, len(measures) - 1): continue  # pickup / last measure
        warn(f'{label} maat {m["number"]}: {m["pos"]} kwarten, verwacht {full}')
    if empty:
        warn(f'{label} lege maten {", ".join(empty)}: kleine noten (solo) of niet gelezen')


def convert(root, key_hint=None, time_hint=None, typ='melodie', head=None, warn=None):
    warns = []
    warn = warn or warns.append
    clap = typ in ('klapduet', 'klapoefening')
    voices = []
    for part in root.findall('part'):
        for staff in staff_streams(part):
            voices.append((part, staff))
    results = []
    for i, (part, staff) in enumerate(voices[:2]):
        label = f'stem {i + 1}'
        ms, fifths, time = convert_part(part, staff, key_hint, time_hint, clap, warn, label)
        results.append((ms, fifths, time))
    if len(voices) > 2:
        warn(f'{len(voices)} notenbalken per systeem gevonden; enkel de eerste twee omgezet')
    if not results or not results[0][0]:
        warn('geen maten gevonden'); return '', warns
    fifths = results[0][1]
    time = results[0][2]
    if fifths is None:
        if key_hint is not None:
            if key_hint != 0:   # no key signature in the book: nothing for the OMR to read
                warn(f'voortekening niet gelezen door OMR: {key_hint} uit de indeling gebruikt')
            fifths = key_hint
        else:
            warn('voortekening niet gelezen: 0 aangenomen'); fifths = 0
    elif key_hint is not None and key_hint != fifths:
        warn(f'voortekening: OMR {fifths}, indeling {key_hint}')
    if time is None:
        if time_hint:
            warn(f'maatsoort niet gelezen door OMR: {time_hint} uit de indeling gebruikt'); time = time_hint
        else:
            warn('maatsoort niet gelezen: 4/4 aangenomen'); time = '4/4'
    elif time_hint and time_hint != time:
        warn(f'maatsoort: OMR {time}, indeling {time_hint}')
    if fifths is not None and results[0][1] is None and key_hint is not None:
        # the pitches were already derived with key_hint inside convert_part
        pass
    for i, (ms, _, _) in enumerate(results):
        check_lengths(ms, time, warn, f'stem {i + 1}')
    if typ in ('duet', 'klapduet') and len(results) < 2:
        warn(f'{typ} maar maar één stem gevonden')
    if typ not in ('duet', 'klapduet') and len(results) > 1:
        warn(f'twee stemmen gevonden in een {typ}; de tweede staat als stem 2')
    if len(results) > 1 and len(results[0][0]) != len(results[1][0]):
        warn(f'stem 1 heeft {len(results[0][0])} maten, stem 2 {len(results[1][0])}')
    h = dict(head or {})
    h['type'] = typ
    h['key'] = str(fifths)
    h['time'] = time
    lines = [f'{k}: {h[k]}' for k in HEAD_ORDER if h.get(k) not in (None, '')]
    lines += [f'{k}: {v}' for k, v in h.items() if k not in HEAD_ORDER and v not in (None, '')]
    lines.append('---')
    for i, (ms, _, _) in enumerate(results):
        if i == 1: lines.append('=== stem 2')
        for m in ms:
            lines.append('| ' + ' '.join(m['toks']))
    return '\n'.join(lines) + '\n', warns


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('--key', type=int)
    ap.add_argument('--time')
    ap.add_argument('--type', default='melodie')
    ap.add_argument('--head', nargs='*', default=[])
    a = ap.parse_args()
    head = dict(kv.split('=', 1) for kv in a.head)
    text, warns = convert(load(a.src), a.key, a.time, a.type, head)
    sys.stdout.write(text)
    for w in warns: print('LET OP:', w, file=sys.stderr)


if __name__ == '__main__':
    main()
