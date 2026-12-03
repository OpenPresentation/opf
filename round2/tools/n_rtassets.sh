#!/bin/sh
# Give each imported deck the image files its relative references name (from the round's source folders), then
# render it again into png-assets/. Usage: n_rtassets.sh <roundtrip dir> <src dir> <opf cli>
rt=$1; src=$2; opf=$3
cp "$src/probe/photo.png" "$rt/photo.png"
for p in "$rt"/*/; do
  d=$(basename "$p")
  case $d in
    probe-*) cp "$src/probe/photo.png" "$p/photo.png" ;;
    proof-deck-*) cp -r "$src/proof/assets" "$p/" ;;
    rr1-*) D=${d##*-}; [ -d "$src/rr1/$D/assets" ] && cp -r "$src/rr1/$D/assets" "$p/" ;;
  esac
  "$opf" convert "$p/$d.opf.json" "$p/png-assets/s.png" --force > "$p/render-assets.json" 2>&1
  echo "$d render:$? pngs:$(ls "$p/png-assets" 2>/dev/null | wc -l) unresolved:$(grep -c '"render/unresolved-asset"' "$p/render-assets.json")"
done
