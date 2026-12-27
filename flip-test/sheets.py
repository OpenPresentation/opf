# Contact sheets (one row per slide) and results.json from flip2.ps1's output. Usage: sheets.py <run> <result>
import json, os, sys
from collections import Counter
from multiprocessing import Pool
from PIL import Image, ImageDraw, ImageFont
RUN, OUT = sys.argv[1], sys.argv[2]
STATES = ['0', '1', '2', '3', '4', 'other']
HEADS = ['unchanged', 'style 1', 'style 2', 'style 3', 'style 4', 'other scheme, style 1']
W, GAP, LEFT, TOP, PER = 480, 8, 30, 34, 10
FONT = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 18)

def pixel_ground(name):  # the most common color of the picture
    try:
        im = Image.open(os.path.join(RUN, 'png', name)).convert('RGB').resize((320, 180), Image.NEAREST)
        (c, n), = Counter(im.getdata()).most_common(1)
        return name, '%02X%02X%02X' % c, round(n / (320 * 180), 3)
    except Exception as e: return name, None, str(e)

def sheet(job):
    file, rows, states, heads = job
    ims = []
    for deck, slide in rows:
        line = []
        for s in states:
            p = os.path.join(RUN, 'png', f'{deck}-s{slide:02d}-{s}.png')
            im = Image.open(p).convert('RGB') if os.path.exists(p) else None
            line.append(im.resize((W, round(W * im.height / im.width)), Image.LANCZOS) if im else None)
        ims.append((max([i.height for i in line if i] or [270]), line))
    out = Image.new('RGB', (GAP + len(states) * (W + GAP), TOP + sum(h + LEFT + GAP for h, _ in ims)), (128, 128, 128))
    d = ImageDraw.Draw(out)
    for i, h in enumerate(heads): d.text((GAP + i * (W + GAP), 7), h, font=FONT, fill='white')
    y = TOP
    for (deck, slide), (h, line) in zip(rows, ims):
        d.text((GAP, y + 4), f'{deck}, slide {slide}', font=FONT, fill='white'); y += LEFT
        for i, im in enumerate(line):
            if im: out.paste(im, (GAP + i * (W + GAP), y))
            else: d.text((GAP + i * (W + GAP), y), 'missing', font=FONT, fill='red')
        y += h + GAP
    out.save(os.path.join(OUT, file), quality=88)
    return file

def single(name, out):
    Image.open(os.path.join(RUN, 'png', name)).convert('RGB').save(os.path.join(out, 'single', name[:-4] + '.jpg'), quality=85)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    raw = json.load(open(os.path.join(RUN, 'raw.json'), encoding='utf-8-sig'))
    slides = list(dict.fromkeys((r['deck'], r['slide']) for r in raw['rows']))
    jobs = [(f'sheet-{i // PER + 1:02d}.jpg', slides[i:i + PER], STATES, HEADS) for i in range(0, len(slides), PER)]
    m = list(dict.fromkeys((r['deck'], r['slide']) for r in raw['rows'] if r['state'].startswith('master')))
    if m: jobs.append(('master-route.jpg', m, ['0', 'master1', 'master2', 'master3', 'master4'], ['unchanged'] + [f'master style {i}' for i in range(1, 5)]))
    with Pool(8) as pool:
        files = pool.map_async(sheet, jobs); px = {n: (c, s) for n, c, s in pool.imap_unordered(pixel_ground, [r['png'] for r in raw['rows']], 8)}
        files = files.get()
    for r in raw['rows']: r['pixelGround'], r['pixelShare'] = px[r.pop('png')]
    missing = [r for r in raw['rows'] if r['pixelGround'] is None]
    json.dump({'source': '36ae13882dedd0be96c94bedfb7208b8e1adfbc3', 'columns': {'ground': 'background color PowerPoint reports', 'themeColor': 'MsoThemeColorIndex: 14 = bg1, 16 = bg2, 5 = accent1, 0 = fixed or mixed', 'pixelGround': 'most common color of the picture', 'pixelShare': 'its share of the picture'},
      'slides': len(slides), 'pictures': len(raw['rows']), 'missing': len(missing), 'errors': raw['errors'], 'sheets': files, 'rows': raw['rows']}, open(os.path.join(OUT, 'results.json'), 'w'), indent=1)
    print(len(slides), 'slides', len(raw['rows']), 'pictures', len(missing), 'missing', files)
