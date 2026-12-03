import json, os, sys, collections
root = sys.argv[1]; out = os.path.join(root, 'out/report1')
G = {g['id']: g for g in json.load(open(os.path.join(out, 'gaps.json')))}
rows = json.load(open(os.path.join(out, 'slides.json')))
RANK = {'not possible': 0, 'close-drawn': 1, 'close-visible': 2, 'close-minor': 3, 'exact': 4}
REC = collections.OrderedDict([
 ('F1 surface on blocks, groups and regions', ['G01', 'G02', 'G03', 'G04']),
 ('F2 text alignment on blocks, shapes and overlays', ['G10']),
 ('F3 display heading size', ['G06']),
 ('F4 marker and icon-chip style; icons on shapes', ['G12', 'G13', 'G15']),
 ('F5 typography keys (weight, tracking, caps, line spacing, tag style)', ['G08']),
 ('F6 rules under headings and between blocks', ['G11']),
 ('F7 metric value color, label position; progress ring', ['G05', 'G31']),
 ('F8 chart color control (per point, highlight color, contrast opt-out)', ['G23', 'G24']),
 ('F9 chart labels, title, axes and series options', ['G26', 'G27', 'G28']),
 ('F10 overlay pictures and per-side placement inset', ['G17', 'G18']),
 ('F11 composition: cross-axis align, spans, stagger, shape size', ['G43', 'G44']),
 ('F12 bubble chart, scatter labels and reference lines', ['G29', 'G30']),
 ('F13 table layout and table style', ['G41']),
 ('F14 corner anchors and padding for overlays', ['G14']),
 ('F15 radial background gradient (one fill vocabulary)', ['G22']),
 ('F16 quote frame and marks', ['G51']),
 ('F17 title-less slides', ['G49']),
 ('F18 pattern scale', ['G52']),
 ('L1 diagram arrangements: radial, linked rings, converging bands, hexagon cluster, stairs, path, gantt', ['G32', 'G33', 'G34', 'G35', 'G36', 'G37', 'G38']),
 ('L2 richer arrangements and timeline styles', ['G39', 'G40']),
 ('L3 heading placement and cover records', ['G42', 'G50']),
 ('E1 chart color policy and export color fix', ['G24', 'G25']),
 ('E2 big numerals grow to display size', ['G07']),
 ('E3 shape and overlay text sizing', ['G45']),
 ('E4 keep icons in icon cards', ['G16']),
 ('E5 picture, chart and option defects', ['G46', 'G47', 'G48', 'G09']),
 ('E6 contrast checks see author surfaces', ['G04']),
 ('X1 native numbering, chart-bound callouts, native body text', ['G53', 'G54', 'G55']),
 ('D excluded by decision: custom-path masks, picture effects, device frames', ['G19', 'G20', 'G21']),
])
gaps_of = {('%s-%02d' % (r['deck'], r['slide'])): r for r in rows}
res = []
for name, gs in REC.items():
    slides = set(); v = 0.0; moved = 0
    for k, r in gaps_of.items():
        cov = [g for g in r['gaps'] if g in gs]
        if not cov: continue
        slides.add(k); v += (4 - RANK[r['grade']]) * len(cov) / float(len(r['gaps']))
        if set(r['gaps']) <= set(gs): moved += 1
    res.append({'rec': name, 'gaps': gs, 'slides': len(slides), 'decks': len({k[:3] for k in slides}),
                'value': round(v, 1), 'slidesFullyCovered': moved})
json.dump(res, open(os.path.join(out, '_rec_value.json'), 'w'), indent=1)
for r in res: print('%-75s n=%3d decks=%2d value=%5.1f full=%d' % (r['rec'], r['slides'], r['decks'], r['value'], r['slidesFullyCovered']))
