# usage: d456_placeholder.py out.png width height top_hex bottom_hex [style]
# Neutral placeholder picture: a soft vertical gradient with a faint radial light spot. No content from any deck.
import sys
import numpy as np
from PIL import Image
out, w, h, top, bot = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]
style = sys.argv[6] if len(sys.argv) > 6 else 'grad'
def rgb(hx): hx = hx.lstrip('#'); return np.array([int(hx[i:i+2], 16) for i in (0, 2, 4)], float)
t, b = rgb(top), rgb(bot)
y = np.linspace(0, 1, h)[:, None, None]
img = t * (1 - y) + b * y
img = np.broadcast_to(img, (h, w, 3)).copy()
if style == 'spot':
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.sqrt(((xx - w * 0.4) / w) ** 2 + ((yy - h * 0.35) / h) ** 2)
    img += (np.clip(0.5 - d, 0, 1) * 60)[:, :, None]
img = np.clip(img, 0, 255).astype('uint8')
Image.fromarray(img).save(out)
# cutout style: neutral bust silhouette (head ellipse + shoulders) on a transparent background
if style == 'cutout':
    from PIL import ImageDraw
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    c1 = tuple(int(v) for v in t) + (255,); c2 = tuple(int(v) for v in b) + (255,)
    dr.rounded_rectangle([int(w * 0.0), int(h * 0.5), int(w * 0.98), h + 40], radius=int(w * 0.25), fill=c2)
    dr.ellipse([int(w * 0.2), int(h * 0.05), int(w * 0.65), int(h * 0.5)], fill=c1)
    im.save(out)
# cutout-bg style: flat background (top color) with a neutral bust silhouette (bottom color)
if style == 'cutout-bg':
    from PIL import ImageDraw
    im = Image.new('RGB', (w, h), tuple(int(v) for v in t))
    dr = ImageDraw.Draw(im)
    c2 = tuple(int(v) for v in b)
    dr.rounded_rectangle([int(w * 0.18), int(h * 0.58), int(w * 0.86), h + 40], radius=int(w * 0.18), fill=c2)
    dr.ellipse([int(w * 0.33), int(h * 0.14), int(w * 0.68), int(h * 0.56)], fill=tuple(min(255, int(v) + 40) for v in b))
    im.save(out)
