## Not done, and what to know

- **Native applications:** no slide was opened in PowerPoint, Keynote or LibreOffice. Export claims come from the `.pptx` XML.
- **Charts and tables are not scored by the metrics script.** Gaps G14 and G17 rest on looking and on the recreation notes.
- **Sites:** only local checkouts were read, and they are at 0.34.1. The live pptx.gallery, openpresentation.org and pptx.dev were not fetched; pptx.dev was not read beyond its folder list.
- **Photo licensing:** no photo source was checked. The plan names license kinds; each source's terms must be verified before use. The size of a photo package is an estimate (inferred).
- **Some thresholds are proposals,** not measurements: hue distance between themes, color distance from the dataset's palettes, the 5% agreement of the ported check. They are marked inferred.
- **Fonts:** the default Aptos is not on this Mac; the renderer drew its metric-compatible stand-in, so sizes, line breaks and geometry compare fairly and only letter shapes differ. One technical example (`multilingual-slides`) was not rendered: its script fonts are optional packages.
- **61 of the 101 gallery examples are not 16:9.** Every page was scaled to 540 pt high for comparison; the 16:9 subset is shown separately where it matters.
- **The example count is 161,** not 152 (101 gallery, 60 technical; the CLI and `docs/examples.md` agree).
- **Program numbers:** new items are not numbered here. The highest in use are LH-199, FR-11, SH-27 and FA-38.
- **The proof deck is a direction, not a design.** Its palette, pairing and subject were chosen to be unlike any dataset deck; the real themes need their own design pass and your sign-off.
- Nothing was changed in the repository; no issue or pull request was filed.

Work folder: `~/opf-work/opf-decks-study/` (`proof/` the three variants with decks, renders and notes; `out/report2/` gap pictures and drafts; `out/metrics/` every number, with `tools/metrics.py` to rerun; `opf-defaults/` the 0.37.0 renders of 202 OPF decks; `report/` this report's Markdown source).
