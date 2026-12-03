# usage: d456_compare.py orig.png mine.png out.png  -> side by side, both 1280x720, 8px gap
import sys
from PIL import Image
a = Image.open(sys.argv[1]).convert('RGB').resize((1280, 720))
b = Image.open(sys.argv[2]).convert('RGB').resize((1280, 720))
c = Image.new('RGB', (1280 * 2 + 8, 720), (255, 0, 255))
c.paste(a, (0, 0)); c.paste(b, (1288, 0))
c.save(sys.argv[3])
