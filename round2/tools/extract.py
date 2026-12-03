"""Extract the dataset zip under neutral ids. Original names go only to the private mapping.
Usage: python -I extract.py <dataset.zip> <round1.zip> <out_dir> <mapping.json>
Ids: E001..E200 in name order. Round 1's 17 decks are matched by CRC32 + size and keep their Dxx id
(topic order of round 1's BRIEF.md) in the mapping."""
import json, os, sys, zipfile

zp, r1, out, mp = sys.argv[1:5]
os.makedirs(out, exist_ok=False)  # must be new and empty
z = zipfile.ZipFile(zp)
members = sorted([i for i in z.infolist() if not i.is_dir()], key=lambda i: os.path.basename(i.filename).lower())
r1z = zipfile.ZipFile(r1)
r1sig = {(i.CRC, i.file_size): os.path.basename(i.filename) for i in r1z.infolist() if not i.is_dir()}
mapping = []
for n, info in enumerate(members, 1):
    eid = f"E{n:03d}"
    if not info.filename.lower().endswith('.pdf'):
        raise SystemExit(f"unexpected member {info.filename!r}")
    dst = os.path.join(out, eid + '.pdf')
    with z.open(info) as src, open(dst, 'wb') as f:
        while True:
            b = src.read(1 << 20)
            if not b:
                break
            f.write(b)
    mapping.append({'id': eid, 'name': os.path.basename(info.filename), 'bytes': info.file_size,
                    'inRound1': (info.CRC, info.file_size) in r1sig})
json.dump(mapping, open(mp, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print(len(mapping), 'extracted;', sum(m['inRound1'] for m in mapping), 'match round 1 by CRC+size')
