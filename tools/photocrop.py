#!/usr/bin/env python3
"""Crop a region of a photo of the book to read the notation: photocrop.py IMAGE x0 y0 x1 y1 OUT [SCALE]

x0 y0 x1 y1 are fractions (0..1) of the auto-oriented image. SCALE enlarges the crop (default: as large
as 2000 px wide allows, at least 1). Use it to read rhythm, dots, slurs and signs yourself; the pitches
come from notescan.py.
"""
import sys
from PIL import Image, ImageOps, ImageFilter

img = ImageOps.exif_transpose(Image.open(sys.argv[1]))
W, H = img.size
x0, y0, x1, y1 = (float(v) for v in sys.argv[2:6])
c = img.crop((int(x0 * W), int(y0 * H), int(x1 * W), int(y1 * H)))
k = float(sys.argv[7]) if len(sys.argv) > 7 else 2000 / c.width
k = max(k, 2000 / c.width if len(sys.argv) <= 7 else k)
if c.width * k > 2000:
    k = 2000 / c.width
c = c.resize((max(1, int(c.width * k)), max(1, int(c.height * k))), Image.BICUBIC).filter(ImageFilter.UnsharpMask(radius=2, percent=80))
c.save(sys.argv[6])
print(sys.argv[6], c.size, 'vanuit een afbeelding van', W, 'x', H)
