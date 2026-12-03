"""Apply the consolidation (regrades, phrase map) to the aggregated slides; write final grade and gap tables.
Usage: python -I finalize.py <ROOT>
Reads ROOT/out2/agg/{slides.json, regrades.json, phrase-map.json, newgaps.json}, round 1 gaps.json.
Writes ROOT/out2/agg/{slides-final.json, gaps-final.json, final.md}. Later: recreated grades replace predictions."""
import collections, json, os, sys, glob

ROOT = sys.argv[1]; A = os.path.join(ROOT, 'out2', 'agg')
rows = json.load(open(os.path.join(A, 'slides.json'), encoding='utf-8'))
reg = {(r['deck'], r['slide']): r for r in json.load(open(os.path.join(A, 'regrades.json'), encoding='utf-8'))}
pm = json.load(open(os.path.join(A, 'phrase-map.json'), encoding='utf-8'))
pm_l = {k.strip().lower().rstrip('.'): v['to'] for k, v in pm.items()}
ng = {g['id']: g for g in json.load(open(os.path.join(A, 'newgaps.json'), encoding='utf-8'))}
cat = {g['id']: g for g in json.load(open(os.path.join(ROOT, 'round1', 'out', 'report1', 'gaps.json'), encoding='utf-8'))}
GR = ['exact', 'close-minor', 'close-visible', 'close-drawn', 'not-possible']

# Recreated grades (round 2 hand work), when present, replace the prediction.
rec = {}
for f in glob.glob(os.path.join(ROOT, 'recreate2', 'E*', 'grades.json')):
    for g in json.load(open(f, encoding='utf-8')):
        rec[(g['deck'], int(g['slide']))] = g

# One grading rule across reviewers (recreate2/calibration.json), when present, overrides the reviewer's grade.
cal, route = {}, {}
cf = os.path.join(ROOT, 'recreate2', 'calibration.json')
if os.path.exists(cf):
    cj = json.load(open(cf, encoding='utf-8'))
    cal = {(c['deck'], int(c['slide'])): c for c in cj.get('changes', [])}
    route = {(c['deck'], int(c['slide'])): c['routeGrade'] for c in cj.get('routeGrades', [])}

unmapped = collections.Counter()
for r in rows:
    k = (r['deck'], r['slide'])
    r['gradePredicted'] = r['grade']
    if r['round'] == 2 and k in reg:
        r['grade'] = reg[k]['to']; r['regradeRule'] = reg[k]['rule']
    r['gradeConsolidated'] = r['grade']
    ids = set(r['gaps'])
    for t in r.get('newGaps', []):
        to = pm_l.get(t.strip().lower().rstrip('.'))
        if to and to != 'drop':
            ids.add(to)
        elif not to:
            unmapped[t] += 1
    r['allGaps'] = sorted(ids)
    if r['round'] == 2 and k in rec:
        g = rec[k]
        r['source'] = 'recreated'; r['grade'] = g['grade'].replace(' ', '-')
        r['reviewerGrade'] = r['grade']
        if k in cal:
            r['grade'] = cal[k]['to'].replace(' ', '-'); r['calibrated'] = cal[k]['why']
        if k in route:
            r['routeGrade'] = route[k].replace(' ', '-')
        r['recreatedGaps'] = sorted({d.get('gap') for d in g.get('differences', []) if d.get('gap') and d.get('gap') != 'new'})

json.dump(rows, open(os.path.join(A, 'slides-final.json'), 'w', encoding='utf-8'), indent=0, ensure_ascii=False)

r2 = [r for r in rows if r['round'] == 2]; r1 = [r for r in rows if r['round'] == 1]
reach = collections.defaultdict(lambda: {'r1': [], 'r2': [], 'decks': set(), 'rec': []})
for r in rows:
    for g in r['allGaps']:
        x = reach[g]; x['r1' if r['round'] == 1 else 'r2'].append(f"{r['deck']} s-{r['slide']:02d}"); x['decks'].add(r['deck'])
        if r['source'] == 'recreated':
            x['rec'].append(f"{r['deck']} s-{r['slide']:02d}")
out = []
for gid, x in reach.items():
    meta = cat.get(gid) or ng.get(gid) or {}
    out.append({'id': gid, 'cause': meta.get('cause', '?'), 'title': meta.get('title', ''), 'statement': meta.get('statement', ''),
                'r1': len(x['r1']), 'r2': len(x['r2']), 'all': len(x['r1']) + len(x['r2']), 'decks': len(x['decks']),
                'recreatedSlides': len(x['rec']), 'recreatedExamples': x['rec'][:20], 'examples': (x['r2'] + x['r1'])[:30]})
out.sort(key=lambda g: (-g['decks'], -g['all']))
json.dump(out, open(os.path.join(A, 'gaps-final.json'), 'w', encoding='utf-8'), indent=1)

def gc(rs):
    c = collections.Counter(r['grade'] for r in rs); t = sum(c[g] for g in GR) or 1
    return ' | '.join(f"{c[g]} ({100*c[g]/t:.0f}%)" for g in GR)
L = ['# Final grades and gap reach (after consolidation)', '',
     '| set | n | exact | close-minor | close-visible | close-drawn | not-possible |', '|---|---|---|---|---|---|---|']
for name, rs in [('round 1 recreated (measured, OPF 0.37.0)', [r for r in r1 if r['source'] == 'recreated']),
                 ('round 1 all 198', r1),
                 ('round 2 recreated (measured, OPF 0.37.1)', [r for r in r2 if r['source'] == 'recreated']),
                 ('round 2 predicted (inferred, OPF 0.37.1)', [r for r in r2 if r['source'] != 'recreated']),
                 ('round 2 all', r2), ('both rounds', rows)]:
    L.append(f'| {name} | {len(rs)} | {gc(rs)} |')
L += ['', f'Unmapped new-gap phrases: {sum(unmapped.values())}', '', '| gap | cause | title | slides r1 | slides r2 | decks /200 | recreated slides showing it |', '|---|---|---|---|---|---|---|']
for g in out:
    t = g['title'] or (g['statement'][:70] + '...')
    L.append(f"| {g['id']} | {g['cause']} | {t} | {g['r1']} | {g['r2']} | {g['decks']} | {g['recreatedSlides']} |")
rec2 = [r for r in r2 if r['source'] == 'recreated']
L += ['', '## Prediction against recreation (round 2, 99 slides)', '', 'Rows: consolidated prediction; columns: final recreated grade.', '',
      '| predicted / recreated | ' + ' | '.join(GR) + ' |', '|---|' + '---|' * len(GR)]
for gp in GR:
    L.append(f'| {gp} | ' + ' | '.join(str(sum(1 for r in rec2 if r['gradeConsolidated'] == gp and r['grade'] == g)) for g in GR) + ' |')
same = sum(1 for r in rec2 if r['gradeConsolidated'] == r['grade']); rk = {g: i for i, g in enumerate(GR)}
within1 = sum(1 for r in rec2 if abs(rk[r['gradeConsolidated']] - rk[r['grade']]) <= 1)
opt = sum(1 for r in rec2 if rk[r['gradeConsolidated']] < rk[r['grade']])
L += ['', f'Same grade {same}/{len(rec2)}; within one grade {within1}/{len(rec2)}; prediction better than recreation {opt}, worse {len(rec2)-same-opt}.']
# Estimate for all round 2 slides: each predicted grade spread by the sample's recreated distribution for that prediction.
est = collections.Counter()
pred_rows = [r for r in r2 if r['source'] != 'recreated']
for gp in GR:
    row = collections.Counter(r['grade'] for r in rec2 if r['gradeConsolidated'] == gp); n = sum(row.values())
    m = sum(1 for r in pred_rows if r['gradeConsolidated'] == gp)
    for g in GR:
        est[g] += m * (row[g] / n if n else (1 if g == gp else 0))
for r in rec2:
    est[r['grade']] += 1
t = sum(est.values())
L += ['', '**Round 2, all 2,557 slides, estimated as if recreated** (inferred: predictions spread by the sample confusion rows; the sample is stratified, not proportional, so this is a rough correction): ' +
      ', '.join(f"{g} {est[g]:.0f} ({100*est[g]/t:.0f}%)" for g in GR) + '.']
rg = [r for r in rec2 if r.get('routeGrade')]
if rg:
    L += ['', f'Slides with a stated format-native route grade: {len(rg)}: ' + ', '.join(f"{r['deck']} s-{r['slide']:02d} {r['grade']} (route {r['routeGrade']})" for r in rg)]
open(os.path.join(A, 'final.md'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')
print('\n'.join(L[:12]))
