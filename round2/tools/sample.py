"""Draw the stratified hand-recreation sample from round 2 classification.
Usage: python -I sample.py <ROOT> <n_target> <seed>
Strata (stated in the report):
 1. kind: every kind with >= 10 slides gets max(2, round(share * 0.7 * n)) slides;
 2. gaps: every catalog gap with >= 40 round-2 slides gets >= 3 sample slides, every gap with 15-39 gets >= 2;
 3. predicted grade: within each kind, alternate picks across grades so predictions are tested at both ends;
 4. spread: at most 2 slides per deck. Excluded: the repeated vendor closing slides.
Writes ROOT/out2/sample/sample.json and sample.md."""
import collections, json, os, random, sys

ROOT, N, SEED = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
rnd = random.Random(SEED)
rows = [r for r in json.load(open(os.path.join(ROOT, 'out2', 'agg', 'slides.json'), encoding='utf-8')) if r['round'] == 2]
gaps = json.load(open(os.path.join(ROOT, 'out2', 'agg', 'gaps.json'), encoding='utf-8'))
per_deck = collections.Counter()
chosen, why = [], {}

def take(r, reason):
    k = (r['deck'], r['slide'])
    if k in why or per_deck[r['deck']] >= 2:
        return False
    chosen.append(r); why[k] = reason; per_deck[r['deck']] += 1
    return True

bykind = collections.defaultdict(list)
for r in rows:
    bykind[r['kind']].append(r)
total = len(rows)
GR = ['exact', 'close-minor', 'close-visible', 'close-drawn', 'not-possible']
for kind, rs in sorted(bykind.items(), key=lambda x: -len(x[1])):
    if len(rs) < 10:
        continue
    quota = max(2, round(len(rs) / total * 0.7 * N))
    pools = {g: [r for r in rs if r['grade'] == g] for g in GR}
    for p in pools.values():
        rnd.shuffle(p)
    order = sorted(GR, key=lambda g: -len(pools[g]))
    got = 0; i = 0
    while got < quota and any(pools.values()):
        g = order[i % len(order)]; i += 1
        if pools[g]:
            if take(pools[g].pop(), f'kind {kind}, predicted {g}'):
                got += 1
        if i > 1000:
            break

def count_gap(gid):
    return sum(1 for r in chosen if gid in r['gaps'])
for g in gaps:
    need = 3 if g['r2Slides'] >= 40 else 2 if g['r2Slides'] >= 15 else 0
    cand = [r for r in rows if g['id'] in r['gaps']]
    rnd.shuffle(cand)
    for r in cand:
        if count_gap(g['id']) >= need:
            break
        take(r, f"gap {g['id']} coverage")

os.makedirs(os.path.join(ROOT, 'out2', 'sample'), exist_ok=True)
out = [{'deck': r['deck'], 'slide': r['slide'], 'kind': r['kind'], 'predicted': r['grade'], 'gaps': r['gaps'],
        'newGaps': r['newGaps'], 'reason': why[(r['deck'], r['slide'])]} for r in sorted(chosen, key=lambda r: (r['deck'], r['slide']))]
json.dump(out, open(os.path.join(ROOT, 'out2', 'sample', 'sample.json'), 'w', encoding='utf-8'), indent=1)
kc = collections.Counter(r['kind'] for r in out); gc = collections.Counter(r['predicted'] for r in out)
L = [f'# Hand-recreation sample (seed {SEED})', '', f'{len(out)} slides from {len(per_deck)} decks.', '',
     'Kinds: ' + ', '.join(f'{k} {v}' for k, v in kc.most_common()), '',
     'Predicted grades: ' + ', '.join(f'{k} {v}' for k, v in gc.most_common()), '',
     'Gap coverage (sample slides per gap): ' + ', '.join(f"{g['id']} {count_gap(g['id'])}" for g in gaps if g['r2Slides'] >= 15), '',
     '| deck | slide | kind | predicted | reason |', '|---|---|---|---|---|']
L += [f"| {r['deck']} | s-{r['slide']:02d} | {r['kind']} | {r['predicted']} | {r['reason']} |" for r in out]
open(os.path.join(ROOT, 'out2', 'sample', 'sample.md'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')
print('\n'.join(L[:9]))
