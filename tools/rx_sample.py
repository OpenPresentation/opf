# usage: rx_sample.py img.png x,y x,y ...  (coords in 1280x720)
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
for p in sys.argv[2:]:
    x, y = map(int, p.split(','))
    print(p, '#%02X%02X%02X' % im.getpixel((x, y)))
