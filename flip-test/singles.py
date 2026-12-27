# Single pictures as JPEG quality 85. Usage: singles.py <run> <out>
import glob, os, sys
from multiprocessing import Pool
from PIL import Image
RUN, OUT = sys.argv[1], sys.argv[2]
WANT = {'chart': [2], 'diagram': [3], 'table-cell-types': [3], 'table-and-code': [2], 'timeline': [3], 'computed-metrics': [1], 'cards': [1, 3], 'gauges': [1], 'icons-and-arrangements': [1, 8], 'bands-and-bullet': [3]}
VERSIONED = {'computed-metrics', 'cards', 'gauges'}
def one(p):
    Image.open(p).convert('RGB').save(os.path.join(OUT, os.path.basename(p)[:-4] + '.jpg'), quality=85); return 1
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); files = []
    for d, slides in WANT.items():
        for v in [''] + (['-brighter-main-color', '-numbers-in-text-color'] if d in VERSIONED else []):
            for s in slides: files += glob.glob(os.path.join(RUN, 'png', f'{d}{v}-s{s:02d}-*.png'))
    with Pool(8) as pool: print(sum(pool.map(one, files)), 'pictures')
