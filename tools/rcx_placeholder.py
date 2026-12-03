"""Neutral placeholder picture: soft two-color gradient with a few blurred blobs.
usage: rcx_placeholder.py out.png width height #top #bottom [#blob ...] [--shape]"""
import sys, random
from PIL import Image, ImageDraw, ImageFilter
out, w, h, c1, c2 = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]
blobs = [a for a in sys.argv[6:] if a.startswith('#')]
def rgb(s): s=s.lstrip('#'); return tuple(int(s[i:i+2],16) for i in (0,2,4))
a, b = rgb(c1), rgb(c2)
im = Image.new('RGB', (w, h))
px = im.load()
for y in range(h):
    t = y / max(1, h - 1)
    col = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
    for x in range(w):
        px[x, y] = col
random.seed(out)
layer = Image.new('RGBA', (w, h), (0, 0, 0, 0))
d = ImageDraw.Draw(layer)
for c in blobs:
    for _ in range(2):
        r = random.randint(min(w, h) // 6, min(w, h) // 3)
        cx, cy = random.randint(0, w), random.randint(0, h)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=rgb(c) + (150,))
layer = layer.filter(ImageFilter.GaussianBlur(min(w, h) // 10))
im.paste(layer, (0, 0), layer)
im.save(out)
