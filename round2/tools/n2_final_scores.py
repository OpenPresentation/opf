"""Write native/scores2.json: opens, preview vs PowerPoint scores per slide (original slide numbers), per deck summary,
whole-picture shift, fonts and where PowerPoint found them, bold: false runs, small overlay text, seen notes.
Usage: n2_final_scores.py <work2 dir> <out.json>"""
import json, os, statistics as st, sys
w, out = sys.argv[1:3]
L = lambda n: json.load(open(os.path.join(w, n), encoding='utf8'))
scores, shift, opens = L('scores-native.json'), L('shift-native.json'), L('opens.json')
allm = [r['mad'] for rows in scores.values() for r in rows]
decks, slides = {}, {}
for k, rows in scores.items():
    eid = k.split('-')[-1]
    sh = {r['n']: r for r in shift[k]}
    for r in rows:
        key = '%s s-%02d' % (eid, r['orig'])
        slides[key] = {'deckSlide': r['n'], 'mad': r['mad'], 'share24': r['share24'], 'bestShift': sh[r['n']]['bestShift'],
                       'madAfterShift': sh[r['n']]['madShifted'], 'sheet': r['sheet']}
    decks[eid] = {'slides': len(rows), 'maxMad': max(r['mad'] for r in rows)}
res = {'method': 'both pictures resized to 1280x720, grayscale, Gaussian blur radius 1.0; mad = mean absolute difference (0-255); share24 = share of pixels differing by more than 24 levels. Left: OPF 0.37.1 preview (native/in2/<deck>/preview); right: PowerPoint 16.0 picture from native/run-2. bestShift: the whole-picture shift (dx, dy px at 1280x720, within 6) that minimizes mad, negative dy = PowerPoint content higher. Slide keys use the original slide number (recreate2/<id>/draft.json).',
       'opens': {k: v for k, v in opens.items() if k != 'rows'},
       'overall': {'slides': len(allm), 'medianMad': round(st.median(allm), 3), 'meanMad': round(st.mean(allm), 3), 'maxMad': max(allm),
                   'maxSlide': max(slides, key=lambda k: slides[k]['mad']), 'slidesAbove8': sorted(k for k in slides if slides[k]['mad'] > 8),
                   'slidesAbove5': sum(1 for x in allm if x > 5),
                   'shiftedUp': sum(1 for v in slides.values() if v['bestShift'][1] < 0), 'shiftedDown': sum(1 for v in slides.values() if v['bestShift'][1] > 0)},
       'decks': decks, 'slides': slides, 'seen': L('seen-native.json'),
       'fonts': L('fonts.json'), 'boldFalse': L('boldfalse.json'), 'smallOverlayText': L('smallshape.json'),
       'openRows': opens['rows']}
json.dump(res, open(out, 'w', encoding='utf8'), indent=1)
print(res['overall'])
