"""For each scored pair: the whole-picture shift (dx, dy within +-R px at 1280 x 720) that minimizes the blurred-grayscale
MAD, and the MAD after that shift (border of R px excluded in both). Tells a uniform offset from a real difference.
Usage: n2_shift.py <pairs.json> <out.json> [R=6]"""
import json, sys
import numpy as np
from PIL import Image, ImageFilter
pairs, out = sys.argv[1:3]; R = int(sys.argv[3]) if len(sys.argv) > 3 else 6
def g(p):
    return np.asarray(Image.open(p).convert('L').resize((1280, 720), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.0)), dtype=np.int16)
res = {}
for d in json.load(open(pairs, encoding='utf8')):
    rows = []
    for s in d['slides']:
        a, b = g(s['left']), g(s['right'])
        A = a[R:-R, R:-R]
        base = float(np.abs(A - b[R:-R, R:-R]).mean())
        best = (base, 0, 0)
        for dy in range(-R, R + 1):
            for dx in range(-R, R + 1):
                B = b[R + dy:720 - R + dy, R + dx:1280 - R + dx]
                m = float(np.abs(A - B).mean())
                if m < best[0]: best = (m, dx, dy)
        rows.append({'n': s['n'], 'orig': s.get('orig'), 'madCore': round(base, 3), 'bestShift': [best[1], best[2]], 'madShifted': round(best[0], 3)})
    res[d['name']] = rows
json.dump(res, open(out, 'w', encoding='utf8'), indent=1)
import collections
c = collections.Counter(tuple(r['bestShift']) for v in res.values() for r in v)
print('best shifts', c.most_common(8))
allr = [r for v in res.values() for r in v]
print('median madCore', np.median([r['madCore'] for r in allr]), 'median madShifted', np.median([r['madShifted'] for r in allr]))
