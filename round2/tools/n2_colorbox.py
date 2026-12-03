"""Bounding box of pixels near a color (max channel difference <= tol) in a region, pictures resized to 1920 x 1080.
Usage: n2_colorbox.py <hex color> <tol> x0 y0 x1 y1 (fractions) <png>..."""
import sys
import numpy as np
from PIL import Image
col = np.array([int(sys.argv[1][i:i + 2], 16) for i in (0, 2, 4)]); tol = int(sys.argv[2])
x0, y0, x1, y1 = [float(v) for v in sys.argv[3:7]]
for p in sys.argv[7:]:
    im = np.asarray(Image.open(p).convert('RGB').resize((1920, 1080)), dtype=np.int16)
    X0, Y0, X1, Y1 = int(x0 * 1920), int(y0 * 1080), int(x1 * 1920), int(y1 * 1080)
    m = (np.abs(im[Y0:Y1, X0:X1] - col).max(2) <= tol)
    ys = np.where(m.any(1))[0]; xs = np.where(m.any(0))[0]
    if len(ys) == 0:
        print(p, None); continue
    print(p.split('/')[-3] if 'slides' in p else p.split('/')[-3], 'x', xs.min() + X0, 'y', ys.min() + Y0, 'w', xs.max() - xs.min() + 1, 'h', ys.max() - ys.min() + 1)
