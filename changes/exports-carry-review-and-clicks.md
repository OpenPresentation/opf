---
type: added
packages: [opf, cli, odp, render]
---
Click animations, equations, comments and locks in more file formats ([what each keeps](https://github.com/OpenPresentation/opf/blob/main/docs/export-formats.md)):
- LibreOffice `.odp` files carry all four as LibreOffice's own, and opening one gives them back, also from a file made in LibreOffice. `odp-reveal-dropped` is gone; `odp-reveal-adapted` names a chart that arrives whole.
- Slidev, reveal.js and Marp decks show a `reveal` click by click with the tool's own fragments, and the clicks of a deck written by hand open as `reveal`. Marp shows a slide at once when it has no way to show its order (`reveal-at-once`).
- `--comments` (`comments: true`) also writes comments into `.odp`, `.pdf` (as notes) and a `.potx` that keeps its slides. Every export without them now says how many it left out (`comments-omitted`). `toPdf` takes `comments`.
