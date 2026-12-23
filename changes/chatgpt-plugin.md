---
type: added
packages: [mcp]
---
The OPF plugin for ChatGPT: `plugins/opf/plugin.json` and `plugins/opf/mcp.json` (Agent Plugins 1.0.0) carry the listing, the five positive and three negative review cases and the release notes that OpenAI's plugin upload reads, beside the Claude manifests in the same folder; `node scripts/claude-plugin.mjs pack` writes the ZIP to upload, and `pnpm check:claude-plugin` checks OpenAI's field limits, URLs, icons and case counts. The viewer's resource now declares an empty `csp` (it loads nothing and connects nowhere), ChatGPT's `openai/widgetDomain` (`https://openpresentation.org`) and `openai/widgetDescription`, which ChatGPT's review asks for; Claude ignores the two `openai/` keys.
