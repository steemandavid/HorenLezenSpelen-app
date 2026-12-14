#!/usr/bin/env python3
"""Find the note heads on a (slightly skewed) photo of one staff system and compute their written pitch.

Helps converting a piece from a photo to .hls: the pitch of every head is measured against the staff
lines next to it, instead of read by eye. Rhythm, dots, slurs and articulation you still read yourself.

Usage: notescan.py IMAGE x0 y0 x1 y1 [--out VIZ.png]
Coordinates are fractions (0..1) of the auto-oriented image and enclose ONE system, staff lines included.
Output: one line per head, left to right: index, x, y (pixels in the original image), pitch, filled/hollow.
With --out, a picture with the indices drawn next to the heads.
Treble clef; the names are without key signature (C, not Cis/Bes): apply the key signature yourself.
"""
import sys
import numpy as np
from PIL import Image, ImageOps, ImageDraw
from scipy import ndimage

DIATONIC_DOWN = ['F5', 'E5', 'D5', 'C5', 'B4', 'A4', 'G4', 'F4', 'E4', 'D4', 'C4', 'B3', 'A3', 'G3', 'F3', 'E3', 'D3']
DIATONIC_UP = ['G5', 'A5', 'B5', 'C6', 'D6', 'E6', 'F6']


def name_of(step):
    if step >= 0:
        return DIATONIC_DOWN[step] if step < len(DIATONIC_DOWN) else f'below({step})'
    return DIATONIC_UP[-step - 1] if -step <= len(DIATONIC_UP) else f'above({step})'


def groups(rows):
    g = []
    for y in rows:
        if g and y - g[-1][-1] <= 2:
            g[-1].append(y)
        else:
            g.append([y])
    return [(gg[0] + gg[-1]) / 2 for gg in g]


def staff_lines(profile, thresh, near=None, spacing=None):
    """Five about equally spaced dark rows in a darkness profile: their y positions.
    With `near` (a y), take the staff whose middle line is the closest to it."""
    c = groups([i for i, v in enumerate(profile) if v > thresh])
    best = None
    for i in range(len(c) - 4):
        d = np.diff(c[i:i + 5])
        if d.min() < 14:
            continue
        if err_bad(d, spacing):
            continue
        score = abs(np.mean(c[i:i + 5]) - near) / max(1.0, np.mean(d)) if near is not None else (d.max() - d.min()) / min(d)
        if best is None or score < best[0]:
            best = (score, c[i:i + 5])
    return None if best is None else best[1]


def line_threshold(p):
    """Staff lines are the strongest, but faint, rows: a bit over half of the strongest row peaks."""
    peaks = [p[i] for i in range(1, len(p) - 1) if p[i] >= p[i - 1] and p[i] >= p[i + 1]]
    peaks = sorted(peaks, reverse=True)[:8]
    return 0.55 * float(np.median(peaks)) if peaks else 1e9


def err_bad(d, spacing):
    """The four gaps between the lines must be equal (and, if known, about the line spacing)."""
    if d.max() - d.min() > 0.22 * min(d):
        return True
    return spacing is not None and not (0.75 * spacing <= np.mean(d) <= 1.3 * spacing)


def fit_staff(dark, spacing):
    """Least-squares lines y = a x + b for the top and the bottom staff line, from strips where both are found."""
    pts_top, pts_bot = [], []
    step = max(30, int(spacing * 1.2))
    for x in range(90, dark.shape[1] - 90, step):
        p = ndimage.uniform_filter1d(dark[:, x - 90:x + 90].mean(axis=1), 3)
        L = staff_lines(p, line_threshold(p), spacing=spacing)
        if L:
            pts_top.append((x, L[0]))
            pts_bot.append((x, L[4]))
    if len(pts_top) < 3:
        return None, None
    fits = []
    for pts in (pts_top, pts_bot):
        pts = np.array(pts)
        for _ in range(4):  # drop strips where something else was taken for a line
            f = np.polyfit(pts[:, 0], pts[:, 1], 1)
            res = np.abs(pts[:, 1] - np.polyval(f, pts[:, 0]))
            keep = res < max(2.0, np.percentile(res, 50))
            if keep.all():
                break
            pts = pts[keep]
        fits.append(f)
    # second pass: in every strip look for the darkness peak close to the fitted line. With those many
    # points the paper's gentle curve shows: fit a parabola, dropping strips where something was misread
    for _ in range(3):
        for li in (0, 1):
            f = fits[li]
            pts = []
            for x in range(60, dark.shape[1] - 60, 30):
                p = ndimage.uniform_filter1d(dark[:, x - 45:x + 45].mean(axis=1), 3)
                y = np.polyval(f, x)
                lo, hi = int(y - 6), int(y + 7)
                if lo < 1 or hi >= len(p) - 1:
                    continue
                k = lo + int(np.argmax(p[lo:hi]))
                strong = np.median(np.sort(p)[-40:]) if p.size else 0
                if p[k] >= 0.6 * strong:
                    pts.append((x, k))
            if len(pts) < 12:
                continue
            pts = np.array(pts, dtype=float)
            deg = 2 if len(pts) >= 20 else 1
            for _it in range(4):
                f = np.polyfit(pts[:, 0], pts[:, 1], deg)
                res = np.abs(pts[:, 1] - np.polyval(f, pts[:, 0]))
                keep = res < max(1.8, np.percentile(res, 70))
                if keep.all() or keep.sum() < 12:
                    break
                pts = pts[keep]
            fits[li] = f
    return fits[0], fits[1]


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    out = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else None
    img = ImageOps.exif_transpose(Image.open(args[0])).convert('L')
    W, H = img.size
    x0, y0, x1, y1 = (float(v) for v in args[1:5])
    box = (int(x0 * W), int(y0 * H), int(x1 * W), int(y1 * H))
    g = np.array(img).astype(float)
    c = g[box[1]:box[3], box[0]:box[2]]
    bg = np.median(c)
    dark = np.clip(bg - c, 0, None)

    # staff line spacing: from the darkness profile of a strip in the middle of the crop
    spacing = None
    strips = list(range(0, c.shape[1] - 120, max(40, c.shape[1] // 12)))
    mid = c.shape[1] // 2  # the middle of the system first: the clef at the start confuses the search
    for s in sorted(strips, key=lambda v: abs(v - mid)):
        p = ndimage.uniform_filter1d(dark[:, s:s + 120].mean(axis=1), 3)
        L = staff_lines(p, line_threshold(p))
        if L:
            spacing = (L[4] - L[0]) / 4
            break
    if not spacing:
        sys.exit('geen notenbalk gevonden in dit kader')
    r = max(4, int(round(spacing * 0.30)))

    # note heads: close (fill hollow heads), erode (lines and stems disappear), keep round blobs
    disk = lambda k: (lambda y, x: x * x + y * y <= k * k)(*np.ogrid[-k:k + 1, -k:k + 1])
    mask = dark > 28  # staff lines are faint on a photo: low, or a head on a line falls apart in two
    closed = ndimage.binary_closing(mask, disk(max(3, r // 2)))
    eroded = ndimage.binary_erosion(closed, disk(r))
    lab, n = ndimage.label(eroded)
    min_area = np.pi * r * r * 0.3
    heads = []
    for i, sl in enumerate(ndimage.find_objects(lab), start=1):
        comp = lab[sl] == i
        area = comp.sum()
        if area < min_area:
            continue
        ys, xs = np.nonzero(comp)
        cy, cx = ys.mean() + sl[0].start, xs.mean() + sl[1].start
        # what is left of a head after erosion is round; a beam, a slur or a rest leaves a sliver
        yy, xx = np.nonzero(comp)
        cov = np.cov(np.vstack([xx, yy]))
        elong = float(np.sqrt(max(np.linalg.eigvalsh(cov)) / max(1e-6, min(np.linalg.eigvalsh(cov)))))
        if elong > 3.2:
            continue
        # a head is solid black ink (a pencil fingering or a slur is greyer or only a strip),
        # about as wide and tall as a head, and not bigger (letters of a title are)
        iy, ix = int(round(cy)), int(round(cx))
        patch = dark[iy - r:iy + r + 1, ix - r:ix + r + 1]
        yy, xx = np.ogrid[-r:r + 1, -r:r + 1]
        diskmask = xx * xx + yy * yy <= r * r
        inner_m = xx * xx + yy * yy <= (r * 0.6) ** 2
        if patch.shape != diskmask.shape:
            continue
        solid = (patch[diskmask] > 60).mean()
        pclosed = closed[iy - r:iy + r + 1, ix - r:ix + r + 1][diskmask].mean()
        hollow = (patch[inner_m] > 60).mean() < 0.6 and solid > 0.35 and pclosed > 0.95
        if solid < 0.92 and not hollow:
            continue
        w_head = (sl[1].stop - sl[1].start) + 2 * r
        h_head = (sl[0].stop - sl[0].start) + 2 * r
        if area > 260 or w_head > spacing * 1.75 or w_head < spacing * 0.95 or h_head < spacing * 0.72:
            continue
        heads.append(dict(cx=cx, cy=cy, hollow=bool(hollow), solid=float(solid), area=int(area)))

    # the staff lines are straight across the system (slightly skewed on a photo): find them where
    # they are clear and fit a straight line through the top and the bottom one
    top_fit, bot_fit = fit_staff(dark, spacing)
    for h in heads:
        cx, cy = h['cx'], h['cy']
        if top_fit is None:
            h.update(step=None, name='?')
            continue
        top = np.polyval(top_fit, cx)
        bot = np.polyval(bot_fit, cx)
        # the paper may curve a little: look for the top and the bottom line right next to the head
        xa, xb = int(max(0, cx - 50)), int(min(c.shape[1], cx + 50))
        p = ndimage.uniform_filter1d(dark[:, xa:xb].mean(axis=1), 3)
        strong = np.median(np.sort(p)[-40:]) if p.size else 0
        for which, y in (('top', top), ('bot', bot)):
            lo, hi = int(y - 6), int(y + 7)
            if lo < 1 or hi >= len(p) - 1:
                continue
            k = lo + int(np.argmax(p[lo:hi]))
            if p[k] >= 0.6 * strong:
                if which == 'top':
                    top = k
                else:
                    bot = k
        sp = (bot - top) / 4
        step = int(round((cy - top) / (sp / 2)))
        h.update(step=step, name=name_of(step), top=top, sp=sp)

    heads.sort(key=lambda h: h['cx'])
    last = None
    for i, h in enumerate(heads):
        y = box[1] + h['cy']
        flag = '' if h['step'] is not None and abs((y - (box[1] + h['top'])) / (h['sp'] / 2) - h['step']) < 0.25 else '  (tussen de lijnen?)'
        print(f"{i:3d} x={box[0] + h['cx']:6.0f} y={y:6.0f}  {'hollow ' if h['hollow'] else 'filled '} {h['name']:5s}{flag}")
    if out:
        vis = ImageOps.exif_transpose(Image.open(args[0])).convert('RGB')
        d = ImageDraw.Draw(vis)
        for i, h in enumerate(heads):
            x, y = box[0] + h['cx'], box[1] + h['cy']
            d.ellipse((x - spacing * 0.7, y - spacing * 0.55, x + spacing * 0.7, y + spacing * 0.55), outline=(220, 40, 40), width=3)
            d.text((x - 8, y - spacing * 2.1), str(i), fill=(200, 0, 0))
        vis.crop((box[0], int(box[1] - spacing * 2.6), box[2], int(box[3] + spacing * 1.5))).save(out)
        print('visualisatie:', out)


if __name__ == '__main__':
    main()
