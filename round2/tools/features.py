"""Count drawing features over all slides from inventory.py output (PDF structure, not DrawingML).
Usage: python -I features.py <out.json> <out.md> <mapping.json> <inventory part json>...
Per feature: slides that use it, decks that use it, total count; split all / round 1's 17 / new 183."""
import collections, json, sys

out_json, out_md, mp = sys.argv[1:4]
r1 = {m['id'] for m in json.load(open(mp, encoding='utf-8')) if m['inRound1']}
decks = []
for f in sys.argv[4:]:
    decks += json.load(open(f))['decks']

feat_slides = collections.defaultdict(lambda: collections.Counter())  # feature -> group -> slides
feat_decks = collections.defaultdict(lambda: collections.defaultdict(set))
feat_total = collections.Counter()
fonts = collections.Counter(); font_decks = collections.defaultdict(set)
families = collections.Counter()
nslides = collections.Counter()

def add(name, did, grp, n=1):
    if n <= 0:
        return
    feat_slides[name][grp] += 1
    feat_slides[name]['all'] += 1
    feat_decks[name][grp].add(did); feat_decks[name]['all'].add(did)
    feat_total[name] += n

for d in decks:
    did = d['file'].split('.')[0]
    grp = 'r1' if did in r1 else 'new'
    for fk in d.get('fonts_pages', {}):
        fam = fk.split('|')[0]
        fonts[fam] += 1; font_decks[fam].add(did)
    for s in d['slides']:
        nslides[grp] += 1; nslides['all'] += 1
        imgs = s.get('images', [])
        add('picture', did, grp, len(imgs))
        add('picture cropped', did, grp, sum(1 for i in imgs if i.get('cropped')))
        add('picture curved clip (mask)', did, grp, sum(1 for i in imgs if i.get('curved_clip')))
        add('picture soft mask (alpha)', did, grp, sum(1 for i in imgs if i.get('soft_mask')))
        add('picture full-bleed (>= 90% of slide)', did, grp, sum(1 for i in imgs if i.get('page_share', 0) >= 0.9))
        add('vector paths', did, grp, s.get('paths', 0))
        for k, v in (s.get('path_kinds') or {}).items():
            add('path kind: ' + k, did, grp, v)
        add('stroked paths', did, grp, s.get('stroked_paths', 0))
        add('dashed lines', did, grp, s.get('dashed', 0))
        add('translucent fills', did, grp, s.get('translucent_paths', 0))
        add('shadings (gradients)', did, grp, s.get('shadings', 0))
        add('groups with opacity < 1', did, grp, s.get('group_opacity_lt1', 0))
        for bm, v in (s.get('group_blend_modes') or {}).items():
            if bm.lower() not in ('normal', '/normal'):
                add('blend mode: ' + bm, did, grp, v)
        add('curved clip paths', did, grp, s.get('clip_paths_curved', 0))
        add('page-covering paths (backgrounds/panels)', did, grp, s.get('page_cover_paths', 0))
        add('Type 3 text (outlined glyphs)', did, grp, s.get('chars_type3', 0))
        add('outlined glyph candidates', did, grp, s.get('outlined_glyph_candidates', 0))
        add('links', did, grp, s.get('links', 0))
        add('fill colors > 6 on slide', did, grp, 1 if len(s.get('fill_colors') or {}) > 6 else 0)
        for k in (s.get('chars_by_font') or {}):
            families[k.rsplit(' ', 1)[0]] += 1

rows = []
for name in sorted(feat_slides, key=lambda n: -feat_slides[n]['all']):
    rows.append({'feature': name, 'total': feat_total[name],
                 **{f'slides_{g}': feat_slides[name][g] for g in ('all', 'r1', 'new')},
                 **{f'decks_{g}': len(feat_decks[name][g]) for g in ('all', 'r1', 'new')}})
json.dump({'slides': nslides, 'features': rows,
           'fontFamiliesByDeck': {k: len(v) for k, v in sorted(font_decks.items(), key=lambda x: -len(x[1]))},
           'familySlides': families.most_common()}, open(out_json, 'w'), indent=1)

L = [f"# PDF feature inventory (measured, PyMuPDF over inventory.py output)", '',
     f"Slides: all {nslides['all']}, round 1's 17 decks {nslides['r1']}, new 183 decks {nslides['new']}.", '',
     '| feature | total | slides (all) | % slides | decks (all) | slides r1 | slides new |', '| --- | --- | --- | --- | --- | --- | --- |']
for r in rows:
    L.append(f"| {r['feature']} | {r['total']} | {r['slides_all']} | {100*r['slides_all']/nslides['all']:.1f}% | {r['decks_all']} | {r['slides_r1']} | {r['slides_new']} |")
L += ['', '## Font families (decks that embed them)', '', '| family | decks |', '| --- | --- |']
for k, v in sorted(font_decks.items(), key=lambda x: -len(x[1]))[:60]:
    L.append(f'| {k} | {len(v)} |')
open(out_md, 'w', encoding='utf-8').write('\n'.join(L) + '\n')
print(nslides, len(rows))
