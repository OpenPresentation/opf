#!/bin/sh
# Import each exported .pptx as written by OPF (not PowerPoint's copy), as a control for the round trip.
# Usage: n_import_only.sh <inputs dir> <out dir> <opf cli>
inp=$1; out=$2; opf=$3
for p in "$inp"/*/; do
  d=$(basename "$p")
  case $d in rr1-0370-*) continue ;; esac
  mkdir -p "$out/$d"
  "$opf" convert "$p/$d.pptx" "$out/$d/$d.opf.json" --force > "$out/$d/import.json" 2>&1
  echo "$d import:$?"
done
