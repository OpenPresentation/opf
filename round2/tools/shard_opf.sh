#!/bin/bash
ROOT=/c/opf-work/decks-study
PY=$ROOT/venv/Scripts/python.exe
OUT=$ROOT/out2/metrics-opf
mkdir -p $OUT; rm -f $OUT/*
ls $ROOT/opf-defaults-0371/pdf/*/*.pdf > $OUT/list.txt
split -n l/12 -d $OUT/list.txt $OUT/part-
for f in $OUT/part-??; do
  ( $PY -I -W ignore $ROOT/round1/tools/metrics.py --group-by-parent --json $f.json $(cat $f) > $f.log 2>&1 ) &
done
wait
echo done
