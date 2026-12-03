"""Contact sheets of OPF renders, in the style of out/sheets/ (4 across, 400 x 225 thumbnails, 8 px gaps, #3c3c3c),
with a label strip over each row. Multi-slide groups: one row per deck (its first 4 slides), 10 decks per sheet.
Single-slide groups (layouts, starter): 4 decks per row, labelled per thumbnail.

Usage: python -I tools/sheets_opf.py <png-root> <out-dir>
"""
import collections
import os
import re
import sys

from PIL import Image, ImageDraw, ImageFont

TW, TH, GAP, LABEL = 400, 225, 8, 22
BG = (60, 60, 60)


def font():
    for p in ("/System/Library/Fonts/Supplemental/Arial.ttf", "/System/Library/Fonts/Helvetica.ttc"):
        if os.path.exists(p):
            return ImageFont.truetype(p, 14)
    return ImageFont.load_default()


def decks_in(folder):
    decks = collections.OrderedDict()
    for f in sorted(os.listdir(folder)):
        if not f.endswith(".png"):
            continue
        m = re.match(r"^(.*)-(\d+)\.png$", f)
        slug, n = (m.group(1), int(m.group(2))) if m else (f[:-4], 1)
        decks.setdefault(slug, []).append((n, os.path.join(folder, f)))
    for k in decks:
        decks[k].sort()
    return decks


def thumb(path):
    im = Image.open(path).convert("RGB")
    return im.resize((TW, TH), Image.LANCZOS)


def sheet(rows, out, fnt):
    """rows: list of (label_or_None, [(label, path)])"""
    w = 4 * TW + 5 * GAP
    h = GAP + len(rows) * (LABEL + TH + GAP)
    canvas = Image.new("RGB", (w, h), BG)
    d = ImageDraw.Draw(canvas)
    y = GAP
    for row_label, cells in rows:
        if row_label:
            d.text((GAP, y + 3), row_label, fill=(235, 235, 235), font=fnt)
        for i, (cell_label, path) in enumerate(cells[:4]):
            x = GAP + i * (TW + GAP)
            if cell_label:
                d.text((x, y + 3), cell_label, fill=(235, 235, 235), font=fnt)
            canvas.paste(thumb(path), (x, y + LABEL))
        y += LABEL + TH + GAP
    canvas.save(out, optimize=True)


def main():
    root, outdir = sys.argv[1], sys.argv[2]
    os.makedirs(outdir, exist_ok=True)
    fnt = font()
    index = []
    for group in sorted(os.listdir(root)):
        folder = os.path.join(root, group)
        if not os.path.isdir(folder):
            continue
        decks = decks_in(folder)
        single = all(len(v) == 1 for v in decks.values())
        if single:
            cells = [(slug, v[0][1]) for slug, v in decks.items()]
            rows = [(None, cells[i:i + 4]) for i in range(0, len(cells), 4)]
            per = 10
        else:
            rows = [("%s  (%d slides)" % (slug, len(v)), [(None, p) for _, p in v[:4]]) for slug, v in decks.items()]
            per = 10
        for k in range(0, len(rows), per):
            name = "%s-%02d.png" % (group, k // per + 1)
            sheet(rows[k:k + per], os.path.join(outdir, name), fnt)
            index.append((name, len(rows[k:k + per])))
    with open(os.path.join(outdir, "index.txt"), "w") as f:
        for name, n in index:
            f.write("%s\t%d rows\n" % (name, n))
    print("%d sheets" % len(index))


if __name__ == "__main__":
    main()
