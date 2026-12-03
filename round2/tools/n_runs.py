"""Print shape names and their first run properties for one slide of a .pptx, plus the slide's color-map override and background.
Usage: n_runs.py <file.pptx> <slide number in presentation order> [name filter]"""
import posixpath, re, sys, zipfile
path, n = sys.argv[1], int(sys.argv[2]); filt = sys.argv[3] if len(sys.argv) > 3 else ''
z = zipfile.ZipFile(path)
pres = z.read('ppt/presentation.xml').decode(); prels = z.read('ppt/_rels/presentation.xml.rels').decode()
rid = {}
for m in re.finditer(r'<Relationship [^>]*>', prels):
    a = re.search(r'Id="([^"]+)"', m.group(0)); b = re.search(r'Target="([^"]+)"', m.group(0)); rid[a.group(1)] = b.group(1)
order = [posixpath.normpath(posixpath.join('ppt', rid[r])) for r in re.findall(r'<p:sldId [^>]*r:id="(rId\d+)"', pres)]
x = z.read(order[n - 1]).decode()
m = re.search(r'<p:clrMapOvr>.*?</p:clrMapOvr>', x, re.S); print('map', 'inverted' if m and 'bg1="dk1"' in m.group(0) else 'master')
m = re.search(r'<p:bg>.*?</p:bg>', x, re.S); print('bg', m.group(0)[:160] if m else None)
for m in re.finditer(r'<p:sp>.*?</p:sp>', x, re.S):
    t = m.group(0); nm = re.search(r'name="([^"]*)"', t).group(1)
    if filt and filt not in nm: continue
    txt = ''.join(re.findall(r'<a:t>([^<]*)</a:t>', t))[:30]
    r = re.findall(r'<a:rPr[^>]*>.*?</a:rPr>|<a:rPr[^>]*/>', t, re.S)
    print(nm, '|', txt, '|', (r[0][:260] if r else ''))
