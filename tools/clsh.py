import json,sys
def S(deck,slide,kind,summary,bg,tone,second=(),bgnotes="",tw=0,bw=0,blocks=1,levels=1,special=(),pics=(),charts=(),tables=(),diagram=None,shapes=(),icons=0,effects=(),cols=1,overlaps=False,bleed=False,lnotes="",hardest="",design=""):
    return {"deck":deck,"slide":slide,"kind":kind,"secondaryKinds":list(second),"summary":summary,
     "background":{"type":bg,"tone":tone,"notes":bgnotes},
     "text":{"titleWords":tw,"bodyWords":bw,"blocks":blocks,"levels":levels,"special":list(special)},
     "pictures":[dict(role=p[0],shape=p[1],overlay=p[2],bleedsOffEdge=p[3],areaShare=p[4]) for p in pics],
     "charts":[{"type":c[0],"features":list(c[1])} for c in charts],
     "tables":[{"rows":t[0],"cols":t[1],"features":list(t[2])} for t in tables],
     "diagram":({"type":diagram,"notes":""} if isinstance(diagram,str) else ({"type":diagram[0],"notes":diagram[1]} if diagram else None)),"shapes":list(shapes),"icons":icons,"effects":list(effects),
     "layout":{"columns":cols,"overlaps":overlaps,"bleed":bleed,"notes":lnotes},
     "hardest":hardest,"designNotes":design}
def write(deck,items):
    json.dump(items,open(f"~/opf-work/opf-decks-study/out/classify/{deck}.json","w"),indent=1)
