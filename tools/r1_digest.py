import json,sys,glob,os
root=sys.argv[1]
out=[]
for f in sorted(glob.glob(os.path.join(root,'recreate/D*/grades.json'))):
    for g in json.load(open(f)):
        out.append(f"## {g['deck']} s-{g['slide']:02d} [{g.get('kind')}] grade={g['grade']} auth={g.get('authored')} lines={g.get('opfLines')} native={g.get('pptx',{}).get('nativeObjects')}")
        for d in g.get('differences',[]):
            out.append(f"  - {d.get('cause')}/{d.get('severity')} key={d.get('key')} :: {d.get('what')}")
        p=g.get('pptx',{})
        if p.get('notes'): out.append(f"  pptx: {p.get('notes')[:300]}")
print("\n".join(out))
