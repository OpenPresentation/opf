---
type: changed
packages: [opf, cli, pptx, editor, mcp]
---
An OPF file reads from the top: slides first, files last. No slide draws differently.
- **`assets` is the last key** of every document OPF formats, imports or writes as YAML or Markdown, after keys the schema does not declare too. Commands and edits that change an existing file keep its order, and a key they add goes before a trailing `assets`.
- **PowerPoint and ODP import** put embedded pictures over 1,000 characters in `assets`, once each, and write `asset:<id>` in the slides (`asset:team-work-berlin`, named after the alt text). They were written inside the slides, once per use.
- **The editor** does the same with every picture a control writes into the document, in the same undo step. Text typed in the source pane is left as typed.
- **`opf/embedded-data-inline`** (warning) reports embedded data inside slides and **`opf/assets-not-last`** (info) an `assets` that is not last; `opf fix` corrects both.
- **Markdown** decks carry `assets` in an `opf-assets` block after the last slide. `assets` in the front matter is still read.
- New in core: `embeddedData`, `moveToAssetsPatch`, `readableDocument`, `assetsLast`, `keepAssetsLast` and `EMBEDDED_DATA_LIMIT`.
- Fixed: `opf/asset-reference` also finds a missing asset in a slide's own `design` (a background, a watermark) and in a background written as a string.
- Fixed: PowerPoint export writes the alt text a slide gives a picture from `assets` (`{ "src": "asset:photo", "alt": "..." }`). Only the alt text of the `assets` entry was written.
