"""Comparison sheets. Usage: python -I compare.py <proof2_dir>
compare/<nn>-<slide>.png: the default and the six themes side by side for one slide, labeled;
overview-<theme>.png: one 5 x 2 sheet per deck."""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

P = sys.argv[1]
FONT = "C:/opf-work/decks-study/opf0371/node_modules/@openpresentation/opf-render/fonts/red-hat-text/RedHatText_700Bold.ttf"
f = ImageFont.truetype(FONT, 26)
fs = ImageFont.truetype(FONT, 20)
DECKS = ["default", "studio", "duet", "night", "gazette", "plain", "tonal"]
NAMES = ["cover", "agenda", "section", "statement", "rows", "cards", "chart", "metrics", "picture", "closing"]
BG = "#262626"


def load(d, n):
    p = f"{P}/render/{d}/s-{n:02d}.png"
    return Image.open(p).convert("RGB") if os.path.exists(p) else None


os.makedirs(f"{P}/compare", exist_ok=True)
W, H, G = 640, 360, 14
for n, name in enumerate(NAMES, 1):
    cols = 4
    rows = 2
    im = Image.new("RGB", (cols * W + (cols + 1) * G, 52 + rows * (H + 40) + G), BG)
    d = ImageDraw.Draw(im)
    d.text((G, 12), f"Slide {n}: {name}  (OPF 0.37.1, records only)", font=f, fill="white")
    for i, deck in enumerate(DECKS):
        x = G + (i % cols) * (W + G)
        y = 52 + (i // cols) * (H + 40)
        d.text((x, y + 4), deck if deck != "default" else "default (no design)", font=fs, fill="#e0e0e0")
        s = load(deck, n)
        if s:
            im.paste(s.resize((W, H), Image.LANCZOS), (x, y + 32))
    im.save(f"{P}/compare/{n:02d}-{name}.png")
for deck in DECKS:
    w, h = 560, 315
    im = Image.new("RGB", (5 * w + 6 * 12, 2 * h + 3 * 12 + 44), BG)
    d = ImageDraw.Draw(im)
    d.text((12, 10), f"{deck}: Tessel Cove 2026, ten slides (OPF 0.37.1, records only)", font=f, fill="white")
    for n in range(1, 11):
        s = load(deck, n)
        if s:
            im.paste(s.resize((w, h), Image.LANCZOS), (12 + ((n - 1) % 5) * (w + 12), 44 + ((n - 1) // 5) * (h + 12)))
    im.save(f"{P}/overview-{deck}.png")
print("ok")
