#!/bin/zsh
# usage: d456_cmp_deck.sh Dxx "01 02 05"  (source slide numbers in order of the recreated deck)
set -e
S=~/opf-work/opf-decks-study; D=$1; i=1
for n in ${=2}; do
  $S/venv/bin/python -I $S/tools/d456_compare.py $S/orig/$D/s-$n.png $S/recreate/$D/render/s-$i.png $S/recreate/$D/compare/s-$n.png
  i=$((i+1))
done
