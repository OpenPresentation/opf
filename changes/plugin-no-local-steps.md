---
type: changed
packages: [mcp]
---
The plugin for Claude (`plugins/opf`) carries no step that installs or runs code on the user's device. A source skill marks its command-line, npm and helper-script steps with `<!-- plugin:omit -->` (and gives the connector's way with `<!-- plugin:text ... -->`), `scripts/claude-plugin.mjs sync` leaves them out of the copies, and `check:claude-plugin` fails on an npx, npm or pnpm command, an `opf` CLI command, a `node` script or a shell block in a plugin skill. `opf-show` and `opf-author` open the viewer only when the user asks to see, edit or export a deck, and the plugin README says so.
The MCP server serves its `opf://skills` resources and prompts without those markers: the repository's text, with every step kept.
