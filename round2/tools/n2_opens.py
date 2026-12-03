"""Opens for a native run: per file the verb statuses, seconds, open message warnings and unchanged flag.
Usage: n2_opens.py <run dir> <out.json>"""
import json, os, statistics as st, sys
run, out = sys.argv[1:3]
runj = json.load(open(os.path.join(run, 'run.json'), encoding='utf8'))
rows = []
for f in runj['files']:
    r = json.load(open(os.path.join(run, f['result']), encoding='utf8'))
    v = r['verbs']
    rows.append({'id': f['id'], 'deck': r['file']['path'].split('/')[0], 'slides': len(r['slides']),
                 'verbs': {k: v[k]['status'] for k in v}, 'openSeconds': v['open'].get('seconds'),
                 'renderSeconds': v['render'].get('seconds'), 'warnings': v['open'].get('warnings', {}).get('status'),
                 'errors': [k + ': ' + str(v[k].get('error') or v[k].get('message')) for k in v if v[k]['status'] != 'done'],
                 'unchangedAfterRun': r['file'].get('unchangedAfterRun')})
secs = [x['openSeconds'] for x in rows]
res = {'application': runj['application'], 'started': runj['started'], 'finished': runj['finished'], 'fonts': runj.get('fonts'),
       'files': len(rows), 'opened': sum(1 for x in rows if x['verbs']['open'] == 'done'),
       'allVerbsDone': sum(1 for x in rows if all(s == 'done' for s in x['verbs'].values())),
       'unchanged': sum(1 for x in rows if x['unchangedAfterRun']), 'slides': sum(x['slides'] for x in rows),
       'openSeconds': {'min': min(secs), 'median': st.median(secs), 'max': max(secs)}, 'rows': rows}
json.dump(res, open(out, 'w', encoding='utf8'), indent=1)
print({k: v for k, v in res.items() if k != 'rows'})
print([x for x in rows if x['errors']])
