import sys, os
from PIL import Image, ImageDraw
# usage: compare.py deckdir DECK orig1,orig2,...   (render/s-<i>.png i=1.. maps to listed original numbers)
deckdir, deck, nums = sys.argv[1], sys.argv[2], [int(n) for n in sys.argv[3].split(',')]
root=os.path.dirname(os.path.dirname(os.path.abspath(deckdir)))
os.makedirs(os.path.join(deckdir,'compare'),exist_ok=True)
for i,n in enumerate(nums,1):
    a=Image.open(os.path.join(root,'orig',deck,'s-%02d.png'%n)).convert('RGB').resize((1280,720))
    b=Image.open(os.path.join(deckdir,'render','s-%d.png'%i)).convert('RGB').resize((1280,720))
    c=Image.new('RGB',(2580,740),(128,128,128)); c.paste(a,(10,10)); c.paste(b,(1290+0,10))
    c.save(os.path.join(deckdir,'compare','s-%02d.png'%n))
print('ok')
