"""Merge round 2 classification with round 1 grades; count gap reach, grades, kinds, new gaps.
Usage: python -I aggregate.py <ROOT>
Reads ROOT/out2/classify/E*.json, ROOT/round1/out/report1/slides.json, gaps.json, ROOT/private/mapping.json,
ROOT/px/half/<id>/s-NN.png (for the repeated vendor closing slide, found by a perceptual hash).
Writes ROOT/out2/agg/{slides.json, gaps.json, summary.md, newgaps.txt, excluded.json}."""
import collections, json, os, sys, glob
import numpy as np
from PIL import Image

ROOT = sys.argv[1]
OUT = os.path.join(ROOT, 'out2', 'agg'); os.makedirs(OUT, exist_ok=True)
mapping = json.load(open(os.path.join(ROOT, 'private', 'mapping.json'), encoding='utf-8'))
r1ids = {m['id'] for m in mapping if m['inRound1']}
GRADES = ['exact', 'close-minor', 'close-visible', 'close-drawn', 'not-possible']

def dhash(p, n=16):
    im = Image.open(p).convert('L').resize((n + 1, n), Image.LANCZOS)
    a = np.asarray(im, dtype=np.int16)
    return (a[:, 1:] > a[:, :-1]).flatten()

# 1. Round 2 rows
rows, problems = [], []
for f in sorted(glob.glob(os.path.join(ROOT, 'out2', 'classify', 'E*.json'))):
    did = os.path.basename(f)[:-5]
    try:
        arr = json.load(open(f, encoding='utf-8'))
    except Exception as ex:
        problems.append(f'{did}: unreadable {ex}'); continue
    n_png = len(glob.glob(os.path.join(ROOT, 'px', 'half', did, 's-*.png')))
    if len(arr) != n_png:
        problems.append(f'{did}: {len(arr)} rows for {n_png} slides')
    for r in arr:
        r['deck'] = did
        g = (r.get('predicted') or '').replace(' ', '-').lower()
        if g not in GRADES:
            problems.append(f"{did} s{r.get('slide')}: grade {r.get('predicted')!r}"); g = None
        rows.append({'deck': did, 'slide': int(r.get('slide', 0)), 'round': 2, 'source': 'predicted',
                     'kind': r.get('kind'), 'grade': g, 'gaps': sorted(set(r.get('gaps') or [])),
                     'newGaps': r.get('newGaps') or [], 'pattern': r.get('pattern') or '',
                     'background': r.get('background') or {}, 'charts': r.get('charts') or [],
                     'diagram': r.get('diagram') or {}, 'pictures': r.get('pictures') or {}, 'why': r.get('why', '')})

# 2. Repeated vendor closing slide: last slides whose hash matches last slides of other decks
last = {}
for did in sorted(os.listdir(os.path.join(ROOT, 'px', 'half'))):
    pngs = sorted(glob.glob(os.path.join(ROOT, 'px', 'half', did, 's-*.png')))
    if pngs:
        last[did] = (pngs[-1], dhash(pngs[-1]))
ids = list(last)
dup = set()
for i, a in enumerate(ids):
    for b in ids[i + 1:]:
        if np.count_nonzero(last[a][1] != last[b][1]) <= 20:
            dup.add(a); dup.add(b)
excluded = {(d, len(glob.glob(os.path.join(ROOT, 'px', 'half', d, 's-*.png')))) for d in dup}
json.dump(sorted([f'{d} s-{n:02d}' for d, n in excluded]), open(os.path.join(OUT, 'excluded.json'), 'w'), indent=1)
rows = [r for r in rows if (r['deck'], r['slide']) not in excluded]

# 3. Round 1 rows (198 slides, 125 recreated, grades on the same five-grade scale)
r1map = {}
for m in mapping:
    pass
r1 = json.load(open(os.path.join(ROOT, 'round1', 'out', 'report1', 'slides.json'), encoding='utf-8'))
for r in r1:
    rows.append({'deck': r['deck'], 'slide': r['slide'], 'round': 1, 'source': r['source'], 'kind': r['kind'],
                 'grade': r['grade'].replace(' ', '-'), 'gaps': sorted(set(r.get('gaps') or [])), 'newGaps': [], 'pattern': '',
                 'background': {}, 'charts': [], 'diagram': {}, 'pictures': {}, 'why': r.get('note', '')})

json.dump(rows, open(os.path.join(OUT, 'slides.json'), 'w', encoding='utf-8'), indent=0, ensure_ascii=False)

# 4. Gap reach
gcat = {g['id']: g for g in json.load(open(os.path.join(ROOT, 'round1', 'out', 'report1', 'gaps.json'), encoding='utf-8'))}
reach = collections.defaultdict(lambda: {'r1': set(), 'r2': set(), 'decks': set()})
for r in rows:
    for g in r['gaps']:
        k = 'r1' if r['round'] == 1 else 'r2'
        reach[g][k].add(f"{r['deck']}-{r['slide']:02d}"); reach[g]['decks'].add(r['deck'])
n1 = sum(1 for r in rows if r['round'] == 1); n2 = sum(1 for r in rows if r['round'] == 2)
gaps_out = []
for gid in sorted(set(gcat) | set(reach)):
    x = reach[gid]
    gaps_out.append({'id': gid, 'cause': gcat.get(gid, {}).get('cause', '?'),
                     'r1Slides': len(x['r1']), 'r2Slides': len(x['r2']), 'allSlides': len(x['r1']) + len(x['r2']),
                     'decks': len(x['decks']), 'r2Examples': sorted(x['r2'])[:40],
                     'statement': gcat.get(gid, {}).get('statement', '')})
gaps_out.sort(key=lambda g: -g['allSlides'])
json.dump(gaps_out, open(os.path.join(OUT, 'gaps.json'), 'w', encoding='utf-8'), indent=1)

# 5. New gaps (raw, for clustering by a reviewer)
ng = collections.Counter(); ngex = collections.defaultdict(list)
for r in rows:
    for t in r['newGaps']:
        k = t.strip().lower().rstrip('.')
        ng[k] += 1
        if len(ngex[k]) < 8:
            ngex[k].append(f"{r['deck']} s-{r['slide']:02d}")
with open(os.path.join(OUT, 'newgaps.txt'), 'w', encoding='utf-8') as f:
    for k, v in ng.most_common():
        f.write(f"{v}\t{k}\t{' '.join(ngex[k])}\n")

# 6. Summary
def gradecount(rs):
    c = collections.Counter(r['grade'] for r in rs)
    t = sum(c[g] for g in GRADES) or 1
    return ' | '.join(f"{c[g]} ({100*c[g]/t:.0f}%)" for g in GRADES)
L = ['# Round 2 aggregation (measured from classification files)', '',
     f"Slides: round 2 predicted {n2} (after excluding {len(excluded)} repeated vendor closing slides), round 1 {n1}.",
     f"Problems: {len(problems)}", *[f'- {p}' for p in problems[:50]], '',
     '| set | n | exact | close-minor | close-visible | close-drawn | not-possible |', '|---|---|---|---|---|---|---|']
for name, rs in [('round 1 recreated (measured)', [r for r in rows if r['round'] == 1 and r['source'] == 'recreated']),
                 ('round 1 all 198', [r for r in rows if r['round'] == 1]),
                 ('round 2 predicted', [r for r in rows if r['round'] == 2]),
                 ('both rounds', rows)]:
    L.append(f"| {name} | {len(rs)} | {gradecount(rs)} |")
L += ['', '## Grades by kind (round 2 predicted)', '', '| kind | n | exact | close-minor | close-visible | close-drawn | not-possible |', '|---|---|---|---|---|---|---|']
bykind = collections.defaultdict(list)
for r in rows:
    if r['round'] == 2:
        bykind[r['kind']].append(r)
for k, rs in sorted(bykind.items(), key=lambda x: -len(x[1])):
    L.append(f"| {k} | {len(rs)} | {gradecount(rs)} |")
L += ['', '## Gap reach (both rounds)', '', f'| gap | cause | slides r1 (/198) | slides r2 (/{n2}) | share r2 | decks (/200) |', '|---|---|---|---|---|---|']
for g in gaps_out:
    L.append(f"| {g['id']} | {g['cause']} | {g['r1Slides']} | {g['r2Slides']} | {100*g['r2Slides']/max(n2,1):.1f}% | {g['decks']} |")
L += ['', f'New-gap phrases: {len(ng)} distinct, {sum(ng.values())} mentions (newgaps.txt).']
open(os.path.join(OUT, 'summary.md'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')
print('\n'.join(L[:12]))
