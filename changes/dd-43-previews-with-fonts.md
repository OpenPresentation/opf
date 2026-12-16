---
type: fixed
packages: [gallery]
---
DD-43: the layout previews of `@openpresentation/gallery/previews` are laid out with the bundled faces' real text measurements (opf-render's `loadFonts`, office pack, no system fonts), as `opf convert`, the MCP viewer and the editor lay out a deck, instead of with core's width estimate. A preview used to show a smaller layout than users get (for example a ruled list on a theme with Figtree body set 24 pt labels in the preview and 27.75 pt in a real deck). The SVGs still name the fonts without embedding them, so they stay a few kilobytes and are identical on every OS.
