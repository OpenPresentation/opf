"""Deck design.variant and per-slide variants: source deck (JSON or YAML) against each imported deck, for every deck.
Usage: n2_variant.py <recreate2 dir> <roundtrip dir> <control dir> <out.json>"""
import glob, json, os, sys
import yaml
rec, rt, ctl, out = sys.argv[1:5]
def load(p):
    return json.load(open(p, encoding='utf8')) if p.endswith('.json') else yaml.safe_load(open(p, encoding='utf8'))
def sv(d):
    return [((s.get('design') or {}).get('variant')) for s in d.get('slides', [])]
def dv(d):
    return (d.get('design') or {}).get('variant')
res = {}; tally = {'deckLost': [], 'slideLost': [], 'deckChanged': [], 'slideChanged': []}
for d in sorted(os.listdir(rec)):
    src = glob.glob(os.path.join(rec, d, '*.opf.json')) + glob.glob(os.path.join(rec, d, '*.opf.yaml'))
    if not src: continue
    a = load(src[0]); e = {'source': {'deck': dv(a), 'slides': sv(a)}}
    for k, base in (('powerpoint', rt), ('control', ctl)):
        p = os.path.join(base, 'rec2-' + d, 'rec2-' + d + '.opf.json')
        if os.path.exists(p):
            b = load(p); e[k] = {'deck': dv(b), 'slides': sv(b)}
    res[d] = e
    pp = e.get('powerpoint')
    if pp:
        if e['source']['deck'] and pp['deck'] != e['source']['deck']:
            (tally['deckLost'] if not pp['deck'] else tally['deckChanged']).append(d)
        for i, v in enumerate(e['source']['slides']):
            w = pp['slides'][i] if i < len(pp['slides']) else None
            if v and w != v:
                (tally['slideLost'] if not w else tally['slideChanged']).append('%s slide %d' % (d, i + 1))
json.dump({'tally': tally, 'decks': res}, open(out, 'w', encoding='utf8'), indent=1)
srcdeck = sum(1 for v in res.values() if v['source']['deck']); srcsl = sum(1 for v in res.values() for x in v['source']['slides'] if x)
print('source decks with variant', srcdeck, 'slides with variant', srcsl)
print({k: len(v) for k, v in tally.items()})
print(tally)
