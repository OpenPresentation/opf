"""Make 640 x 360 copies of every page picture. Usage: python -I halfsize.py <px_dir>"""
import os, sys
from PIL import Image

px = sys.argv[1]
n = 0
for did in sorted(os.listdir(os.path.join(px, 'orig'))):
    src = os.path.join(px, 'orig', did)
    dst = os.path.join(px, 'half', did)
    os.makedirs(dst, exist_ok=True)
    for f in sorted(os.listdir(src)):
        im = Image.open(os.path.join(src, f)).convert('RGB')
        im.resize((640, 360), Image.LANCZOS).save(os.path.join(dst, f), optimize=True)
        n += 1
print(n)
