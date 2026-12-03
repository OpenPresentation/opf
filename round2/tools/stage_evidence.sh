#!/bin/bash
# Stage round 2's public-safe evidence into the evidence branch clone (ROOT/round1) under round2/.
# Own work only: no original slides or pictures, no recreation decks or renders (they follow the originals' wording),
# no compare or PowerPoint sheets of recreations, no id mapping, no deck file names.
set -eu
ROOT=/c/opf-work/decks-study
D=$ROOT/round1/round2
rm -rf $D; mkdir -p $D/{briefs,tools,out,recreate,native,proof,report}
cp $ROOT/round2/briefs/*.md $D/briefs/
# tools: everything but the per-group recreation scripts (they write the decks)
( cd $ROOT/tools2 && find . -type f \( -name '*.py' -o -name '*.sh' -o -name '*.mjs' \) -not -path './rc/*' -not -name 'patch*' -print0 | xargs -0 -I{} cp --parents {} $D/tools/ )
# analysis outputs
( cd $ROOT/out2 && cp --parents -r features.md features.json fonts patterns rec agg sample $D/out/; mkdir -p $D/out/metrics; cp metrics/*.md $D/out/metrics/ 2>/dev/null || true )
mkdir -p $D/out/classify; cp $ROOT/out2/classify/E*.md $ROOT/out2/classify/E*.json $D/out/classify/
# recreations: grades, reviews, notes only
for g in $ROOT/recreate2/E*/grades.json; do d=$(basename $(dirname $g)); mkdir -p $D/recreate/$d; cp $ROOT/recreate2/$d/{grades.json,review.md,notes.md} $D/recreate/$d/ 2>/dev/null || true; done
cp $ROOT/recreate2/calibration.{json,md} $D/recreate/
# PowerPoint: reports and numbers only
cp $ROOT/native/report.md $ROOT/native/report2.md $ROOT/native/scores.json $ROOT/native/scores2.json $ROOT/native/roundtrip.json $ROOT/native/roundtrip2.json $D/native/
# theme proof: original content
( cd $ROOT/proof2 && cp -r notes.md metrics.md review.md overview-*.png compare decks $D/proof/ 2>/dev/null || true )
cp $ROOT/report2/*.md $D/report/ 2>/dev/null || true
du -sh $D; find $D -type f | wc -l
rm -f $D/out/agg/excluded-check.png
cp $ROOT/round2/README-evidence.md $D/README.md
