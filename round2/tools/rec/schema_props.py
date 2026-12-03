import json, sys
s = json.load(open(sys.argv[1], encoding='utf-8'))
defs = s.get('$defs') or s.get('definitions') or {}
want = sys.argv[2:] if len(sys.argv) > 2 else list(defs)
def props(d):
    out = {}
    for k in ('properties',):
        out.update(d.get(k, {}))
    for k in ('allOf', 'anyOf', 'oneOf'):
        for x in d.get(k, []):
            out.update(x.get('properties', {}))
    return out
for name in want:
    d = defs.get(name)
    if d is None:
        print(name, 'MISSING'); continue
    p = props(d)
    def short(v):
        if 'enum' in v: return 'enum' + str(v['enum'])[:160]
        if '$ref' in v: return v['$ref'].split('/')[-1]
        t = v.get('type'); 
        if 'anyOf' in v or 'oneOf' in v:
            return '|'.join(short(x) for x in v.get('anyOf', v.get('oneOf')))[:160]
        return str(t)
    print(f"{name}: " + ', '.join(f"{k}={short(v)}" for k, v in p.items()))
