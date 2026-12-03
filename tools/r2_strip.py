import sys
from PIL import Image
out=sys.argv[1]; files=sys.argv[2:]
ims=[Image.open(f).convert('RGB') for f in files]
w=400; ths=[im.resize((w,int(im.height*w/im.width))) for im in ims]
cols=5; rows=(len(ths)+cols-1)//cols; h=max(t.height for t in ths)
S=Image.new('RGB',(cols*(w+8)+8,rows*(h+8)+8),(60,60,60))
for i,t in enumerate(ths): S.paste(t,(8+(i%cols)*(w+8),8+(i//cols)*(h+8)))
S.save(out)
