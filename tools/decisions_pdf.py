"""PDF of the examples that drove a decision: format changes, layout records, engine fixes, new defaults.
usage: python -I decisions_pdf.py <study-root> <out.pdf>"""
import sys, os, re, json, io, html, glob
import fitz
from PIL import Image
root, out = sys.argv[1], sys.argv[2]
J = lambda p: json.load(open(os.path.join(root, p)))
T = lambda p: open(os.path.join(root, p), encoding="utf-8").read()
W = 960
CSS = """
* { font-family: sans-serif; color: #1c2430; }
h1 { font-size: 19px; margin: 0; } h1.big { font-size: 26px; }
p.sub { font-size: 10px; color: #5b6676; margin: 3px 0 0 0; }
h2 { font-size: 10px; letter-spacing: .6px; color: #0b5cab; margin: 0 0 3px 0; }
li, p { font-size: 10px; line-height: 1.35; margin: 0 0 3px 0; }
ul { margin: 0; padding-left: 13px; }
pre { font-family: monospace; font-size: 8.4px; background: #f1f4f8; padding: 6px; margin: 2px 0 0 0; line-height: 1.3; }
code { font-family: monospace; font-size: 9px; }
b.c { color: #0b5cab; } p.cap { font-size: 10.5px; font-weight: bold; margin: 0; }
td, th { font-size: 9.5px; padding: 2px 8px 2px 0; text-align: left; } th { color: #5b6676; }
"""
def inl(s):
    s = html.escape(s.strip())
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", s)
    return s
def clip(s, n):
    s = " ".join(s.split())
    return s if len(s) <= n else s[: n - 1].rsplit(" ", 1)[0] + " …"
def jpeg(path, maxw=1280):
    im = Image.open(path).convert("RGB")
    if im.width > maxw: im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, "JPEG", quality=74); return b.getvalue(), im.width, im.height
def put_img(page, path, x, y, w):
    data, iw, ih = jpeg(path)
    h = w * ih / iw
    page.insert_image(fitz.Rect(x, y, x + w, y + h), stream=data)
    page.draw_rect(fitz.Rect(x, y, x + w, y + h), color=(.8, .82, .86), width=.5)
    return h
def box(page, rect, h):
    page.insert_htmlbox(fitz.Rect(*rect), h, css=CSS)

slides = {(r["deck"], r["slide"]): r for r in J("out/report1/slides.json")}
gaps = {g["id"]: g for g in J("out/report1/gaps.json")}
grades = {}
for f in glob.glob(os.path.join(root, "recreate/D*/grades.json")):
    for r in json.load(open(f)): grades[(r["deck"], int(r["slide"]))] = r
GR = {"close-minor": "close, minor", "close-visible": "close, visible", "close-drawn": "close, only by drawing", "not possible": "not possible", "exact": "exact"}

# ---- parse recommendations
rec_md = T("out/report1/recommendations.md")
secs = re.split(r"^### ", rec_md, flags=re.M)[1:]
recs = []
for s in secs:
    head, _, body = s.partition("\n")
    m = re.match(r"([FLEX]\d+)\. (.*)", head)
    if not m: continue
    rid, title = m.group(1), m.group(2).strip()
    def bullet(name):
        mm = re.search(r"^- \*\*%s\*\*:?(.*?)(?=^- \*\*|^```|\Z)" % name, body, flags=re.M | re.S)
        return " ".join(mm.group(1).split()) if mm else ""
    closes = bullet("Closes"); ids = re.findall(r"G\d\d", closes)
    code = re.search(r"```\w*\n(.*?)```", body, flags=re.S)
    recs.append(dict(id=rid, title=title, closes=closes, ids=ids, need=bullet("Need"), what=bullet("What") or bullet("Measured"),
                     cost=bullet("Cost"), code=code.group(1).rstrip() if code else ""))
order = [r for r in recs if r["id"] != "F18"]
OVER = {"F1": ["D17-04", "D16-08"], "F4": ["D16-02", "D12-05"], "F2": ["D15-05", "D01-08"], "F7": ["D10-09"], "F3": ["D13-01"],
        "L1": ["D13-05", "D17-03"], "E4": ["D08-10"]}
TWO = {"F1", "F4", "F2", "F9", "F7", "F3", "F10", "F8", "L1", "E1"}
used = set()
def pick(rec):
    cands = []
    for gid in rec["ids"]:
        for s in gaps.get(gid, {}).get("showed", []):
            if s not in cands: cands.append(s)
    def key(s):
        d, n = s.split("-"); r = slides.get((d, int(n)), {})
        return (s in used, len(r.get("gaps", [])))
    cands.sort(key=key)
    chosen = [s for s in OVER.get(rec["id"], []) if os.path.exists(os.path.join(root, f"recreate/{s[:3]}/compare/s-{int(s[4:]):02d}.png"))]
    for s in cands:
        if len(chosen) >= (2 if rec["id"] in TWO else 1): break
        if s not in chosen: chosen.append(s)
    chosen = chosen[: (2 if rec["id"] in TWO else 1)]
    used.update(chosen); return chosen

doc = fitz.open()
# ---- cover
p = doc.new_page(width=W, height=640)
cover = """<h1 class="big">OPF 0.37.0 decks study: the examples behind each decision</h1>
<p class="sub">2026-11-27 · companion to Report 1 (format coverage) and Report 2 (defaults upgrade plan)</p><p>&nbsp;</p>
<h2>WHAT IS IN HERE</h2>
<ul>
<li><b>Part 1, format changes.</b> One page per proposed key: the slide or two that showed the gap, original on the left, the hand-made OPF 0.37.0 recreation on the right, what differs, and the proposed shape.</li>
<li><b>Part 2, layout records.</b> Arrangements that had to be drawn by hand because no layout exists.</li>
<li><b>Part 3, engine fixes.</b> Things the format can already say that the renderer or the PowerPoint export gets wrong.</li>
<li><b>Part 4, new defaults.</b> Eighteen gaps: an OPF 0.37.0 default render on the left, a dataset slide that does it better on the right, the measured numbers and the kind of fix.</li>
<li><b>Part 5, the direction.</b> One proof deck three ways: today's defaults, a designed theme only, and the best the format can do today.</li>
</ul><p>&nbsp;</p>
<h2>HOW TO READ THE COMPARISONS</h2>
<ul>
<li>The recreations reproduce structure and look, not content: words and numbers are new, photographs are neutral placeholders, fonts are the closest bundled families. None of that counts against a grade.</li>
<li>The originals are PDF pages drawn by Poppler, so they are exact.</li>
<li>Grades: <b>close, minor</b> (compare side by side to notice); <b>close, visible</b> (same idea, clear loss); <b>close, only by drawing</b> (free shapes at hand-set coordinates, no longer a chart, gauge or diagram the format understands); <b>not possible</b>.</li>
<li>Cause letters: <b>F</b> the format cannot say it; <b>R</b> the renderer does not draw it right; <b>X</b> the PowerPoint export differs.</li>
<li>The snippets are proposals. New keys are marked <code># new</code>.</li>
<li>This file shows the dataset's original slides and is for you only; the two report pages show OPF renders alone.</li>
</ul><p>&nbsp;</p>
<h2>THE RESULT IN ONE LINE EACH</h2>
<ul>
<li>198 slides: 1 exact, 53 close-minor, 113 close-visible, 28 only by drawing, 3 not possible (125 recreated and seen; 73 predicted).</li>
<li>55 gaps: 42 format, 9 renderer, 4 export. Every recreated object was written to PowerPoint as a native object.</li>
<li>Defaults: the engine matches the standard's basic scale; themes, color schemes, examples and the starter do not. A designed theme alone closes most of the visible distance.</li>
</ul>"""
box(p, (40, 36, W - 40, 610), cover)

def section_page(title, sub):
    p = doc.new_page(width=W, height=300)
    box(p, (40, 100, W - 40, 260), f"<h1 class='big'>{title}</h1><p class='sub' style='font-size:12px'>{sub}</p>")

def rec_page(rec):
    ex = pick(rec)
    H = 300 + len(ex) * 395 + 20
    p = doc.new_page(width=W, height=H)
    box(p, (30, 20, W - 30, 62), f"<h1>{rec['id']}. {inl(rec['title'])}</h1>")
    need = rec["need"] or rec["closes"]
    left = f"<h2>THE DECISION</h2><p>{inl(clip(rec['what'], 620))}</p><p><b>Needed by:</b> {inl(clip(need, 200))}</p><p><b>Cost:</b> {inl(clip(rec['cost'], 330))}</p>"
    box(p, (30, 66, W - 30, 172), left)
    if rec["code"]:
        code = html.escape(clip_code(rec["code"])).replace("\n", "<br/>").replace("  ", "&nbsp;&nbsp;")
        box(p, (30, 176, W - 30, 292), f"<h2>PROPOSED SHAPE</h2><pre>{code}</pre>")
    y = 300
    for s in ex:
        d, n = s[:3], int(s[4:])
        r = slides.get((d, n), {}); g = grades.get((d, n), {})
        box(p, (30, y, W - 30, y + 18), f"<p class='cap'>{d} s-{n:02d} · {html.escape(str(r.get('kind','')))} · {GR.get(r.get('grade'), r.get('grade'))} · original left, OPF 0.37.0 right</p>")
        h = put_img(p, os.path.join(root, f"recreate/{d}/compare/s-{n:02d}.png"), 30, y + 20, W - 60)
        diffs = [x for x in g.get("differences", []) if x.get("cause") in ("F", "R", "X")][:4]
        lis = "".join(f"<li><b class='c'>{x.get('cause')}</b> {inl(clip(x.get('what',''), 250))}</li>" for x in diffs)
        box(p, (30, y + 26 + h, W - 30, y + 390), f"<h2>WHAT DIFFERS</h2><ul>{lis}</ul>")
        y += 395

def clip_code(c, lines=9, width=168):
    out = []
    for ln in c.split("\n")[:lines]:
        out.append(ln if len(ln) <= width else ln[: width - 2] + " …")
    return "\n".join(out)

section_page("Part 1. Format changes", "What the format cannot say today, most valuable first. Each would be a format request for the next format release.")
for r in order:
    if r["id"].startswith("F"): rec_page(r)
section_page("Part 2. Layout records", "Arrangements and catalog records, not keys: these belong to the layout-harvest program.")
for r in order:
    if r["id"].startswith("L"): rec_page(r)
section_page("Part 3. Engine fixes", "The format can say it; the renderer or the PowerPoint export does not do it right.")
for r in order:
    if r["id"][0] in "EX": rec_page(r)

# ---- defaults: 18 gaps
section_page("Part 4. New defaults", "Left: an OPF 0.37.0 default render. Right: a dataset slide that does it better. Fix kinds: D a better record, theme value, default or example; E engine; F format; C content (real pictures).")
gmd = T("out/report2/gaps.md")
gsecs = re.split(r"^## (G\d\d)\. ", gmd, flags=re.M)[1:]
items = []
for i in range(0, len(gsecs), 2):
    gid, body = gsecs[i], gsecs[i + 1]
    title = body.split("\n", 1)[0].strip()
    def b(name):
        mm = re.search(r"^- \*\*%s:?\*\*:?(.*?)(?=^- \*\*|^## |^---|\Z)" % name, body, flags=re.M | re.S)
        return " ".join(mm.group(1).split()) if mm else ""
    better = b("Dataset does it better"); mm = re.search(r"(D\d\d) s-(\d\d)", better)
    items.append(dict(id=gid, title=title, better=better, ref=(mm.group(1), int(mm.group(2))) if mm else None, numbers=b("Numbers"), fix=b("Fix")))
for i in range(0, len(items), 2):
    pair = items[i:i + 2]
    p = doc.new_page(width=W, height=30 + 470 * len(pair))
    y = 20
    for it in pair:
        box(p, (30, y, W - 30, y + 24), f"<h1 style='font-size:15px'>{it['id']}. {inl(it['title'])}</h1>")
        wimg = (W - 60 - 20) / 2
        h = put_img(p, os.path.join(root, f"out/report2/gaps/{it['id']}-opf.png"), 30, y + 30, wimg)
        sheet = None
        if it["ref"]:
            put_img(p, os.path.join(root, f"orig/{it['ref'][0]}/s-{it['ref'][1]:02d}.png"), 30 + wimg + 20, y + 30, wimg)
            label = f"DOES IT BETTER: {it['ref'][0]} s-{it['ref'][1]:02d}"
        else:
            mm = re.search(r"\b(D\d\d)\b", it["better"])
            label = "DOES IT BETTER"
            if mm:
                sheet = mm.group(1); label = f"DOES IT BETTER: {sheet}, THE WHOLE DECK"
                put_img(p, os.path.join(root, f"out/sheets/{sheet}.png"), 30 + wimg + 20, y + 30, wimg)
        ty = y + 30 + h + 6
        box(p, (30, ty, 30 + wimg, y + 455), f"<h2>OPF TODAY · NUMBERS</h2><p>{inl(clip(it['numbers'], 520))}</p>")
        box(p, (30 + wimg + 20, ty, W - 30, y + 455), f"<h2>{label} · THE FIX</h2><p>{inl(clip(it['better'], 330))}</p><p><b>Fix:</b> {inl(clip(it['fix'], 430))}</p>")
        y += 470

# ---- proof
section_page("Part 5. The direction: one deck three ways", "Original content, rendered with the published 0.37.0. 0 = untouched defaults; A = a designed theme, schemes and layouts only (no format change); B = best today, with hand-placed overlays.")
p = doc.new_page(width=W, height=960)
y = 20
for v, cap in (("0", "0 · untouched defaults"), ("A", "A · designed theme, color scheme, font pairing and catalog layouts only"), ("B", "B · best today, plus hand-placed overlays")):
    box(p, (30, y, W - 30, y + 16), f"<p class='cap'>{cap}</p>")
    h = put_img(p, os.path.join(root, f"proof/compare/overview-{v}.png"), 30, y + 18, W - 60)
    y += 18 + h + 14
box(p, (30, y, W - 30, 950), """<table><tr><th>Measure (540 pt slide height)</th><th>Dataset median</th><th>0</th><th>A</th><th>B</th></tr>
<tr><td>Body text</td><td>15 pt</td><td>28 pt</td><td>21 pt</td><td>21 pt</td></tr>
<tr><td>Title to body ratio</td><td>2.5</td><td>1.45</td><td>1.93</td><td>1.9</td></tr>
<tr><td>Dark/light switches</td><td>5</td><td>0</td><td>4</td><td>6</td></tr>
<tr><td>Body contrast</td><td>9.2 : 1</td><td>14.0 : 1</td><td>12.5 : 1</td><td>11.5 : 1</td></tr>
<tr><td>Slides with a picture</td><td>60%</td><td>25%</td><td>38%</td><td>62%</td></tr>
<tr><td>Empty slide area</td><td>49%</td><td>64%</td><td>59%</td><td>51%</td></tr></table>""")
for group in ((1, 2, 3, 4), (5, 6, 7, 8)):
    p = doc.new_page(width=W, height=30 + len(group) * 205)
    y = 16
    for n in group:
        h = put_img(p, os.path.join(root, f"proof/compare/slide-{n}.png"), 30, y, W - 60)
        y += h + 12
    # shrink page to content
    p.set_mediabox(fitz.Rect(0, 0, W, y + 10))
doc.subset_fonts()
doc.save(out, deflate=True, garbage=4)
print(out, doc.page_count, "pages", round(os.path.getsize(out) / 1e6, 1), "MB")
print("examples used:", sorted(used))
