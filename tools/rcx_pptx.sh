#!/bin/sh
# usage: rcx_pptx.sh Dxx  (run from recreate/)
cd "$1" || exit 1
../../opf037/node_modules/.bin/opf convert "$1.opf.json" "$1.pptx" --force > pptx-report.json 2>&1
../../venv/bin/python -I -c "
import json; d=json.load(open('pptx-report.json')); print('ok',d.get('ok'))
for f in d.get('findings',[]): print(' ',f.get('severity'),f.get('ruleId') or f.get('code'),f.get('path',''),(f.get('message') or '')[:200])
"
mkdir -p pptx-x && cd pptx-x && unzip -o -q "../$1.pptx"
for f in ppt/slides/slide*.xml; do echo "$f sp=$(grep -o '<p:sp>' $f | wc -l | tr -d ' ') pic=$(grep -o '<p:pic>' $f | wc -l | tr -d ' ') gf=$(grep -o '<p:graphicFrame>' $f | wc -l | tr -d ' ') cxn=$(grep -o '<p:cxnSp>' $f | wc -l | tr -d ' ') tbl=$(grep -o '<a:tbl>' $f | wc -l | tr -d ' ') cust=$(grep -o '<a:custGeom>' $f | wc -l | tr -d ' ') prst=$(grep -o 'prst="[a-zA-Z0-9]*"' $f | sort | uniq -c | tr -s ' ' | tr '\n' ' ')"; done
ls ppt/media 2>/dev/null | tr '\n' ' '; echo
