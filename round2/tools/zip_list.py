"""List a zip's members without extracting: counts by extension, sizes, path safety.
Usage: python -I zip_list.py <zip> <out.json>"""
import json, sys, zipfile, collections, os

zp, out = sys.argv[1], sys.argv[2]
z = zipfile.ZipFile(zp)
rows = []
ext = collections.Counter()
ext_bytes = collections.Counter()
unsafe = []
for i in z.infolist():
    if i.is_dir():
        continue
    n = i.filename
    if n.startswith('/') or '..' in n.replace('\\', '/').split('/') or ':' in n:
        unsafe.append(n)
    e = os.path.splitext(n)[1].lower()
    ext[e] += 1
    ext_bytes[e] += i.file_size
    rows.append({'name': n, 'size': i.file_size, 'csize': i.compress_size})
total = sum(r['size'] for r in rows)
summary = {
    'files': len(rows),
    'uncompressed_bytes': total,
    'by_ext': {k: {'n': ext[k], 'bytes': ext_bytes[k]} for k in ext},
    'unsafe_paths': unsafe,
    'top_dirs': collections.Counter(r['name'].split('/')[0] for r in rows).most_common(20),
}
json.dump({'summary': summary, 'members': rows}, open(out, 'w', encoding='utf-8'), indent=1)
print(json.dumps(summary, indent=1))
