"""Survey a native run directory: per file id, open status/timings, slide counts, hidden slides, preview counts.
Usage: n_survey.py <run dir> <inputs dir>"""
import json, os, sys, glob
run, inp = sys.argv[1], sys.argv[2]
runj = json.load(open(os.path.join(run, 'run.json'), encoding='utf8'))
for f in runj['files']:
    r = json.load(open(os.path.join(run, f['result']), encoding='utf8'))
    deck = r['file']['path'].split('/')[0]
    prev = glob.glob(os.path.join(inp, deck, 'preview', 's-*.png'))
    v = r['verbs']
    hidden = [s['index'] for s in r['slides'] if s['hidden']]
    print(f['id'], deck, v['open']['status'], v['open'].get('seconds'), v['render']['status'], v['render'].get('seconds'), v['probe']['status'], v['resave']['status'], len(r['slides']), 'hidden', hidden, 'previews', len(prev))
