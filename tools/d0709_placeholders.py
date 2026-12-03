# Generate neutral placeholder pictures (flat or softly graded) for D07-D09 recreations.
import sys
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]
def grad(w,h,top,bottom,name,blob=None):
    im=Image.new('RGB',(w,h))
    d=ImageDraw.Draw(im)
    for y in range(h):
        t=y/(h-1)
        c=tuple(int(top[i]*(1-t)+bottom[i]*t) for i in range(3))
        d.line([(0,y),(w,y)],fill=c)
    if blob:
        # soft darker silhouette blob (head-and-shoulders like tone mass), blurred, no detail
        m=Image.new('L',(w,h),0); md=ImageDraw.Draw(m)
        for (box,val) in blob: md.ellipse(box,fill=val)
        m=m.filter(ImageFilter.GaussianBlur(w//30))
        dark=Image.new('RGB',(w,h),blob[0][2] if len(blob[0])>2 else (40,45,55))
        im=Image.composite(dark,im,m)
    im.save(f"{out}/{name}")
import os
d=sys.argv[2]
if d=='D07':
    grad(1200,900,(150,178,200),(70,85,100),'cover.png')
    for i,(a,b) in enumerate([((168,170,172),(120,122,126)),((160,162,166),(110,112,118)),((170,172,174),(125,127,130)),((165,166,168),(118,119,122))]):
        grad(600,600,a,b,f'person{i+1}.png',blob=[((150,120,450,420),200),((40,380,560,800),230)])
    grad(800,900,(200,200,200),(60,60,62),'bw-tall.png')
if d=='D08':
    grad(700,1080,(232,214,190),(150,140,120),'room.png')
    for i,(a,b) in enumerate([((246,236,226),(200,190,180)),((222,226,214),(170,176,160)),((240,232,222),(190,182,170)),((238,214,150),(200,170,90))]):
        grad(600,600,a,b,f'kid{i+1}.png',blob=[((180,120,420,380),190),((80,360,520,760),220)])
if d=='D09':
    for name,w,h,a,b in [('cover.png',800,900,(210,196,170),(120,110,90)),('quote.png',740,900,(200,180,150),(110,95,70)),('glance.png',520,880,(205,190,160),(120,110,90)),('goals.png',600,820,(200,185,160),(110,100,85)),('where.png',620,880,(210,195,170),(120,110,95))]:
        grad(w,h,a,b,name)
