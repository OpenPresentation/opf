"""Give every slide of a pairs.json a sheet title with the original slide number from recreate2/<id>/draft.json
(deck slide k -> draft[k-1].slide), e.g. 'E042 s-07'. Also writes 'orig' per slide.
Usage: n2_relabel.py <pairs.json> <recreate2 dir> <out pairs.json>"""
import json, os, sys
src, rec, out = sys.argv[1:4]
pairs = json.load(open(src, encoding='utf8'))
for d in pairs:
    eid = d['name'].split('-')[-1]
    draft = json.load(open(os.path.join(rec, eid, 'draft.json'), encoding='utf8'))
    d['id'] = eid
    for s in d['slides']:
        o = draft[s['n'] - 1]['slide'] if s['n'] <= len(draft) else None
        s['orig'] = o
        s['title'] = f'{eid} s-{o:02d}' if o else f'{eid} deck slide {s["n"]}'
    if len(draft) != len(d['slides']):
        print('mismatch', d['name'], len(draft), len(d['slides']))
json.dump(pairs, open(out, 'w', encoding='utf8'), indent=1)
print(len(pairs), 'decks relabeled')
