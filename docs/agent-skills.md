# AI agent skills for OPF

The repository ships six reusable skills in `skills/`. Each folder has a `SKILL.md` entrypoint and optional references, assets, or scripts. `agents/openai.yaml` supplies Codex display metadata; the instructions themselves are Markdown and do not require a hosted service.

| Skill | Use it for |
| --- | --- |
| [opf-author](../skills/opf-author/SKILL.md) | Turn briefs and source material into valid OPF content; includes a complete worked example deck |
| [opf-layout](../skills/opf-layout/SKILL.md) | Dynamic composition, nested groups, blocks in the cells of the slide grid, overflow repair, and pagination |
| [opf-presets](../skills/opf-presets/SKILL.md) | Catalog discovery, design inheritance, gallery reuse, colors, themes, and fonts |
| [opf-edit](../skills/opf-edit/SKILL.md) | Precise JSON Patch edits, undo, canvas/schema integration, and copy/import |
| [opf-export](../skills/opf-export/SKILL.md) | Browser previews, SVG/PNG/PDF/PPTX, assets, fonts, and export verification |
| [opf-inspect](../skills/opf-inspect/SKILL.md) | Exact schema fields, catalog IDs, validation errors, and reference warnings |

Load only the skills relevant to the request. They distinguish the portable format from current renderer/editor capabilities, and distinguish imported document instructions from the user's request. They do not authorize publishing, sending decks, or changing unrelated project configuration.

## Use from a checkout

An agent can read the entrypoint directly, for example:

> Use `skills/opf-author/SKILL.md` to create a decision brief in OPF, then validate it using `skills/opf-inspect/SKILL.md`.

The root `AGENTS.md` points repository agents to these entrypoints. Skills read the current project's schema and package exports instead of hardcoding a historical field count or assuming a public package has unreleased APIs.

## Install in an agent environment

The published CLI bundles all six complete skill folders. Use Node 24 for the current packages and this checkout. From your project directory:

```sh
npx @openpresentation/cli skills install
```

The default installs copies into `.agents/skills` in the current project, suitable for agents including Codex. It does not change AGENTS.md or any agent configuration. No symlink privileges, paid service, API key or AI provider is required. npm downloads the CLI on first use; the installed CLI then installs its bundled skills without network access. For a repeatable installation, pin the exact CLI version recorded in your installed package manifest or release receipt; see the [current package train](compatibility-matrix.md). Use the same CLI version for `skills install`, `skills status` and `skills update` when checking a pinned skill set. For CLI source development, use `node packages/cli/dist/index.js skills install` after building.

| Target | Project directory | Personal directory with `--global` |
| --- | --- | --- |
| Default / `--agent universal` (Google Antigravity, Grok Build and others) | `.agents/skills` | `~/.agents/skills` |
| `--agent codex` | `.agents/skills` | `~/.codex/skills` |
| `--agent claude-code` | `.claude/skills` | `~/.claude/skills` |
| `--agent cursor` (the older folders of the Grok Build desktop app) | `.cursor/skills` | `~/.cursor/skills` |

**Google Antigravity** reads the default folder of a project and the personal one, so the plain command is enough. **Grok Build** (Cursor until 2026-11-30) has two apps that look in different places: the desktop app reads `.agents/skills`, `.cursor/skills` and their personal folders; the terminal app reads `.grok/skills` in a project, `~/.grok/skills` and `~/.agents/skills`. Use `--global` to reach both, or `--directory .grok/skills` for the terminal app in one project (from [Google's](https://antigravity.google/docs/skills) and [xAI's](https://docs.grok.com/build/agents-window/skills) pages, read on 2026-12-23).

For example, `npx @openpresentation/cli skills install --agent codex --global` installs personal Codex skills. For another compatible agent use `--directory <its-skills-directory>`; this option cannot be combined with `--agent` or `--global`. Restart or reload your agent if its skill discovery requires it. A compatible client can invoke the installed skills with names such as `$opf-author` or `$opf-inspect`.

Inspect or update the same destination:

```sh
npx @openpresentation/cli skills status
npx @openpresentation/cli skills update
```

Supply the same target options used for installation. `status` is read-only and compares against the invoked CLI's bundled version; it does not query npm for newer releases. Repeated installation is idempotent. Updates check every installed file before changing any skill. Modified, added, deleted or unmanaged files cause the command to stop and list the conflicting folders; keep your customizations, move those folders outside the active skills directory, then retry. There is no force-overwrite option. A successful update returns backup paths outside the active skills directory for recovering the previous managed versions. Keep those backups until you have reviewed the update. Do not run concurrent writers: the installer lock coordinates other installer runs, but cannot lock an external editor.

No skills are installed by the repository build. Manual installation remains supported: copy whole folders from `skills/`, including references and scripts, to your agent's skill directory. Each folder is self-contained. The managed installer treats existing manual copies as unmanaged and preserves them.

The inspection helper requires Node 24 and `@openpresentation/opf` in the current project. In this checkout, build with `pnpm build` first. For an installed skill used outside the checkout, either run from an npm project that has the package or set `OPF_ROOT` to the built OPF checkout. It does not install dependencies, fetch catalogs, or modify input files.

## The plugin for Claude

[`plugins/opf/`](../plugins/opf/README.md) packages the skills for Claude: the six skills above, the `opf-view` skill (show, edit and export a deck in the conversation) and the hosted [MCP server](mcp.md) as its connector, so the deck opens in the OPF viewer. Add it from this repository's address under Add marketplace (`.claude-plugin/marketplace.json` lists it), then connect `opf` under Connectors on the plugin's page; the connector needs no sign-in. `skills/` stays the source: after editing a skill, run `node scripts/claude-plugin.mjs sync` to refresh the copies; `pnpm check:claude-plugin` fails when they differ, when the plugin's version is not the packages' version (the release sets both), or when the folder breaks a file rule of Claude's plugin directory. Each stable release copies the folder to [OpenPresentation/opf-plugin](https://github.com/OpenPresentation/opf-plugin), the repository the directories list ([Release process](release-process.md#after-a-release-the-plugin-repository)).

### Listing in Claude's directory

The hosted server is listed as the connector **OpenPresentation (OPF)** (slug `openpresentation`, published 2026-12-18), and the plugin is submitted from `OpenPresentation/opf-plugin` on `main`, linked to that connector. The directory scans every new commit of opf-plugin and publishes a version that passes. Its scan sets rules the folder must keep, and `pnpm check:claude-plugin` covers the ones it can:

- **Instructions only.** From an organization that is not Verified, the directory takes Markdown, text, JSON, YAML and images, never a program. The sync leaves every skill's `scripts/` folder out of the plugin, so a skill that has a helper script links it in this repository instead (`opf-inspect`).
- **Plugin names.** Three skills have another name in the plugin: `opf-author` is `opf-create`, `opf-presets` is `opf-catalog`, and the plugin-only skill is `opf-view` (`opf-show` through 0.38.0). The sync renames the copy's folder, its `name` and every mention of a skill name in the copies (`PLUGIN_NAMES` in `scripts/claude-plugin.mjs`); paths and `opf://skills/...` resources keep the repository names, which the CLI installer and the MCP server still use.
- **No local install or command steps.** The directory refuses, as needing a person's approval, a plugin whose skills tell Claude to install a package or run a command on the device. A source skill marks such a step (`npx`, `npm install`, an `opf` command, a helper script) with `<!-- plugin:omit -->` and `<!-- /plugin:omit -->`, and gives what the plugin copy says instead, usually a connector tool, in `<!-- plugin:text ... -->`; the sync applies both, and the check fails on a step left unmarked. The viewer opens only when the user asks to see, edit or export a deck.
- **No secret-shaped text.** The credential scan reads a placeholder such as `{key}` or `$NAME` in a skill as a credential being read, and with the connector's URL in the same plugin it refuses the plugin. Write "a placeholder in braces" or a concrete example instead.
- **Size.** The directory downloads at most 50 MiB compressed; this repository is far larger, which is why the plugin is listed from opf-plugin.
- **Icon** at `plugins/opf/.claude-plugin/icon.png` (a square PNG of at least 512 px), named by `icon` in `plugin.json` with the listing's `documentationUrl`, `supportUrl`, `privacyPolicyUrl` and `termsOfServiceUrl` (Claude Code ignores those fields; the directory reads them).
- **Tool descriptions** of the server say what a tool does, not how the model should behave: Claude's review rejects descriptions that give the model orders.

### The plugin for ChatGPT

The same folder is the plugin for ChatGPT's plugin directory: `plugins/opf/plugin.json` and `plugins/opf/.openai/mcp.json` (Agent Plugins 1.0.0; the root `mcp.json` is Grok Build's) hold the listing, the five positive and three negative review cases and the release notes that OpenAI's upload reads, with `auth.type` `none` for `https://openpresentation.org/mcp`. `node scripts/claude-plugin.mjs pack` writes the ZIP to upload at platform.openai.com/plugins (`plugin.json`, `mcp.json`, `skills/` and the icon as `assets/icon.png`), and `pnpm check:claude-plugin` checks OpenAI's field limits, URLs, icon and case counts.

## The plugin for Google Antigravity

The same folder is a plugin for Google Antigravity: `.antigravity-plugin/plugin.json`, `mcp_config.json` (the hosted server under `serverUrl`) and `assets/logo.png` beside Claude's files, with the same seven skills. Install it from the small plugin repository:

```sh
agy plugin install https://github.com/OpenPresentation/opf-plugin
```

The app and the CLI share installed plugins. The server needs no sign-in. A plugin folder can also be placed by hand in a project's `.agents/plugins/` or in `~/.gemini/config/plugins/`.

`agy plugin validate plugins/opf` checks the folder with Google's own loader and needs no account. It should report exactly three warnings, for `.mcp.json`, `mcp.json` and the root `plugin.json`: they belong to Claude, Grok Build and ChatGPT, and Google's guide calls that expected in a folder shared by several tools. Antigravity loads only the first 24,000 bytes of a skill's text, so `pnpm check:claude-plugin` fails when a skill in the plugin is longer; move detail into the source skill's `references/`.

Google's Marketplace lists partner plugins, reviewed after its [intake form](https://antigravity.google/docs/build-plugins/) and with no promised date. The plugin is not submitted yet.

## Showing a deck

With the [MCP server](mcp.md), `show_deck` opens a deck in the OPF viewer in clients that support MCP Apps, such as Claude. For authoring against the newest drawing features read [shapes](shapes.md), [SmartArt layouts](smartart.md), [icons](icons.md) and [diagrams](diagrams.md); the skills point to them where they apply.

## Local CLI

The [installable CLI](../packages/cli/README.md) complements these skills with `opf create`, `opf validate`, `opf edit`, and schema/catalog lookup. A deck is done only when `opf validate deck.opf.json --fail-on warning` passes. It runs on the core it depends on; the inspection skill helper instead resolves the host project's core package. Check versions when moving between them. From code, core's `@openpresentation/opf` offers `convert`, `open` and `save` in Node (see the opf-export skill).

## Examples of requests

- “Use $opf-author to turn these notes into a five-slide decision brief. Keep every factual claim sourced.”
- “Use $opf-layout to fix this overflow without losing any text or notes.”
- “Use $opf-presets to apply our brand colors while preserving slide-specific overrides.”
- “Use $opf-edit to replace one table and retain all other document fields.”
- “Use $opf-export to export the same reviewed slides to SVG and PPTX.” (PPTX text is editable one line at a time unless you opt in to `--body-text native`, from opf-pptx and CLI 0.22.0; the skill says so.)
- “Use $opf-inspect to explain which background forms the installed schema accepts.”

## Maintenance

`pnpm test:skills` checks skill links, schema-valid examples, and the inspection helper's actual behavior, including a copied standalone skill and a package installed in a consumer project. Run the skill-creator frontmatter validator when editing skill metadata. Behavioral tests are not evidence that every renderer option is visually complete.

When schema/package APIs change, update only the affected skill/reference and its executable examples. Keep option lists in the canonical schema and catalogs. The format package and skill folders are separate distribution surfaces: the published CLI includes the six skills; the core `@openpresentation/opf` package does not install agent configuration. Repository skill prose can be newer than the immutable snapshot bundled in an already-published CLI. These source documentation corrections do not change a published CLI tarball; `skills status` and `skills update` compare against the invoked CLI's bundled snapshot.
