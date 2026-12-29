#!/usr/bin/env python3
"""Compile a .hls piece description (compact, one measure per line) to MusicXML 4.0.

Format
------
Header lines `key: value` until a line `---`. Known keys:
  title, deel, les, track, page, type, composer, key (fifths, e.g. -3),
  time (e.g. 3/4), tempo (quarter bpm), tempotext (e.g. Moderato),
  newnotes (comma separated), tones (the book's box "you can use these tones" for a solo,
  written pitches, e.g. `tones: C4 Eb4 F4 G4 Bb4 C5`),
  For a duet or klapduet (`type: duet` / `type: klapduet`) the second voice follows after a line
  `=== stem 2`, measure for measure like the first (a klapduet is written on B4: only the rhythm counts).
  showtime (`no`: no time signature printed, e.g. Kleur de klap, where the metre is the question),
  exercise (what the book asks to do with the piece, SPEC §4.11: `notennamen` = "noem de
  notennamen eerst een keer op", `kommas` = "zet zelf de komma's op de goede plaats",
  `oplossing` = the marked notes `!` are the answer, shown with the option "Oplossing")

Body: one measure per line, starting with `|`. Tokens separated by spaces:
  G4:h  Eb4:q.  F#4:e  r:q        note / rest, durations w h q e s (+ dots), t-prefix
                                  for triplets (te = triplet eighth)
  suffixes on a note token (after the duration, any order):
      '  staccato    >  accent    -  tenuto    ^  fermata
      ~  tie to next note
      !  marked note: with `exercise: oplossing` the answer of the exercise (coloured on "Oplossing"),
         otherwise a thick note (Ritme-klapoefening: "de dikke noten luid")
  (  before a note: slur start     )  after a note: slur end
  ,           breath mark after the previous note
  p mp mf f ff pp  cresc dim     dynamics / hairpin words before the next note
  |: :|       repeat start / end
  [1 [2       volta start;   ]  volta ends open (discontinue) at this measure
  segno       segno sign at measure start
  tocoda      coda sign at measure end (jump point "naar Coda")
  coda        coda section starts here (sign + "Coda")
  fine        Fine at measure end
  ds-al-coda ds-al-fine dc-al-coda dc-al-fine   jump instruction at measure end
  key:N       key change (fifths) from this measure on
  time:N/M    time signature change from this measure on
  ds-al-coda-rep ...   the same, but repeats and voltas are played again after the jump
  rit         "rit." text below the next note
  "text"      free text above the measure
  //          start a new system (book layout)
  rest:N      a multi-measure rest of N measures (this line produces N measures);
              optionally followed by Intro or a "text"; with the text "solo" these measures are
              to be filled in by the player (the app's solo editor, SPEC §4.16)
  ||          final barline (light-heavy) at measure end
"""
import re, sys, json
from fractions import Fraction
from xml.sax.saxutils import escape

DIV = 12  # divisions per quarter (allows triplet eighths and sixteenths)
DUR = {'w': 48, 'h': 24, 'q': 12, 'e': 6, 's': 3}
TYPE = {'w': 'whole', 'h': 'half', 'q': 'quarter', 'e': 'eighth', 's': '16th'}
STEP_ALTER_KEY_ORDER_SHARP = ['F', 'C', 'G', 'D', 'A', 'E', 'B']
DYN = {'pp', 'p', 'mp', 'mf', 'f', 'ff'}
JUMPS = {'ds-al-coda': ('D.S. al Coda', 'dalsegno'), 'ds-al-fine': ('D.S. al Fine', 'dalsegno'),
         'dc-al-coda': ('D.C. al Coda', 'dacapo'), 'dc-al-fine': ('D.C. al Fine', 'dacapo')}
# the same jumps, but the repeats are played again after the jump (book: "met herhaling")
JUMPS.update({k + '-rep': (v[0] + ' (met herhaling)', v[1]) for k, v in list(JUMPS.items())})
NOTE_RE = re.compile(r"^(\()?([A-G])(bb|b|##|#|n)?(\d)?:?(t?)([whqes])(\.{0,2})([\'>*\-^~=!]*)(\))?$")
REST_RE = re.compile(r"^r:(t?)([whqes])(\.{0,2})(\^?)$")


def key_alters(fifths):
    alt = {s: 0 for s in 'ABCDEFG'}
    if fifths > 0:
        for s in STEP_ALTER_KEY_ORDER_SHARP[:fifths]: alt[s] = 1
    elif fifths < 0:
        for s in list(reversed(STEP_ALTER_KEY_ORDER_SHARP))[:-fifths]: alt[s] = -1
    return alt


def dur_of(trip, d, dots):
    base = DUR[d]
    total, add = base, base
    for _ in dots:
        add //= 2; total += add
    if trip: total = total * 2 // 3
    return total


def parse(path):
    """Header, body and (for a duet) the body of the second voice, after a line `=== stem 2`."""
    head, body, in_body = {}, [], False
    body2 = None
    for raw in open(path, encoding='utf-8'):
        # comments: a line starting with '#', or ' #' after content (so 'C#4' stays intact)
        line = raw.rstrip() if raw.lstrip().startswith('|') else re.sub(r'(^|\s)#.*$', '', raw).rstrip()
        if not line.strip(): continue
        if not in_body:
            if line.strip() == '---': in_body = True; continue
            k, v = line.split(':', 1); head[k.strip()] = v.strip(); continue
        if line.strip().startswith('=== stem 2'):
            body2 = []; continue
        if line.lstrip().startswith('|'):
            (body if body2 is None else body2).append(line.strip()[1:].strip())
    head['_body2'] = body2
    return head, body


def tokenize(s):
    return re.findall(r'"[^"]*"|\S+', s)


def compile_piece(path, _voice=1):
    head, body = parse(path)
    body2 = head.pop('_body2')
    if _voice == 2: body = body2
    fifths = int(head.get('key', 0))
    beats, beat_type = map(int, head.get('time', '4/4').split('/'))
    SHOW_TIME[0] = head.get('showtime', 'yes').strip().lower() not in ('no', 'nee')
    measure_len = beats * DIV * 4 // beat_type
    tempo = head.get('tempo')
    out = []
    out.append('<?xml version="1.0" encoding="UTF-8"?>')
    out.append('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" '
               '"http://www.musicxml.org/dtds/partwise.dtd">')
    out.append('<score-partwise version="4.0">')
    out.append(f'<work><work-title>{escape(head.get("title", ""))}</work-title></work>')
    out.append('<identification>')
    if head.get('composer'):
        out.append(f'<creator type="composer">{escape(head["composer"])}</creator>')
    meta = {k: head[k] for k in ('deel', 'les', 'track', 'page', 'type') if k in head}
    out.append('<miscellaneous>' + ''.join(
        f'<miscellaneous-field name="hls-{k}">{escape(str(v))}</miscellaneous-field>' for k, v in meta.items())
        + '</miscellaneous>')
    out.append('</identification>')
    out.append('<part-list><score-part id="P1"><part-name>Trompet in Bes</part-name>'
               '<score-instrument id="P1-I1"><instrument-name>Trumpet in Bb</instrument-name></score-instrument>'
               '</score-part></part-list>')
    out.append('<part id="P1">')

    mno = 0          # sequential measure counter (MusicXML number)
    label_no = 0     # musical measure number as shown to the user (intro excluded)
    volta_open = None
    slur_no = 0
    first = True
    note_id = 0
    for line in body:
        toks = tokenize(line)
        # multi-measure rest
        mr = next((t for t in toks if t.startswith('rest:')), None)
        if mr:
            n = int(mr.split(':')[1])
            label = 'Intro' if 'Intro' in toks else None
            rest_time = next((t[5:] for t in toks if re.match(r'^time:\d+/\d+$', t)), None)
            if rest_time is not None:
                beats, beat_type = map(int, rest_time.split('/'))
                measure_len = beats * DIV * 4 // beat_type
            rest_key = next((int(t[4:]) for t in toks if re.match(r'^key:-?\d+$', t)), None)
            if rest_key is not None: fifths = rest_key
            for i in range(n):
                mno += 1
                num = f'X{mno}' if label else str(label_no + 1)
                if not label: label_no += 1
                out.append(f'<measure number="{num}"' + (' implicit="yes"' if label else '') + '>')
                if first:
                    out.append(attributes(fifths, beats, beat_type, mrest=n)); first = False
                elif i == 0:
                    out.append('<attributes>' + (f'<key><fifths>{fifths}</fifths></key>' if rest_key is not None else '') + (f'<time><beats>{beats}</beats><beat-type>{beat_type}</beat-type></time>'
                               if rest_time is not None else '') + f'<measure-style><multiple-rest>{n}</multiple-rest></measure-style></attributes>')
                if i == 0 and '|:' in toks:
                    out.append('<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>')
                if i == 0 and label:
                    out.append(words(label, 'above', italic=True))
                if i == 0:
                    out.extend(words(t.strip('"'), 'above', italic=True) for t in toks if t.startswith('"'))
                    if '//' in toks: out.insert(len(out) - 1, '<print new-system="yes"/>')
                if i == 0 and tempo:
                    out.append(f'<direction placement="above"><direction-type><words> </words></direction-type>'
                               f'<sound tempo="{tempo}"/></direction>')
                out.append(f'<note><rest measure="yes"/><duration>{measure_len}</duration><voice>1</voice></note>')
                if i == n - 1 and 'dbl' in toks:
                    out.append('<barline location="right"><bar-style>light-light</bar-style></barline>')
                out.append('</measure>')
            continue

        mno += 1; label_no += 1
        body_xml, left_bar, right_bar = [], [], []
        pending_dirs = []
        start_dirs = []
        end_dirs = []
        # key change from this measure on: token key:N (fifths, e.g. key:0 or key:-1)
        key_change = next((int(t[4:]) for t in toks if re.match(r'^key:-?\d+$', t)), None)
        if key_change is not None:
            toks = [t for t in toks if not re.match(r'^key:-?\d+$', t)]
            fifths = key_change
        # time change from this measure on: token time:N/M (e.g. time:3/8)
        time_change = next((t[5:] for t in toks if re.match(r'^time:\d+/\d+$', t)), None)
        if time_change is not None:
            toks = [t for t in toks if not re.match(r'^time:\d+/\d+$', t)]
            beats, beat_type = map(int, time_change.split('/'))
            measure_len = beats * DIV * 4 // beat_type
        cur_alter = key_alters(fifths)
        pos = 0
        last_note_idx = None  # index in body_xml of the last <note> (for breath marks)
        new_system = False
        repeat_start = repeat_end = False
        repeat_times = 2
        volta_start = None
        volta_close = None
        notes_xml = []  # list of dicts to render later
        for t in toks:
            if t == '//': new_system = True; continue
            if t == '|:': repeat_start = True; continue
            if re.match(r'^:\|(x\d)?$', t): repeat_end = True; repeat_times = int(t[3:] or 2); continue
            if t == 'dbl': right_bar.append('double'); continue
            if t in ('[1', '[2', '[3'): volta_start = t[1]; continue
            if t == ']': volta_close = 'discontinue'; continue
            if t == '||': right_bar.append('final'); continue
            if t == 'segno':
                start_dirs.append('<direction placement="above"><direction-type><segno/></direction-type>'
                                  '<sound segno="segno"/></direction>'); continue
            if t == 'coda':
                start_dirs.append('<direction placement="above"><direction-type><coda/></direction-type>'
                                  '<direction-type><words font-weight="bold" font-style="italic">Coda</words>'
                                  '</direction-type><sound coda="coda"/></direction>'); continue
            if t == 'tocoda':
                end_dirs.append('<direction placement="above"><direction-type><coda/></direction-type>'
                                '<sound tocoda="coda"/></direction>'); continue
            if t == 'fine':
                end_dirs.append('<direction placement="above"><direction-type><words font-weight="bold" '
                                'font-style="italic">Fine</words></direction-type><sound fine="yes"/></direction>'); continue
            if t in JUMPS:
                text, attr = JUMPS[t]
                val = 'segno' if attr == 'dalsegno' else 'yes'
                end_dirs.append(f'<direction placement="above"><direction-type><words font-weight="bold" '
                                f'font-style="italic">{text}</words></direction-type><sound {attr}="{val}"/></direction>'); continue
            if t in DYN:
                pending_dirs.append(f'<direction placement="below"><direction-type><dynamics><{t}/></dynamics>'
                                    f'</direction-type></direction>'); continue
            if t in ('cresc', 'dim'):
                pending_dirs.append(words('cresc.' if t == 'cresc' else 'dim.', 'below', italic=True)); continue
            if t == 'rit':
                pending_dirs.append(words('rit.', 'below', italic=True)); continue
            if t.startswith('"'):
                pending_dirs.append(words(t.strip('"'), 'above', italic=True)); continue
            if t == ',':
                if notes_xml: notes_xml[-1]['breath'] = True
                continue
            m = REST_RE.match(t)
            if m:
                trip, d, dots, ferm = m.groups()
                dur = dur_of(trip, d, dots)
                notes_xml.append(dict(rest=True, dur=dur, type=TYPE[d], dots=len(dots), trip=bool(trip),
                                      fermata=bool(ferm), dirs=pending_dirs)); pending_dirs = []
                pos += dur; continue
            m = NOTE_RE.match(t)
            if not m:
                raise SystemExit(f'{path}: measure {label_no}: unknown token {t!r}')
            sl_start, step, acc, octv, trip, d, dots, sfx, sl_end = m.groups()
            if octv is None:
                raise SystemExit(f'{path}: measure {label_no}: octave missing in {t!r}')
            alter = {'bb': -2, 'b': -1, None: None, 'n': 0, '#': 1, '##': 2}[acc]
            here = cur_alter.get((step, octv), cur_alter[step])  # an accidental holds for its own octave only
            if alter is None: alter = here if acc is None else 0
            show_acc = None
            if acc is not None or alter != here:
                if alter != here:
                    show_acc = {-2: 'flat-flat', -1: 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp'}[alter]
            cur_alter[(step, octv)] = alter
            dur = dur_of(trip, d, dots)
            note_id += 1
            n = dict(rest=False, step=step, alter=alter, octave=int(octv), dur=dur, type=TYPE[d],
                     dots=len(dots), trip=bool(trip), acc=show_acc, staccato="'" in sfx, accent='>' in sfx, marcato='*' in sfx,
                     tenuto='-' in sfx, fermata='^' in sfx, beamnext='=' in sfx, tie='~' in sfx, mark='!' in sfx, slur_start=bool(sl_start),
                     slur_end=bool(sl_end), dirs=pending_dirs, id=f'n{note_id}')
            pending_dirs = []
            notes_xml.append(n)
            pos += dur
        if pos != measure_len and not (mno == 1 and pos < measure_len):
            # allow pickup (anacrusis) only in the first measure and the last
            if pos < measure_len and line is body[-1]:
                pass
            else:
                print(f'WARNING {path}: measure {label_no} has {Fraction(pos, DIV)} quarters, expected '
                      f'{Fraction(measure_len, DIV)}', file=sys.stderr)

        assign_beams(notes_xml, DIV * 4 // beat_type if beat_type == 4 else DIV * 3 // 2)
        assign_tuplets(notes_xml)
        if not any(t == 'rest' for t in toks) and pos < measure_len and label_no == 1:
            label_no = 0  # pickup (anacrusis) is measure 0
        out.append(f'<measure number="{label_no}"' + (' implicit="yes"' if label_no == 0 else '') + '>')
        if new_system:
            out.append('<print new-system="yes"/>')
        if first:
            out.append(attributes(fifths, beats, beat_type)); first = False
        elif key_change is not None or time_change is not None:
            out.append('<attributes>' + (f'<key><fifths>{fifths}</fifths></key>' if key_change is not None else '')
                       + (f'<time><beats>{beats}</beats><beat-type>{beat_type}</beat-type></time>'
                          if time_change is not None else '') + '</attributes>')
        # left barline: repeat start and/or volta start
        if repeat_start or volta_start:
            bl = '<barline location="left">'
            if repeat_start and not volta_start: bl += '<bar-style>heavy-light</bar-style>'
            if volta_start:
                bl += f'<ending number="{volta_start}" type="start">{volta_start}.</ending>'
                volta_open = volta_start
            if repeat_start: bl += '<repeat direction="forward"/>'
            bl += '</barline>'
            out.append(bl)
        out.extend(start_dirs)
        tie_carry = getattr(compile_piece, '_tie_carry', False)
        for i_n, n in enumerate(notes_xml):
            out.extend(n['dirs'])
            if i_n == len(notes_xml) - 1:
                # end-of-measure signs: given with the last note (after it they are drawn in the next
                # measure), with an offset to the end of the measure so that Fine, D.S./D.C. and the
                # coda sign end at the barline instead of running over it
                out.extend(d.replace('<sound', f'<offset>{n["dur"]}</offset><sound', 1) for d in end_dirs)
            out.append(note_xml(n, tie_stop=tie_carry))
            tie_carry = (not n['rest']) and n['tie']
        compile_piece._tie_carry = tie_carry
        if not notes_xml:
            out.extend(end_dirs)
        # right barline
        if volta_open and 'final' in right_bar and not (repeat_end or volta_close):
            volta_close = 'discontinue'  # an ending still open at the final barline ends there
        if repeat_times > 2: out.append(words(f'{repeat_times}x', 'above'))
        if repeat_end or volta_close or right_bar:
            bl = '<barline location="right">'
            if repeat_end or 'final' in right_bar: bl += '<bar-style>light-heavy</bar-style>'
            elif 'double' in right_bar: bl += '<bar-style>light-light</bar-style>'
            if volta_open and (repeat_end or volta_close):
                typ = 'stop' if repeat_end else volta_close
                bl += f'<ending number="{volta_open}" type="{typ}"/>'
                volta_open = None
            if repeat_end: bl += '<repeat direction="backward"' + (f' times="{repeat_times}"' if repeat_times > 2 else '') + '/>'
            bl += '</barline>'
            out.append(bl)
        out.append('</measure>')
    out.append('</part></score-partwise>')
    compile_piece._tie_carry = False
    xml = '\n'.join(out)
    if body2 and _voice == 1:
        # a duet: the second voice as part P2, joined to the first by a brace (SPEC §4.11).
        # Structure (repeats, voltas, jumps) is written in both voices, as in the book; the app
        # takes the structure and the playing order from voice 1.
        _, x2 = compile_piece(path, 2)
        part2 = x2[x2.index('<part id="P1">'):x2.rindex('</part>') + len('</part>')]
        part2 = part2.replace('<part id="P1">', '<part id="P2">', 1).replace(' id="n', ' id="v2n')
        # texts, dynamics and jumps are printed once, at the top voice (as in the book)
        part2 = re.sub(r'<direction\b.*?</direction>', '', part2, flags=re.S)
        xml = xml.replace('<part-list><score-part id="P1">', '<part-list><part-group type="start" number="1">'
                          '<group-symbol>brace</group-symbol><group-barline>yes</group-barline></part-group>'
                          '<score-part id="P1">', 1)
        xml = xml.replace('</score-part></part-list>', '</score-part><score-part id="P2"><part-name>Stem 2</part-name>'
                          '</score-part><part-group type="stop" number="1"/></part-list>', 1)
        xml = xml.replace('</part></score-partwise>', '</part>\n' + part2 + '</score-partwise>')
    return head, xml


def assign_tuplets(notes):
    """The figure 3 at a triplet: groups of triplet notes and rests that fill a quarter, a half or (sixteenths) an eighth."""
    grp, tot = [], 0
    for n in notes:
        if not n.get('trip'):
            grp, tot = [], 0; continue
        grp.append(n); tot += n['dur']
        if tot in (DIV, 2 * DIV) or tot == DIV // 2 and len(grp) == 3:
            grp[0]['tup'] = 'start'; grp[-1]['tup'] = 'stop'
            grp, tot = [], 0


def tuplet(n):
    return f'<tuplet type="{n["tup"]}" bracket="{"no" if n.get("beam") else "yes"}"/>' if n.get('tup') else ''


def assign_beams(notes, beat_len):
    """Beam eighths/16ths per beat, or explicitly with '=' (beam to next) if used in the measure."""
    explicit = any(n.get('beamnext') for n in notes)
    groups, cur, pos = [], [], 0
    for i, n in enumerate(notes):
        short = (not n['rest']) and n['type'] in ('eighth', '16th')
        if explicit:
            if short:
                cur.append(n)
                if not n.get('beamnext'):
                    groups.append(cur); cur = []
            else:
                groups.append(cur); cur = []
        else:
            beat = pos // beat_len
            if short and cur and (cur[-1]['_beat'] != beat):
                groups.append(cur); cur = []
            if short:
                n['_beat'] = beat; cur.append(n)
            else:
                groups.append(cur); cur = []
        pos += n['dur']
    groups.append(cur)
    for g in groups:
        if len(g) < 2: continue
        for j, n in enumerate(g):
            n['beam'] = 'begin' if j == 0 else ('end' if j == len(g) - 1 else 'continue')


SHOW_TIME = [True]  # header `showtime: no` (set per piece in compile_piece)
MARK = ' hls-mark="1"'  # a note marked with `!` (build_content.py reads it back)


def attributes(fifths, beats, beat_type, mrest=None):
    pr = '' if SHOW_TIME[0] else ' print-object="no"'
    s = (f'<attributes><divisions>{DIV}</divisions><key><fifths>{fifths}</fifths></key>'
         f'<time{pr}><beats>{beats}</beats><beat-type>{beat_type}</beat-type></time>'
         f'<clef><sign>G</sign><line>2</line></clef>'
         f'<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>')
    s += '</attributes>'
    if mrest:  # separate block: Verovio otherwise draws an extra clef inside the multi-rest
        s += f'<attributes><measure-style><multiple-rest>{mrest}</multiple-rest></measure-style></attributes>'
    return s


def words(text, placement, italic=False):
    st = ' font-style="italic"' if italic else ''
    return (f'<direction placement="{placement}"><direction-type><words{st}>{escape(text)}</words>'
            f'</direction-type></direction>')


def note_xml(n, tie_stop=False):
    if n['rest']:
        s = f'<note><rest/><duration>{n["dur"]}</duration><voice>1</voice><type>{n["type"]}</type>'
        s += '<dot/>' * n['dots']
        if n['trip']: s += '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>'
        if n.get('fermata') or n.get('tup'):
            s += '<notations>' + tuplet(n) + ('<fermata type="upright"/>' if n.get('fermata') else '') + '</notations>'
        return s + '</note>'
    s = f'<note id="{n["id"]}"{MARK if n.get("mark") else ""}><pitch><step>{n["step"]}</step>'
    if n['alter']: s += f'<alter>{n["alter"]}</alter>'
    s += f'<octave>{n["octave"]}</octave></pitch><duration>{n["dur"]}</duration>'
    if tie_stop: s += '<tie type="stop"/>'
    if n['tie']: s += '<tie type="start"/>'
    s += f'<voice>1</voice><type>{n["type"]}</type>' + '<dot/>' * n['dots']
    if n['acc']: s += f'<accidental>{n["acc"]}</accidental>'
    if n['trip']: s += '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>'
    s += f'<stem>{"down" if (n["octave"], "CDEFGAB".index(n["step"])) >= (4, 6) else "up"}</stem>'
    if n.get('beam'):
        s += f'<beam number="1">{n["beam"]}</beam>'
        if n['type'] == '16th': s += f'<beam number="2">{n["beam"]}</beam>'
    nots = []
    if tie_stop: nots.append('<tied type="stop"/>')
    if n['tie']: nots.append('<tied type="start"/>')
    if n.get('tup'): nots.append(tuplet(n))
    if n['slur_start']: nots.append('<slur type="start" number="1"/>')
    if n['slur_end']: nots.append('<slur type="stop" number="1"/>')
    arts = []
    if n['staccato']: arts.append('<staccato/>')
    if n['accent']: arts.append('<accent/>')
    if n.get('marcato'): arts.append('<strong-accent type="up"/>')
    if n['tenuto']: arts.append('<tenuto/>')
    if n.get('breath'): arts.append('<breath-mark/>')
    if arts: nots.append('<articulations>' + ''.join(arts) + '</articulations>')
    if n['fermata']: nots.append('<fermata type="upright"/>')
    if nots: s += '<notations>' + ''.join(nots) + '</notations>'
    return s + '</note>'


if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    head, xml = compile_piece(src)
    open(dst, 'w', encoding='utf-8').write(xml)
    print(f'{src} -> {dst}')
