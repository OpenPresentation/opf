import json, glob, os, sys
root = sys.argv[1]
out = []
for f in sorted(glob.glob(os.path.join(root, 'recreate2', 'E*', 'grades.json'))):
    for r in json.load(open(f, encoding='utf-8')):
        sid = f"{r['deck']} s-{int(r['slide']):02d}"
        print(f"## {sid} {r.get('kind')} grade={r.get('grade')} author={r.get('authorGrade')} lines={r.get('opfLines')}")
        for d in r.get('differences', []):
            if d.get('cause') in ('R', 'X') or str(d.get('gap')) in ('new', 'None', '') or not str(d.get('gap','')).startswith(('G','N')):
                print(f"  - [{d.get('cause')}/{d.get('gap')}/{d.get('severity')}] {d.get('what')} (key: {d.get('key')})")
        p = r.get('pptx') or {}
        if p.get('findings'):
            print('  pptx:', '; '.join(p['findings'])[:400])
        print('  fix:', r.get('wouldFix'))
