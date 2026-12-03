# Side-by-side compare: original left, recreation right. args: origdir renderdir comparedir map(orig:render,...)
import sys, os
from PIL import Image, ImageDraw
origdir, renddir, cmpdir, mapping = sys.argv[1:5]
for pair in mapping.split(','):
    o, r = pair.split(':')
    a = Image.open(os.path.join(origdir, f's-{int(o):02d}.png')).convert('RGB').resize((1280,720))
    b = Image.open(os.path.join(renddir, r)).convert('RGB').resize((1280,720))
    c = Image.new('RGB', (2580, 720), (255,0,255))
    c.paste(a, (0,0)); c.paste(b, (1300,0))
    c.save(os.path.join(cmpdir, f's-{int(o):02d}.png'))
    print('wrote', o)
