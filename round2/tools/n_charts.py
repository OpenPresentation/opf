"""Per chart in a .pptx: slide index, slide background kind, color-map override, series/point fill colors, text color refs.
Usage: n_charts.py <file.pptx>..."""
import posixpath, re, sys, zipfile
for path in sys.argv[1:]:
    z = zipfile.ZipFile(path)
    pres = z.read('ppt/presentation.xml').decode()
    prels = z.read('ppt/_rels/presentation.xml.rels').decode()
    rid = {}
    for m in re.finditer(r'<Relationship [^>]*>', prels):
        a = re.search(r'Id="([^"]+)"', m.group(0)); b = re.search(r'Target="([^"]+)"', m.group(0)); rid[a.group(1)] = b.group(1)
    order = [posixpath.normpath(posixpath.join('ppt', rid[r])) for r in re.findall(r'<p:sldId [^>]*r:id="(rId\d+)"', pres)]
    for i, s in enumerate(order, 1):
        x = z.read(s).decode()
        rels = z.read(posixpath.join(posixpath.dirname(s), '_rels', posixpath.basename(s) + '.rels')).decode()
        charts = re.findall(r'Target="\.\./charts/(chart\d+\.xml)"', rels)
        if not charts: continue
        bg = re.search(r'<p:bg>.*?</p:bg>', x, re.S)
        bgk = 'none' if not bg else ('gradient' if 'gradFill' in bg.group(0) else 'picture' if 'blipFill' in bg.group(0) else 'solid ' + ','.join(re.findall(r'(?:srgbClr|schemeClr) val="(\w+)"', bg.group(0))))
        ovr = 'inverted' if 'bg1="dk1"' in x else 'none'
        for c in charts:
            cx = z.read('ppt/charts/' + c).decode()
            ser = re.findall(r'<c:ser>.*?</c:ser>', cx, re.S)
            fills = []
            for sr in ser:
                fills += re.findall(r'<a:solidFill><a:srgbClr val="(\w+)"', sr)
            txt = set()
            for tag in ('c:title', 'c:dLbls', 'c:catAx', 'c:valAx', 'c:legend'):
                for m in re.finditer('<' + tag + '>.*?</' + tag + '>', cx, re.S):
                    for t in re.findall(r'<a:defRPr[^>]*>.*?</a:defRPr>|<a:rPr[^>]*>.*?</a:rPr>', m.group(0), re.S):
                        txt |= set(re.findall(r'(?:schemeClr|srgbClr) val="(\w+)"', t))
            kind = re.findall(r'<c:(\w+Chart)>', cx)
            print(path.replace(chr(92), '/').split('/')[-1], 's%d' % i, c, kind, 'bg', bgk, 'map', ovr, 'fills', sorted(set(fills)), 'text', sorted(txt))
