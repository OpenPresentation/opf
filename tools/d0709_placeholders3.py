# D09 placeholder photos: warm, softly graded, same aspect as the originals' frames.
import sys
from PIL import Image, ImageDraw
out=sys.argv[1]
def grad(w,h,top,bottom,name):
    im=Image.new('RGB',(w,h)); d=ImageDraw.Draw(im)
    for y in range(h):
        t=y/(h-1); d.line([(0,y),(w,y)],fill=tuple(int(top[i]*(1-t)+bottom[i]*t) for i in range(3)))
    d.ellipse((int(w*0.25),int(h*0.18),int(w*0.75),int(h*0.95)),fill=(214,170,40))
    im.save(f'{out}/{name}')
grad(800,900,(215,205,190),(130,120,100),'cover.png')
grad(520,880,(220,212,200),(140,130,110),'glance.png')
grad(880,968,(200,185,160),(90,80,70),'goals.png')
