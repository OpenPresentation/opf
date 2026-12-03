"""The whole pile, organized: every recommendation of format-engine.json and every step and decision of defaults-plan.json
in one index, grouped by owning program (the first program named) and phase.
Usage: python -I index.py <ROOT>   Writes ROOT/out2/rec/index.md and index.json."""
import collections, json, os, sys

ROOT = sys.argv[1]; R = os.path.join(ROOT, 'out2', 'rec')
fe = json.load(open(os.path.join(R, 'format-engine.json'), encoding='utf-8'))
dp = json.load(open(os.path.join(R, 'defaults-plan.json'), encoding='utf-8'))

PROG = {'FR': 'Format requests (FR)', 'LH': 'Layout harvest (LH)', 'SH': 'Shapes (SH)', 'DD': 'Design defaults (DD, proposed)',
        'NT': 'Native testing (NT)', 'FA': 'Format audit (FA)', 'CE': 'Cloud editor (CE)', 'FF': 'Font fidelity (FF / RR)',
        'engine bugs': 'Engine defects (bug issues, no program)', 'CLI': 'CLI', '-': 'Not recommended / exclusions'}
items = []
for x in fe:
    owner = x['program'].split(' + ')[0].strip()
    items.append({'id': x['id'], 'kind': x['section'], 'title': x['title'], 'owner': owner, 'programs': x['program'],
                  'phase': x['phase'], 'reachSlides': x.get('reachSlides'), 'reachDecks': x.get('reachDecks'),
                  'rank': x.get('rank'), 'recreated': len(x.get('recreated') or []), 'single': x.get('singleChange'),
                  'breaking': x.get('breaking'), 'existing': x.get('existing') or [], 'closes': x.get('closes') or [],
                  'source': 'format-engine.md'})
for s in dp['steps']:
    items.append({'id': s['id'], 'kind': 'defaults', 'title': s['title'], 'owner': 'DD', 'programs': 'DD', 'phase': s['phase'],
                  'reachSlides': None, 'reachDecks': None, 'rank': None, 'recreated': len(s.get('evidence') or []), 'single': None,
                  'breaking': None, 'existing': s.get('citedOnMain') or [], 'closes': s.get('needs') or [], 'effort': s.get('effort'),
                  'source': 'defaults-plan.md'})
json.dump(items, open(os.path.join(R, 'index.json'), 'w', encoding='utf-8'), indent=1)

by = collections.defaultdict(list)
for it in items:
    by[it['owner']].append(it)
order = ['FR', 'DD', 'LH', 'SH', 'NT', 'FA', 'CE', 'FF', 'engine bugs', 'CLI', '-']
L = ['# OPF recommendations from the decks study, organized', '',
     f"{len(items)} items: {sum(1 for i in items if i['source'] == 'format-engine.md')} format, layout, engine, export, importer, PowerPoint and validation items "
     f"(`format-engine.md`) and {len(dp['steps'])} defaults steps (`defaults-plan.md`), plus {len(dp['decisions'])} owner decisions (Phase 0, below). "
     'Grouped by the program that would own each (the first one named; joint items list the others), then by phase: '
     '0 = decide first, 1 = next minor release, 2 = the one after, 3 = later. Rank = place in the format/engine top list by lift. '
     'Reach = slides / decks of 2,755 slides in 200 decks that need it; recreated = hand-recreated slides (or evidence slides for defaults steps) that showed it.', '',
     '## Phase 0: owner decisions (from the defaults plan)', '', '| Id | Decision | Recommended | Status vs round 1 |', '|---|---|---|---|']
for d in dp['decisions']:
    rec = next((o['text'] for o in d.get('options', []) if o['label'] == d.get('recommended')), d.get('recommended', ''))
    L.append(f"| {d['id']} | {d['title']} | {d.get('recommended', '')}: {rec} | {d.get('status', '')} |")
counts = collections.Counter((i['owner'], i['phase']) for i in items)
L += ['', '## Count by program and phase', '', '| Program | Phase 0 | Phase 1 | Phase 2 | Phase 3 | All |', '|---|---|---|---|---|---|']
for p in order:
    if p in by:
        L.append(f"| {PROG.get(p, p)} | " + ' | '.join(str(counts[(p, ph)]) for ph in (0, 1, 2, 3)) + f" | {len(by[p])} |")
for p in order:
    if p not in by:
        continue
    L += ['', f'## {PROG.get(p, p)}', '', '| Id | Phase | Item | Reach | Recreated | Rank | Also | Breaking | Extends |', '|---|---|---|---|---|---|---|---|---|']
    for it in sorted(by[p], key=lambda i: (i['phase'], i['rank'] or 999, i['id'])):
        reach = f"{it['reachSlides']} / {it['reachDecks']}" if it['reachSlides'] is not None else (it.get('effort') or '')
        also = it['programs'] if it['programs'] != p else ''
        brk = 'yes' if it['breaking'] is True else ('' if it['breaking'] in (None, False, 'no') else str(it['breaking'])[:40])
        L.append(f"| {it['id']} | {it['phase']} | {it['title']} | {reach} | {it['recreated']} | {it['rank'] or ''} | {also} | {brk} | {', '.join(it['existing'][:4])} |")
open(os.path.join(R, 'index.md'), 'w', encoding='utf-8').write('\n'.join(L) + '\n')
print(len(items), dict(collections.Counter(i['owner'] for i in items)))
