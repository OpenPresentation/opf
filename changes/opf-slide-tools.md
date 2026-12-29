---
type: added
packages: [opf, cli, render]
---
Marp, Slidev and reveal.js decks, both ways ([#506](https://github.com/OpenPresentation/opf/issues/506), [#1951](https://github.com/OpenPresentation/opf/issues/1951)): `opf convert deck.opf.json talk.marp.md`, `talk.slidev.md` or `talk.reveal.html` saves a deck that looks like OPF's own drawing, with its words as Markdown or HTML to edit, charts and diagrams as pictures, and pictures, clips and open typefaces in files beside it; opening that file gives the same deck back. Decks written by hand in these tools open as OPF decks. A plain `.md` or `.html` takes `--from` or `--to marp|slidev|reveal`. New modules `@openpresentation/opf/marp`, `/slidev` and `/reveal` (`fromMarp`, `toMarp` and so on) do the same on text in a browser. A `.md` input whose front matter says `marp: true` is now read as a Marp deck; `--from md` reads it as OPF Markdown.
