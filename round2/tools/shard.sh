#!/bin/bash
# Run a round 1 per-PDF tool over all decks in N shards, then leave per-shard JSON for merging.
# Usage: shard.sh <tool: metrics|inventory> <shards>
set -u
ROOT=/c/opf-work/decks-study
TOOL=$1; N=$2
PY=$ROOT/venv/Scripts/python.exe
OUT=$ROOT/out2/$TOOL
mkdir -p $OUT
ls $ROOT/decks/*.pdf > $OUT/list.txt
split -n l/$N -d $OUT/list.txt $OUT/part-
for f in $OUT/part-*; do
  ( $PY -I -W ignore $ROOT/round1/tools/$TOOL.py --json $f.json $(cat $f) > $f.log 2>&1 ) &
done
wait
echo done $TOOL
