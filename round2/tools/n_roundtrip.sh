#!/bin/bash
# Import every PowerPoint copy (resaved.pptx) of a native run with OPF 0.37.1 and render the imported deck to PNG.
# Usage: n_roundtrip.sh <run dir> <inputs dir> <out dir>
set -u
ROOT=/c/opf-work/decks-study
OPF=$ROOT/opf0371/node_modules/.bin/opf
RUN=$1; IN=$2; OUT=$3
mkdir -p "$OUT"
for f in "$RUN"/files/*/; do
  id=$(basename "$f")
  deck=$(grep -o '"path": "[^"/]*' "$f/result.json" | head -1 | sed 's/"path": "//')
  d="$OUT/$deck"; mkdir -p "$d/png"
  $OPF convert "$f/resaved.pptx" "$d/$deck.opf.json" --force > "$d/import.json" 2>&1; ie=$?
  if [ -f "$d/$deck.opf.json" ]; then
    $OPF convert "$d/$deck.opf.json" "$d/png/s.png" --force > "$d/render.json" 2>&1; re=$?
  else re=na; fi
  echo "$deck import:$ie render:$re pngs:$(ls "$d/png" | wc -l)"
done
