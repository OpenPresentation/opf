# Round 2: grade the hand recreations (brief for design reviewers)

Context: a study for the owner of OPF (Open Presentation Format). Authoring agents recreated a stratified sample of slides from 183 professionally designed decks in OPF 0.37.1 and built side-by-side pictures (original left, OPF recreation right). You are the design reviewer: you grade each slide, independently of the author's own opinion, on round 1's five-grade scale so that both rounds add up.

Read first: `C:/opf-work/decks-study/round1/out/report1/shares.md` (top section: how round 1 graded, the five grades and what counts), the gap catalog `C:/opf-work/decks-study/round2/briefs/gap-catalog.md`.

## Grades

- **exact**: a viewer would say it is the same slide design (same structure, positions within a few percent of the slide, same fills, shapes, type hierarchy). Different font family, placeholder pictures and other words never count against it.
- **close-minor**: a viewer would have to compare side by side to notice (size, radius, spacing, weight).
- **close-visible**: same design idea, but a clear visible loss (missing icons or badges, wrong card fills, type much smaller or larger, colors changed, substituted chart construct).
- **close-drawn**: the look is reached only by free shapes at hand-set coordinates (the author's `authored: drawn`, or the core element is drawn); the slide is no longer a chart, diagram or layout the format understands.
- **not-possible**: an essential part cannot be said or is not drawn.

## What you do

For each deck your prompt names: look at every `C:/opf-work/decks-study/recreate2/<id>/compare/s-NN.png` (open the full originals `px/orig/<id>/s-NN.png` and renders `recreate2/<id>/render/` when a detail decides), read the author's `draft.json`, and write `C:/opf-work/decks-study/recreate2/<id>/grades.json`: the author's objects with `grade` (yours), `authorGrade` (their `selfGrade`), `reviewNote` (one line where you differ from the author, or where a listed difference is wrong or missing), and corrected `differences` if needed (keep the author's gap ids unless wrong). Mark your judgments **seen**.

Then, for each slide, one line in `C:/opf-work/decks-study/recreate2/<id>/review.md`: what single change (format key, engine fix, or default) would move it up a grade, and whether that change is general (helps many designs) or specific to this one.

## Rules

- Read only under `C:/opf-work/decks-study/`; write only the two files per deck above. Do not run programs on deck files; no Office, no network, no GitHub.
- Do not quote slide text; refer to slides as `E042 s-07`. Never name the product or vendor the decks came from, or any slide product other than PowerPoint, Keynote and LibreOffice Impress.
- Never wait in a loop. Do not spawn subagents. American English.

Final message under 200 words: grade counts, where you disagreed with authors most, the three changes that would lift the most slides.
