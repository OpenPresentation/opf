# Make a neutral placeholder picture: a soft vertical/diagonal gradient with a faint blob.
# usage: rx_placeholder.py out.png width height #top #bottom [#blob]
import sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
out, w, h, c1, c2 = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]
blob = sys.argv[6] if len(sys.argv) > 6 else None
def rgb(c): c = c.lstrip('#'); return np.array([int(c[i:i+2], 16) for i in (0, 2, 4)], float)
a, b = rgb(c1), rgb(c2)
yy, xx = np.mgrid[0:h, 0:w]
t = (yy / max(h-1,1)) * 0.7 + (xx / max(w-1,1)) * 0.3
img = (a[None, None, :] * (1 - t[..., None]) + b[None, None, :] * t[..., None]).clip(0, 255).astype('uint8')
im = Image.fromarray(img, 'RGB')
if blob:
    layer = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    bc = tuple(int(x) for x in rgb(blob))
    d.ellipse([w*0.3, h*0.25, w*0.7, h*0.95], fill=bc + (170,))
    layer = layer.filter(ImageFilter.GaussianBlur(min(w, h) / 12))
    im = Image.alpha_composite(im.convert('RGBA'), layer).convert('RGB')
im.save(out)
