#!/bin/bash
# Renders the OPF 0.37.0 default decks to PDF and PNG, 4 at a time, with a log.
# Usage: tools/render_opf.sh <REPO> ; writes opf-defaults/pdf/<group>/<slug>.pdf and opf-defaults/png/<group>/<slug>-NN.png
set -u
ROOT=~/opf-work/opf-decks-study
REPO=$1
O=$ROOT/opf037/node_modules/.bin/opf
OUT=$ROOT/opf-defaults
LIST=$OUT/render-list.tsv
: > $LIST
for f in $REPO/examples/gallery/*/*.opf.json; do echo -e "ex-gallery\t$f" >> $LIST; done
for f in $REPO/examples/technical/*.opf.json; do echo -e "ex-technical\t$f" >> $LIST; done
for f in $REPO/examples/markdown/*.md; do echo -e "ex-markdown\t$f" >> $LIST; done
for f in $OUT/src/layouts/*.opf.json; do echo -e "layouts\t$f" >> $LIST; done
echo -e "starter\t$OUT/src/starter/starter.opf.json" >> $LIST
one() {
  group=$1; src=$2
  slug=$(basename "$src"); slug=${slug%.json}; slug=${slug%.md}; slug=${slug%.opf}
  mkdir -p $OUT/pdf/$group $OUT/png/$group
  t0=$(date +%s)
  r1=$($O convert "$src" $OUT/pdf/$group/$slug.pdf --force 2>&1 | tr -d '\n' | grep -o '"ok": *[a-z]*\|"code": *"[^"]*"' | tr '\n' ' ')
  r2=$($O convert "$src" $OUT/png/$group/$slug.png --force 2>&1 | tr -d '\n' | grep -o '"ok": *[a-z]*\|"code": *"[^"]*"' | tr '\n' ' ')
  echo -e "$group\t$slug\tpdf: $r1\tpng: $r2\t$(( $(date +%s) - t0 ))s"
}
export -f one; export O OUT
echo "start $(date)" > $OUT/render.log
tr '\t' '\n' < $LIST | xargs -n 2 -P 4 bash -c 'one "$0" "$1"' >> $OUT/render.log 2>&1
echo "end $(date)" >> $OUT/render.log
