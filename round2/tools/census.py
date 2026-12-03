"""Quick census of PDF decks: pages, page sizes, producer, safety flags.
Usage: python -I census.py <out.json> <pdf>..."""
import collections, json, os, sys
import pymupdf as fitz

out = sys.argv[1]
rows = []
for p in sys.argv[2:]:
    r = {'id': os.path.splitext(os.path.basename(p))[0], 'bytes': os.path.getsize(p)}
    try:
        d = fitz.open(p)
        r['pages'] = d.page_count
        r['sizes'] = sorted({(round(pg.rect.width), round(pg.rect.height)) for pg in d})
        md = d.metadata or {}
        r['producer'] = md.get('producer', '')
        r['creator'] = md.get('creator', '')
        r['encrypted'] = d.is_encrypted
        r['embfiles'] = d.embfile_count()
        js = False
        for x in range(1, d.xref_length()):
            try:
                o = d.xref_object(x, compressed=False)
            except Exception:
                continue
            if '/JavaScript' in o or '/JS ' in o or '/Launch' in o:
                js = True
                break
        r['js_or_launch'] = js
        r['links'] = sum(len(pg.get_links()) for pg in d)
        r['annots'] = sum(1 for pg in d for _ in pg.annots())
    except Exception as ex:
        r['error'] = str(ex)
    rows.append(r)
json.dump(rows, open(out, 'w'), indent=1)
pages = sum(r.get('pages', 0) for r in rows)
sizes = collections.Counter(s for r in rows for s in map(tuple, r.get('sizes', [])))
prod = collections.Counter((r.get('producer') or '')[:40] for r in rows)
print('decks', len(rows), 'pages', pages, 'errors', sum('error' in r for r in rows))
print('sizes', sizes.most_common(5))
print('producers', prod.most_common(5))
print('js/launch', sum(r.get('js_or_launch', False) for r in rows), 'embedded files', sum(r.get('embfiles', 0) for r in rows),
      'links', sum(r.get('links', 0) for r in rows), 'annots', sum(r.get('annots', 0) for r in rows))
pc = sorted(r.get('pages', 0) for r in rows)
print('pages per deck min/median/max', pc[0], pc[len(pc)//2], pc[-1])
