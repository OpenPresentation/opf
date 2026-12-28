# PPTX files saved by LibreOffice

Retained inputs for import regressions. Each file is LibreOffice's own re-save of an OPF export, taken unchanged from the
`libreoffice-qualification` artifact of the RR-106 qualification (docs/libreoffice.md).

- `shape-overlays-libreoffice-26.8.pptx`: `examples/technical/shape-overlays.opf.json`, exported with the default options, then opened
  and re-saved by LibreOffice 26.8.2.2 (build `9dea406ab7695df6325b11b0e19fdca8db4b7276`, Ubuntu 24.04, headless,
  `--convert-to "pptx:Impress MS PowerPoint 2007 XML"`) in [Actions run 42408361449](https://github.com/OpenPresentation/opf/actions/runs/42408361449).
  LibreOffice keeps the shapes, their names and the connectors' glue, but none of OPF's stored tags, so import rebuilds the ids of
  connected blocks itself. Before opf#1103 two slides got the same generated id and import failed validation.

# ODP files saved by LibreOffice

- `first-deck-starter-libreoffice.odp`: the first-deck starter of openpresentation.org (`starters/first-deck/deck.opf.json` in
  OpenPresentation/openpresentation-site), exported with `toPptx` at the default options and converted by LibreOffice 24.2.7.2
  (headless, `--convert-to odp`). The package's thumbnail, chart replacement pictures, `Configurations2/` and `settings.xml` were
  deleted from the archive to keep it small; nothing `fromOdp` reads was changed. `packages/odp/test/import.mjs` checks it against what
  `fromPptx` reads from the same deck.
