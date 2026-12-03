import sys,glob,os
from PIL import Image, ImageDraw
root,outdir=sys.argv[1],sys.argv[2]
os.makedirs(outdir,exist_ok=True)
fs=sorted(glob.glob(os.path.join(root,'recreate/D*/compare/s-*.png')))
W=1560; per=4
for i in range(0,len(fs),per):
    chunk=fs[i:i+per]; tiles=[]
    for f in chunk:
        im=Image.open(f).convert('RGB'); h=int(im.height*W/im.width)
        im=im.resize((W,h)); lab=Image.new('RGB',(W,h+22),'white'); lab.paste(im,(0,22))
        d=ImageDraw.Draw(lab); d.text((6,4),f.split('recreate/')[1],fill='red'); tiles.append(lab)
    H=sum(t.height for t in tiles); sheet=Image.new('RGB',(W,H),'white'); y=0
    for t in tiles: sheet.paste(t,(0,y)); y+=t.height
    sheet.save(os.path.join(outdir,'sheet-%02d.png'%(i//per+1)))
print(len(fs))
