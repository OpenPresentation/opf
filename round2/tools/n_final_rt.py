"""Write native/roundtrip.json: imports, findings by rule (PowerPoint copy and OPF's own export as control),
render findings, round-trip scores and a same/changed class per slide.
Usage: n_final_rt.py <rtfind.json> <controlfind.json> <scores-rt.json> <pairs-rt.json> <seen-rt.json> <out.json>"""
import collections, json, statistics as st, sys
rf, cf, sc, pr, seen, out = sys.argv[1:7]
rt = json.load(open(rf, encoding='utf8')); ctl = json.load(open(cf, encoding='utf8'))
scores = json.load(open(sc, encoding='utf8')); pairs = {p['name']: p for p in json.load(open(pr, encoding='utf8'))}
def cls(m):
    return 'same' if m <= 1.0 else 'changed (background or layout)' if m > 60 else 'changed'
slides = {}
tot = collections.Counter(); tot_cur = collections.Counter()
for k, rows in scores.items():
    pm = {s['n']: s for s in pairs[k]['slides']}
    slides[k] = []
    for r in rows:
        c = cls(r['mad'])
        slides[k].append({**r, 'class': c, 'renderedAs': pm[r['n']].get('renderedAs'), 'continuedOnto': pm[r['n']].get('continued')})
        tot[c] += 1
        if '0370' not in k: tot_cur[c] += 1
allm = [r['mad'] for rows in scores.values() for r in rows]
res = {'method': 'opf 0.37.1 convert resaved.pptx -> .opf.json, then -> PNG; images given their source files (png-assets) because the importer writes the source deck\'s relative image paths; score as in scores.json against the original preview.',
       'imports': {'ok': sum(1 for v in rt['files'].values() if v['import']['ok']), 'files': len(rt['files'])},
       'importRules': rt['importRules'], 'importRuleFiles': rt['importRuleFiles'],
       'renderRulesAsImported': rt['renderRules'],
       'controlImportOfOpfExport': {'note': 'same files (27: 0.37.1 decks, probes, proofs) imported from the .pptx OPF wrote, without PowerPoint', 'importRules': ctl['importRules']},
       'resaveOnlyRules': {'import/table-data-provenance-changed': ['rr1-0371-D09 /slides/4/tables/0', 'rr1-0371-D11 /slides/1/tables/0..2']},
       'scores': {'slides': len(allm), 'medianMad': round(st.median(allm), 3), 'classes': dict(tot), 'classesWithout0370': dict(tot_cur)},
       'seen': json.load(open(seen, encoding='utf8')), 'files': rt['files'], 'slides': slides}
json.dump(res, open(out, 'w', encoding='utf8'), indent=1)
print(res['imports'], res['scores'])
