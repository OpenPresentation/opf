import sys
from PIL import Image
ims=[Image.open(p) for p in sys.argv[2:]]
w=1290; hs=[int(i.height*w/i.width) for i in ims]
o=Image.new('RGB',(w,sum(hs)),(0,0,0)); y=0
for i,h in zip(ims,hs): o.paste(i.resize((w,h)),(0,y)); y+=h
o.save(sys.argv[1])
