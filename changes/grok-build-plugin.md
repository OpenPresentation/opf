---
type: added
packages: []
---
The OPF plugin in `plugins/opf/` is also a plugin for Grok Build: `.cursor-plugin/plugin.json` and `mcp.json` beside Claude's manifest and `.mcp.json`, listed by `.cursor-plugin/marketplace.json` at the repository root, with the same skills and the same hosted connector (`https://openpresentation.org/mcp`). `pnpm check:claude-plugin` keeps its name, version, license and server equal to Claude's, and release prepare sets both versions.
