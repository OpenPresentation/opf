"""Assemble the two final report Markdown files from the reviewed drafts and the supervisor's sections.
usage: python -I assemble_reports.py <study-root>"""
import sys, re, os, json
from PIL import Image
root = sys.argv[1]
R = lambda p: open(os.path.join(root, p), encoding="utf-8").read()

def cut(text, start, end=None):
    i = text.index(start)
    j = text.index(end, i + 1) if end else len(text)
    return text[i:j]

def demote(text, n=1):
    return re.sub(r"^(#+) ", lambda m: "#" * (len(m.group(1)) + n) + " ", text, flags=re.M)

# ---------- Report 1 ----------
d1 = R("out/report1/draft.md")
probes = cut(d1, "## Contradictions settled", "# 3. Shares")
shares = cut(d1, "# 3. Shares", "# 2. Gap catalog")
gaps = cut(d1, "# 2. Gap catalog", "# 4. Recommendations")
recs = cut(d1, "# 4. Recommendations", "# 5. Fairness")
fair = cut(d1, "# 5. Fairness")
shares = shares.replace("# 3. Shares", "## How much can be recreated", 1)
gaps = re.sub(r"^# 2\. Gap catalog.*$", "## Gap catalog: 55 gaps, each with one cause", gaps, count=1, flags=re.M)
recs = re.sub(r"^# 4\. Recommendations.*$", "## Recommendations", recs, count=1, flags=re.M)
fair = re.sub(r"^# 5\. Fairness.*$", "## What OPF did well on this dataset", fair, count=1, flags=re.M)
probes = re.sub(r"^## Contradictions settled.*$", "## Disputed claims, settled with probes", probes, count=1, flags=re.M)
probes = probes.replace("\n---\n", "\n")

# recreation pictures: OPF side only (right half of each comparison), originals are not shown
os.makedirs(os.path.join(root, "report/img"), exist_ok=True)
def right_half(deck, slide):
    im = Image.open(os.path.join(root, f"recreate/{deck}/compare/s-{slide:02d}.png")).convert("RGB")
    w, h = im.size
    im = im.crop((w // 2 + 10, 0, w, h))
    # trim the uniform frame
    px = im.load(); bg = px[im.width - 1, 0]
    def uniform_col(x): return all(px[x, y] == bg for y in range(0, im.height, 7))
    def uniform_row(y): return all(px[x, y] == bg for x in range(0, im.width, 7))
    l, r, t, b = 0, im.width - 1, 0, im.height - 1
    while l < r and uniform_col(l): l += 1
    while r > l and uniform_col(r): r -= 1
    while t < b and uniform_row(t): t += 1
    while b > t and uniform_row(b): b -= 1
    im = im.crop((l, t, r + 1, b + 1))
    out = os.path.join(root, f"report/img/r1-{deck}-s{slide:02d}.png")
    im.save(out); return out
EX = [
 ("D03", 2, "Close, minor", "D03 s-02, a nine-tile canvas grid with spans. The original has the same tiling, flat dark-green tiles with no outline, and tile headings in a heavier display face. OPF reaches the grid with groups; the tile surface (lighter, outlined, rounded) and the heading face are the engine's, not the author's."),
 ("D16", 2, "Close, visible", "D16 s-02, a tall picture beside three tinted rows. In the original each row has a round outlined icon badge that straddles the row's left edge, and a regular-weight heading. OPF draws the rows as cards with one fixed look; the icons were dropped and a badge cannot sit on a card edge."),
 ("D13", 1, "Close, visible", "D13 s-01, a cover with a picture panel and a two-word display title. The original title is about 125 px tall on a 720 px slide; OPF's wrapped title stops near 75 px. The gray block is the neutral placeholder for the photograph."),
 ("D16", 8, "Close, visible", "D16 s-08, four tiles: two big numbers, a bar chart with one color per bar, and a ring with the value in its center. In OPF the tile fills are rectangles behind the content at fixed slide fractions, the third bar is darkened by the contrast rule, the ring is a small doughnut, and the numerals are smaller."),
 ("D10", 9, "Close, only by drawing", "D10 s-09, four progress rings with centered values. They look right here, but they are 16 hand-placed shapes: the format's gauge is a half arc, so these are not data and do not move when a value changes."),
 ("D15", 5, "Close, only by drawing", "D15 s-05, hub and spoke with six icon nodes. Hand-set coordinates; icons pasted as path data; labels centered because shape text cannot be start- or end-aligned (in the original each label hugs its node)."),
 ("D01", 8, "Close, only by drawing", "D01 s-08, three pricing cards with the middle column raised, beside a title and a checklist. Visually almost identical, but the cards are free rectangles: a group cannot be one card, and body text cannot be centered."),
 ("D17", 4, "Not possible", "D17 s-04, five icon cards, each in its own pastel fill with a round icon badge on its top edge, and a prompt card holding an illustration. OPF: no fill per card, the icons were dropped by the renderer, the emphasis card's color cannot be chosen, and a picture cannot be placed freely in a card."),
]
ex = ["## Eight recreations, one per kind of result\n",
      "OPF 0.37.0 renders of the hand recreations (own words, placeholder pictures). The originals are described, not shown. All 125 side-by-side comparisons are in the examples PDF sent separately.\n"]
for deck, slide, grade, cap in EX:
    p = right_half(deck, slide)
    ex.append(f"### {grade}: {deck} s-{slide:02d}\n\n![{cap}]({p})\n")
examples = "\n".join(ex)

inv = R("out/metrics/inventory.md")
inv = cut(inv, "## Headline facts")
inv = demote(inv, 1)
inv = "## The dataset, from PDF structure\n\nProduced by `tools/inventory.py` (PyMuPDF) over the 17 PDFs. Lengths are points on the 960 x 540 pt page.\n\n" + inv

kinds = """## The dataset, by kind of slide

Every slide was looked at and described (seen). Counts over 198 slides:

| Kind | Slides | | Feature | Slides |
| --- | ---: | --- | --- | ---: |
| Chart-led | 26 | | Any picture | 95 |
| Metrics / big numbers | 25 | | Picture bleeding off a slide edge | 42 |
| Card grid | 19 | | Any chart (43 slides; 56 charts) | 43 |
| Diagram | 18 | | Radial progress ring | 14 charts |
| Title | 17 | | Table | 7 |
| Picture and text | 16 | | Very large numeral | 31 |
| List | 14 | | Numbered badge | 25 |
| Process | 11 | | Eyebrow label above the title | 18 |
| Timeline / roadmap | 10 | | Elements that overlap | 31 |
| Closing | 9 | | Light / dark / color ground | 98 / 70 / 30 |
| Table, team (6 each) | 12 | | Solid / split / gradient ground | 140 / 29 / 23 |
| Statement, quote (5 each) | 10 | | Median words per slide | 32 |
| Device mockup, agenda (3 each), comparison, pricing, text, logos | 11 | | | |

Diagram types seen: hub and spoke 6, interlocking rings 4, stairs 3, flow 3, 2x2 matrix 3, pyramid 2, hexagons 2, cycle 2, funnel 2, SWOT 1, other 2. Chart types: radial progress 14, column 9, line 9, bar 9, donut 5, scatter 4, pie 3, waterfall 2, area 1.
"""
r1 = "\n\n".join([R("report/src/r1-top.md"), shares, examples, gaps, recs, fair, kinds, inv, probes, R("report/src/r1-tail.md")])
r1 = re.sub(r"\n---\n(\s*\n---\n)+", "\n---\n", r1)
open(os.path.join(root, "report/report-1-format-coverage.md"), "w", encoding="utf-8").write(r1)

# ---------- Report 2 ----------
d2 = R("out/report2/draft.md")
assets = cut(d2, "## Existing assets", "## What makes the dataset look good")
standard = cut(d2, "## What makes the dataset look good", "## Where OPF's defaults fall short")
g2 = cut(d2, "## Where OPF's defaults fall short", "## Upgrade plan")
plan = cut(d2, "## Upgrade plan", "## Not done")
g2 = g2.replace("A first proof built by another agent (`proof/`, in progress:", "A proof deck (`proof/`:")
g2 = g2.replace("; its `notes.md` and `principles.md` did not exist when this was written.", ".")
plan = plan.replace("(`proof/metrics.md`, in progress)", "(`proof/metrics.md`)").replace("the in-progress proof", "the proof deck")
def gimg(m):
    gid = m.group(1)
    p = os.path.join(root, f"out/report2/gaps/{gid}-opf.png")
    extra = ""
    if gid == "G02":
        extra = f"\n\n![G02, one whole gallery example deck at 0.37.0: the same ground from cover to close]({os.path.join(root, 'out/report2/gaps/G02-opf-deck.png')})"
    return m.group(0) + f"\n\n![{gid}: an OPF 0.37.0 default render that shows the gap]({p}){extra}\n"
g2 = re.sub(r"^### (G\d\d)\..*$", gimg, g2, flags=re.M)
r2 = "\n\n".join([R("report/src/r2-top.md"), g2, plan, assets, standard, R("report/src/r2-tail.md")])
open(os.path.join(root, "report/report-2-defaults-upgrade.md"), "w", encoding="utf-8").write(r2)
for f in ("report/report-1-format-coverage.md", "report/report-2-defaults-upgrade.md"):
    t = R(f); print(f, len(t), "chars", t.count("\n"), "lines", "h2:", len(re.findall(r"^## ", t, flags=re.M)))
