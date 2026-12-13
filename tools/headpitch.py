"""Pilot helper: compute written pitch of note heads on a (skewed) photo.
Usage: headpitch.py IMAGE  sys_y0 sys_y1  x,y [x,y ...]
x,y = approximate head centre in the auto-oriented original image."""
import sys, numpy as np
from PIL import Image, ImageOps
STEPS = ['F5','E5','D5','C5','B4','A4','G4','F4','E4','D4','C4','B3','A3','G3']
STEPS_UP = ['G5','F5']
img = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert('L')
a = np.array(img).astype(float)
y0, y1 = int(sys.argv[2]), int(sys.argv[3])

def staff_at(x):
    """Return 5 line y positions at column x (search neighbouring columns)."""
    for dx in range(0, 200, 7):
        for xx in (x - dx, x + dx):
            col = a[y0:y1, xx-2:xx+2].mean(axis=1); bg = np.median(col)
            dark = [y0+i for i, v in enumerate(col) if v < bg-35]
            g = []
            for y in dark:
                if g and y-g[-1][-1] <= 2: g[-1].append(y)
                else: g.append([y])
            c = [(gg[0]+gg[-1])/2 for gg in g if len(gg) <= 7]
            # find 5 equally spaced
            for i in range(len(c)-4):
                d = np.diff(c[i:i+5])
                if d.min() > 18 and d.max()-d.min() < 5:
                    return c[i:i+5], xx
    return None, None

for pt in sys.argv[4:]:
    x, y = map(int, pt.split(','))
    L, used = staff_at(x)
    if L is None: print(pt, 'no staff'); continue
    # refine head centroid: dark pixels in window, excluding staff-line rows
    w = a[y-22:y+22, x-22:x+22]
    mask = w < np.median(a[y0:y1, x-60:x+60]) - 60
    ys, xs = np.nonzero(mask)
    cy = y-22+ys.mean() if len(ys) else y
    sp = (L[4]-L[0])/4
    step = round((cy - L[0])/(sp/2))
    name = STEPS[step] if 0 <= step < len(STEPS) else ('above' if step < 0 else 'below')
    print(f'{pt:>12} head_y={cy:7.1f} top={L[0]:.0f} sp={sp:.1f} step={step:3d} -> {name}')
