# Neutral placeholder pictures for D16/D17 recreations (flat or softly graded, no copied content).
import sys, os
from PIL import Image, ImageDraw, ImageFilter
out16, out17 = sys.argv[1], sys.argv[2]
def vgrad(w,h,stops):
    img=Image.new('RGB',(w,h)); d=ImageDraw.Draw(img)
    for y in range(h):
        t=y/(h-1)
        for i in range(len(stops)-1):
            p0,c0=stops[i]; p1,c1=stops[i+1]
            if p0<=t<=p1:
                u=(t-p0)/(p1-p0 or 1)
                c=tuple(int(c0[k]+(c1[k]-c0[k])*u) for k in range(3)); break
        d.line([(0,y),(w,y)],fill=c)
    return img
# D16 cover: warm sky over dark green land, 16:9
vgrad(1600,900,[(0,(214,170,128)),(0.28,(150,140,105)),(0.4,(75,85,45)),(1,(22,32,14))]).save(os.path.join(out16,'cover.png'))
# D16 s-02 portrait strip (259x490): pale blue sky to dusk pink to dark ground
vgrad(518,980,[(0,(170,205,225)),(0.45,(225,190,180)),(0.62,(95,95,110)),(1,(30,30,32))]).save(os.path.join(out16,'strip.png'))
# D16 portraits: square, cool gray-blue with a soft darker center blob
for i,tone in enumerate([(120,140,150),(95,110,120),(130,145,150)]):
    img=vgrad(800,800,[(0,tuple(min(255,c+40) for c in tone)),(1,tone)])
    d=ImageDraw.Draw(img); d.ellipse([250,180,550,480],fill=tuple(max(0,c-50) for c in tone)); d.ellipse([170,470,630,900],fill=tuple(max(0,c-60) for c in tone))
    img.filter(ImageFilter.GaussianBlur(12)).save(os.path.join(out16,f'person{i+1}.png'))
# D17: soft pastel blobs with transparency (stand-ins for the hand-drawn illustrations)
def blob(w,h,col,name):
    img=Image.new('RGBA',(w,h),(0,0,0,0)); d=ImageDraw.Draw(img)
    d.ellipse([int(w*0.05),int(h*0.1),int(w*0.95),int(h*0.95)],fill=col+(255,))
    d.ellipse([int(w*0.3),int(h*0.3),int(w*0.7),int(h*0.7)],fill=(37,42,52,40))
    img.filter(ImageFilter.GaussianBlur(2)).save(os.path.join(out17,name))
blob(400,400,(185,230,215),'blob-green.png'); blob(400,400,(190,220,248),'blob-blue.png')
blob(400,400,(255,226,140),'blob-yellow.png'); blob(400,400,(225,200,240),'blob-purple.png')
blob(500,500,(255,200,160),'figure.png'); blob(400,300,(200,225,245),'figure-small.png')
