import json, sys, glob, collections
rows=[]
for f in sorted(glob.glob(sys.argv[1]+'/D*.json')):
    rows+=json.load(open(f))
print('slides',len(rows))
c=collections.Counter(r['kind'] for r in rows)
print('kinds',c.most_common())
bg=collections.Counter((r.get('background') or {}).get('type') for r in rows); print('bg',bg.most_common())
tone=collections.Counter((r.get('background') or {}).get('tone') for r in rows); print('tone',tone.most_common())
ch=collections.Counter(x.get('type') for r in rows for x in (r.get('charts') or [])); print('charts',ch.most_common(), 'slides with chart',sum(1 for r in rows if r.get('charts')))
cf=collections.Counter(f for r in rows for x in (r.get('charts') or []) for f in (x.get('features') or [])); print('chart features',cf.most_common(25))
dg=collections.Counter((r.get('diagram') or {}).get('type') for r in rows if r.get('diagram')); print('diagrams',dg.most_common())
ps=collections.Counter(x.get('shape') for r in rows for x in (r.get('pictures') or [])); print('picture shapes',ps.most_common(), 'slides with picture',sum(1 for r in rows if r.get('pictures')))
po=collections.Counter(x.get('overlay') for r in rows for x in (r.get('pictures') or [])); print('overlay',po.most_common())
print('bleed pictures slides',sum(1 for r in rows if any(x.get('bleedsOffEdge') for x in (r.get('pictures') or []))))
print('tables',sum(1 for r in rows if r.get('tables')))
ef=collections.Counter(e for r in rows for e in (r.get('effects') or [])); print('effects',ef.most_common(20))
sp=collections.Counter(e for r in rows for e in ((r.get('text') or {}).get('special') or [])); print('text special',sp.most_common(25))
print('overlaps',sum(1 for r in rows if (r.get('layout') or {}).get('overlaps')), 'bleed',sum(1 for r in rows if (r.get('layout') or {}).get('bleed')))
import statistics
bw=[(r.get('text') or {}).get('bodyWords',0)+(r.get('text') or {}).get('titleWords',0) for r in rows]
print('words median',statistics.median(bw),'max',max(bw))
json.dump(rows,open(sys.argv[2],'w'))
