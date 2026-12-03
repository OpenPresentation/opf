import sys
from PIL import Image
img=Image.open(sys.argv[1]).convert('RGB')
for p in sys.argv[2:]:
    x,y=map(int,p.split(','))
    print(p,'#%02X%02X%02X'%img.getpixel((x,y)))
