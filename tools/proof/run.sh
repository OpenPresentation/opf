#!/bin/bash
# Validate and render the proof decks. Usage: run.sh <proof_dir> [variants...]
P=$1; shift; OPF=~/opf-work/opf-decks-study/opf037/node_modules/.bin/opf
for v in ${@:-0 A B}; do
  f=$P/deck-$v.opf.json; [ -f $f ] || continue
  $OPF validate $f > $P/tmp/validate-$v.json
  rm -rf $P/render/$v; mkdir -p $P/render/$v
  $OPF convert $f $P/render/$v/s.png > $P/tmp/png-$v.json 2>&1
  python3 -c "
import json,sys
for n in ['validate','png']:
  try: d=json.load(open('$P/tmp/'+n+'-$v.json'))
  except Exception as e: print('$v',n,'unreadable',e); continue
  for f in d.get('findings',[]): print('$v',n,f['severity'],f['ruleId'],f.get('path',''),f['message'][:150])
"
done
