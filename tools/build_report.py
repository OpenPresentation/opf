"""Build a report page (HTML fragment for publishing) from a Markdown file.

usage: python -I build_report.py <in.md> <out.html> <title> [--maxw 1400]
Images referenced as ![alt](path) are resolved against the Markdown file's folder,
resized and embedded as JPEG data URIs. A line `[[toc]]` is replaced by the contents list.
"""
import sys, re, base64, io, os, html
from markdown_it import MarkdownIt
from PIL import Image

src, out, title = sys.argv[1], sys.argv[2], sys.argv[3]
maxw = 1400
if "--maxw" in sys.argv:
    maxw = int(sys.argv[sys.argv.index("--maxw") + 1])
base = os.path.dirname(os.path.abspath(src))
text = open(src, encoding="utf-8").read()

def embed(m):
    alt, path = m.group(1), m.group(2)
    path = os.path.expanduser(path)
    p = path if os.path.isabs(path) else os.path.join(base, path)
    im = Image.open(p).convert("RGB")
    if im.width > maxw:
        im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=82, optimize=True)
    uri = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()
    return f'<figure><img alt="{html.escape(alt)}" src="{uri}" width="{im.width}" height="{im.height}"><figcaption>{html.escape(alt)}</figcaption></figure>'

text = re.sub(r"!\[([^\]]*)\]\(([^)]+)\)", embed, text)
md = MarkdownIt("commonmark", {"html": True}).enable("table")
body = md.render(text)
# heading ids and contents list from h2
toc = []
def _h2(m):
    t = re.sub(r"<[^>]+>", "", m.group(1))
    slug = re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")[:60]
    toc.append((slug, t))
    return f'<h2 id="{slug}">{m.group(1)}</h2>'
body = re.sub(r"<h2>(.*?)</h2>", _h2, body)
toc_html = '<nav class="toc"><ul>' + "".join(f'<li><a href="#{s}">{t}</a></li>' for s, t in toc[1:]) + "</ul></nav>"
body = body.replace("<p>[[toc]]</p>", toc_html)
# wrap tables and pre blocks so only they scroll sideways
body = body.replace("<table>", '<div class="scroll"><table>').replace("</table>", "</table></div>")
# marks
for word, cls in (("measured", "m"), ("seen", "s"), ("inferred", "i")):
    body = re.sub(r"\(%s\)" % word, f'<span class="mark {cls}">{word}</span>', body)

CSS = r"""
:root{
  /* layout: one reading column, 46rem, with wide figures and tables allowed to 72rem */
  --bg:#f6f7f9; --surface:#ffffff; --fg:#18202b; --muted:#566273; --line:#d9dee6;
  --accent:#0d5c8f; --accent-soft:#e3eef6; --code:#eef1f5;
  --m:#1d6b45; --s:#8a5a00; --i:#6b4a91;
  --sans:"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif;
  --mono:"IBM Plex Mono",ui-monospace,Menlo,Consolas,monospace;
}
@media (prefers-color-scheme: dark){ :root:not([data-theme="light"]){
  --bg:#12161c; --surface:#1a2029; --fg:#e7ebf1; --muted:#9aa6b6; --line:#2e3744;
  --accent:#6fb7e6; --accent-soft:#1d2c3a; --code:#222a35; --m:#6fcf9b; --s:#e0b25a; --i:#b99ae0; color-scheme:dark } }
:root[data-theme="dark"]{
  --bg:#12161c; --surface:#1a2029; --fg:#e7ebf1; --muted:#9aa6b6; --line:#2e3744;
  --accent:#6fb7e6; --accent-soft:#1d2c3a; --code:#222a35; --m:#6fcf9b; --s:#e0b25a; --i:#b99ae0; color-scheme:dark }
body{background:var(--bg);color:var(--fg);font-family:var(--sans);font-size:16px;line-height:1.55;
  padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));padding-block:2.5rem 5rem}
main{max-width:72rem;margin:0 auto}
main>*{max-width:46rem}
main>.scroll,main>figure,main>.wide{max-width:72rem}
h1{font-size:2rem;line-height:1.15;font-weight:600;letter-spacing:-.01em;margin:0 0 .4rem;text-wrap:balance}
h2{font-size:1.35rem;line-height:1.25;font-weight:600;margin:3rem 0 .8rem;padding-top:1rem;border-top:1px solid var(--line);text-wrap:balance}
h3{font-size:1.05rem;font-weight:600;margin:2rem 0 .5rem;text-wrap:balance}
h4{font-size:.95rem;font-weight:600;margin:1.4rem 0 .4rem}
p,ul,ol{margin:.6rem 0}
ul,ol{padding-left:1.3rem}
li{margin:.25rem 0}
a{color:var(--accent)}
strong{font-weight:600}
code{font-family:var(--mono);font-size:.84em;background:var(--code);padding:.08em .3em;border-radius:3px;overflow-wrap:anywhere}
pre{background:var(--code);padding:.8rem 1rem;border-radius:6px;overflow-x:auto;font-size:.82rem;line-height:1.45}
pre code{background:none;padding:0;font-size:inherit;overflow-wrap:normal}
.scroll{overflow-x:auto;margin:1rem 0;border:1px solid var(--line);border-radius:6px;background:var(--surface)}
table{border-collapse:collapse;width:100%;font-size:.86rem;line-height:1.4;font-variant-numeric:tabular-nums}
th,td{text-align:left;vertical-align:top;padding:.5rem .7rem;border-bottom:1px solid var(--line)}
th{font-weight:600;color:var(--muted);font-size:.78rem;letter-spacing:.02em;white-space:nowrap;background:var(--surface);position:sticky;top:0}
tr:last-child td{border-bottom:none}
td[align=right],th[align=right]{text-align:right}
figure{margin:1.2rem 0}
figure img{display:block;max-width:100%;height:auto;border:1px solid var(--line);border-radius:4px}
figcaption{font-size:.82rem;color:var(--muted);margin-top:.4rem;max-width:46rem}
blockquote{margin:1rem 0;padding:.2rem 0 .2rem 1rem;border-left:3px solid var(--accent);color:var(--muted)}
.toc{background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:.8rem 1rem;font-size:.9rem}
.toc ul{list-style:none;padding:0;margin:0;columns:2;column-gap:2rem}
.toc li{break-inside:avoid}
.toc a{text-decoration:none}
.mark{font-size:.72rem;font-weight:600;letter-spacing:.03em;text-transform:uppercase;padding:.05em .4em;border-radius:3px;border:1px solid currentColor;white-space:nowrap}
.mark.m{color:var(--m)} .mark.s{color:var(--s)} .mark.i{color:var(--i)}
hr{border:none;border-top:1px solid var(--line);margin:2rem 0}
@media (max-width:640px){ h1{font-size:1.55rem} .toc ul{columns:1} body{font-size:15px} }
"""
page = f"""<title>{html.escape(title)}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap">
<style>{CSS}</style>
<main>
{body}
</main>
"""
open(out, "w", encoding="utf-8").write(page)
print(out, round(len(page) / 1e6, 2), "MB")
