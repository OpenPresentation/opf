#!/bin/bash
# Build step 5's inputs: round 1's proof and probe decks, exported with OPF 0.37.1 to PPTX and previewed as PNG.
# Usage: build_native_inputs.sh  (writes C:/opf-work/decks-study/native/in/<name>/)
set -u
ROOT=/c/opf-work/decks-study
OPF=$ROOT/opf0371/node_modules/.bin/opf
IN=$ROOT/native/in
mkdir -p $IN
# Copy sources so relative asset paths resolve; never write into round1/.
rm -rf $ROOT/native/src && mkdir -p $ROOT/native/src/proof/assets $ROOT/native/src/probe/r1
cp $ROOT/round1/proof/deck-*.opf.json $ROOT/native/src/proof/
$ROOT/venv/Scripts/python.exe -I $ROOT/round1/tools/proof/make_assets.py $ROOT/native/src/proof/assets > /dev/null
cp $ROOT/round1/probe/*.opf.json $ROOT/round1/probe/photo.png $ROOT/native/src/probe/
cp $ROOT/round1/probe/r1/*.opf.json $ROOT/native/src/probe/r1/
for f in $ROOT/native/src/proof/deck-*.opf.json $ROOT/native/src/probe/*.opf.json $ROOT/native/src/probe/r1/*.opf.json; do
  n=$(basename $f .opf.json)
  case $f in */proof/*) n=proof-$n;; *) n=probe-$n;; esac
  mkdir -p $IN/$n/preview
  $OPF convert $f $IN/$n/$n.pptx --force > $IN/$n/pptx.json 2>&1
  $OPF convert $f $IN/$n/preview/s.png --force > $IN/$n/png.json 2>&1
  echo "$n pptx:$(grep -o '"ok": *[a-z]*' $IN/$n/pptx.json | head -1) png:$(ls $IN/$n/preview | wc -l)"
done
