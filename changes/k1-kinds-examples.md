---
type: added
packages: [opf, cli, mcp]
---
K1: the twelve slide-kind example decks of `examples/kinds/` (title, agenda, statement, metrics, chart, list, cards, picture-text, process, timeline, diagram, closing) are in the published examples catalog (`@openpresentation/opf/examples`, `opf catalog examples`, `opf create --example`, the MCP server's `list_examples`) with the slugs `kind-title`, `kind-chart`, … (`opf://examples/kind-chart`), `category: "kinds"` and the slide kind as the group (`gallery` field of the record), the way the `gallery` decks carry category `gallery`. The photographs they name are published under `dist/example-files/kinds/photos` (about 1.1 MB). No schema changes.
