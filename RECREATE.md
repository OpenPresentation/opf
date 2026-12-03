# Hand recreation in OPF 0.37.0: instructions

Read `BRIEF.md` in this folder first. Then this file. Your prompt names your decks.

## Goal

For each of your decks, recreate a representative sample of slides by hand in OPF, the way a good OPF author would, render them with the released 0.37.0, compare each with the original, and grade it. The grades become the evidence for "what share of this dataset can OPF 0.37.0 express", and each failed attempt becomes a format or engine recommendation. An honest "not possible, because key X does not exist" is worth more than a forced look-alike.

## Learn the format first (about 15 minutes, then start)

- Skills in REPO `skills/`: read `opf-author`, `opf-layout`, `opf-presets`, `opf-inspect` entrypoints (and what they point to, as needed); `opf-export` for the PPTX step.
- `opf schema` (the presentation schema; `opf schema presentation <JSON pointer>` for a part), `opf schemas`, `opf catalogs`, `opf catalog layouts|themes|colorSchemes|fontSchemes [id]`, `opf catalog examples [slug]` for worked decks. `docs/shapes.md` in REPO for shapes, fills, lines and effects.
- `~/opf-work/opf-decks-study/out/opf-capabilities.md` is being written by another agent while you work; if it exists when you get stuck, read the relevant section.
- `opf` here means `~/opf-work/opf-decks-study/opf037/node_modules/.bin/opf` (published 0.37.0). Do not use a build of REPO.

## Choosing slides

Look at the contact sheet `out/sheets/Dxx.png`, then at the full pictures `orig/Dxx/s-NN.png`. Per deck pick **at least four slides, more if the deck has more distinct kinds**: the title slide, the hardest slide, and one of every other distinct kind (chart, table, diagram, picture layout, card grid, metrics, timeline, pricing, and so on). Record why you chose each.

## Authoring rules

- Work in `~/opf-work/opf-decks-study/recreate/Dxx/`. One OPF deck per source deck (`Dxx.opf.json` or `.opf.yaml`) holding the recreated slides in source order, so theme, colors and fonts are set once, as a real author would (a custom theme / color scheme / font scheme in the deck if the format allows; otherwise the closest catalog records).
- **Structure and look are what you reproduce. Not the content.** Write your own words and numbers with about the same length (character counts within about 10%) and the same structure (same number of items, levels, cells, data points). No names, brands or logos from the decks. **Photos, renders and screenshots are never copied or extracted**: where the original has a picture, use a neutral placeholder picture you generate yourself (for example a flat or softly graded PNG made with Pillow in `recreate/Dxx/assets/`, with the same aspect ratio and tone, dark or light, as the original), placed, cropped and masked as the original does. Icons: OPF's own icon source if it has one.
- Fonts: only families the installed OPF can render (bundled font schemes); pick the closest in character (serif vs sans, weight, width) and say what the original used (`out/Dxx.fonts`) and what you used.
- Use the format as intended first (layouts, content kinds, theme). If the intended way cannot reach the look, try the format's lower-level means (shapes, free placement, groups) if they exist, and record that the slide needed them: a slide that can only be drawn as free shapes is "close, by drawing", which is a finding in itself (a chart drawn as rectangles is not a chart).
- `opf validate` must pass (record remaining warnings). Render with `opf convert Dxx.opf.json recreate/Dxx/render/s.png` (one PNG per slide). Also run `opf convert Dxx.opf.json recreate/Dxx/Dxx.pptx` and record every finding it prints (what became a picture, what was dropped or replaced). There is no PowerPoint on this Mac: do not open the PPTX in any application; you may unzip it into a subfolder and read the XML to see whether an object was written natively or as a picture.

## Comparing and grading

Build a side-by-side picture for each slide (original left, yours right, same size; Pillow) in `recreate/Dxx/compare/s-NN.png` and look at it. Iterate two or three times at most per slide; do not polish forever. Then grade:

- **exact**: a viewer would say it is the same slide design (same structure, positions within a few percent of the slide, same fills, shapes, type hierarchy). Different font family, placeholder pictures and your own words do not count against it.
- **close**: the design reads the same but something visible differs. Say exactly what (for example: card corner radius cannot be set per card; picture cannot overlap the card; highlight of one bar not possible; eyebrow sits below the title, not above).
- **not possible**: an essential part of the design cannot be said in the format or is not drawn. Name the missing key or behavior.

For each difference give the cause letter from the brief: **F** (format cannot say it), **R** (format says it, renderer does not draw it right; include the key you set), **X** (renderer draws it, PPTX export does not write it natively or drops it). Also record how the slide was authored: `intended` (layouts and content kinds), `mixed`, or `drawn` (mostly free shapes), and roughly how many lines of OPF it took.

## Results

`recreate/Dxx/grades.json`: an array, one object per recreated slide:
```
{"deck":"D07","slide":3,"kind":"chart","whyChosen":"...","grade":"exact|close|not possible","authored":"intended|mixed|drawn","opfLines":n,
 "differences":[{"what":"...","cause":"F|R|X","key":"the key that is missing or misbehaves","severity":"essential|visible|minor"}],
 "pptx":{"findings":["..."],"nativeObjects":"all|some|none","notes":"..."},
 "wouldFix":"the smallest format or engine change that would make this slide exact, as a proposed key with a 3-line OPF snippet"}
```
And `recreate/Dxx/notes.md`: fonts and colors of the original versus what you used; what worked well in OPF (be fair: say where the format made the slide easy); every gap with the slide that showed it; and, for the slides of the deck you did **not** recreate, a one-line predicted grade each (exact / close / not possible, with the reason), based on what you learned, so that the supervisor gets a grade for every slide of the deck.

Final message to the supervisor: per deck, counts of exact / close / not possible among recreated slides and among predicted ones, the five gaps that cost the most, and anything not done.
