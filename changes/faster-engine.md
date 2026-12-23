---
type: changed
packages: [opf, cli, render, pptx, editor]
---
Validation, drawing and export take less time, with the same output: every file made from the example decks is byte-identical. A slide that has not changed is laid out once and reused while its deck is validated, drawn and exported. Node uses the validators compiled at build time instead of compiling the schemas in every process. The renderer encodes a font file only when a slide embeds the whole face, and draws up to four PNG slides at a time. PowerPoint import and export parse each part of the file once. The `opf` command keeps its compiled code in Node's compile cache (`NODE_DISABLE_COMPILE_CACHE=1` turns it off).
