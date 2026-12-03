"""Neutral line-art placeholder: a pale vertical strip with a few generic black strokes on transparency.
usage: rcx_lineart.py out.png w h #strip [#bg|none]"""
import sys, math
from PIL import Image, ImageDraw
out, w, h, strip = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
bg = sys.argv[5] if len(sys.argv) > 5 else 'none'
def rgb(s): s = s.lstrip('#'); return tuple(int(s[i:i+2], 16) for i in (0, 2, 4))
im = Image.new('RGBA', (w, h), (0, 0, 0, 0) if bg == 'none' else rgb(bg) + (255,))
d = ImageDraw.Draw(im)
d.rectangle([int(w*0.42), int(h*0.05), int(w*0.66), int(h*0.95)], fill=rgb(strip) + (255,))
lw = max(3, w // 90)
for k in range(4):
    pts = [(w*0.08 + i*w*0.02, h*(0.55 + 0.05*k) + math.sin(i/3.0)*h*0.04 - i*h*0.01) for i in range(20)]
    d.line(pts, fill=(15, 15, 15, 255), width=lw, joint='curve')
d.arc([int(w*0.25), int(h*0.15), int(w*0.75), int(h*0.65)], 200, 340, fill=(15, 15, 15, 255), width=lw)
d.ellipse([int(w*0.47), int(h*0.80), int(w*0.53), int(h*0.85)], outline=(15, 15, 15, 255), width=lw)
im.save(out)
