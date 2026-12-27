# Contact sheets per deck and results.json. Usage: built-sheets.py <run> <out>
import json, os, sys
from collections import Counter
from multiprocessing import Pool
RUN, OUT = sys.argv[1], sys.argv[2]
import sheets
if __name__ == '__main__':
    for d in ('', 'single'): os.makedirs(os.path.join(OUT, d), exist_ok=True)
    raw = [json.load(open(os.path.join(RUN, f'raw-{p}.json'), encoding='utf-8-sig')) for p in ('slides', 'rest')]
    rows = sum((r['rows'] for r in raw), []); jobs = []
    kinds = [('', ['0', '1', '2', '3', '4'], ['as opened', 'style 1', 'style 2', 'style 3', 'style 4']), ('-whole-deck', ['0', 'master1', 'master2', 'master3', 'master4'], ['as opened'] + [f'whole deck, style {i}' for i in range(1, 5)]), ('-blue-warm', ['0', 'warm1', 'warm4'], ['as opened', 'Blue Warm, style 1', 'Blue Warm, style 4'])]
    for suffix, states, heads in kinds:
        for deck in dict.fromkeys(r['deck'] for r in rows if r['state'] == states[1]):
            sl = sorted({r['slide'] for r in rows if r['deck'] == deck}); jobs.append((f'{deck}{suffix}.jpg', [(deck, s) for s in sl], states, heads))
    with Pool(8) as pool:
        files = pool.map(sheets.sheet, jobs, 1); px = {n: (c, s) for n, c, s in pool.imap_unordered(sheets.pixel_ground, [r['png'] for r in rows], 8)}
        pool.starmap(sheets.single, [(r['png'], OUT) for r in rows], 8)
    for r in rows: r['pixelGround'], r['pixelShare'] = px[r['png']]; r['jpg'] = 'single/' + r.pop('png')[:-4] + '.jpg'
    json.dump({'source': '5d0d933d1736e486013ef23133194d8c893f4092', 'pictures': len(rows), 'missing': sum(r['pixelGround'] is None for r in rows), 'errors': sum((r['errors'] for r in raw), []), 'opened': sum((r['opened'] for r in raw), []), 'sheets': files, 'rows': rows}, open(os.path.join(OUT, 'results.json'), 'w'), indent=1)
    print(len(files), 'sheets', len(rows), 'pictures')
