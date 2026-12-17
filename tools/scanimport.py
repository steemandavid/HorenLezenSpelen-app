#!/usr/bin/env python3
"""Put the printer's scan mails in order: one TIFF per book page, upright, named after its page number.

The office printer mails its scans as Outlook messages (.msg) with multi-page TIFFs: one book page per
image on an A3 sheet (the book is wider than A4), the front sides upside down, colour or grey as the
printer chooses per page. This script
  1. takes the TIFFs out of every .msg (and every loose .tif) in IN;
  2. cuts the printed page out of each image (the ink area plus a margin);
  3. finds the right way up and the page number: the number is printed at the bottom, on the outside
     (even pages left, odd pages right); for both orientations the last text line is found and its
     outermost word is read by the local vision model (qwen3.8:27b, a few seconds; Tesseract misreads
     single digits), and the orientation with a fitting number wins; pages without a number (title, colophon) get theirs from their
     neighbours in the scan order;
  4. writes OUT/pNNN.tif (600 dpi, lossless; colour pages stay colour, for the pen filter of
     scanpipe.py) and OUT/import.json, and reports missing and double pages for the expected range.

Nothing is deleted: the mails stay where they are until you remove them yourself.

Usage: scanimport.py IN [IN ...] OUT --range 1-60 [--dry-run]
(a page scanned twice: the best scan is kept, the others listed in import.json)
"""
import argparse
import glob
import io
import json
import os
import re
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageSequence

Image.MAX_IMAGE_PIXELS = None
MM = 600 / 25.4


def msg_attachments(path):
    """(name, bytes) of every attachment of an Outlook .msg file."""
    import olefile
    ole = olefile.OleFileIO(path)
    out = []
    for a in sorted({e[0] for e in ole.listdir() if e[0].startswith('__attach')}):
        name = None
        for prop in ('__substg1.0_3707001F', '__substg1.0_3704001F'):
            if ole.exists(f'{a}/{prop}'):
                name = ole.openstream(f'{a}/{prop}').read().decode('utf-16-le', 'replace').rstrip('\0'); break
        if ole.exists(f'{a}/__substg1.0_37010102'):
            out.append((name or 'bijlage', ole.openstream(f'{a}/__substg1.0_37010102').read()))
    return out


def frames(indirs):
    """Every scanned image in the folders (and their subfolders), in scan order: (source label, PIL image).
    The same attachment found twice (a mail copied to two folders) counts once."""
    import hashlib
    items, seen = [], set()
    for indir in indirs:
        for root, _, names in os.walk(indir):
            for n in sorted(names):
                f = os.path.join(root, n)
                if f.endswith('.msg'):
                    found = [(nm, d) for nm, d in msg_attachments(f) if nm.lower().endswith(('.tif', '.tiff'))]
                elif re.match(r'ZAV-.*\.tif$', n):
                    found = [(n, open(f, 'rb').read())]
                else:
                    continue
                for nm, d in found:
                    h = hashlib.sha256(d).hexdigest()
                    if h not in seen:
                        seen.add(h); items.append((nm, d))
    # the printer names its files by time (ZAV-Printe<yymmddHHMM><n>.tif): that is the scan order
    items.sort(key=lambda it: it[0])
    for name, data in items:
        im = Image.open(io.BytesIO(data))
        for k, fr in enumerate(ImageSequence.Iterator(im)):
            yield f'{name}[{k}]', fr.copy()


def ink_box(grey):
    """Box (x0, y0, x1, y1) of the printed area, at full resolution."""
    small = np.asarray(Image.fromarray(grey).reduce(8)) < 200
    rows = np.where(small.mean(1) > 0.002)[0]
    cols = np.where(small.mean(0) > 0.002)[0]
    if len(rows) == 0 or len(cols) == 0: return None
    m = int(5 * MM)
    h, w = grey.shape
    return (max(0, cols.min() * 8 - m), max(0, rows.min() * 8 - m),
            min(w, cols.max() * 8 + 8 + m), min(h, rows.max() * 8 + 8 + m))


def qwen_digits(img, model='qwen3.8:27b'):
    """The number in a small image, read by the local vision model (Ollama), or ''."""
    import base64, urllib.request
    big = Image.new('L', (img.width + 60, img.height + 60), 255)
    big.paste(img, (30, 30))
    buf = io.BytesIO(); big.save(buf, 'PNG')
    body = dict(model=model, stream=False, think=False, options=dict(temperature=0),
                messages=[dict(role='user', images=[base64.b64encode(buf.getvalue()).decode()],
                               content='Welk getal staat in deze afbeelding? Antwoord met enkel de cijfers, '
                                       'of met "geen" als er geen getal staat.')])
    req = urllib.request.Request('http://localhost:11434/api/chat', data=json.dumps(body).encode(),
                                 headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=300) as r:
        return re.sub(r'\D', '', json.load(r)['message']['content'])


def bottom_number(grey):
    """Page number candidates [(number, side)]: the last text line at the bottom, its outermost words."""
    h, w = grey.shape
    y0 = int(h * 0.88)
    ink = grey[y0:, :] < 128
    rows = ink.sum(1) > 0
    bands, y = [], 0
    while y < len(rows):
        if rows[y]:
            s0 = y
            while y < len(rows) and rows[y]: y += 1
            bands.append((s0, y))
        y += 1
    # text lines: between 1.5 and 6 mm high (a page edge or a staff line is thinner, a picture taller)
    bands = [b for b in bands if 1.5 * MM <= b[1] - b[0] <= 6 * MM]
    found = []
    for b in reversed(bands[-2:]):
        band = ink[b[0]:b[1]]
        cols = band.any(0)
        segs, x = [], 0
        while x < w:
            if cols[x]:
                s0 = x
                gap = 0
                while x < w and gap < 3 * MM:
                    gap = 0 if cols[x] else gap + 1
                    x += 1
                segs.append((s0, x - gap))
            x += 1
        for x0, x1, side in ((*segs[0], 'L'), (*segs[-1], 'R')) if segs else ():
            if x1 - x0 > 15 * MM: continue                  # a page number is short
            if side == 'L' and x0 > w / 3 or side == 'R' and x1 < 2 * w / 3: continue
            crop = Image.fromarray(grey[y0 + b[0] - 10:y0 + b[1] + 10, max(0, x0 - 10):x1 + 10])
            d = qwen_digits(crop.reduce(2))
            if d and 1 <= int(d) <= 400: found.append((int(d), side))
        if found: break
    return found


def quality(grey, box):
    """How good a scan of a page is, to choose between two scans of the same page: the smallest
    distance (mm) from the print to the edge of the scan area (under 2 mm: something may be cut off),
    and the area of the print box (a page that lies skew has a larger box)."""
    small = np.asarray(Image.fromarray(grey).reduce(8)) < 200
    rows = np.where(small.mean(1) > 0.002)[0]
    cols = np.where(small.mean(0) > 0.002)[0]
    h, w = small.shape
    edge = min(rows.min(), h - 1 - rows.max(), cols.min(), w - 1 - cols.max()) * 8 / MM
    area = ((cols.max() - cols.min()) * 8 / MM) * ((rows.max() - rows.min()) * 8 / MM)
    return round(float(edge), 1), round(float(area))


def read_page(fr, lo, hi):
    """Cut out, orient and number one scanned image.
    Returns (image, page or None, rotated, note, quality); the image is not yet rotated."""
    grey = np.asarray(fr.convert('L'))
    box = ink_box(grey)
    if box is None: return None, None, False, 'leeg', None
    q = quality(grey, box)
    page = fr.crop(box)
    g = np.asarray(page.convert('L'))
    best = None
    for rot in (False, True):
        gg = g[::-1, ::-1] if rot else g
        for n, side in bottom_number(gg):
            # the number is on the outside: even pages left, odd pages right
            ok = lo <= n <= hi and ((n % 2 == 0) == (side == 'L'))
            if ok and (best is None or best[2] < 1):
                best = (n, rot, 1)
    if best:
        n, rot, _ = best
        return page, n, rot, '', q
    return page, None, False, 'geen bladzijdenummer gelezen', q


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('indir', nargs='+', help='mappen met de mails (submappen worden meegelezen)')
    ap.add_argument('outdir')
    ap.add_argument('--range', required=True, help='bladzijden van dit deel, bv. 1-60')
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    lo, hi = map(int, a.range.split('-'))
    os.makedirs(a.outdir, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix='scanimport-')
    recs = []
    for label, fr in frames(a.indir):
        im, n, rot, note, q = read_page(fr, lo, hi)
        path = None
        if im is not None:   # kept on disk, not in memory: a deel has a hundred images of 100 MB
            path = os.path.join(tmp, f'{len(recs)}.tif')
            (im if im.mode in ('L', 'RGB') else im.convert('RGB')).save(path, compression='tiff_lzw')
        recs.append(dict(bron=label, bladzijde=n, gedraaid=rot, opmerking=note, _im=path,
                         rand_mm=q and q[0], oppervlak=q and q[1],
                         kleur=fr.mode in ('RGB', 'YCbCr', 'RGBA', 'P')))
        print(f'{label}: ' + (f'blz. {n}' if n else note) + (' (gedraaid)' if rot else ''), file=sys.stderr)
    # pages without a number: from the neighbours in scan order (the printer scans duplex: a run of
    # front sides counting up by 2, then the back sides counting down by 2, or the other way round)
    # one TIFF is one pass of the document feeder: its pages count up or down by 2 and lie the same way
    # up. A misread number (17 read as 33, 36 as 3) does not fit that run: it is corrected, the image
    # turned the way of the run, and the change noted.
    from collections import Counter
    files = {}
    for i, r in enumerate(recs):
        if r['_im'] is not None: files.setdefault(r['bron'].rsplit('[', 1)[0], []).append(i)
    for idx in files.values():
        best = None
        for step in (2, -2):
            c = Counter(recs[i]['bladzijde'] - step * k for k, i in enumerate(idx) if recs[i]['bladzijde'])
            if c:
                off, cnt = c.most_common(1)[0]
                if best is None or cnt > best[2]: best = (step, off, cnt)
        if not best or best[2] < 2: continue
        # the run must fit more of the numbers read than it contradicts
        read = sum(1 for i in idx if recs[i]['bladzijde'])
        if best[2] <= read - best[2]: continue
        step, off, _ = best
        fits = [i for k, i in enumerate(idx) if recs[i]['bladzijde'] == off + step * k]
        rot = Counter(recs[i]['gedraaid'] for i in fits).most_common(1)[0][0]
        for k, i in enumerate(idx):
            r, want = recs[i], off + step * k
            if r['bladzijde'] == want or not (lo <= want <= hi): continue
            old = r['bladzijde']
            r.update(bladzijde=want, gedraaid=rot,
                     opmerking=(f'gelezen als {old}, ' if old else 'niet gelezen, ') + 'verbeterd uit de reeks (nakijken)')
            print(f"{r['bron']}: {r['opmerking']} -> blz. {want}", file=sys.stderr)
    known = [(i, r['bladzijde']) for i, r in enumerate(recs) if r['bladzijde']]
    for i, r in enumerate(recs):
        if r['bladzijde'] or r['_im'] is None: continue
        before = [k for k in known if k[0] < i][-2:]
        after = [k for k in known if k[0] > i][:2]
        guess = None
        if before and after:
            (j, pj), (k, pk) = before[-1], after[0]
            if (pk - pj) == 2 * (k - j) or (pk - pj) == -2 * (k - j):
                guess = pj + (pk - pj) // (k - j) * (i - j)
        else:
            side = before if len(before) == 2 else after if len(after) == 2 else None
            if side:
                (j, pj), (k, pk) = side
                if abs(pk - pj) == 2 * abs(k - j):
                    guess = pj + (pk - pj) // (k - j) * (i - j)
        if guess and lo <= guess <= hi:
            # same way up as the scanned neighbours of the same side (parity)
            same = [recs[k[0]] for k in before + after if k[1] % 2 == guess % 2]
            rot = same[0]['gedraaid'] if same else (guess % 2 == 1)
            r.update(bladzijde=guess, gedraaid=rot, opmerking='nummer afgeleid uit de buren (nakijken)')
    seen = {}
    for r in recs:
        if r['bladzijde']: seen.setdefault(r['bladzijde'], []).append(r)
    missing = [p for p in range(lo, hi + 1) if p not in seen]
    # a page scanned more than once: the best scan wins (nothing near the edge of the scan area, then
    # the smallest print box = the straightest); the others are listed
    double = {}
    for p, rs in seen.items():
        rs.sort(key=lambda r: (r['rand_mm'] < 2, r['oppervlak']))
        for k, r in enumerate(rs): r['gekozen'] = k == 0
        if len(rs) > 1:
            double[p] = [f"{r['bron']} (rand {r['rand_mm']} mm, {r['oppervlak']} mm2)" + (' gekozen' if r['gekozen'] else '')
                         for r in rs]
    unknown = [r['bron'] for r in recs if not r['bladzijde'] and r['opmerking'] != 'leeg']
    edge = [f"blz. {r['bladzijde']} ({r['bron']}, {r['rand_mm']} mm)" for r in recs
            if r.get('gekozen') and r['rand_mm'] < 2]
    if not a.dry_run:
        for r in recs:
            if r['_im'] is None or (r['bladzijde'] and not r.get('gekozen')): continue
            im = Image.open(r['_im'])
            if r['gedraaid']: im = im.rotate(180)
            if r['bladzijde']:
                if not r['kleur']: im = im.convert('L')
                im.save(os.path.join(a.outdir, f'p{r["bladzijde"]:03d}.tif'), dpi=(600, 600),
                        compression='tiff_adobe_deflate')
            elif r['opmerking'] != 'leeg':
                safe = re.sub(r'[^A-Za-z0-9]+', '_', r['bron'])
                im.convert('L').save(os.path.join(a.outdir, f'onbekend_{safe}.tif'), dpi=(600, 600),
                                     compression='tiff_adobe_deflate')
    import shutil
    shutil.rmtree(tmp, ignore_errors=True)
    manifest = dict(bereik=[lo, hi], ontbrekend=missing, dubbel=double, onbekend=unknown, tegen_de_rand=edge,
                    beelden=[{k: v for k, v in r.items() if k != '_im'} for r in recs])
    if not a.dry_run:
        json.dump(manifest, open(os.path.join(a.outdir, 'import.json'), 'w'), ensure_ascii=False, indent=1)
    print(f'{len(recs)} beelden; {len(seen)} bladzijden; ontbrekend: {missing or "geen"}; '
          f'dubbel: {len(double)} (beste gekozen); zonder nummer: {unknown or "geen"}; '
          f'tegen de rand: {edge or "geen"}', file=sys.stderr)
    for p, v in sorted(double.items()):
        print(f'  blz. {p}: ' + '; '.join(v), file=sys.stderr)


if __name__ == '__main__':
    main()
