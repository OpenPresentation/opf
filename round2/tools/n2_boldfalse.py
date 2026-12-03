"""Runs authored with bold: false: what the export writes for them (b attribute) and whether the shape is a placeholder
whose master/layout default is bold. Text is not printed, only lengths.
Usage: n2_boldfalse.py <recreate2 dir> <inputs dir> <out.json>"""
import glob, json, os, re, sys, zipfile
import yaml
rec, inp, out = sys.argv[1:4]
def runs(node, acc):
    if isinstance(node, dict):
        if node.get('bold') is False and isinstance(node.get('text'), str):
            acc.append(node['text'])
        for v in node.values():
            runs(v, acc)
    elif isinstance(node, list):
        for v in node:
            runs(v, acc)
res = {}
for d in sorted(os.listdir(rec)):
    src = glob.glob(os.path.join(rec, d, '*.opf.json')) + glob.glob(os.path.join(rec, d, '*.opf.yaml'))
    if not src: continue
    p = src[0]
    doc = json.load(open(p, encoding='utf8')) if p.endswith('.json') else yaml.safe_load(open(p, encoding='utf8'))
    acc = []; runs(doc, acc)
    if not acc: continue
    px = os.path.join(inp, 'rec2-' + d, 'rec2-' + d + '.pptx')
    z = zipfile.ZipFile(px)
    master = z.read('ppt/slideMasters/slideMaster1.xml').decode('utf8')
    ts = re.search(r'<p:titleStyle>.*?</a:lvl1pPr>', master, re.S)
    mbold = bool(ts and re.search(r'<a:defRPr[^>]*\bb="1"', ts.group(0)))
    rows = []
    for t in acc:
        te = t.replace('&', '&amp;').replace("'", '&apos;').replace('"', '&quot;').replace('<', '&lt;').replace('>', '&gt;')
        hit = None
        for n in sorted(x for x in z.namelist() if re.match(r'ppt/slides/slide\d+\.xml$', x)):
            x = z.read(n).decode('utf8')
            for sp in re.findall(r'<p:sp>.*?</p:sp>', x, re.S):
                for m in re.finditer(r'<a:r>(<a:rPr[^>]*>)(?:.*?)<a:t>([^<]*)</a:t>', sp, re.S):
                    if m.group(2) and (m.group(2) == te or te.startswith(m.group(2))):
                        b = re.search(r'\bb="(\d)"', m.group(1))
                        ph = re.search(r'<p:ph[^>]*type="(\w+)"', sp)
                        hit = {'slidePart': n.split('/')[-1], 'b': b.group(1) if b else None, 'placeholder': ph.group(1) if ph else None}
                        if ph:
                            rel = z.read('ppt/slides/_rels/' + n.split('/')[-1] + '.rels').decode('utf8')
                            lay = re.search(r'slideLayouts/(slideLayout\d+\.xml)', rel).group(1)
                            lx = z.read('ppt/slideLayouts/' + lay).decode('utf8')
                            lsp = [q for q in re.findall(r'<p:sp>.*?</p:sp>', lx, re.S) if re.search(r'<p:ph[^>]*type="' + ph.group(1) + '"', q)]
                            lv = re.search(r'<a:lvl1pPr.*?</a:lvl1pPr>', lsp[0], re.S) if lsp else None
                            hit['layoutDefaultBold'] = bool(lv and re.search(r'<a:defRPr[^>]* b="1"', lv.group(0)))
                        break
                if hit: break
            if hit: break
        rows.append({'chars': len(t), **(hit or {'found': False})})
    res[d] = {'masterTitleBold': mbold, 'runs': rows}
json.dump(res, open(out, 'w', encoding='utf8'), indent=1)
for d, v in res.items():
    print(d, 'masterTitleBold', v['masterTitleBold'], [(r.get('placeholder'), r.get('b'), r.get('layoutDefaultBold')) for r in v['runs']])
