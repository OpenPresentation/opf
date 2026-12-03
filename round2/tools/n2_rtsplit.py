"""Split round-trip changes into importer effects and PowerPoint effects: per slide, the MAD of the original preview
against the render of the PowerPoint copy's import (rt), against the render of OPF's own export imported (ctl), and of
those two renders against each other (rtVsCtl). Uses the pairs file for the rt side; the control render is
<control dir>/<deck>/png-assets. Usage: n2_rtsplit.py <pairs-rt-l.json> <control dir> <out.json>"""
import glob, json, os, re, sys
import numpy as np
from PIL import Image, ImageFilter
pairs, ctl, out = sys.argv[1:4]
def g(p):
    return np.asarray(Image.open(p).convert('L').resize((1280, 720), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.0)), dtype=np.int16)
def mad(a, b):
    return round(float(np.abs(a - b).mean()), 3)
def pngs(folder):
    o = {}
    for f in glob.glob(os.path.join(folder, 's*.png')):
        m = re.search(r's-(\d+)\.png$', f)
        if m: o[int(m.group(1))] = f
        elif os.path.basename(f) == 's.png': o[1] = f
    return o
res = {}; cls = {'same': 0, 'importer': 0, 'powerpoint': 0, 'both': 0}
for d in json.load(open(pairs, encoding='utf8')):
    cp = pngs(os.path.join(ctl, d['name'], 'png-assets'))
    for s in d['slides']:
        L, R = g(s['left']), g(s['right'])
        C = g(cp[s['renderedAs']]) if s['renderedAs'] in cp else None
        e = {'rt': mad(L, R), 'ctl': mad(L, C) if C is not None else None, 'rtVsCtl': mad(R, C) if C is not None else None}
        if e['rt'] <= 1: c = 'same'
        elif e['rtVsCtl'] is not None and e['rtVsCtl'] <= 1: c = 'importer'
        elif e['ctl'] is not None and e['ctl'] <= 1: c = 'powerpoint'
        else: c = 'both'
        e['class'] = c; cls[c] += 1
        res[s['title']] = e
json.dump({'classes': cls, 'slides': res}, open(out, 'w', encoding='utf8'), indent=1)
print(cls)
for k, v in res.items():
    if v['class'] in ('powerpoint', 'both'): print(k, v)
