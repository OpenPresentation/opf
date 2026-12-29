# Files saved by earlier releases

`<version>.opf.json` is a deck in the form that release wrote, and `<version>.pptx` is that deck exported by that release's published packages with its own gallery. `test/older-files-import.mjs` opens the file and expects what a fresh export of the same deck gives after `opf fix`.

Never rewrite or regenerate these files when the format changes: their old form is the point. Add a pair for a release whose format the next one changes. The PowerPoint files up to 0.39.0 are [downloaded at install](../../../../../docs/checkout.md).
