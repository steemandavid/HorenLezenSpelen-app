#!/usr/bin/env python3
"""From scanned book pages to proposed .hls pieces, with local tools only (docs/scanplan.md).

Per page (scans in /storage/fileshare/trompet-scans/<deel>/pNNN.tif), work files in content/work/<deel>/pNNN/:
  clean   remove pencil (light grey) and coloured pen (colour scans): clean.png (300 dpi, for OCR and preview)
  layout  text and layout with the local vision model (tools/scanlayout.py, qwen3.8:27b): layout.json
  crop    find the titles (Tesseract) and the staves (image analysis), cut every piece with notes out of
          the page (400 dpi, for Audiveris): <id>.tif, regions in crops.json
  omr     Audiveris on all new crops in one run: <id>.mxl
  convert MusicXML to .hls (tools/musicxml2hls.py) with the header from the layout, plus checks:
          <id>.hls, <id>.musicxml (compiled again, for the report), <id>.json (warnings)
  confirm the local vision model checks every piece on its cut-out: the track number next to the cd
          icon, and which dynamics and articulations are really printed (Audiveris invents some: ff,
          accents, staccato dots); marks it does not see are removed, a different track number is a
          warning (decision of David, 2026-12-17: doubtful cases go to the local model first)
          <id>.confirm.json
  report  content/work/<deel>/verslag.html: per page the cut-out next to the rendering of the
          proposal, the warnings, and the score against a checked transcription when there is one

Every step keeps its result: a step is skipped when its output exists (unless --force), so a run
can be stopped and resumed. Nothing is written to content/<deel>/src: the proposals stay in work/
until they are checked.

Usage: scanpipe.py deel1 [--pages 42-51] [--steps clean,layout,crop,omr,convert,report] [--force]
                          [--scans DIR] [--work DIR]   (other page folder / work folder, e.g. for a test)
"""
import argparse
import difflib
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import scanlayout      # noqa: E402
import musicxml2hls    # noqa: E402
import hls2musicxml    # noqa: E402

Image.MAX_IMAGE_PIXELS = None
SCANS = '/storage/fileshare/trompet-scans'
PY = os.path.join(ROOT, 'tools', '.venv', 'bin', 'python')
STEPS = ['clean', 'layout', 'crop', 'omr', 'convert', 'confirm', 'report']
MUSIC = {'melodie', 'duet', 'klapduet', 'klapoefening', 'oefening', 'solo'}
PENCIL = 150          # grey value: lighter than this is pencil (or paper), not print
RANGE = (54, 84)      # written range we accept without a warning: F#3 .. C6 (MIDI)


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, file=sys.stderr, flush=True)


def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r'\(.*?\)', '', s)
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')[:40] or 'stuk'


def norm(s):
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '', s)


# ---------------------------------------------------------------- clean
def clean_page(src):
    """Grey page with pencil and coloured pen removed, full resolution (uint8 array)."""
    im = Image.open(src)
    if im.mode in ('RGB', 'RGBA', 'P', 'YCbCr'):
        rgb = np.asarray(im.convert('RGB')).astype(np.int16)
        mx, mn = rgb.max(2), rgb.min(2)
        grey = np.asarray(im.convert('L')).copy()
        coloured = (mx - mn) > 60          # red/blue pen, coloured marks (print is black)
        grey[coloured] = 255
    else:
        grey = np.asarray(im.convert('L')).copy()
    grey[grey > PENCIL] = 255
    return grey


def step_clean(page, wd, force):
    out = os.path.join(wd, 'clean.png')
    if os.path.exists(out) and not force: return
    g = clean_page(page)
    Image.fromarray(g).resize((g.shape[1] // 2, g.shape[0] // 2), Image.LANCZOS).save(out)
    np.save(os.path.join(wd, 'clean.npy'), g)     # full resolution, for the crops (removed after crop)


# ---------------------------------------------------------------- layout
def step_layout(page, wd, force):
    out = os.path.join(wd, 'layout.json')
    if os.path.exists(out) and not force: return
    data = scanlayout.read_layout(page)
    json.dump(data, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    log(f'  indeling: {len(data["items"])} items, {data["_seconds"]} s')


# ---------------------------------------------------------------- crop
def ocr_lines(png):
    """Text lines with their box (300 dpi pixels), from Tesseract in sparse-text mode (--psm 11: the
    default page segmentation skips titles between staves); words are joined into lines here."""
    r = subprocess.run(['tesseract', png, '-', '-l', 'nld+eng', '--psm', '11', 'tsv'],
                       capture_output=True, text=True)
    words = []
    for row in r.stdout.splitlines()[1:]:
        f = row.split('\t')
        if len(f) < 12 or f[0] != '5' or not f[11].strip(): continue
        x, y, w, h = map(int, f[6:10])
        words.append(dict(text=f[11], x0=x, y0=y, x1=x + w, y1=y + h))
    # a "word" much taller than text is music read as letters (a note with its stem, a bracket): it would
    # glue a title to the staff above it, so it is dropped
    if words:
        mh = float(np.median([w['y1'] - w['y0'] for w in words]))
        words = [w for w in words if w['y1'] - w['y0'] <= 3 * max(mh, 10)]
    words.sort(key=lambda w: (w['y0'] + w['y1']) / 2)
    lines = []
    for w in sorted(words, key=lambda w: w['x0']):
        h = w['y1'] - w['y0']
        for L in lines:
            ov = min(L['y1'], w['y1']) - max(L['y0'], w['y0'])
            lh = L['y1'] - L['y0']
            if ov > 0.5 * min(h, lh) and max(h, lh) < 2.5 * max(min(h, lh), 10) \
                    and 0 <= w['x0'] - L['x1'] < 3 * max(h, 10):
                L['text'] += ' ' + w['text']; L['x1'] = w['x1']
                L['y0'] = min(L['y0'], w['y0']); L['y1'] = max(L['y1'], w['y1'])
                break
        else:
            lines.append(dict(w))
    return sorted(lines, key=lambda l: l['y0'])


def find_titles(items, lines):
    """(y0, y1) at 300 dpi of each item's title, in order; None when not found."""
    ys, after = [], -1
    for it in items:
        t = norm(it['titel'])
        best, by = 0, None
        for L in lines:
            if L['y0'] <= after or not t: continue
            n = norm(L['text'])
            if not n: continue
            score = max(difflib.SequenceMatcher(None, t, n).ratio(),
                        max(difflib.SequenceMatcher(None, t, n[i:i + len(t)]).ratio()
                            for i in range(0, max(1, len(n) - len(t) + 1))))
            if score > best:
                best, by = score, L
        if by is not None and best >= 0.75:
            ys.append((by['y0'], by['y1'])); after = by['y0']
        else:
            ys.append(None)
    return ys


def find_staves(g300):
    """Staff bands (y0, y1) at 300 dpi: rows where long horizontal lines run (tolerant of a little skew)."""
    dark = g300 < 140
    h, w = dark.shape
    # vertical dilation over 7 rows, so a slightly skewed line still fills a row
    d = dark.copy()
    for k in range(1, 4):
        d[k:] |= dark[:-k]; d[:-k] |= dark[k:]
    frac = d.sum(1) / w
    rows = frac > 0.30
    bands, y = [], 0
    while y < h:
        if rows[y]:
            y0 = y
            while y < h and rows[y]: y += 1
            bands.append([y0, y])
        y += 1
    merged = []
    for b in bands:
        if merged and b[0] - merged[-1][1] < 30: merged[-1][1] = b[1]   # lines of one staff
        else: merged.append(b)
    return [tuple(b) for b in merged if b[1] - b[0] >= 3]


def step_crop(page, wd, force, deel, pageno):
    out = os.path.join(wd, 'crops.json')
    if os.path.exists(out) and not force: return
    lay = json.load(open(os.path.join(wd, 'layout.json'), encoding='utf-8'))
    png = os.path.join(wd, 'clean.png')
    g300 = np.asarray(Image.open(png))
    H = g300.shape[0]
    lines = ocr_lines(png)
    titles = find_titles(lay['items'], lines)
    staves = find_staves(g300)
    npy = os.path.join(wd, 'clean.npy')
    full = np.load(npy) if os.path.exists(npy) else clean_page(page)
    # footer: the page number line; nothing below the last staff + a margin is needed
    bottom_page = H - int(0.035 * H)
    five = [st for st in staves if st[1] - st[0] >= 60]             # 5-line staves (300 dpi)
    interline = int(np.median([st[1] - st[0] - 6 for st in five]) / 4) if five else 20
    crops, nmusic = [], 0
    for i, it in enumerate(lay['items']):
        rec = dict(index=i, titel=it['titel'], soort=it['soort'], warnings=[])
        if it['soort'] in MUSIC: nmusic += 1
        if titles[i] is None:
            if it['soort'] in MUSIC:   # for text or a picture it does not matter
                rec['warnings'].append('titel niet gevonden op de bladzijde (OCR)')
            crops.append(rec); continue
        top = max(0, titles[i][0] - 20)
        j = next((j for j in range(i + 1, len(titles)) if titles[j] is not None), None)
        nxt = titles[j][0] if j is not None else None
        bot = (nxt - 15) if nxt is not None else bottom_page
        mine = [st for st in staves if st[0] >= top and st[1] <= bot]
        if [st for st in staves if st[0] < bot < st[1]]:
            rec['warnings'].append('de grens met het volgende item loopt door een notenbalk')
        clap = it['soort'] in ('klapduet', 'klapoefening')
        mine5 = [st for st in mine if st[1] - st[0] >= 60]
        missing = (j or len(titles)) - i - 1          # items in between whose title was not found
        want = it.get('notenbalken') or 0
        if it['soort'] == 'duet': want *= 2
        if missing and it['soort'] in MUSIC and not clap and 0 < want < len(mine5):
            # the next item's title was not found: stop after the number of staves the layout gives
            last = mine5[want - 1]
            after = [st for st in staves if st[0] > last[1]]
            bot = (last[1] + after[0][0]) // 2 if after else last[1] + 60
            mine = [st for st in mine if st[1] <= bot]; mine5 = mine5[:want]
            rec['warnings'].append(f'grens geschat na {want} notenbalken (titel van het volgende item niet gevonden)')
        if nxt is None and mine:
            bot = min(bot, mine[-1][1] + 3 * max(30, mine[-1][1] - mine[-1][0]))
        rec.update(top=top, bottom=bot, staves=len(mine5) if not clap else len(mine))
        if it['soort'] in MUSIC:
            if not mine:
                rec['warnings'].append('geen notenbalk gevonden onder de titel')
            elif want and not clap and want != len(mine5):
                rec['warnings'].append(f'{len(mine5)} notenbalken gevonden, de indeling zegt {it["notenbalken"]}')
            if it.get('kolommen'):
                rec['warnings'].append('notenbalken in kolommen naast elkaar: nakijken')
            pid = (f'{it["track"]:03d}-' if it.get('track') else f'p{pageno}-{nmusic}-') + slug(it['titel'])
            rec['id'] = pid
            sub = full[top * 2:bot * 2].copy()
            if clap:
                # a rhythm on one line: draw a 5-line staff around it (the line = the middle line, B4),
                # so that Audiveris reads it like any other staff
                for st in mine:
                    if st[1] - st[0] >= 30: continue
                    yc = (st[0] + st[1]) // 2
                    row = g300[yc] < 140
                    xs = np.where(row)[0]
                    if len(xs) == 0: continue
                    x0, x1 = xs.min() * 2, xs.max() * 2
                    for k in (-2, -1, 1, 2):
                        y = (yc - top) * 2 + k * interline * 2
                        if 0 <= y < sub.shape[0] - 2:
                            sub[y:y + 3, x0:x1] = 0
            im = Image.fromarray(sub)
            im = im.resize((im.width * 2 // 3, im.height * 2 // 3), Image.LANCZOS)
            im.save(os.path.join(wd, pid + '.tif'), dpi=(400, 400), compression='tiff_deflate')
            Image.fromarray(g300[top:bot]).convert('L').resize(
                (1100, max(1, round((bot - top) * 1100 / g300.shape[1]))), Image.LANCZOS
            ).save(os.path.join(wd, pid + '.jpg'), quality=80)
        crops.append(rec)
    json.dump(dict(staves=staves, titles=titles, items=crops), open(out, 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
    if os.path.exists(npy): os.remove(npy)


# ---------------------------------------------------------------- omr
def step_omr(wds, force):
    todo = []
    for wd in wds:
        cj = os.path.join(wd, 'crops.json')
        if not os.path.exists(cj): continue
        for c in json.load(open(cj, encoding='utf-8'))['items']:
            if 'id' in c and (force or not os.path.exists(os.path.join(wd, c['id'] + '.mxl'))):
                todo.append(os.path.join(wd, c['id'] + '.tif'))
    if not todo: return
    log(f'Audiveris: {len(todo)} uitsneden')
    tmp = tempfile.mkdtemp(prefix='omr-')
    try:
        subprocess.run([os.path.join(ROOT, 'tools', 'omr.sh'), tmp] + todo,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for t in todo:
            base = os.path.splitext(os.path.basename(t))[0]
            got = os.path.join(tmp, base + '.mxl')
            if os.path.exists(got):
                shutil.move(got, os.path.join(os.path.dirname(t), base + '.mxl'))
            else:
                log(f'  Audiveris las niets: {base}')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ---------------------------------------------------------------- convert
DUTCH = re.compile(r"^([a-g])(is|es|s)?([',’]*)$")


def dutch_note(n):
    """Dutch note name as printed in the book (c' = C4, bes' = Bb4, fis'' = F#5) to the .hls name."""
    n = n.strip().replace('’', "'")
    m = DUTCH.match(n)
    if not m: return None
    step, acc, primes = m.groups()
    octave = 3 + primes.count("'")
    if step == 'b' and acc is None: name = 'B'
    else: name = step.upper() + {'is': '#', 'es': 'b', 's': 'b', None: ''}[acc]
    return f'{name}{octave}'


def lesson_of_pages(work):
    """Lesson per page: the last lesson bar seen on this or an earlier page."""
    les, out = None, {}
    for f in sorted(glob.glob(os.path.join(work, 'p*', 'layout.json'))):
        p = int(os.path.basename(os.path.dirname(f))[1:])
        d = json.load(open(f, encoding='utf-8'))
        if d.get('les'): les = d['les']
        out[p] = les
    return out


def written_range_warnings(hls_text):
    w = []
    for tok in re.findall(r'\(?([A-G])(bb|b|##|#|n)?(\d):', hls_text):
        step, acc, octv = tok
        midi = 12 * (int(octv) + 1) + {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}[step] \
            + {'bb': -2, 'b': -1, '#': 1, '##': 2}.get(acc, 0)
        if not RANGE[0] <= midi <= RANGE[1]:
            w.append(f'noot buiten het gewone bereik: {step}{acc}{octv}')
    return sorted(set(w))


def step_convert(wd, force, pageno, les):
    lay = json.load(open(os.path.join(wd, 'layout.json'), encoding='utf-8'))
    crops = json.load(open(os.path.join(wd, 'crops.json'), encoding='utf-8'))['items']
    newnotes = [dutch_note(n) for n in ((lay.get('lesbalk') or {}).get('nieuwe_noten') or [])]
    for c in crops:
        if 'id' not in c: continue
        out = os.path.join(wd, c['id'] + '.hls')
        if os.path.exists(out) and not force: continue
        it = lay['items'][c['index']]
        mxl = os.path.join(wd, c['id'] + '.mxl')
        rec = dict(id=c['id'], warnings=list(c['warnings']))
        if not os.path.exists(mxl):
            rec['warnings'].append('Audiveris las geen noten')
            json.dump(rec, open(os.path.join(wd, c['id'] + '.json'), 'w'), ensure_ascii=False, indent=1)
            continue
        head = dict(title=it['titel'], les=les, track=it.get('track'), page=pageno,
                    composer=it.get('componist'), tempotext=it.get('tempo'))
        if newnotes and any(newnotes): head['newnotes'] = ', '.join(n for n in newnotes if n)
        tones = [dutch_note(t) for t in (it.get('tonenkader') or '').split()]
        if it['soort'] == 'solo' and tones and all(tones): head['tones'] = ' '.join(tones)
        opd = (it.get('opdracht') or '').lower()
        if 'notennamen' in opd: head['exercise'] = 'notennamen'
        elif 'komma' in opd: head['exercise'] = 'kommas'
        typ = it['soort'] if it['soort'] in ('duet', 'klapduet') else (
            'klapduet' if it['soort'] == 'klapoefening' else 'melodie')
        try:
            text, warns = musicxml2hls.convert(musicxml2hls.load(mxl), it.get('voortekening'),
                                               it.get('maatsoort'), typ, head)
        except Exception as e:   # a broken OMR file must not stop the night run
            rec['warnings'].append(f'omzetten mislukt: {e}')
            json.dump(rec, open(os.path.join(wd, c['id'] + '.json'), 'w'), ensure_ascii=False, indent=1)
            continue
        rec['warnings'] += warns
        if typ == 'melodie':
            rec['warnings'] += written_range_warnings(text)
        open(out, 'w', encoding='utf-8').write(text)
        try:
            _, xml = hls2musicxml.compile_piece(out)
            open(os.path.join(wd, c['id'] + '.musicxml'), 'w', encoding='utf-8').write(xml)
        except SystemExit as e:
            rec['warnings'].append(f'.hls compileert niet: {e}')
        rec['score'] = reference_score(pageno, it['titel'], os.path.join(wd, c['id'] + '.musicxml'), typ)
        json.dump(rec, open(os.path.join(wd, c['id'] + '.json'), 'w'), ensure_ascii=False, indent=1)


# ---------------------------------------------------------------- confirm
DYN = {'ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff', 'fp', 'sfz', 'cresc', 'dim'}
ARTS = {"'": 'staccato', '>': 'accenten', '-': 'tenuto', '^': 'fermates'}
CONFIRM_SCHEMA = {
    'type': 'object',
    'properties': {
        'track_nummer': {'type': ['integer', 'null']},
        'dynamiek': {'type': 'array', 'items': {'type': 'string'}},
        'staccato': {'type': 'integer'},
        'accenten': {'type': 'integer'},
        'tenuto': {'type': 'integer'},
        'fermates': {'type': 'integer'},
    },
    'required': ['track_nummer', 'dynamiek', 'staccato', 'accenten', 'tenuto', 'fermates'],
}
CONFIRM_PROMPT = """Dit is een uitsnede uit een lesboek voor trompet: één muziekstuk met zijn titel.
Beantwoord als JSON, en tel enkel wat echt gedrukt staat (potloodkrabbels tellen niet):
- track_nummer: staat er naast het cd-icoontje een nummer ("Track 12" of enkel "12")? Dat getal, anders null.
  Een cd-icoontje zonder getal = null.
- dynamiek: de dynamiektekens in de notenbalken van links naar rechts, zoals gedrukt (p, mp, mf, f, ff,
  cresc., dim.). Geen tekens = lege lijst. Letters van titels, teksten of notennamen tellen niet.
- staccato: aantal staccatopunten (punt boven of onder een nootkop; een punt rechts naast de noot is een
  verlengingspunt en telt niet).
- accenten: aantal accenttekens (>) boven of onder noten.
- tenuto: aantal tenutostreepjes boven of onder noten.
- fermates: aantal fermates.
"""


def ask_model(img, prompt, schema, model='qwen3.8:27b', width=1400):
    import urllib.request
    body = {'model': model, 'stream': False, 'think': True, 'format': schema,
            'options': {'temperature': 0, 'num_ctx': 16384},
            'messages': [{'role': 'user', 'content': prompt, 'images': [scanlayout.image_b64(img, width)]}]}
    req = urllib.request.Request(scanlayout.OLLAMA, data=json.dumps(body).encode(),
                                 headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=900) as r:
        return json.loads(json.load(r)['message']['content'])


def reconcile(text, ans):
    """Remove the marks the model does not see; return (new text, notes for the report)."""
    head, sep, body = text.partition('---\n')
    notes = []
    seen = {d.lower().rstrip('.') for d in ans.get('dynamiek') or []}
    out_lines = []
    for line in body.split('\n'):
        toks = re.findall(r'"[^"]*"|\S+', line)
        keep = []
        for t in toks:
            if t in DYN and t not in seen:
                notes.append(f'{t} weggelaten (niet gezien bij de controle)'); continue
            m = re.match(r"^(\(?[A-G](?:bb|b|##|#|n)?\d:t?[whqes]\.{0,2})([\'>\-^~=!]*)(\)?)$", t)
            if m:
                sfx = m.group(2)
                for ch, key in ARTS.items():
                    if ch in sfx and not ans.get(key):
                        sfx = sfx.replace(ch, ''); notes.append(f'{key} weggelaten (niet gezien bij de controle)')
                t = m.group(1) + sfx + m.group(3)
            keep.append(t)
        out_lines.append(' '.join(keep) if line.startswith('|') else line)
    hls_counts = {key: sum(len(re.findall(r':t?[whqes]\.{0,2}[^\s)]*' + re.escape(ch), l)) for l in out_lines) for ch, key in ARTS.items()}
    for key, n in hls_counts.items():
        if n and ans.get(key) and abs(n - ans[key]) > max(1, ans[key] // 3):
            notes.append(f'{key}: {n} in het voorstel, {ans[key]} gezien bij de controle')
    # one note per kind is enough in the report
    notes = sorted(set(notes), key=notes.index)
    return head + sep + '\n'.join(out_lines), notes


def step_confirm(wd, force):
    for hp in sorted(glob.glob(os.path.join(wd, '*.hls'))):
        pid = os.path.basename(hp)[:-4]
        img, cp, jp = os.path.join(wd, pid + '.jpg'), os.path.join(wd, pid + '.confirm.json'), os.path.join(wd, pid + '.json')
        if not os.path.exists(img) or (os.path.exists(cp) and not force): continue
        t0 = time.time()
        try: ans = ask_model(img, CONFIRM_PROMPT, CONFIRM_SCHEMA)
        except Exception as e:
            log(f'  controle {pid} mislukt: {e!r}'); continue
        text = open(hp, encoding='utf-8').read()
        new, notes = reconcile(text, ans)
        head, _ = hls2musicxml.parse(hp)
        tr = head.get('track')
        tr = int(tr) if tr and str(tr).isdigit() else None
        if tr != ans.get('track_nummer'):
            notes.append(f'tracknummer: indeling {tr}, controle {ans.get("track_nummer")}: nakijken')
        if new != text:
            open(hp, 'w', encoding='utf-8').write(new)
            try:
                _, xml = hls2musicxml.compile_piece(hp)
                open(os.path.join(wd, pid + '.musicxml'), 'w', encoding='utf-8').write(xml)
            except SystemExit as e:
                notes.append(f'.hls compileert niet na de controle: {e}')
        json.dump(dict(answer=ans, notes=notes, seconds=round(time.time() - t0, 1)),
                  open(cp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        if os.path.exists(jp):
            rec = json.load(open(jp, encoding='utf-8'))
            rec['warnings'] = [w for w in rec.get('warnings', []) if not w.startswith('controle: ')] + [f'controle: {n}' for n in notes]
            json.dump(rec, open(jp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        log(f'  controle {pid}: {len(notes)} opmerkingen, {time.time() - t0:.0f} s')


def reference_score(pageno, title, xml, typ):
    """Score against a checked transcription of the same piece (content/<deel>/src + xml), if any."""
    if not os.path.exists(xml): return None
    for src in glob.glob(os.path.join(ROOT, 'content', 'deel*', 'src', '*.hls')):
        head, _ = hls2musicxml.parse(src)
        if str(head.get('page')) != str(pageno) or head.get('type') == 'echo': continue
        t = re.sub(r'\(blz\. \d+\)', '', head.get('title', ''))
        if difflib.SequenceMatcher(None, norm(t), norm(title)).ratio() < 0.75: continue
        ref = src.replace('/src/', '/xml/').replace('.hls', '.musicxml')
        if not os.path.exists(ref): continue
        r = subprocess.run([PY, os.path.join(ROOT, 'tools', 'omrcompare.py'), ref, xml],
                           capture_output=True, text=True)
        tot = [l for l in r.stdout.splitlines() if l.startswith('TOTAAL')]
        return dict(ref=os.path.basename(src), result=tot[0][8:] if tot else r.stderr[-200:])
    return None


# ---------------------------------------------------------------- report
def step_report(deel, wds, work):
    pending = []
    for wd in wds:
        for x in glob.glob(os.path.join(wd, '*.musicxml')):
            if not os.path.exists(x[:-9] + '.svg') or os.path.getmtime(x[:-9] + '.svg') < os.path.getmtime(x):
                pending.append(x)
    if pending:
        subprocess.run(['node', os.path.join(ROOT, 'tools', 'scanrender.mjs')] + pending)
    esc = lambda s: (str(s) if s is not None else '').replace('&', '&amp;').replace('<', '&lt;')
    html = ['<!DOCTYPE html><html lang="nl"><meta charset="utf-8"><title>Verslag scans ' + deel + '</title>',
            '<style>body{font-family:system-ui,sans-serif;margin:16px;max-width:1300px}'
            'h2{border-top:2px solid #888;padding-top:8px}.item{display:flex;gap:16px;margin:12px 0;'
            'border:1px solid #ddd;padding:8px}.item img{width:560px;border:1px solid #ccc}.item .svg{width:620px;'
            'overflow:auto}.item .svg svg{width:100%;height:auto}.warn{color:#a40}.ok{color:#070}'
            'table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:2px 6px;font-size:13px}'
            'pre{font-size:12px;max-height:220px;overflow:auto;background:#f6f6f6}</style>',
            f'<h1>Voorstellen uit de scans: {deel}</h1>',
            '<p>Links de uitsnede van de scan (potlood weggefilterd), rechts de weergave van het voorstel. '
            'Oranje = automatische melding. Score = vergelijking met een nagekeken omzetting, als die er is.</p>']
    summary = []
    for wd in wds:
        lp = os.path.join(wd, 'layout.json')
        if not os.path.exists(lp): continue
        lay = json.load(open(lp, encoding='utf-8'))
        cr = os.path.join(wd, 'crops.json')
        crops = json.load(open(cr, encoding='utf-8'))['items'] if os.path.exists(cr) else []
        pn = os.path.basename(wd)
        html.append(f'<h2 id="{pn}">Bladzijde {int(pn[1:])}' + (f', les {lay["les"]}' if lay.get('les') else '') + '</h2>')
        if lay.get('lesbalk'):
            lb = lay['lesbalk']
            html.append('<p>Lesbalk: nieuwe noten ' + esc(', '.join(lb.get('nieuwe_noten') or [])) + '; begrippen: '
                        + esc('; '.join(f'{b["term"]}: {b["uitleg"]}' for b in lb.get('begrippen') or [])) + '</p>')
        html.append('<table><tr><th>#</th><th>soort</th><th>titel</th><th>track</th><th>voort.</th><th>maat</th>'
                    '<th>tempo</th><th>componist</th><th>opdracht</th><th>tonen</th></tr>')
        for i, it in enumerate(lay['items']):
            html.append('<tr>' + ''.join(f'<td>{esc(v)}</td>' for v in (
                i + 1, it['soort'], it['titel'], it.get('track'), it.get('voortekening'), it.get('maatsoort'),
                it.get('tempo'), it.get('componist'), it.get('opdracht'), it.get('tonenkader'))) + '</tr>')
        html.append('</table>')
        for c in crops:
            if not c.get('warnings') and 'id' not in c: continue
            if 'id' not in c:
                html.append(f'<p class="warn">{esc(c["titel"])}: ' + esc('; '.join(c['warnings'])) + '</p>'); continue
            pid = c['id']
            rec = json.load(open(os.path.join(wd, pid + '.json'), encoding='utf-8')) \
                if os.path.exists(os.path.join(wd, pid + '.json')) else dict(warnings=c['warnings'])
            svgp = os.path.join(wd, pid + '.svg')
            svg = open(svgp, encoding='utf-8').read() if os.path.exists(svgp) else '<p class="warn">geen weergave</p>'
            hls = open(os.path.join(wd, pid + '.hls'), encoding='utf-8').read() \
                if os.path.exists(os.path.join(wd, pid + '.hls')) else ''
            sc = rec.get('score')
            score = f'<p class="ok">Score tegen {esc(sc["ref"])}: {esc(sc["result"])}</p>' if sc else ''
            warns = ''.join(f'<li class="warn">{esc(w)}</li>' for w in rec.get('warnings', []))
            html.append(f'<div class="item"><div><b>{esc(pid)}</b><br><img src="{pn}/{pid}.jpg" loading="lazy">'
                        f'{score}<ul>{warns}</ul></div><div class="svg">{svg}<details><summary>.hls</summary>'
                        f'<pre>{esc(hls)}</pre></details></div></div>')
            summary.append((pn, pid, len(rec.get('warnings', [])), sc))
    nw = sum(1 for s in summary if s[2])
    html.insert(5, f'<p>{len(summary)} stukken, waarvan {nw} met een melding.</p>')
    out = os.path.join(work, 'verslag.html')
    open(out, 'w', encoding='utf-8').write('\n'.join(html))
    log(f'verslag: {out}')


# ---------------------------------------------------------------- main
def pages_arg(s, scans):
    if not s:
        return sorted(int(os.path.basename(p)[1:4]) for p in glob.glob(os.path.join(scans, 'p[0-9][0-9][0-9].tif')))
    out = []
    for part in s.split(','):
        a, _, b = part.partition('-')
        out += list(range(int(a), int(b or a) + 1))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('deel')
    ap.add_argument('--pages')
    ap.add_argument('--steps', default=','.join(STEPS))
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--scans', help='folder with pNNN.tif (default: the fileshare folder of the deel)')
    ap.add_argument('--work', help='work folder (default: content/work/<deel>)')
    a = ap.parse_args()
    steps = a.steps.split(',')
    scans = a.scans or os.path.join(SCANS, a.deel)
    work = a.work or os.path.join(ROOT, 'content', 'work', a.deel)
    pages = pages_arg(a.pages, scans)
    wds = []
    for p in pages:
        src = os.path.join(scans, f'p{p:03d}.tif')
        if not os.path.exists(src): log(f'geen scan: {src}'); continue
        wd = os.path.join(work, f'p{p:03d}')
        os.makedirs(wd, exist_ok=True); wds.append(wd)
        log(f'blz. {p}')
        try:
            if 'clean' in steps: step_clean(src, wd, a.force)
            if 'layout' in steps: step_layout(src, wd, a.force)
            if 'crop' in steps: step_crop(src, wd, a.force, a.deel, p)
        except Exception as e:
            log(f'  FOUT op blz. {p}: {e!r}')
    if 'omr' in steps: step_omr(wds, a.force)
    if 'convert' in steps:
        les = lesson_of_pages(work)
        for wd in wds:
            p = int(os.path.basename(wd)[1:])
            if os.path.exists(os.path.join(wd, 'crops.json')):
                try: step_convert(wd, a.force, p, les.get(p))
                except Exception as e: log(f'  FOUT bij omzetten blz. {p}: {e!r}')
    if 'confirm' in steps:
        for wd in wds:
            try: step_confirm(wd, a.force)
            except Exception as e: log(f'  FOUT bij de controle in {wd}: {e!r}')
    if 'report' in steps: step_report(a.deel, wds, work)


if __name__ == '__main__':
    main()
