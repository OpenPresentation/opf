# Round 2: hand recreation of a stratified sample (brief for authoring subagents)

Context: a study for the owner of OPF (Open Presentation Format). The question: can OPF express the designs of a dataset of 200 professionally designed decks (2,833 slides, PDF only), and what should the format add where it cannot? Round 1 recreated 125 slides of 17 decks by hand with OPF 0.37.0. Round 2 recreates a stratified sample of the other 183 decks with OPF 0.37.1 so that both rounds add up. You author; a separate design reviewer grades your comparison pictures afterwards.

Read first, in this order: round 1's brief `C:/opf-work/decks-study/round1/BRIEF.md` (rules and causes F/R/X), round 1's recreation instructions `C:/opf-work/decks-study/round1/RECREATE.md` (the method you follow, with the changes below), the gap catalog `C:/opf-work/decks-study/round2/briefs/gap-catalog.md` and the capability page `C:/opf-work/decks-study/round1/out/opf-capabilities.md`. Round 1's recreations are worked examples of how far the format goes: `C:/opf-work/decks-study/round1-private/opf-decks-study/recreate/Dxx/` (`Dxx.opf.json`, `grades.json`, `notes.md`). Read two or three of them before you start; reuse their techniques.

## What changes from round 1's RECREATE.md

- ROOT is `C:/opf-work/decks-study`. `opf` is `ROOT/opf0371/node_modules/.bin/opf` (published 0.37.1). Python: `ROOT/venv/Scripts/python.exe -I` (Pillow, numpy, PyMuPDF). Repository for skills, schemas and docs (read-only): `ROOT/opf-src/` (the 0.37.1 release commit): `skills/opf-author`, `opf-layout`, `opf-presets`, `opf-inspect`, `opf-export`; `spec/schemas/`; `docs/shapes.md`.
- Your prompt names exact slides (`E042 s-07`). Recreate exactly those, nothing else. Originals: `ROOT/px/orig/<id>/s-NN.png` (1280 x 720); the deck's other slides are context. The supervisor's classification row for each slide, if present, is in `ROOT/out2/classify/<id>.json` (kind, gaps, predicted grade): treat it as a hypothesis to test, not as the answer.
- Work in `ROOT/recreate2/<id>/`: `<id>.opf.json` (or `.opf.yaml`) with the named slides in source order, `assets/` (placeholder pictures you generate), `render/` (`opf convert <deck> render/s.png`), `<id>.pptx` (`opf convert <deck> <id>.pptx`, record every finding it prints), `compare/s-NN.png`.
- Comparison pictures: original left, yours right, each 960 x 540, with a label strip inside the image: "Original <id> s-NN" and "OPF 0.37.1 recreation". Iterate two or three times per slide at most.
- Grading is not yours. Write `ROOT/recreate2/<id>/draft.json`, one object per slide: `{"deck","slide","kind","whyChosen","authored":"intended|mixed|drawn","opfLines","differences":[{"what","cause":"F|R|X","key","severity":"essential|visible|minor","gap":"Gxx or new"}],"pptx":{"findings":[...],"nativeObjects":"all|some|none","notes"},"wouldFix":"smallest change, with a 3-line OPF snippet","selfGrade":"exact|close-minor|close-visible|close-drawn|not-possible"}`. `gap` names the catalog gap the difference belongs to, or `new` with a short general statement in `what`.
- `ROOT/recreate2/<id>/notes.md`: fonts and colors of the original versus yours, what OPF made easy, every gap with its slide, and techniques worth reusing.
- Do not open the `.pptx` in any application; the supervisor opens every export in PowerPoint afterwards. You may unzip it into a subfolder to read the XML.

## Rules (binding, in addition to BRIEF.md)

- Structure and look, never content: your own words and numbers at about the same length and structure; no names, brands, logos or people; never copy or extract a picture from the originals (generate neutral placeholders with Pillow: same aspect ratio and tone).
- Fonts: only families the installed OPF renders (bundled font schemes); name the original's family (from `ROOT/out2/inventory/part-*.json`, field `fonts_pages` of your deck) and the one you used.
- Never name the product or vendor the decks came from, or any slide product other than PowerPoint, Keynote and LibreOffice Impress.
- Do not change `ROOT/round1/`, `ROOT/round1-private/`, `ROOT/opf-src/` or any repository. Scripts go in `ROOT/tools2/rc/<your id>/`. No network, no GitHub, no Office.
- Run long commands in the background and wait for their notification. Never write a wait loop.
- Do not spawn subagents. American English.

## Final message

Under 250 words: per deck, the slides done and your self-grades; the five differences that cost the most (with gap ids); new gaps (one line each); anything not done.
