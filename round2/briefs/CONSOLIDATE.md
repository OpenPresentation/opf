# Round 2: consolidate the new gaps and make the grades consistent (brief for one design reviewer)

Context: a study for the owner of OPF (Open Presentation Format). Fourteen reviewers classified 2,370 slides of 183 professionally designed decks (PDF), each slide with a predicted grade for OPF 0.37.1 and the catalog gaps it needs (G01-G55, `C:/opf-work/decks-study/round2/briefs/gap-catalog.md`). Anything outside the catalog they wrote as free text in `newGaps`. You turn that free text into a numbered list of new gaps, and you make the grading rules consistent across the fourteen reviewers.

ROOT = `C:/opf-work/decks-study`. Read: `ROOT/round2/briefs/CLASSIFY.md` (what the reviewers were told), the gap catalog, `ROOT/round1/out/opf-capabilities.md` (what OPF 0.37 can say), `ROOT/out2/agg/summary.md`, `ROOT/out2/agg/newgaps.txt` (count, phrase, example slides; tab separated), `ROOT/out2/agg/slides.json` (every slide row; round 2 rows have `round: 2`).

## Task 1: new gap list

Merge the phrases into new gaps numbered N01, N02, ... One gap is one missing capability stated generally (for example "dashed or lighter style for part of a series", "pictogram (unit) chart", "word cloud", "decoration repeated on every slide at master level"). For each: id, cause (F format / R renderer / X export; judge from the capability page), statement (one or two sentences), the phrases it absorbs, slides and decks that need it (count from `slides.json`, example slides), and whether it belongs to an existing catalog gap after all (then say which, and do not number it). Look at the example slides (`ROOT/px/half/<id>/s-NN.png`) for every N-gap with 3 or more slides, so the statement is right. Write `ROOT/out2/agg/newgaps.json` (array) and `newgaps.md` (table, most slides first), plus `ROOT/out2/agg/phrase-map.json` (phrase -> N-id or G-id or "drop" with reason).

## Task 2: grading consistency

The reviewers applied the rules slightly differently. Settle these with one rule each, written in `ROOT/out2/agg/grading-rules.md`, and list every slide whose grade changes under them in `ROOT/out2/agg/regrades.json` (`{"deck","slide","from","to","rule"}`):

- A slide graded `exact` that lists gaps or new gaps (for example "only the edge bar is missing").
- Decoration repeated on every slide (a master-level element): does it lower a slide's grade, or is it a deck-level gap counted once per deck?
- Word clouds, video slides, quiz slides and other kinds outside the vocabulary.
- Mesh or picture-like backgrounds that can be placed as a picture.
- Near-empty placeholder slides.
- Any other drift you see: sample at least 60 slides across all fourteen reviewers (four per reviewer shard; the shard lists are in `ROOT/out2/classify-shards.json`), look at each picture and its row, and say for each whether you agree with its grade and gaps. Report the agreement rate per shard in `grading-rules.md`.

## Rules

- Read only under ROOT; write only the files named above. You may run Python (`ROOT/venv/Scripts/python.exe -I`) on the JSON files in `ROOT/out2/agg/` to count; never on the deck PDFs.
- Do not quote slide text. Refer to slides as `E042 s-07`. Never name the product or vendor the decks were made with, or any slide product other than PowerPoint, Keynote and LibreOffice Impress.
- Never wait in a loop. Do not spawn subagents. American English. Mark judgments **seen** and counts **measured**.

Final message under 250 words: number of N-gaps, the ten largest with slide counts, the rules you set and how many slides they regrade, the agreement rate per shard, anything not done.
