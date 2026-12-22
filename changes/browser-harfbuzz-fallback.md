---
type: fixed
packages: [render, editor]
---
A browser `loadFonts` whose `shapeWasm` or `subsetWasm` cannot be fetched or compiled (offline, a missing file, a Content-Security-Policy without `'wasm-unsafe-eval'`) no longer rejects. As on Node, the handle loads without that engine and `onDiagnostic` receives `harfbuzz-unavailable`; fontkit then shapes the text, or SVG embeds whole faces. An aborted call or a source of the wrong type still rejects. The editor playground logs the diagnostic and opens.
