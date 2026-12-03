#!/bin/sh
# usage: d1617_cmpall.sh Dxx "01 02 05" ; render/s-N.png in order of the list
D=$1; shift; i=1
for n in $1; do
  ~/opf-work/opf-decks-study/venv/bin/python -I ~/opf-work/opf-decks-study/tools/d1617_compare.py ~/opf-work/opf-decks-study/orig/$D/s-$n.png ~/opf-work/opf-decks-study/recreate/$D/render/s-$i.png ~/opf-work/opf-decks-study/recreate/$D/compare/s-$n.png
  i=$((i+1))
done
