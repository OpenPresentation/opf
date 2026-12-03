"""Charts on import: per chart in the source deck (JSON or YAML), its colors/highlight/legend/dataLabels/type against the
same chart (by order) in each imported deck. Usage: n2_chartcolors.py <recreate2 dir> <roundtrip dir> <control dir> <out.json>"""
import glob, json, os, sys
import yaml
rec, rt, ctl, out = sys.argv[1:5]
KEYS = ('type', 'colors', 'highlight', 'legend', 'dataLabels', 'stacked', 'axes')
def load(p):
    return json.load(open(p, encoding='utf8')) if p.endswith('.json') else yaml.safe_load(open(p, encoding='utf8'))
def charts(node, acc):
    if isinstance(node, dict):
        if isinstance(node.get('chart'), dict):
            acc.append(node['chart'])
        for v in node.values(): charts(v, acc)
    elif isinstance(node, list):
        for v in node: charts(v, acc)
    return acc
res = {}; tot = {'charts': 0}
for d in sorted(os.listdir(rec)):
    src = glob.glob(os.path.join(rec, d, '*.opf.json')) + glob.glob(os.path.join(rec, d, '*.opf.yaml'))
    if not src: continue
    a = charts(load(src[0]), [])
    if not a: continue
    rows = []
    for k, base in (('powerpoint', rt), ('control', ctl)):
        p = os.path.join(base, 'rec2-' + d, 'rec2-' + d + '.opf.json')
        b = charts(load(p), []) if os.path.exists(p) else []
        for i, c in enumerate(a):
            e = b[i] if i < len(b) else None
            diff = {key: [c.get(key), e.get(key) if e else None] for key in KEYS if (c.get(key) != (e.get(key) if e else None))}
            rows.append({'copy': k, 'chart': i, 'importedCharts': len(b), 'diff': diff})
            if k == 'powerpoint':
                tot['charts'] += 1
                for key in diff: tot[key] = tot.get(key, 0) + 1
    res[d] = rows
json.dump({'totals': tot, 'decks': res}, open(out, 'w', encoding='utf8'), indent=1)
print(tot)
for d, rows in res.items():
    for r in rows:
        if r['copy'] == 'powerpoint': print(d, r['chart'], {k: v for k, v in r['diff'].items()})
