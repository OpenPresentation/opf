"""Write native/roundtrip2.json from the round-trip work files.
Usage: n2_final_rt.py <work2 dir> <out.json>"""
import collections, json, os, statistics as st, sys
w, out = sys.argv[1:3]
L = lambda n: json.load(open(os.path.join(w, n), encoding='utf8'))
rt, ctl, sc, split = L('rtfind.json'), L('controlfind.json'), L('scores-rt.json'), L('rtsplit.json')
only = {}
for d in rt['files']:
    a = collections.Counter(rt['files'][d]['import']['rules']); b = collections.Counter(ctl['files'][d]['import']['rules'])
    if a != b: only[d.split('-')[-1]] = {'onlyPowerPointCopy': dict(a - b), 'onlyOpfExport': dict(b - a)}
slides = {}
for k, rows in sc.items():
    eid = k.split('-')[-1]
    for r in rows:
        key = '%s s-%02d' % (eid, r['orig'])
        m = r['mad']
        slides[key] = {'mad': m, 'share24': r['share24'], 'class': 'same' if m <= 1 else 'changed (background or layout)' if m > 60 else 'changed',
                       'sheet': r['sheet'], 'split': split['slides'].get(key)}
cc = collections.Counter(v['class'] for v in slides.values())
renders = {}
for d in rt['files']:
    p = os.path.join(os.path.dirname(w), 'roundtrip2', d)
    rr = collections.Counter(); ra = None
    for n, c in (('render.json', rr),):
        j = json.load(open(os.path.join(p, n), encoding='utf8'))
        c.update(x['ruleId'] for x in j.get('findings', []))
    if os.path.exists(os.path.join(p, 'render-assets.json')):
        ra = collections.Counter(x['ruleId'] for x in json.load(open(os.path.join(p, 'render-assets.json'), encoding='utf8')).get('findings', []))
    renders[d.split('-')[-1]] = {'asImported': dict(rr), 'withAssets': dict(ra) if ra is not None else None}
mads = [v['mad'] for v in slides.values()]
res = {'method': "opf 0.37.1 convert run-2/files/<id>/resaved.pptx -> roundtrip2/<deck>/<deck>.opf.json, then -> PNG (png/); decks whose images keep relative paths rendered again with recreate2/<id>/assets copied beside them (png-assets/). Control: OPF's own export imported (roundtrip2-control/, rendered to png-assets/). Scores as in scores2.json, original preview against the round-trip render; class: same (mad <= 1), changed, changed (background or layout) (mad > 60). split.rtVsCtl: the PowerPoint copy's import against the control import, rendered.",
       'imports': {'powerpointCopy': {'ok': sum(1 for v in rt['files'].values() if v['import']['ok']), 'files': len(rt['files'])},
                   'opfExportControl': {'ok': sum(1 for v in ctl['files'].values() if v['import']['ok']), 'files': len(ctl['files'])}},
       'importRules': {'powerpointCopy': rt['importRules'], 'opfExportControl': ctl['importRules'], 'filesPerRule': {k: sorted(v) for k, v in rt['importRuleFiles'].items()} if 'importRuleFiles' in rt else None},
       'findingsOnlyOnOneSide': only,
       'renderRules': {'asImported': rt['renderRules'], 'perDeck': renders},
       'scores': {'slides': len(mads), 'medianMad': round(st.median(mads), 3), 'classes': dict(cc), 'splitClasses': split['classes'],
                  'differBetweenCopies': sorted(k for k, v in slides.items() if v['split'] and v['split']['rtVsCtl'] > 0.05)},
       'variants': L('variant.json'), 'charts': L('chartimport.json'), 'seen': L('seen-rt.json'), 'slides': slides}
json.dump(res, open(out, 'w', encoding='utf8'), indent=1)
print(res['imports'], res['scores'])
