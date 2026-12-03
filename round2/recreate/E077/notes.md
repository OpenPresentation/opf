# E077 s-07 (picture banner title, yellow card, column chart with growth bracket)

Deck `E077.opf.yaml`, comparison `compare/s-07.png`, export `E077.pptx`. Self-grade: close-visible.

## Fonts and colors
- Original (measured): Host Grotesk ExtraBold/Bold/Regular. Used: Red Hat Display (bundled grotesque).
- Colors: text #232222 and white (measured); light gray background, dark green bar, gray-green bars, mustard card (seen, about #F6F6F6, #1C4A2A, #8BA08C, #F5C951).

## What OPF made easy
- The banner is an image block with `shape: roundRect`, `fit: cover` in a column composition with weights; the card and the chart sit beside each other in a nested row.
- `highlight: {categories: [Jan]}` gives the dark first bar natively (c:dPt).
- A text block inside a group with `composition: {padding: 0.045}` and a back-layer overlay `at` the group gives a padded colored card.

## Gaps
- new: a picture cannot be the surface of a heading or group: the title is an overlay text box and the slide has no title (G49 warning).
- new: no bracket/annotation between two chart points: dotted path, dots and label are overlays matched to the rendered bars (and stay put in PowerPoint, G54).
- G23 the other bars are neutral gray, not a muted green.
- G01 emphasis cannot take the yellow (it picks the darkest slot); G43 card text not vertically centered.
- G47 (R) a literal suffix in a number format prints its quotes or backslash; G28 bar gap and axis label size.

## Techniques worth reusing
- Overlay text box sized to the text's width reads as start-aligned even though overlay text is centered.
- Padded card: `{id: card, composition: {padding: 0.045}, blocks: [text]}` + `{shape: roundRect, layer: back, at: {block: card, edge: center, width: 1, height: 1}}`.
