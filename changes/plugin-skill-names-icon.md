---
type: fixed
packages: [mcp]
---
`start_here` names the OPF plugin's name of a skill beside the repository name ("Read the opf-author skill (opf-create in the OPF plugin)", likewise opf-presets and opf-catalog), so a client that has the plugin, such as Grok Build, finds the skill it was told to read; the resource URI is unchanged. The plugin folder now holds the ChatGPT icon as a real file at `assets/icon.png`, a copy of `.claude-plugin/icon.png`, so the `logo` and `composerIcon` paths of `plugin.json` resolve in the folder and in OpenPresentation/opf-plugin, not only in the ChatGPT ZIP. `pnpm check:claude-plugin` keeps the two icons equal and the server's names equal to the plugin's.
