"""Comparison sheets. Usage: python -I compare.py <proof_dir>
compare/slide-N.png: variant 0 | A | B side by side, labeled; compare/overview-<v>.png: 2x4 grid per variant."""
import sys, os
from PIL import Image, ImageDraw, ImageFont
P = sys.argv[1]
FONT = "~/opf-work/opf-decks-study/opf037/node_modules/@openpresentation/opf-render/fonts/red-hat-text/RedHatText_700Bold.ttf"
f = ImageFont.truetype(FONT, 22); fs = ImageFont.truetype(FONT, 18)
LABEL = {"0": "0  untouched defaults", "A": "A  intended means (theme, schemes, layouts)", "B": "B  best today (plus overlays)"}
NAMES = ["cover", "big number", "picture + text", "card grid", "chart", "timeline", "table", "closing"]
def load(v, n):
    p = f"{P}/render/{v}/s-{n}.png"
    return Image.open(p).convert("RGB") if os.path.exists(p) else None
W, H = 800, 450
os.makedirs(f"{P}/compare", exist_ok=True)
for n in range(1, 9):
    im = Image.new("RGB", (3 * W + 4 * 16, H + 70), "#2a2a2a"); d = ImageDraw.Draw(im)
    d.text((16, 10), f"Slide {n}: {NAMES[n-1]}", font=f, fill="white")
    for i, v in enumerate("0AB"):
        x = 16 + i * (W + 16)
        d.text((x, 42), LABEL[v], font=fs, fill="#dddddd")
        s = load(v, n)
        if s: im.paste(s.resize((W, H), Image.LANCZOS), (x, 66 - 2))
        else: d.text((x + 20, 200), "(not rendered)", font=f, fill="#888")
    im.save(f"{P}/compare/slide-{n}.png")
for v in "0AB":
    w, h = 640, 360
    im = Image.new("RGB", (4 * w + 5 * 12, 2 * h + 3 * 12 + 40), "#2a2a2a"); d = ImageDraw.Draw(im)
    d.text((12, 8), "Variant " + LABEL[v], font=f, fill="white")
    for n in range(1, 9):
        s = load(v, n)
        if not s: continue
        im.paste(s.resize((w, h), Image.LANCZOS), (12 + ((n-1) % 4) * (w + 12), 40 + ((n-1) // 4) * (h + 12)))
    im.save(f"{P}/compare/overview-{v}.png")
print("ok")
