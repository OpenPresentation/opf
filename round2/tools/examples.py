"""Owner-only examples PDF: the slides that drive the decisions, originals beside OPF recreations.
PRIVATE: shows other people's slides. Never publish, push or send to any outside service.
Usage: python -I examples.py <ROOT> <out.pdf>
Sections: 1 the top recommendations with recreated slides (compare pictures: original left, OPF 0.37.1 right);
2 look families with confirmed picks (originals at half size); 3 the theme proof (own renders);
4 PowerPoint and the round trip (own renders)."""
import glob, json, os, re, sys
import fitz  # PyMuPDF

ROOT, OUT = sys.argv[1], sys.argv[2]
W, H = 960, 540
doc = fitz.open()

def page(title, sub=''):
    p = doc.new_page(width=W, height=H)
    p.insert_textbox(fitz.Rect(30, 18, W - 30, 50), title, fontsize=17, fontname='helv', color=(0.08, 0.1, 0.14))
    if sub:
        p.insert_textbox(fitz.Rect(30, 46, W - 30, 92), sub, fontsize=9.5, fontname='helv', color=(0.3, 0.32, 0.36))
    return p

def img(p, path, rect):
    if os.path.exists(path):
        p.insert_image(rect, filename=path, keep_proportion=True)
        return True
    return False

def caption(p, rect, text, size=8.5):
    p.insert_textbox(rect, text, fontsize=size, fontname='helv', color=(0.2, 0.22, 0.26))

def review_line(deck, n):
    f = os.path.join(ROOT, 'recreate2', deck, 'review.md')
    if not os.path.exists(f):
        return ''
    for line in open(f, encoding='utf-8'):
        if f's-{n:02d}' in line:
            return line.strip('- \n')
    return ''

rows = {(r['deck'], r['slide']): r for r in json.load(open(os.path.join(ROOT, 'out2', 'agg', 'slides-final.json'), encoding='utf-8'))}

# Cover
p = page('OPF decks study, round 2: examples behind the decisions (owner only)',
         'Private. Shows slides from the 200 study decks beside OPF 0.37.1 recreations. Not for publishing, pushing or sharing. '
         'Slide ids as in the reports (E042 s-07). Left = original, right = OPF recreation, unless a page says otherwise.')
caption(p, fitz.Rect(30, 110, W - 30, 500),
        'Contents\n\n1. The top recommendations, each with the recreated slides that showed the need\n'
        '2. Look families: confirmed example slides per family\n3. The theme proof: the proposed wave-1 themes on one original content set (own renders)\n'
        '4. PowerPoint and the round trip (own renders)', size=12)

# 1. Top recommendations
fe = json.load(open(os.path.join(ROOT, 'out2', 'rec', 'format-engine.json'), encoding='utf-8'))
top = sorted([x for x in fe if x.get('rank')], key=lambda x: x['rank'])[:15]
for x in top:
    ex = []
    for s in x.get('recreated') or []:
        m = re.match(r'(E\d{3}) s-(\d+)', s)
        if m:
            d, n = m.group(1), int(m.group(2))
            f = os.path.join(ROOT, 'recreate2', d, 'compare', f's-{n:02d}.png')
            if os.path.exists(f) and (d, n) not in [(a, b) for a, b, _ in ex]:
                ex.append((d, n, f))
    ex = ex[:2]
    p = page(f"#{x['rank']} {x['id']}: {x['title']}"[:110],
             f"Reach {x.get('reachSlides')} slides in {x.get('reachDecks')} decks; recreated slides showing it: {len(x.get('recreated') or [])}; "
             f"phase {x['phase']}; program {x['program']}.")
    for i, (d, n, f) in enumerate(ex):
        y0 = 96 + i * 222
        img(p, f, fitz.Rect(30, y0, 30 + 570, y0 + 214))
        r = rows.get((d, n), {})
        caption(p, fitz.Rect(612, y0, W - 30, y0 + 214),
                f"{d} s-{n:02d} - {r.get('kind', '')} - grade {r.get('grade', '')}\n\n{review_line(d, n)}")
    if not ex:
        caption(p, fitz.Rect(30, 110, W - 30, 400), 'No round 2 compare picture for this item; its evidence is in round 1 recreations (private round 1 archive).', 11)

# 2. Families
fam = json.load(open(os.path.join(ROOT, 'out2', 'patterns', 'families.json'), encoding='utf-8'))['families']
picks = json.load(open(os.path.join(ROOT, 'out2', 'patterns', 'picks.json'), encoding='utf-8'))['picks']
corr = json.load(open(os.path.join(ROOT, 'out2', 'patterns', 'picks-corrections.json'), encoding='utf-8'))['corrections']
fcorr = json.load(open(os.path.join(ROOT, 'out2', 'patterns', 'families-corrections.json'), encoding='utf-8'))
fcorr = fcorr.get('corrections', fcorr) if isinstance(fcorr, dict) else {}
fcount = json.load(open(os.path.join(ROOT, 'out2', 'rec', 'defaults-plan.json'), encoding='utf-8'))['familyCountsAfterCorrections']
for pk in picks:
    c = fcorr.get(pk['deck'])
    if isinstance(c, dict) and c.get('to'):
        pk['family'] = c['to']
for f in fam:
    good = []
    for pk in picks:
        if pk.get('family') != f['id']:
            continue
        key = f"{pk['deck']} {pk['slide']}"
        c = corr.get(key)
        if c and c.get('verdict') == 'wrong':
            continue
        good.append((pk['deck'], pk['slide'], (c or {}).get('teaches') or pk['teaches']))
    p = page(f"Family {f['id']}: {f['name']} ({fcount.get(f['id'], f['count'])} decks after the visual check)", f.get('look', ''))
    if not good:
        sheets = (f.get('examples') or f.get('decks') or [])[:2]
        for i, d in enumerate(sheets):
            img(p, os.path.join(ROOT, 'px', 'sheets', f'{d}.png'), fitz.Rect(30 + i * 460, 100, 30 + i * 460 + 440, 500))
        continue
    for i, (d, s, t) in enumerate(good[:4]):
        cx, cy = 30 + (i % 2) * 460, 96 + (i // 2) * 222
        img(p, os.path.join(ROOT, 'px', 'half', d, f'{s}.png'), fitz.Rect(cx, cy, cx + 260, cy + 146))
        caption(p, fitz.Rect(cx, cy + 150, cx + 440, cy + 214), f"{d} {s}: {t}", 7.5)

# 3. Theme proof
for f in sorted(glob.glob(os.path.join(ROOT, 'proof2', 'overview-*.png'))):
    name = os.path.basename(f)[9:-4]
    p = page(f"Theme proof: {name}", 'Own render, original content; OPF 0.37.1, records only (no overlays). See proof2/notes.md and metrics.md.')
    img(p, f, fitz.Rect(30, 90, W - 30, H - 20))

# 4. PowerPoint
for sub, d, n, t in [('sheets2', 'E040', 16, 'PowerPoint against the preview: Playfair Display drawn wider by PowerPoint (fonts not embedded)'),
                     ('sheets2', 'E177', 14, 'PowerPoint against the preview: shape text fitted in the preview, authored size in PowerPoint'),
                     ('roundtrip2-sheets', 'E083', 2, 'Round trip: light deck comes back dark (variant lost) and outline icons scrambled'),
                     ('roundtrip2-sheets', 'E184', 3, 'Round trip: cards flatten into one row (structure not restored)')]:
    f = os.path.join(ROOT, 'native', sub, d, f's-{n:02d}.png')
    p = page(t, f'{d} s-{n:02d}; own OPF renders and PowerPoint pictures of OPF exports (native/{sub}).')
    img(p, f, fitz.Rect(30, 90, W - 30, H - 20))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
doc.save(OUT, deflate=True, garbage=3)
print(OUT, doc.page_count, 'pages')
