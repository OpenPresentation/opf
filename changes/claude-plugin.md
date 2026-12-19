---
type: added
packages: [mcp]
---
The OPF plugin for Claude in `plugins/opf/`, listed by `.claude-plugin/marketplace.json` at the repository root: the hosted OPF connector, a new `opf-show` skill (show, edit and export a deck in the conversation) and copies of the six skills, kept equal to `skills/` by `pnpm check:claude-plugin` and versioned with the packages. The `opf-author`, `opf-presets`, `opf-inspect` and `opf-export` skills now say what to do in a conversation with the OPF connector (check with `validate_deck`, then `show_deck`; the catalog tools; the viewer's Export menu), and the `opf-presets` and `opf-inspect` descriptions name the situations they are for.
