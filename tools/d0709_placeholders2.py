# Flat placeholder pictures (full-slide backgrounds and transparent cut-out blobs) for D07/D08 recreations.
import sys
from PIL import Image, ImageDraw, ImageFilter
D, out = sys.argv[1], sys.argv[2]
def grad_box(im, box, top, bottom):
    d=ImageDraw.Draw(im); x0,y0,x1,y1=box
    for y in range(y0,y1):
        t=(y-y0)/max(1,(y1-y0-1)); d.line([(x0,y),(x1,y)],fill=tuple(int(top[i]*(1-t)+bottom[i]*t) for i in range(3)))
if D=='D07':
    im=Image.new('RGB',(1280,720),(244,245,247)); grad_box(im,(0,0,560,720),(150,178,200),(70,85,100))
    d=ImageDraw.Draw(im)
    for k in range(4): d.arc((-300+k*40,-500+k*20,560+k*40,600+k*20),300,30,fill=(37,82,240) if k%2==0 else (22,33,58),width=26)
    im.save(f'{out}/cover-bg.png')
    im=Image.new('RGB',(1280,720),(213,219,228)); d=ImageDraw.Draw(im)
    for k in range(3): d.arc((200+k*40,450+k*25,1000+k*40,1300+k*25),190,300,fill=(241,243,246),width=12)
    im.save(f'{out}/team-bg.png')
if D=='D08':
    im=Image.new('RGB',(1280,720),(24,103,250)); d=ImageDraw.Draw(im)
    d.regular_polygon((890,390,170),8,fill=(252,212,64)); d.ellipse((950,375,1250,680),fill=(255,115,48))
    d.rounded_rectangle((575,470,830,720),40,fill=(20,185,115)); d.ellipse((780,520,1170,800),fill=(200,160,235))
    im.save(f'{out}/cover-bg.png')
    for name,col,size in [('sun.png',(250,200,40),(560,560)),('blueface.png',(40,176,250),(400,320)),('yellowface.png',(252,204,52),(300,260))]:
        im=Image.new('RGBA',size,(0,0,0,0)); d=ImageDraw.Draw(im); w,h=size
        d.ellipse((int(w*0.12),int(h*0.12),w-4,h+ (h//3 if name!='sun.png' else -4)),fill=col+(255,)); im.save(f'{out}/{name}')
    im=Image.new('RGB',(1280,720),(255,248,236)); d=ImageDraw.Draw(im)
    d.rectangle((0,560,1280,720),fill=(20,185,115)); d.rounded_rectangle((-60,520,120,760),30,fill=(20,185,115)); d.ellipse((1140,-80,1360,140),fill=(24,103,250))
    im.save(f'{out}/intro-bg.png')
