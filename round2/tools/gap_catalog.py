"""Write round 1's gap list as a compact Markdown catalog for classifiers.
Usage: python -I gap_catalog.py <round1 gaps.json> <out.md>"""
import json, sys

g = json.load(open(sys.argv[1], encoding='utf-8'))
lines = ['# Round 1 gap catalog (G01-G55)', '',
         'Cause: F format has no key, R renderer draws it wrong, X PowerPoint export loses it. '
         '"r1 need" = slides of round 1\'s 198 that need it.', '',
         '| id | cause | r1 need | what is missing |', '| --- | --- | --- | --- |']
for x in g:
    st = x['statement'].replace('|', '/').replace('\n', ' ')
    lines.append(f"| {x['id']} | {x['cause']} | {len(x.get('need', []))} | {st} |")
open(sys.argv[2], 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
print(len(g))
