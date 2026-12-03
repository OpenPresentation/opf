"""Tally import and render findings by rule id over a round-trip folder.
Usage: n_rtfind.py <roundtrip dir> <out.json>"""
import collections, json, os, sys
rt, out = sys.argv[1:3]
res = {'files': {}, 'importRules': {}, 'renderRules': {}}
ci, cr = collections.Counter(), collections.Counter()
fi = collections.defaultdict(set)
for d in sorted(os.listdir(rt)):
    p = os.path.join(rt, d)
    if not os.path.isdir(p): continue
    e = {}
    for k, c in (('import', ci), ('render', cr)):
        f = os.path.join(p, k + '.json')
        if not os.path.exists(f): e[k] = None; continue
        j = json.load(open(f, encoding='utf8'))
        fc = collections.Counter(x['ruleId'] for x in j.get('findings', []))
        c.update(fc)
        if k == 'import':
            for r in fc: fi[r].add(d)
        e[k] = {'ok': j.get('ok'), 'rules': dict(fc), 'paths': [[x['ruleId'], x.get('path')] for x in j.get('findings', [])]}
    pngs = os.path.join(p, 'png')
    e['pngs'] = len(os.listdir(pngs)) if os.path.isdir(pngs) else 0
    res['files'][d] = e
res['importRules'] = dict(ci.most_common())
res['renderRules'] = dict(cr.most_common())
res['importRuleFiles'] = {r: sorted(v) for r, v in fi.items()}
json.dump(res, open(out, 'w', encoding='utf8'), indent=1)
print('ok imports', sum(1 for v in res['files'].values() if v['import'] and v['import']['ok']), 'of', len(res['files']))
print('import rules'); [print(' ', r, n, len(fi[r])) for r, n in ci.most_common()]
print('render rules'); [print(' ', r, n) for r, n in cr.most_common()]
