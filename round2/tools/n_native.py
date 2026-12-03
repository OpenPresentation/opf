"""Task 3: per file and slide, PowerPoint's probe kinds (result.json) and the round-trip outcomes (outcomes.json from
n_outcomes.mjs), plus round 1's per-slide pptx claims for the rr1 decks.
Usage: n_native.py <run dir> <outcomes.json> <round1 recreate dir> <out.json>"""
import collections
import json
import os
import sys

run, outcomes_file, recreate, out = sys.argv[1:5]
runj = json.load(open(os.path.join(run, 'run.json'), encoding='utf8'))
outc = {f['id']: f for f in json.load(open(outcomes_file, encoding='utf8'))['files']}


def kinds(objs, c):
    for o in objs:
        c[o['kind']] += 1
        if o.get('objects'):
            kinds(o['objects'], c)


res = {'files': {}}
total_probe = collections.Counter()
total_out = collections.Counter()
for f in runj['files']:
    r = json.load(open(os.path.join(run, f['result']), encoding='utf8'))
    deck = r['file']['path'].split('/')[0]
    o = outc[f['id']]
    grades = None
    if deck.startswith('rr1-'):
        D = deck.split('-')[-1]
        grades = json.load(open(os.path.join(recreate, D, 'grades.json'), encoding='utf8'))
    slides = []
    fprobe = collections.Counter()
    fout = collections.Counter()
    for s in r['slides']:
        c = collections.Counter()
        kinds(s['objects'], c)
        oc = collections.Counter(f"{x['kind']}.{x['outcome']}" for x in o['objects'] if x['slide'] == s['index'])
        nonnative = [{'kind': x['kind'], 'name': x.get('name'), 'outcome': x['outcome'], 'how': x.get('how') or x.get('why')} for x in o['objects'] if x['slide'] == s['index'] and x['outcome'] != 'native']
        entry = {'n': s['index'], 'probe': dict(c), 'outcomes': dict(oc), 'nonNative': nonnative,
                 'pictures': [{'name': x.get('name'), 'alt': x.get('alt')} for x in s['objects'] if x['kind'] == 'picture']}
        if grades and s['index'] <= len(grades):
            g = grades[s['index'] - 1]
            entry['round1'] = {'origSlide': g['slide'], 'nativeObjects': g['pptx'].get('nativeObjects'), 'notes': g['pptx'].get('notes'), 'findings': g['pptx'].get('findings')}
        slides.append(entry)
        fprobe.update(c)
        fout.update(oc)
    total_probe.update(fprobe)
    total_out.update(fout)
    res['files'][f['id']] = {'deck': deck, 'probe': dict(fprobe), 'outcomes': dict(fout), 'slides': slides}
res['totalProbe'] = dict(total_probe)
res['totalOutcomes'] = dict(total_out)
json.dump(res, open(out, 'w', encoding='utf8'), indent=1)
print('probe kinds', dict(total_probe))
print('outcomes', dict(total_out))
for fid, v in res['files'].items():
    print(fid, v['probe'])
