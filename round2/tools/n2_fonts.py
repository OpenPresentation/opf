"""Fonts per deck of a native run and where PowerPoint could find each family: Windows system fonts, the user's
installed fonts, Office cloud fonts (folder names), or none; and whether the export embeds fonts.
Usage: n2_fonts.py <run dir> <inputs dir> <cloud fonts dir> <out.json>"""
import collections, glob, json, os, sys, zipfile
from PIL import ImageFont
run, inp, cloud, out = sys.argv[1:5]
def fams(dirs):
    s = set()
    for d in dirs:
        for p in glob.glob(os.path.join(d, '*.[ot]t[fc]')) + glob.glob(os.path.join(d, '*.TTF')):
            try:
                fam, sty = ImageFont.truetype(p, 10).getname()
                s.add(fam.lower()); s.add((fam + ' ' + sty).lower())
            except Exception:
                pass
    return s
system = fams(['C:/Windows/Fonts'])
user = fams([os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Microsoft/Windows/Fonts')])
cl = {d.lower() for d in os.listdir(cloud)} if os.path.isdir(cloud) else set()
def where(f):
    k = f.lower()
    return 'system' if k in system else 'user' if k in user else 'cloud' if k in cl else 'missing'
def walk(objs, c):
    for o in objs:
        for f in o.get('fonts') or []:
            c[f] += 1
        walk(o.get('objects') or [], c)
runj = json.load(open(os.path.join(run, 'run.json'), encoding='utf8'))
res = {'decks': {}, 'families': {}}
allf = collections.Counter()
for f in runj['files']:
    r = json.load(open(os.path.join(run, f['result']), encoding='utf8'))
    deck = r['file']['path'].split('/')[0]
    c = collections.Counter()
    for s in r['slides']:
        walk(s['objects'], c)
    z = zipfile.ZipFile(os.path.join(inp, r['file']['path']))
    emb = [n for n in z.namelist() if n.startswith('ppt/fonts/')]
    pres = z.read('ppt/presentation.xml').decode('utf8')
    res['decks'][deck] = {'fonts': {k: where(k) for k in c}, 'embeddedFiles': len(emb), 'embeddedFontLst': 'embeddedFontLst' in pres}
    allf.update(c.keys())
res['families'] = {k: {'decks': n, 'where': where(k)} for k, n in allf.most_common()}
json.dump(res, open(out, 'w', encoding='utf8'), indent=1)
for k, v in res['families'].items():
    print(k, v)
print('embedding', collections.Counter((v['embeddedFiles'] > 0, v['embeddedFontLst']) for v in res['decks'].values()))
