---
type: fixed
packages: [render, pptx]
---
opf#1965 (output-changing for browser previews and browser exports of decks with Roboto at medium, semibold or extra bold): `loadPreviewFonts` loads those three faces when a deck draws them, so the web viewer and browser exports show the weights Node does instead of the nearest regular or bold. A PowerPoint file made with fonts loaded on demand names the heading's own face, not the only one loaded so far.
