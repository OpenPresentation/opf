"""Write native/scores.json: preview vs PowerPoint scores per slide, per deck summary, 0.37.0 vs 0.37.1 comparison,
seen notes and the slide mapping of the recreation decks.
Usage: n_final_scores.py <scores-native.json> <versions.json> <seen.json> <recreate dir> <out.json>"""
import json, os, statistics as st, sys
sc, ver, seen, recreate, out = sys.argv[1:6]
scores = json.load(open(sc, encoding='utf8'))
allm = [r['mad'] for rows in scores.values() for r in rows if r['mad'] is not None]
decks = {}
for k, rows in scores.items():
    m = [r['mad'] for r in rows if r['mad'] is not None]
    med = st.median(m)
    decks[k] = {'slides': len(m), 'medianMad': round(med, 3), 'medianShare24': round(st.median([r['share24'] for r in rows if r['mad'] is not None]), 4),
                'max': max(rows, key=lambda r: r['mad'] or 0)['n'], 'aboveMedian': [r['n'] for r in rows if r['mad'] is not None and r['mad'] > med]}
mapping = {}
for i in range(1, 18):
    D = 'D%02d' % i
    g = json.load(open(os.path.join(recreate, D, 'grades.json'), encoding='utf8'))
    mapping[D] = {'s-%02d' % k: 's-%02d' % e['slide'] for k, e in enumerate(g, 1)}
res = {'method': 'both pictures resized to 1280x720, grayscale, Gaussian blur radius 1.0; mad = mean absolute difference (0-255); share24 = share of pixels differing by more than 24 levels. Left: OPF 0.37.x preview; right: PowerPoint 16.0 picture from run-1.',
       'overall': {'slides': len(allm), 'medianMad': round(st.median(allm), 3), 'meanMad': round(st.mean(allm), 3), 'maxMad': max(allm), 'slidesAbove8': sum(1 for x in allm if x > 8)},
       'decks': decks, 'slides': scores, 'versions0370vs0371': json.load(open(ver, encoding='utf8')),
       'seen': json.load(open(seen, encoding='utf8')),
       'slideMapping': {'note': 'Recreation deck sheet s-NN is the NN-th recreated slide; value is the original slide number used in round 1.', 'decks': mapping}}
json.dump(res, open(out, 'w', encoding='utf8'), indent=1)
print(res['overall'])
