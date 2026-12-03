# Can OPF 0.37.0 recreate these decks?

Report 1 of 2 · format coverage and recommendations · 2026-11-27 · OPF 0.37.0 as published on npm (confirmed with `npm view @openpresentation/opf version`)

## The answer

**OPF 0.37.0 reaches the design idea of almost every slide in the dataset, and the exact slide of almost none.** The structure carries over (charts, tables, diagrams, masked pictures, split layouts, native PowerPoint objects); the finish does not (card styling, text alignment in shapes, free pictures, chart colors, display type, and several diagram arrangements).

| Of the 198 slides | Count | Share | What it means |
| --- | ---: | ---: | --- |
| Exact | 1 | 1% | The same slide design |
| Close, minor | 53 | 27% | You have to compare side by side to notice |
| Close, visible | 113 | 57% | Same idea, a clear visible loss (card fills, icons, type size, chart colors) |
| Close, only by drawing | 28 | 14% | Reached with free shapes at hand-set coordinates; no longer a chart, gauge or diagram the format understands |
| Not possible | 3 | 2% | An essential part cannot be said or is not drawn |

125 slides were recreated by hand and graded from side-by-side pictures (seen); the other 73 are predictions from the same teams (inferred). Among the 125 alone: 0 exact, 23% minor, 59% visible, 16% drawn, 2% not possible.

- **The cause is mostly the format, not the engines.** Of 55 distinct gaps, 42 are things the format cannot say, 9 are things the renderer draws wrong, 4 are export differences (measured from the gap catalog). 122 of the 125 recreated slides hit at least one format gap.
- **The PowerPoint export is the strong part.** Every object on all 125 recreated slides was written as a native object: charts, tables, connectors, masked pictures, custom shapes, live SmartArt (measured from the file's XML). No slide was opened in PowerPoint; there is none on this Mac.
- **Diagrams are where the format runs out.** 56% of diagram slides and 64% of process slides could only be drawn (hub and spoke, linked rings, converging bands, hexagon clusters, stairs, Gantt-style roadmaps).
- **Five format changes would move the most slides:** a surface style on any block or group (73 slides, all 17 decks); marker and icon-chip style with icons on shapes (49); text alignment on blocks and shapes (30); chart title, label and axis options (26); metric color and a full progress ring (27).

**One thing differs from the brief:** the zip holds 17 PDF files, not PowerPoint files. So there is no PPTX XML to inventory (no masters, layouts, placeholders, animations, notes), and OPF's importer could not be measured: `opf convert` reads `.pptx`, not `.pdf`. In exchange, the pictures of the originals are exact: they are the PDF pages drawn by Poppler (`pdftoppm`), with no font substitution, so Keynote was not needed and not touched.

[[toc]]

## What was studied, and how

| Step | What was done | Basis |
| --- | --- | --- |
| Dataset | 17 PDF decks, 198 slides, all 960 × 540 pt (16:9). Referred to as D01 to D17; slides as `D07 s-03` | (measured) |
| Pictures of the originals | Every page drawn by Poppler at 1280 × 720. Exact: PDF carries its own fonts | (measured) |
| Inventory | PDF structure read with PyMuPDF: text, fonts, pictures, vector drawings, clips, gradients, links | (measured) |
| Classification | Every one of the 198 slides looked at and described: kind, pictures, charts, diagram, effects, layout | (seen) |
| Importer | Not applicable: no `.pptx` in the dataset | not done |
| Hand recreation | 125 slides (6 to 9 per deck, every distinct kind, the hardest included) authored in OPF by six teams with the author skills, rendered with the published 0.37.0 packages, compared side by side | (seen) |
| Grading | Each comparison looked at a second time by one reviewer and split into five grades; the 73 slides not recreated got a predicted grade | (seen) and (inferred) |
| Disputed claims | Settled with small probe decks on the published CLI (title size, per-card fill, shape text alignment, chart colors) | (measured) |
| PowerPoint export | Each recreated deck exported to `.pptx`; findings recorded; XML read to see native object versus picture | (measured) |

Rules kept: the recreations reproduce structure and look, not content. Words and numbers are new, of about the same length; photographs are replaced by neutral placeholder pictures; no name, logo or picture of the dataset is shown on this page. Fonts are the closest families the published renderer draws.

Cause letters used throughout: **F** the format has no way to say it; **R** the format says it, the renderer does not draw it right; **X** the renderer draws it, the PowerPoint export does not write it the same; **I** import loses it (not measurable here).
