#!/bin/bash
# Validate, render PNG and PDF, export PPTX for the proof decks. Usage: run.sh <proof2_dir> [deck ...]
P=$1; shift; OPF=/c/opf-work/decks-study/opf0371/node_modules/.bin/opf
PY="/c/opf-work/decks-study/venv/Scripts/python.exe -I"
mkdir -p $P/tmp $P/pdf $P/pptx
for v in ${@:-default studio duet night gazette plain tonal}; do
  f=$P/decks/$v.opf.json; [ -f $f ] || continue
  $OPF validate $f > $P/tmp/validate-$v.json 2>&1
  rm -rf $P/render/$v; mkdir -p $P/render/$v
  $OPF convert $f $P/render/$v/s.png --force > $P/tmp/png-$v.json 2>&1
  $OPF convert $f $P/pdf/$v.pdf --force > $P/tmp/pdf-$v.json 2>&1
  $OPF convert $f $P/pptx/$v.pptx --force > $P/tmp/pptx-$v.json 2>&1
  $PY -c "
import json,sys
for n in ['validate','png','pdf','pptx']:
  p='$P/tmp/'+n+'-$v.json'
  try: d=json.load(open(p))
  except Exception as e: print('$v',n,'unreadable:',open(p).read()[:300]); continue
  fs=d.get('findings',[]) if isinstance(d,dict) else []
  print('$v',n,'findings',len(fs))
  for f in fs: print('   ',f.get('severity'),f.get('ruleId'),f.get('path',''),f.get('message','')[:170])
"
done
