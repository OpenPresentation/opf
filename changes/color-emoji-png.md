---
type: changed
packages: [render, cli, pptx]
---
Output-changing: PNG files, raster PDFs and the pictures inside PowerPoint files draw emoji in color, as browsers do. They were
black silhouettes. resvg paints a dark box over 294 of the glyphs of Noto Color Emoji (every flag, 📦, 💻, ⚠️), so the renderer
has it draw those from the font's second set of drawings. Where only the monochrome Noto Emoji is loaded, it still draws, and
so it does in the vector PDF.
