## Not done, and what to know

- **Import was not measured.** The dataset has no `.pptx`. If the same decks are exported as PowerPoint files, the inventory from XML (masters, layouts, placeholders, animations, notes) and the importer measurement can run as planned.
- **No slide was opened in PowerPoint, Keynote or LibreOffice.** Export claims come from the `.pptx` XML: native object or picture, colors, alignment. How the files look in PowerPoint is not verified.
- **73 of 198 grades are predictions,** not recreations (inferred).
- **The ranking value is a rough proxy.** It weights every gap on a slide equally. The slide counts per recommendation are counted, not estimated.
- **Editor costs are inferred** from the editor's README and `docs/shapes.md`; the editor was not exercised.
- **Three DrawingML points are inferred, not checked:** outside labels on a doughnut, pattern scale, custom-path masks on pictures.
- **Text inside pictures was not read** (no OCR engine here).
- **Fonts:** the recreations use the closest families the published renderer draws; this does not count against a grade. One family the dataset uses often (a common grotesque sans) is not in OPF's font table, and a deck that names an unavailable family stops the export with `render/font-unavailable`.
- **Ownership question, open:** the decks look like a third party's templates. Until you say they are yours to show, this page shows only OPF recreations and describes the originals by deck and slide number. The side-by-side pictures stay in the work folder and in the PDF sent to you directly.
- Nothing was changed in the repository; no issue or pull request was filed.

Work folder: `~/opf-work/opf-decks-study/` (`recreate/Dxx/` decks, renders, comparisons and grades; `out/report1/` data; `out/metrics/` inventory; `probe/r1/` probes; `tools/` scripts; `report/` this report's Markdown source).
