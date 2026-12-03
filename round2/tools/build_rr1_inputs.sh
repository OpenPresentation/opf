#!/bin/bash
# Round 1's 17 recreation decks as PowerPoint inputs: the 0.37.0 exports round 1 wrote (copied, with round 1's
# previews), and fresh 0.37.1 exports and previews. Never writes into round1-private.
set -u
ROOT=/c/opf-work/decks-study
OPF=$ROOT/opf0371/node_modules/.bin/opf
R=$ROOT/round1-private/opf-decks-study/recreate
IN=$ROOT/native/in
for d in $(ls $R | grep '^D[0-9]'); do
  src=$(ls $R/$d/$d.opf.json $R/$d/$d.opf.yaml 2>/dev/null | head -1)
  [ -n "$src" ] || { echo "$d no source"; continue; }
  # 0.37.0, as round 1 left it
  o=$IN/rr1-0370-$d; mkdir -p $o/preview
  cp $R/$d/$d.pptx $o/rr1-0370-$d.pptx 2>/dev/null || echo "$d no 0.37.0 pptx"
  cp $R/$d/render/*.png $o/preview/ 2>/dev/null
  # 0.37.1, fresh, from a copy beside its assets
  w=$ROOT/native/src/rr1/$d; rm -rf $w; mkdir -p $w; cp -r $R/$d/assets $w/ 2>/dev/null; cp $src $w/
  o=$IN/rr1-0371-$d; mkdir -p $o/preview
  $OPF convert $w/$(basename $src) $o/rr1-0371-$d.pptx --force > $o/pptx.json 2>&1
  $OPF convert $w/$(basename $src) $o/preview/s.png --force > $o/png.json 2>&1
  echo "$d 0370:$(ls $IN/rr1-0370-$d/preview | wc -l) 0371:$(ls $o/preview | wc -l) $(grep -o '"ok": *[a-z]*' $o/pptx.json | head -1)"
done
