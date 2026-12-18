---
type: changed
packages: [mcp]
---
The plugin for Claude leaves out a skill's `scripts/` folder, because Claude's directory accepts programs only from Verified organizations: `opf-inspect` in the plugin no longer carries `scripts/opf-inspect.mjs`, and the skill links the helper in the OPF repository instead.
