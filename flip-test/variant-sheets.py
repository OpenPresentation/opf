# One sheet per slide: a row per variant. Usage: variant-sheets.py <run> <out> <slides>
import json, os, sys
from multiprocessing import Pool
import importlib.util
sys.argv, args = [sys.argv[0], sys.argv[1], sys.argv[2]], sys.argv
import sheets; sheets.W = 640
if __name__ == '__main__':
    os.makedirs(args[2], exist_ok=True); raw = json.load(open(os.path.join(args[1], 'raw.json'), encoding='utf-8-sig')); print('errors', raw['errors'])
    decks = list(dict.fromkeys(r['deck'] for r in raw['rows'])); S = ['1', '2', '3', '4', 'other']; H = ['style 1', 'style 2', 'style 3', 'style 4', 'other scheme, style 1']
    jobs = [(f'variants-slide{s}-{k + 1}.jpg', [(d, s) for d in decks[k * 6:k * 6 + 6]], S, H) for s in map(int, args[3].split(',')) for k in range((len(decks) + 5) // 6)]
    with Pool(4) as p: print(p.map(sheets.sheet, jobs))
