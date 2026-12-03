# Transparent PNG with a neutral head-and-shoulders silhouette (placeholder for a cut-out person photo).
# usage: rx_silhouette.py out.png width height #color
import sys
from PIL import Image, ImageDraw
out, w, h, c = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4].lstrip('#')
col = tuple(int(c[i:i+2], 16) for i in (0, 2, 4)) + (255,)
im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
d.ellipse([w*0.32, h*0.03, w*0.68, h*0.33], fill=col)
d.rounded_rectangle([w*0.12, h*0.36, w*0.88, h*1.1], radius=int(w*0.25), fill=col)
im.save(out)
