#!/usr/bin/env python3
"""Sheets to check a converted piece against the scan: every staff of the book right above the same staff of
the app. Usage: compare_sheets.py deel3 [ID ...] -> content/work/review/<deel>/<id>-N.png (+ whole page pNNN.jpg)"""
import glob, json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from scanpipe import find_staves
SCANS = '/storage/fileshare/trompet-scans'
W = 1800


def fit(im): return im.resize((W, max(1, round(im.height * W / im.width))), Image.LANCZOS)


def strips(im, bands, top, bottom, frac=0.62):
    out = []
    for i, (a, b) in enumerate(bands):
        t = top if i == 0 else round(bands[i - 1][1] + (a - bands[i - 1][1]) * (1 - frac) - 0)
        e = bottom if i == len(bands) - 1 else round(b + (bands[i + 1][0] - b) * frac)
        out.append(im.crop((0, max(0, t), im.width, min(im.height, e))))
    return out


def main():
    deel = sys.argv[1]; ids = sys.argv[2:]
    out = os.path.join(ROOT, 'content/work/review', deel); os.makedirs(out + '/render', exist_ok=True)
    src = [f for f in sorted(glob.glob(os.path.join(ROOT, 'content', deel, 'src', '*.hls'))) if not ids or os.path.basename(f)[:-4] in ids]
    pre = '' if deel == 'deel1' else f'd{deel[4:]}-'
    import hls2musicxml
    for f in src:
        open(f'{out}/render/{pre}{os.path.basename(f)[:-4]}.musicxml', 'w', encoding='utf-8').write(hls2musicxml.compile_piece(f)[1])
    subprocess.run(['node', os.path.join(ROOT, 'tools/compare_sheets.mjs'), out + '/render', *[f'{out}/render/{pre}{os.path.basename(f)[:-4]}.musicxml' for f in src]], check=True, stdout=subprocess.DEVNULL)
    pages = {}
    for f in src:
        b = os.path.basename(f)[:-4]
        page = next((int(l.split(':')[1]) for l in open(f) if l.startswith('page:')), 0)
        if not page: print(b, 'geen bladzijde'); continue
        if page not in pages:
            im = Image.open(f'{SCANS}/{deel}/p{page:03d}.tif').convert('L'); im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
            pages[page] = im; p = im.copy(); p.thumbnail((1500, 2000)); p.save(f'{out}/p{page:03d}.jpg', quality=85)
        im = pages[page]
        r = Image.open(f'{out}/render/{pre}{b}.png').convert('L')
        cj = os.path.join(ROOT, 'content/work', deel, f'p{page:03d}', 'crops.json')
        it = None
        if os.path.exists(cj): c = json.load(open(cj)); it = next((x for x in c['items'] if x.get('id') == b), None)
        for old in glob.glob(f'{out}/{b}-*.png'): os.remove(old)
        if not it: fit(r).save(f'{out}/{b}-0.png'); print(b, 'enkel weergave (geen uitsnede)'); continue
        big = [s for s in c['staves'] if s[1] - s[0] > 60 and s[0] >= it['top'] and s[1] <= it['bottom']]
        rb = [s for s in find_staves(np.asarray(r)) if s[1] - s[0] > 25]
        if big and len(big) == len(rb):
            A, B = strips(im, big, it['top'], it['bottom']), strips(r, rb, 0, r.height); note = 'per balk'
        else: A, B = [im.crop((0, it['top'], im.width, it['bottom']))], [r]; note = f'niet per balk ({len(big)}/{len(rb)})'
        rows = []
        for i, (x, y) in enumerate(zip(A, B)):
            x, y = fit(x), fit(y); rows.append(('BOEK', x, y))
        sheet, h, n = [], 0, 0
        def flush():
            nonlocal sheet, h, n
            if not sheet: return
            S = Image.new('L', (W, h), 255); y = 0; d = ImageDraw.Draw(S)
            for lab, x, z in sheet:
                S.paste(x, (0, y)); d.text((4, y + 2), 'BOEK', fill=0, font_size=26); y += x.height
                S.paste(z, (0, y)); d.text((4, y + 2), 'APP', fill=0, font_size=26); y += z.height
                d.rectangle((0, y, W, y + 8), fill=0); y += 12
            S.save(f'{out}/{b}-{n}.png'); sheet, h = [], 0; n += 1
        for row in rows:
            hh = row[1].height + row[2].height + 12
            if h and h + hh > 1900: flush()
            sheet.append(row); h += hh
        flush(); print(b, note, n, 'bladen')


if __name__ == '__main__': main()
