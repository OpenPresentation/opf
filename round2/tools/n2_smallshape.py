"""Text on slide shapes (the overlay layer, slides[i].shapes[j]) authored under 12 pt, and the size the export writes for
that shape's runs. Usage: n2_smallshape.py <recreate2 dir> <inputs dir> <out.json>"""
import glob, json, os, posixpath, re, sys, zipfile
import yaml
rec, inp, out = sys.argv[1:4]
res = []
for d in sorted(os.listdir(rec)):
    src = glob.glob(os.path.join(rec, d, '*.opf.json')) + glob.glob(os.path.join(rec, d, '*.opf.yaml'))
    if not src: continue
    p = src[0]
    doc = json.load(open(p, encoding='utf8')) if p.endswith('.json') else yaml.safe_load(open(p, encoding='utf8'))
    draft = json.load(open(os.path.join(rec, d, 'draft.json'), encoding='utf8'))
    px = os.path.join(inp, 'rec2-' + d, 'rec2-' + d + '.pptx'); z = zipfile.ZipFile(px)
    pres = z.read('ppt/presentation.xml').decode(); prels = z.read('ppt/_rels/presentation.xml.rels').decode()
    rid = {}
    for m in re.finditer(r'<Relationship [^>]*>', prels):
        a = re.search(r'Id="([^"]+)"', m.group(0)); b = re.search(r'Target="([^"]+)"', m.group(0)); rid[a.group(1)] = b.group(1)
    order = [posixpath.normpath(posixpath.join('ppt', rid[r])) for r in re.findall(r'<p:sldId [^>]*r:id="(rId\d+)"', pres)]
    for i, s in enumerate(doc.get('slides', [])):
        for j, sh in enumerate(s.get('shapes') or []):
            runs = sh.get('text') if isinstance(sh.get('text'), list) else []
            base = sh.get('fontSize')
            sizes = [r.get('fontSize', base) for r in runs if isinstance(r, dict)] or ([base] if base else [])
            small = [x for x in sizes if isinstance(x, (int, float)) and x < 12]
            if not small: continue
            x = z.read(order[i]).decode('utf8')
            m = re.search(r'<p:sp>(?:(?!</p:sp>).)*?name="OPF shape slides\.%d\.shapes\.%d"(?:(?!</p:sp>).)*</p:sp>' % (i, j), x, re.S)
            written = sorted({int(v) / 100 for v in re.findall(r'<a:rPr[^>]*\bsz="(\d+)"', m.group(0))}) if m else None
            res.append({'deck': d, 'slide': 's-%02d' % draft[i]['slide'], 'shape': j, 'authoredPt': sorted(set(small)), 'exportPt': written})
json.dump(res, open(out, 'w', encoding='utf8'), indent=1)
for r in res: print(r)
print(len(res), 'shapes')
