#!/bin/sh
# Give each imported deck the image files its relative references name (copied from recreate2/<id>/assets), then render
# it again into png-assets/. Usage: n2_rtassets.sh <roundtrip dir> <recreate2 dir> <opf cli>
rt=$1; rec=$2; opf=$3
for p in "$rt"/*/; do
  d=$(basename "$p"); id=${d#rec2-}
  n=$(grep -c '"render/unresolved-asset"' "$p/render.json")
  if [ "$n" -gt 0 ] && [ -d "$rec/$id/assets" ]; then
    cp -r "$rec/$id/assets" "$p/"
    "$opf" convert "$p/$d.opf.json" "$p/png-assets/s.png" --force > "$p/render-assets.json" 2>&1
    echo "$d unresolved-before:$n render:$? pngs:$(ls "$p/png-assets" | wc -l) unresolved-after:$(grep -c '"render/unresolved-asset"' "$p/render-assets.json")"
  fi
done
