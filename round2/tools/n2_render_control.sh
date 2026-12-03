#!/bin/sh
# Render each control import (OPF's own export imported without PowerPoint) to PNG, with the deck's asset files copied
# beside it, so the round trip can be split into importer effects and PowerPoint effects.
# Usage: n2_render_control.sh <control dir> <recreate2 dir> <opf cli>
ctl=$1; rec=$2; opf=$3
for p in "$ctl"/*/; do
  d=$(basename "$p"); id=${d#rec2-}
  [ -d "$rec/$id/assets" ] && cp -r "$rec/$id/assets" "$p/"
  "$opf" convert "$p/$d.opf.json" "$p/png-assets/s.png" --force > "$p/render-assets.json" 2>&1
  echo "$d render:$? pngs:$(ls "$p/png-assets" | wc -l) unresolved:$(grep -c '"render/unresolved-asset"' "$p/render-assets.json")"
done
