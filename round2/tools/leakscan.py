"""Scan a staged folder for things that must not leave the work folder: deck file names (stems and distinctive words from
private/mapping.json), absolute paths into private/, picture files outside the proof, and large files.
Usage: python -I leakscan.py <ROOT> <staged dir> [extra forbidden word ...]   Exit 1 when anything is found."""
import json, os, re, sys

ROOT, DIR = sys.argv[1], sys.argv[2]
extra = [w.lower() for w in sys.argv[3:]]
names = [m['name'] for m in json.load(open(os.path.join(ROOT, 'private', 'mapping.json'), encoding='utf-8'))]
stems = set()
common = set('the and for with deck template presentation slides slide pitch report plan business company free modern minimal '
             'simple creative professional annual marketing project strategy proposal design new pdf pptx key data'.split())
for n in names:
    stem = os.path.splitext(os.path.basename(n))[0].lower()
    if len(stem) >= 8:
        stems.add(stem)
    for w in re.split(r'[^a-z0-9]+', stem):
        if len(w) >= 7 and w not in common:
            stems.add(w)
found = []
for dp, _, fs in os.walk(DIR):
    for f in fs:
        p = os.path.join(dp, f); rel = os.path.relpath(p, DIR)
        size = os.path.getsize(p)
        if size > 5_000_000:
            found.append(f'large file {rel} {size}')
        if f.lower().endswith(('.png', '.jpg', '.jpeg', '.pdf', '.pptx')) and not rel.replace('\\', '/').startswith('proof/'):
            found.append(f'picture or binary outside proof/: {rel}')
        if not f.lower().endswith(('.md', '.json', '.py', '.sh', '.mjs', '.yaml', '.txt', '.csv')):
            continue
        t = open(p, encoding='utf-8', errors='replace').read().lower()
        if 'private/' in t.replace('\\', '/') and 'mapping' in t and not f.endswith(('.py', '.sh')):
            found.append(f'mentions private mapping: {rel}')
        for w in sorted(stems) + extra:
            if re.search(r'(?<![a-z0-9])' + re.escape(w) + r'(?![a-z0-9])', t):
                found.append(f'{rel}: "{w}"')
print('\n'.join(found[:200]) or 'clean'); print(len(found), 'hits')
sys.exit(1 if found else 0)
