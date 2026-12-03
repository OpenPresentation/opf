"""usage: rcx_cmp_deck.py Dxx n1 n2 ...  (original slide numbers, in the order of the recreated deck)"""
import sys, os
from PIL import Image
base = os.path.expanduser('~/opf-work/opf-decks-study')
deck = sys.argv[1]
for i, n in enumerate(sys.argv[2:], 1):
    n = int(n)
    a = Image.open(f'{base}/orig/{deck}/s-{n:02d}.png').convert('RGB').resize((1280, 720))
    b = Image.open(f'{base}/recreate/{deck}/render/s-{i}.png').convert('RGB').resize((1280, 720))
    im = Image.new('RGB', (2580, 740), (90, 90, 90))
    im.paste(a, (10, 10)); im.paste(b, (1290, 10))
    im.save(f'{base}/recreate/{deck}/compare/s-{n:02d}.png')
print('done')
