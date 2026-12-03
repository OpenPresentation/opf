# usage: compare.py orig.png render.png out.png  -> side by side at 1280x720 each
import sys
from PIL import Image, ImageDraw
a=Image.open(sys.argv[1]).convert('RGB').resize((1280,720))
b=Image.open(sys.argv[2]).convert('RGB').resize((1280,720))
out=Image.new('RGB',(2580,740),(60,60,60)); out.paste(a,(10,10)); out.paste(b,(1290,10))
out.save(sys.argv[3])
