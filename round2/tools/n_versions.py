"""0.37.0 against 0.37.1 for the rr1 decks: PowerPoint picture vs PowerPoint picture, preview vs preview, and the
exported .pptx parts (byte-equal or not, ignoring docProps).
Usage: n_versions.py <run dir> <inputs dir> <out.json>"""
import json
import os
import sys
import zipfile

import numpy as np
from PIL import Image, ImageFilter

run, inp, out = sys.argv[1:4]


def g(p):
    im = Image.open(p).convert('L').resize((1280, 720), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.0))
    return np.asarray(im, dtype=np.int16)


def sc(a, b):
    d = np.abs(g(a) - g(b))
    return round(float(d.mean()), 3), round(float((d > 24).mean()), 4)


res = {}
for i in range(1, 18):
    D = 'D%02d' % i
    a, b = f'rr1-0370-{D}', f'rr1-0371-{D}'
    za, zb = zipfile.ZipFile(os.path.join(inp, a, a + '.pptx')), zipfile.ZipFile(os.path.join(inp, b, b + '.pptx'))
    na, nb = set(za.namelist()), set(zb.namelist())
    diff = sorted(n for n in na & nb if not n.startswith('docProps') and za.read(n) != zb.read(n))
    only = sorted((na ^ nb))
    pa = os.path.join(run, 'files', a.lower() + '~default', 'slides')
    pb = os.path.join(run, 'files', b.lower() + '~default', 'slides')
    slides = []
    for f in sorted(os.listdir(pa)):
        n = int(f.split('-')[1].split('.')[0])
        pp = sc(os.path.join(pa, f), os.path.join(pb, f))
        pv = sc(os.path.join(inp, a, 'preview', f's-{n}.png'), os.path.join(inp, b, 'preview', f's-{n}.png'))
        slides.append({'n': n, 'powerpoint': pp, 'preview': pv})
    res[D] = {'partsDiffer': diff, 'partsOnlyInOne': only, 'slides': slides}
    print(D, 'parts differ', diff[:6], len(diff), 'ppt max', max(s['powerpoint'][0] for s in slides), 'preview max', max(s['preview'][0] for s in slides))
json.dump(res, open(out, 'w', encoding='utf8'), indent=1)
