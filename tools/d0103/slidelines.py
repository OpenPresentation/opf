import json,sys
d=json.load(open(sys.argv[1]))
for s in d['slides']: print(s.get('id'), len(json.dumps(s,indent=2).splitlines()))
