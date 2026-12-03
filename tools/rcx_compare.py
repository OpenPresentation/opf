"""Side by side: original left, recreation right, both 1280x720.
usage: rcx_compare.py orig.png mine.png out.png"""
import sys
from PIL import Image, ImageDraw
a = Image.open(sys.argv[1]).convert('RGB').resize((1280, 720))
b = Image.open(sys.argv[2]).convert('RGB').resize((1280, 720))
im = Image.new('RGB', (2580, 740), (90, 90, 90))
im.paste(a, (10, 10)); im.paste(b, (1290, 10))
im.save(sys.argv[3])
