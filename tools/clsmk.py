import json,sys
def S(deck,slide,kind,summary,bg,tone,sec=(),bgn="",bgtype=None,tw=0,bw=0,bl=0,lv=1,special=(),pics=(),charts=(),tables=(),diagram=None,shapes=(),icons=0,effects=(),cols=1,overlaps=False,bleed=False,lnotes="",hardest="",notes=""):
    return {"deck":deck,"slide":slide,"kind":kind,"secondaryKinds":list(sec),"summary":summary,
     "background":{"type":bgtype or bg,"tone":tone,"notes":bgn},
     "text":{"titleWords":tw,"bodyWords":bw,"blocks":bl,"levels":lv,"special":list(special)},
     "pictures":list(pics),"charts":list(charts),"tables":list(tables),"diagram":diagram,
     "shapes":list(shapes),"icons":icons,"effects":list(effects),
     "layout":{"columns":cols,"overlaps":overlaps,"bleed":bleed,"notes":lnotes},
     "hardest":hardest,"designNotes":notes}
def P(role,shape,share,overlay="none",bleeds=False):
    return {"role":role,"shape":shape,"overlay":overlay,"bleedsOffEdge":bleeds,"areaShare":share}
def dump(deck,items):
    json.dump(items,open(f"~/opf-work/opf-decks-study/out/classify/{deck}.json","w"),indent=1)
    print(deck,len(items))
