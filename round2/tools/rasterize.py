"""Render every page of PDF decks to PNG (1280 x 720) and one contact sheet per deck.
Usage: python -I rasterize.py <out_dir> <pdf>...
Writes <out_dir>/orig/<id>/s-NN.png and <out_dir>/sheets/<id>.png (5 columns, 320 px thumbs)."""
import os, sys
import pymupdf as fitz
from PIL import Image

out = sys.argv[1]
for p in sys.argv[2:]:
    did = os.path.splitext(os.path.basename(p))[0]
    od = os.path.join(out, 'orig', did)
    os.makedirs(od, exist_ok=True)
    d = fitz.open(p)
    thumbs = []
    for i, pg in enumerate(d, 1):
        fn = os.path.join(od, f's-{i:02d}.png')
        if not os.path.exists(fn):
            pix = pg.get_pixmap(matrix=fitz.Matrix(1280 / pg.rect.width, 1280 / pg.rect.width), alpha=False)
            pix.save(fn)
        im = Image.open(fn).convert('RGB')
        im.thumbnail((320, 180))
        thumbs.append(im)
    cols = 5
    rows = (len(thumbs) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * 326 + 6, rows * 186 + 6), 'white')
    for k, t in enumerate(thumbs):
        sheet.paste(t, (6 + (k % cols) * 326, 6 + (k // cols) * 186))
    os.makedirs(os.path.join(out, 'sheets'), exist_ok=True)
    sheet.save(os.path.join(out, 'sheets', did + '.png'))
    print('ok', did, len(thumbs), flush=True)
