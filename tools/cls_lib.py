import json,sys
def S(deck,n,kind,summary,bg,text,hardest,design,sec=None,pics=None,charts=None,tables=None,diagram=None,shapes=None,icons=0,effects=None,layout=None):
    t=dict(titleWords=0,bodyWords=0,blocks=1,levels=1,special=[]); t.update(text)
    l=dict(columns=1,overlaps=False,bleed=False,notes=""); l.update(layout or {})
    b=dict(type="solid",tone="light",notes=""); b.update(bg)
    return dict(deck=deck,slide=n,kind=kind,secondaryKinds=sec or [],summary=summary,background=b,text=t,
      pictures=pics or [],charts=charts or [],tables=tables or [],diagram=diagram,shapes=shapes or [],icons=icons,
      effects=effects or [],layout=l,hardest=hardest,designNotes=design)
def P(role,shape,share,overlay="none",bleed=False): return dict(role=role,shape=shape,overlay=overlay,bleedsOffEdge=bleed,areaShare=share)
def save(deck,rows):
    import os
    p=os.path.expanduser('~/opf-work/opf-decks-study/out/classify/%s.json'%deck)
    json.dump(rows,open(p,'w'),indent=1)
