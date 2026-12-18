---
type: added
packages: [mcp]
---
Each stable release copies `plugins/opf` to the new repository [OpenPresentation/opf-plugin](https://github.com/OpenPresentation/opf-plugin) (`.github/workflows/sync-plugin.yml`, called by `release.yml`), because Claude's plugin directory and the Cursor marketplace read a plugin from a repository and this one is too large for them.
