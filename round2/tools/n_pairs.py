"""Build pairs.json for n_score.py.

Usage:
  n_pairs.py native <run dir> <inputs dir> <out pairs.json>      preview (left) vs PowerPoint picture (right)
  n_pairs.py roundtrip <inputs dir> <roundtrip dir> <out pairs.json>   preview of original (left) vs preview after round trip (right)
Previews are <inputs>/<deck>/preview/s-N.png (or s.png for a one-slide deck); round-trip renders are <roundtrip>/<deck>/png/s-N.png.
"""
import glob
import json
import os
import re
import sys


def previews(folder):
    files = glob.glob(os.path.join(folder, 's*.png'))
    out = {}
    for f in files:
        m = re.search(r's-(\d+)\.png$', f)
        if m:
            out[int(m.group(1))] = f
        elif os.path.basename(f) == 's.png':
            out[1] = f
    return out


def label(deck):
    return deck


mode = sys.argv[1]
pairs = []
if mode == 'native':
    run, inp, out = sys.argv[2:5]
    runj = json.load(open(os.path.join(run, 'run.json'), encoding='utf8'))
    for f in runj['files']:
        r = json.load(open(os.path.join(run, f['result']), encoding='utf8'))
        deck = r['file']['path'].split('/')[0]
        pv = previews(os.path.join(inp, deck, 'preview'))
        folder = os.path.dirname(os.path.join(run, f['result']))
        visible = [s for s in r['slides'] if not s['hidden']]
        slides = []
        for k, s in enumerate(visible, 1):
            slides.append({'n': k, 'left': pv.get(k), 'right': os.path.join(folder, s['picture']) if s['picture'] else None})
        pairs.append({'name': deck, 'label': deck, 'slides': slides})
elif mode == 'roundtrip':
    # optional 5th argument: png subfolder (default png) and its render report (png -> render.json, png-x -> render-x.json)
    inp, rt, out = sys.argv[2:5]
    sub = sys.argv[5] if len(sys.argv) > 5 else 'png'
    report = 'render.json' if sub == 'png' else 'render' + sub[3:] + '.json'
    for d in sorted(os.listdir(rt)):
        rp = previews(os.path.join(rt, d, sub))
        if not rp:
            continue
        pv = previews(os.path.join(inp, d, 'preview'))
        # a slide the renderer continued onto more slides shifts every later slide; compare each original slide with
        # the first slide it starts on
        extra = {}
        rj = os.path.join(rt, d, report)
        if os.path.exists(rj):
            for f in json.load(open(rj, encoding='utf8')).get('findings', []):
                if f['ruleId'] == 'render/slide-continued':
                    i = int(f['path'].split('/')[2]) + 1
                    m = re.search(r'drawn on (\d+) slides', f['message'])
                    extra[i] = int(m.group(1)) - 1
        slides = []
        for k in sorted(pv):
            shift = sum(v for i, v in extra.items() if i < k)
            slides.append({'n': k, 'left': pv.get(k), 'right': rp.get(k + shift), 'renderedAs': k + shift, 'continued': extra.get(k, 0)})
        pairs.append({'name': d, 'label': d, 'slides': slides})
json.dump(pairs, open(out, 'w', encoding='utf8'), indent=1)
print(len(pairs), 'decks', sum(len(p['slides']) for p in pairs), 'slides')
