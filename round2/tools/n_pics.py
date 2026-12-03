"""List every p:pic in a set of .pptx files: slide, name, descr, media target, SVG blip or not, size.
Usage: n_pics.py <out.json> <file.pptx>..."""
import json
import re
import sys
import zipfile
import posixpath

out = sys.argv[1]
res = {}
for path in sys.argv[2:]:
    z = zipfile.ZipFile(path)
    names = z.namelist()
    slides = sorted([n for n in names if re.match(r'ppt/slides/slide\d+\.xml$', n)], key=lambda n: int(re.search(r'(\d+)', n.split('/')[-1]).group(1)))
    # slide order from presentation.xml
    pres = z.read('ppt/presentation.xml').decode('utf8')
    prels = z.read('ppt/_rels/presentation.xml.rels').decode('utf8')
    rid = dict(re.findall(r'Id="(rId\d+)"[^>]*Target="([^"]+)"', prels)) | {a: b for b, a in re.findall(r'Target="([^"]+)"[^>]*Id="(rId\d+)"', prels)}
    order = [posixpath.normpath(posixpath.join('ppt', rid[r])) for r in re.findall(r'<p:sldId [^>]*r:id="(rId\d+)"', pres)]
    rows = []
    for i, s in enumerate(order, 1):
        xml = z.read(s).decode('utf8')
        relp = posixpath.join(posixpath.dirname(s), '_rels', posixpath.basename(s) + '.rels')
        rels = z.read(relp).decode('utf8') if relp in names else ''
        rmap = {}
        for m in re.finditer(r'<Relationship [^>]*>', rels):
            t = m.group(0)
            a = re.search(r'Id="([^"]+)"', t)
            b = re.search(r'Target="([^"]+)"', t)
            if a and b:
                rmap[a.group(1)] = b.group(1)
        for m in re.finditer(r'<p:pic>.*?</p:pic>', xml, re.S):
            t = m.group(0)
            nm = re.search(r'<p:cNvPr [^>]*name="([^"]*)"', t)
            ds = re.search(r'<p:cNvPr [^>]*descr="([^"]*)"', t)
            emb = re.search(r'<a:blip [^>]*r:embed="([^"]+)"', t)
            svg = re.search(r'svgBlip [^>]*r:embed="([^"]+)"', t)
            ext = re.search(r'<a:ext cx="(\d+)" cy="(\d+)"', t)
            rows.append({'slide': i, 'name': nm.group(1) if nm else None, 'descr': (ds.group(1)[:80] if ds else None),
                         'media': rmap.get(emb.group(1)) if emb else None, 'svg': rmap.get(svg.group(1)) if svg else None,
                         'sizePt': [round(int(ext.group(1)) / 12700), round(int(ext.group(2)) / 12700)] if ext else None})
    res[path.replace('\\', '/').split('/')[-1]] = rows
json.dump(res, open(out, 'w', encoding='utf8'), indent=1)
for k, v in res.items():
    print(k, len(v), 'svg', sum(1 for r in v if r['svg']), sorted({(r['media'] or '').rsplit('.', 1)[-1] for r in v}))
