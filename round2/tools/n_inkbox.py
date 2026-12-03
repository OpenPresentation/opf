"""Ink bounding box (dark pixels < 128) of a region in pictures resized to 1920 x 1080.
Usage: n_inkbox.py x0 y0 x1 y1 (fractions) <png>..."""
import sys
import numpy as np
from PIL import Image
x0, y0, x1, y1 = [float(v) for v in sys.argv[1:5]]
for p in sys.argv[5:]:
    im = np.asarray(Image.open(p).convert('L').resize((1920, 1080)))
    X0, Y0, X1, Y1 = int(x0 * 1920), int(y0 * 1080), int(x1 * 1920), int(y1 * 1080)
    sub = im[Y0:Y1, X0:X1] < 128
    ys = np.where(sub.any(1))[0]; xs = np.where(sub.any(0))[0]
    if len(ys) == 0:
        print(p, None); continue
    print(p.split('/')[-1], 'x', xs.min() + X0, 'y', ys.min() + Y0, 'w', xs.max() - xs.min() + 1, 'h', ys.max() - ys.min() + 1)
