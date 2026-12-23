---
type: changed
packages: []
---
Three skills have another name in the plugin for Claude: `opf-author` is `opf-create`, `opf-presets` is `opf-catalog`, and the plugin-only `opf-show` is `opf-view`. `scripts/claude-plugin.mjs` maps the names (`PLUGIN_NAMES`): the sync writes each copy under its plugin name and renames the skill names mentioned in the copies, while paths and `opf://skills/...` resources keep the repository names. The repository's `skills/` folder, the CLI skill installer and the MCP server's skill resources keep `opf-author` and `opf-presets`.
