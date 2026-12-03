# usage: d456_pick.py image.png x,y x,y ...  -> hex colors at pixel coords (1280x720 frame)
import sys
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGB')
for a in sys.argv[2:]:
    x,y=map(int,a.split(','))
    print(a,'#%02X%02X%02X'%im.getpixel((x,y)))
