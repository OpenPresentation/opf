import sys
from PIL import Image, ImageDraw, ImageFilter
# usage: placeholder.py out.png W H topHex bottomHex [blobHex]
out,W,H,a,b=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4],sys.argv[5]
blob=sys.argv[6] if len(sys.argv)>6 else None
def rgb(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))
A,B=rgb(a),rgb(b)
im=Image.new('RGB',(W,H))
d=ImageDraw.Draw(im)
for y in range(H):
    t=y/(H-1); d.line([(0,y),(W,y)],fill=tuple(int(A[i]+(B[i]-A[i])*t) for i in range(3)))
if blob:
    layer=Image.new('RGB',(W,H),(0,0,0)); m=Image.new('L',(W,H),0); md=ImageDraw.Draw(m)
    md.ellipse([W*0.2,H*0.35,W*0.8,H*0.85],fill=110); md.ellipse([W*0.55,H*0.1,W*0.95,H*0.4],fill=80)
    m=m.filter(ImageFilter.GaussianBlur(min(W,H)/12)); layer.paste(rgb(blob),[0,0,W,H])
    im=Image.composite(layer,im,m)
im.save(out)
