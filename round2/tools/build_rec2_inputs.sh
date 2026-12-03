#!/bin/bash
# Round 2's hand recreations as PowerPoint inputs: each recreate2/<id>/<id>.pptx with its OPF previews.
# Copies only; never writes into recreate2.
set -u
ROOT=/c/opf-work/decks-study
IN=$ROOT/native/in2
mkdir -p $IN
for p in $ROOT/recreate2/E*/E*.pptx; do
  d=$(basename $(dirname $p)); o=$IN/rec2-$d
  rm -rf $o; mkdir -p $o/preview
  cp $p $o/rec2-$d.pptx
  cp $ROOT/recreate2/$d/render/*.png $o/preview/ 2>/dev/null
  echo "$d previews:$(ls $o/preview | wc -l)"
done
echo "decks: $(ls $IN | wc -l)"
