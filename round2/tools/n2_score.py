"""(n2: as n_score.py, but uses a per-slide "title" from n2_relabel.py for the sheet label and keeps "orig".)
Score PowerPoint's slide pictures against OPF's previews and write labeled side-by-side sheets.

Usage: n2_score.py <pairs.json> <sheets dir> <scores.json> <left label> <right label>
pairs.json: [{"name": deck name, "slides": [{"n": 1, "left": png, "right": png}, ...]}, ...]
Per slide: both pictures resized to 1280 x 720, grayscale, Gaussian blur radius 1.0;
mad = mean absolute difference (0-255), share24 = share of pixels whose difference is above 24 levels.
Sheets: <sheets dir>/<name>/s-NN.png, both sides at 960 x 540 with a label bar inside the image.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1280, 720
SW, SH = 960, 540
BAR = 44


def font(size):
    for f in ('C:/Windows/Fonts/arial.ttf', 'C:/Windows/Fonts/segoeui.ttf'):
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


F = font(22)


def load(p):
    im = Image.open(p).convert('RGB')
    return im.resize((W, H), Image.LANCZOS)


def score(a, b):
    ga = np.asarray(a.convert('L').filter(ImageFilter.GaussianBlur(1.0)), dtype=np.int16)
    gb = np.asarray(b.convert('L').filter(ImageFilter.GaussianBlur(1.0)), dtype=np.int16)
    d = np.abs(ga - gb)
    return round(float(d.mean()), 3), round(float((d > 24).mean()), 4)


def sheet(a, b, label_l, label_r, title, out):
    im = Image.new('RGB', (SW * 2 + 30, SH + BAR + 20), (255, 255, 255))
    dr = ImageDraw.Draw(im)
    im.paste(a.resize((SW, SH), Image.LANCZOS), (10, BAR + 10))
    im.paste(b.resize((SW, SH), Image.LANCZOS), (SW + 20, BAR + 10))
    dr.rectangle([0, 0, im.width, BAR], fill=(30, 30, 30))
    dr.text((14, 10), f'{label_l}  |  {title}', fill=(255, 255, 255), font=F)
    dr.text((SW + 24, 10), f'{label_r}  |  {title}', fill=(255, 255, 255), font=F)
    dr.rectangle([10, BAR + 10, 10 + SW - 1, BAR + 10 + SH - 1], outline=(120, 120, 120))
    dr.rectangle([SW + 20, BAR + 10, SW + 20 + SW - 1, BAR + 10 + SH - 1], outline=(120, 120, 120))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im.save(out, optimize=True)


def main():
    pairs_file, sheets, scores_file, label_l, label_r = sys.argv[1:6]
    pairs = json.load(open(pairs_file, encoding='utf8'))
    result = {}
    for deck in pairs:
        rows = []
        for s in deck['slides']:
            if not (s.get('left') and s.get('right') and os.path.exists(s['left']) and os.path.exists(s['right'])):
                rows.append({'n': s['n'], 'mad': None, 'share24': None, 'note': 'no pair'})
                continue
            a, b = load(s['left']), load(s['right'])
            mad, share = score(a, b)
            out = os.path.join(sheets, deck.get('id', deck['name']), 's-%02d.png' % (s.get('orig') or s['n']))
            sheet(a, b, label_l, label_r, s.get('title') or f"{deck.get('label', deck['name'])} s-{s['n']:02d}", out)
            rows.append({'n': s['n'], 'mad': mad, 'share24': share, 'orig': s.get('orig'), 'sheet': out.replace('\\', '/')})
        result[deck['name']] = rows
        print(deck['name'], ' '.join('%s' % r['mad'] for r in rows), flush=True)
    json.dump(result, open(scores_file, 'w', encoding='utf8'), indent=1)


main()
