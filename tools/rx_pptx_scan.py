# Summarize each slide of a PPTX: counts of shapes, pictures, charts, connectors, custom geometry, presets, arrowheads.
# usage: rx_pptx_scan.py deck.pptx
import sys, zipfile, re
z = zipfile.ZipFile(sys.argv[1])
names = sorted([n for n in z.namelist() if re.match(r'ppt/slides/slide\d+\.xml$', n)], key=lambda n: int(re.findall(r'\d+', n)[0]))
for n in names:
    x = z.read(n).decode('utf8')
    rels = z.read(n.replace('slides/', 'slides/_rels/') + '.rels').decode('utf8')
    pics = re.findall(r'<p:pic>.*?</p:pic>', x, re.S)
    picdesc = [re.search(r'descr="([^"]*)"', p).group(1)[:40] if re.search(r'descr="([^"]*)"', p) else '' for p in pics]
    print(n.split('/')[-1], 'sp', x.count('<p:sp>'), 'pic', len(pics), 'chart', rels.count('/chart'), 'cxn', x.count('<p:cxnSp'),
          'custGeom', x.count('<a:custGeom'), 'presets', sorted(set(re.findall(r'prstGeom prst="(\w+)"', x))),
          'tailEnd', len(re.findall(r'<a:tailEnd type="(?!none)', x)), 'graphicFrame', x.count('<p:graphicFrame'), 'tbl', x.count('<a:tbl>'),
          'dgm', rels.count('diagram'), 'pics:', picdesc)
