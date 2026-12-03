# Side-by-side: original left, recreation right, both 1280x720.
# usage: rx_compare.py orig_dir render_dir out_dir NN:MM ...   (NN source slide, MM render index)
import sys, os
from PIL import Image, ImageDraw
od, rd, outd = sys.argv[1:4]
for pair in sys.argv[4:]:
    nn, mm = pair.split(':')
    a = Image.open(os.path.join(od, f's-{int(nn):02d}.png')).convert('RGB').resize((1280, 720))
    rf = f's-{int(mm)}.png'
    b = Image.open(os.path.join(rd, rf)).convert('RGB').resize((1280, 720))
    c = Image.new('RGB', (2580, 720), (40, 40, 40))
    c.paste(a, (0, 0)); c.paste(b, (1300, 0))
    c.save(os.path.join(outd, f's-{int(nn):02d}.png'))
    print('wrote', nn, 'from', rf)
