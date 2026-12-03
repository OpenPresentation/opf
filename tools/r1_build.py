import json, sys, os, csv, glob, collections
root = sys.argv[1]
ns = {}
exec(open(os.path.join(root, 'tools/r1_data.py')).read(), ns)
SUB, NOTES, G, REC = ns['SUB'], ns['NOTES'], ns['G'], ns['RECREATED']
cls = {('%s-%02d' % (x['deck'], x['slide'])): x for x in json.load(open(os.path.join(root, 'out/classify/all.json')))}
team = {}
for f in glob.glob(os.path.join(root, 'recreate/D*/grades.json')):
    for g in json.load(open(f)):
        team['%s-%02d' % (g['deck'], g['slide'])] = g
assert set(SUB) == set(cls), (set(cls) - set(SUB), set(SUB) - set(cls))
assert set(team) == REC, (set(team) ^ REC)
for g in G:
    for k in g['need']:
        assert k in cls, (g['id'], k)
    for k in g['showed']:
        assert k in REC, ('showed not recreated', g['id'], k)
gaps_of = collections.defaultdict(list)
for g in G:
    for k in g['need']:
        gaps_of[k].append(g['id'])
rows = []
for k in sorted(cls):
    c = cls[k]; t = team.get(k)
    rows.append({'deck': c['deck'], 'slide': c['slide'], 'kind': c['kind'],
                 'source': 'recreated' if k in REC else 'predicted',
                 'teamGrade': t['grade'] if t else ('predicted ' + ''),
                 'grade': SUB[k][0],
                 'authored': t.get('authored', '') if t else '',
                 'gaps': gaps_of.get(k, []),
                 'note': NOTES.get(k, '')})
out = os.path.join(root, 'out/report1')
json.dump(rows, open(os.path.join(out, 'slides.json'), 'w'), indent=1)
with open(os.path.join(out, 'slides.csv'), 'w', newline='') as fh:
    w = csv.writer(fh); w.writerow(['deck', 'slide', 'kind', 'source', 'grade', 'authored', 'gaps', 'note'])
    for r in rows: w.writerow([r['deck'], r['slide'], r['kind'], r['source'], r['grade'], r['authored'], ' '.join(r['gaps']), r['note']])
for g in G:
    g['countShowed'] = len(g['showed']); g['countNeed'] = len(g['need'])
    g['decksNeed'] = len({k[:3] for k in g['need']})
json.dump(G, open(os.path.join(out, 'gaps.json'), 'w'), indent=1)
# ---- shares
GR = ['exact', 'close-minor', 'close-visible', 'close-drawn', 'not possible']
def tab(sel):
    c = collections.Counter(r['grade'] for r in sel); n = len(sel)
    return n, c
def line(label, sel):
    n, c = tab(sel)
    return '| %s | %d | %s |' % (label, n, ' | '.join('%d (%.0f%%)' % (c[g], 100.0 * c[g] / n if n else 0) for g in GR))
hdr = '| | n | ' + ' | '.join(GR) + ' |\n|' + '---|' * (len(GR) + 2)
L = []
rec = [r for r in rows if r['source'] == 'recreated']
L.append('## Grades per deck, recreated slides only (measured: graded from the comparison pictures)\n')
L.append(hdr)
for d in sorted({r['deck'] for r in rows}):
    L.append(line(d, [r for r in rec if r['deck'] == d]))
L.append(line('**all recreated**', rec))
L.append('\n## Grades per deck, all 198 slides (recreated measured + predicted inferred)\n')
L.append(hdr)
for d in sorted({r['deck'] for r in rows}):
    L.append(line(d, [r for r in rows if r['deck'] == d]))
L.append(line('**predicted only (inferred)**', [r for r in rows if r['source'] == 'predicted']))
L.append(line('**all 198**', rows))
L.append('\n## Grades by slide kind (all 198; kind from out/classify)\n')
L.append(hdr)
kinds = collections.Counter(r['kind'] for r in rows)
for k, _ in kinds.most_common():
    L.append(line(k, [r for r in rows if r['kind'] == k]))
L.append('\n## Grades by slide kind, recreated only\n')
L.append(hdr)
for k, _ in kinds.most_common():
    s = [r for r in rec if r['kind'] == k]
    if s: L.append(line(k, s))
ac = collections.Counter(r['authored'] for r in rec)
L.append('\n## How the 125 recreated slides were authored (team field)\n')
L.append('| authored | slides | share |\n|---|---|---|')
for a in ['intended', 'mixed', 'drawn']:
    L.append('| %s | %d | %.0f%% |' % (a, ac[a], 100.0 * ac[a] / len(rec)))
L.append('\nCross-tab authored x grade (recreated):\n')
L.append('| authored | ' + ' | '.join(GR) + ' |\n|' + '---|' * (len(GR) + 1))
for a in ['intended', 'mixed', 'drawn']:
    c = collections.Counter(r['grade'] for r in rec if r['authored'] == a)
    L.append('| %s | %s |' % (a, ' | '.join(str(c[g]) for g in GR)))
# cause shares
L.append('\n## Gaps by cause\n')
cg = collections.Counter(g['cause'] for g in G)
L.append('| cause | gaps | share of gaps | recreated slides that showed one | all slides that need one (198) |\n|---|---|---|---|---|')
for cz in ['F', 'R', 'X']:
    sh = {k for g in G if g['cause'] == cz for k in g['showed']}
    nd = {k for g in G if g['cause'] == cz for k in g['need']}
    L.append('| %s | %d | %.0f%% | %d of 125 (%.0f%%) | %d of 198 (%.0f%%) |' % (cz, cg[cz], 100.0 * cg[cz] / len(G), len(sh), 100.0 * len(sh) / 125, len(nd), 100.0 * len(nd) / 198))
tot_inst_sh = sum(len(g['showed']) for g in G); tot_inst_nd = sum(len(g['need']) for g in G)
L.append('\nCounted by slide-gap instance (a slide counted once per gap it shows):\n')
L.append('| cause | instances (recreated, showed) | share | instances (198, need) | share |\n|---|---|---|---|---|')
for cz in ['F', 'R', 'X']:
    a = sum(len(g['showed']) for g in G if g['cause'] == cz); b = sum(len(g['need']) for g in G if g['cause'] == cz)
    L.append('| %s | %d | %.0f%% | %d | %.0f%% |' % (cz, a, 100.0 * a / tot_inst_sh, b, 100.0 * b / tot_inst_nd))
open(os.path.join(out, '_shares_tables.md'), 'w').write('\n'.join(L) + '\n')
# gap table markdown
T = ['| id | cause | gap | key | showed (recreated) | need (of 198) | decks | open item |', '|---|---|---|---|---|---|---|---|']
for g in G:
    T.append('| %s | %s | %s | `%s` | %d: %s | %d | %d | %s |' % (g['id'], g['cause'], g['statement'], g['key'], len(g['showed']), ', '.join(k.replace('-', ' s-') for k in g['showed']) or '-', len(g['need']), g['decksNeed'], g['open']))
open(os.path.join(out, '_gaps_table.md'), 'w').write('\n'.join(T) + '\n')
# value proxy per gap: sum over slides (4-rank) * 1/len(gaps on slide)
RANK = {'not possible': 0, 'close-drawn': 1, 'close-visible': 2, 'close-minor': 3, 'exact': 4}
val = {}
for g in G:
    v = 0.0
    for k in g['need']:
        n = len(gaps_of[k]); v += (4 - RANK[SUB[k][0]]) / float(n)
    val[g['id']] = round(v, 1)
json.dump(val, open(os.path.join(out, '_gap_value.json'), 'w'), indent=1)
print('rows', len(rows), 'gaps', len(G))
print(collections.Counter(r['grade'] for r in rec)); print(collections.Counter(r['grade'] for r in rows))
print(sorted(val.items(), key=lambda x: -x[1])[:25])
print('slides with no gap:', [k for k in cls if not gaps_of.get(k)])
