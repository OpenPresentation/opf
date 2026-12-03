"""Round-trip pairs: preview of the original (left) against the render of the imported deck (right), using png-assets/
(rendered with the image files copied beside it) where it exists, else png/. Slides the renderer continued onto more
slides shift later slides, as in n_pairs.py. Usage: n2_rtpairs.py <inputs dir> <roundtrip dir> <out pairs.json>"""
import glob, json, os, re, sys
inp, rt, out = sys.argv[1:4]
def previews(folder):
    o = {}
    for f in glob.glob(os.path.join(folder, 's*.png')):
        m = re.search(r's-(\d+)\.png$', f)
        if m: o[int(m.group(1))] = f
        elif os.path.basename(f) == 's.png': o[1] = f
    return o
pairs = []
for d in sorted(os.listdir(rt)):
    sub = 'png-assets' if os.path.isdir(os.path.join(rt, d, 'png-assets')) else 'png'
    rep = os.path.join(rt, d, 'render-assets.json' if sub == 'png-assets' else 'render.json')
    rp = previews(os.path.join(rt, d, sub)); pv = previews(os.path.join(inp, d, 'preview'))
    extra = {}
    if os.path.exists(rep):
        for f in json.load(open(rep, encoding='utf8')).get('findings', []):
            if f['ruleId'] == 'render/slide-continued':
                i = int(f['path'].split('/')[2]) + 1
                m = re.search(r'drawn on (\d+) slides', f['message'])
                extra[i] = int(m.group(1)) - 1
    slides = []
    for k in sorted(pv):
        shift = sum(v for i, v in extra.items() if i < k)
        slides.append({'n': k, 'left': pv[k], 'right': rp.get(k + shift), 'renderedAs': k + shift, 'continued': extra.get(k, 0), 'folder': sub})
    pairs.append({'name': d, 'label': d, 'slides': slides})
json.dump(pairs, open(out, 'w', encoding='utf8'), indent=1)
print(len(pairs), 'decks', sum(len(p['slides']) for p in pairs), 'slides', 'continued', sum(1 for p in pairs for s in p['slides'] if s['continued']), 'missing', sum(1 for p in pairs for s in p['slides'] if not s['right']))
