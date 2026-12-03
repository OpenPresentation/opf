"""Turn a study report (Markdown) into one self-contained HTML page for a private artifact.
Usage: python -I mdpage.py <report.md> <out.html> <title> [--grades] [--proof <dir with overview-*.png>]
--grades adds the grade bars (numbers from out2/agg/final.md, typed in below) before the second section.
--proof adds the theme-proof overviews (own renders, original content) after the section 4 heading; the page
references them as img/overview-<theme>.png, so publish them beside index.html."""
import glob, html, os, re, sys
from markdown_it import MarkdownIt

src, out, title = sys.argv[1], sys.argv[2], sys.argv[3]
args = sys.argv[4:]
md = MarkdownIt('commonmark', {'html': False, 'typographer': False}).enable('table')
body = md.render(open(src, encoding='utf-8').read())
body = re.sub(r'<table>', '<div class="tw"><table>', body).replace('</table>', '</table></div>')

GRADES = ['exact', 'close-minor', 'close-visible', 'close-drawn', 'not-possible']
COLORS = ['#2f6f5e', '#6fa58f', '#d9b25f', '#c46a4a', '#6b2d3a']
ROWS = [('Recreated in OPF 0.37.1 (99 slides, measured)', [2, 15, 43, 39, 0]),
        ('All round 2 slides, estimated as if recreated (2,557, inferred)', [45, 428, 1210, 874, 0]),
        ('Reviewers’ predictions, not recreated (2,458, inferred)', [216, 1020, 933, 287, 2])]

def bars():
    w, lh = 720, 64
    s = [f'<figure class="fig"><svg viewBox="0 0 {w} {lh * len(ROWS) + 40}" role="img" aria-label="Grade shares">']
    for i, (label, v) in enumerate(ROWS):
        y = i * lh
        s.append(f'<text x="0" y="{y + 14}" class="lbl">{html.escape(label)}</text>')
        tot, x = sum(v), 0.0
        for g, (n, c) in enumerate(zip(v, COLORS)):
            bw = w * n / tot
            if bw <= 0:
                continue
            s.append(f'<rect x="{x:.1f}" y="{y + 22}" width="{bw:.1f}" height="26" fill="{c}"><title>{GRADES[g]}: {n}</title></rect>')
            if bw > 38:
                s.append(f'<text x="{x + bw / 2:.1f}" y="{y + 40}" class="pct">{round(100 * n / tot)}%</text>')
            x += bw
    y = lh * len(ROWS) + 8
    x = 0
    for g, c in zip(GRADES, COLORS):
        s.append(f'<rect x="{x}" y="{y}" width="12" height="12" fill="{c}"/><text x="{x + 17}" y="{y + 11}" class="lg">{g}</text>')
        x += 140
    s.append('</svg><figcaption>Grades of the round 2 slides. Close-drawn = the look is reached only by drawing free shapes '
             'at set coordinates. Predictions were too optimistic, so the middle bar corrects them with the recreated sample.</figcaption></figure>')
    return '\n'.join(s)

if '--grades' in args:
    i = [m.start() for m in re.finditer('<h2>', body)][1]
    body = body[:i] + bars() + '\n' + body[i:]
if '--proof' in args:
    d = args[args.index('--proof') + 1]
    figs = []
    for f in sorted(glob.glob(os.path.join(d, 'overview-*.png')), key=lambda p: ('default' not in p, p)):
        name = os.path.basename(f)[9:-4]
        figs.append(f'<figure class="shot"><img src="img/overview-{name}.png" alt="Theme proof, {name}: ten slides" loading="lazy">'
                    f'<figcaption><b>{name}</b>{" (today’s default)" if name == "default" else ""}</figcaption></figure>')
    gal = ('<div class="gallery"><p class="note">The proof deck: ten slides of invented content (a kelp cooperative), '
           'drawn by OPF 0.37.1 from catalog records only. Own renders.</p>' + ''.join(figs) + '</div>')
    body = re.sub(r'(<h2>4\.[^<]*</h2>)', r'\1' + gal.replace('\\', '\\\\'), body, count=1)

CSS = """
:root{--bg:#fbfaf7;--fg:#1d2126;--mut:#5b6169;--line:#e2ded6;--acc:#2f6f5e;--code:#f1eee8}
@media (prefers-color-scheme:dark){:root{--bg:#16181b;--fg:#e7e4de;--mut:#a2a7ad;--line:#33373c;--acc:#7fc1a8;--code:#23262a}}
*{box-sizing:border-box}html{background:var(--bg);color:var(--fg)}
body{margin:0 auto;max-width:980px;padding:48px 28px 96px;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
h1{font:600 2.1rem/1.2 Georgia,"Times New Roman",serif;margin:0 0 12px}
h2{font:600 1.5rem/1.3 Georgia,"Times New Roman",serif;margin:56px 0 12px;padding-top:16px;border-top:1px solid var(--line)}
h3{font-size:1.08rem;margin:32px 0 8px}h4{margin:24px 0 6px}
p,li{max-width:76ch}a{color:var(--acc)}hr{border:0;border-top:1px solid var(--line);margin:32px 0}
code{background:var(--code);padding:1px 5px;border-radius:4px;font-size:.88em}
pre{background:var(--code);padding:14px;border-radius:8px;overflow:auto;font-size:.85em}pre code{padding:0;background:none}
.tw{overflow-x:auto;margin:16px 0}table{border-collapse:collapse;font-size:.86rem;min-width:60%}
th,td{border-bottom:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:top}th{color:var(--mut);font-weight:600}
blockquote{margin:16px 0;padding:4px 16px;border-left:3px solid var(--acc);color:var(--mut)}
.fig{margin:28px 0}.fig svg{width:100%;height:auto}.fig figcaption,.shot figcaption,.note{color:var(--mut);font-size:.85rem}
.lbl{font:600 13px system-ui,sans-serif;fill:var(--fg)}.pct{font:600 12px system-ui,sans-serif;fill:#fff;text-anchor:middle}.lg{font:12px system-ui,sans-serif;fill:var(--mut)}
.gallery{margin:20px 0}.shot{margin:0 0 18px}.shot img{width:100%;height:auto;border-radius:6px;display:block}
.private{display:inline-block;font-size:.78rem;color:var(--mut);border:1px solid var(--line);border-radius:99px;padding:2px 10px;margin-bottom:18px}
"""
page = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)}</title><style>{CSS}</style></head>
<body><span class="private">OPF decks study, round 2 · study only, no OPF change made</span>
{body}
</body></html>"""
os.makedirs(os.path.dirname(out), exist_ok=True)
open(out, 'w', encoding='utf-8').write(page)
print(out, len(page))
