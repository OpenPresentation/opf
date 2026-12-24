# OpenPresentation (OPF)

Write, check and show slide decks in the [Open Presentation Format](https://www.openpresentation.org), an open JSON format for presentations, from a conversation. Ask for a deck, paste one, or ask to change one: the deck is written as OPF, checked, and opened in the OPF viewer inside the conversation. The viewer shows the slides, the source or both side by side, lets you edit the deck, and exports PowerPoint, PDF, SVG and PNG.

## What is in the plugin

- **Skills**: `opf-view` (show, edit and export a deck in the conversation), `opf-create` (write a deck from a brief or notes), `opf-layout` (arrange slides and fix overflow), `opf-catalog` (themes, layouts, color and font schemes, icons and example decks from the default catalog), `opf-edit` (precise changes), `opf-export` (PowerPoint, PDF and image fidelity) and `opf-inspect` (fix validation errors, look up exact schema fields). The six `opf-*` skills other than `opf-view` are copies of the skills in the OPF repository's `skills/` folder (`opf-create` is `skills/opf-author` there and `opf-catalog` is `skills/opf-presets`), without their helper scripts and without the steps for a local install (the command-line tool, npm packages). The plugin is instructions only, and its skills work through the connector.
- **Connector**: the hosted OPF MCP server at `https://openpresentation.org/mcp`. It checks, converts and shows decks, searches the OPF documentation, schemas and catalog, and opens the OPF viewer. It is read-only and needs no account or key.

## Get started

1. Add the plugin. In Claude on the web or desktop, find **OpenPresentation (OPF)** in Claude's directory and add it. The connector alone is also listed there ([OpenPresentation (OPF)](https://claude.ai/directory/connectors/openpresentation)) if you only want the tools and the viewer. In Claude Code:

   ```
   /plugin install opf --marketplace OpenPresentation/opf
   ```

   You can also add the marketplace `OpenPresentation/opf` and install **opf** from it.
2. On the plugin's page, connect **opf** under Connectors. There is no sign-in.
3. Ask for a deck, for example: "Make a five-slide update on our Q3 results with a revenue chart." The deck opens in the viewer. Use its Export menu for a PowerPoint file.

In Google Antigravity, install it from the command line; the app and the CLI share it, and there is no sign-in:

```
agy plugin install https://github.com/OpenPresentation/opf-plugin
```

In a terminal client the viewer is not drawn; the tools still check and convert decks and return text.

The same folder is a plugin for Grok Build: it adds the same skills and connector. In Grok on the web, add the connector by its address (`https://openpresentation.org/mcp`, no sign-in) as a custom connector; where a client does not draw the viewer, `show_deck` still checks the deck and returns its text.

## What it sends, fetches and runs

- The plugin runs no code on your device and installs nothing. It has no hooks and no commands, and its skills never ask the assistant to install a package or run a command.
- Claude opens the viewer only when you ask to see, edit or export a deck. After writing a deck it offers to show it and waits for your answer.
- When a tool is called, the server at `openpresentation.org` receives that call's arguments; for the tools that check, convert or show a deck, that includes the deck's text. It reads it in memory to answer that one call and stores nothing. It keeps no user data and sets no cookies. The hosting provider (Cloudflare) records standard request metadata (time, path, status and IP address) for security and rate limiting.
- The OPF viewer runs on your device inside the conversation. Editing, drawing and exporting happen there; the viewer loads only its own page, fonts and icons from the server.

Privacy policy: <https://www.openpresentation.org/privacy>. Terms: <https://www.openpresentation.org/terms>.

## Where this plugin lives

The source is the `plugins/opf` folder and the `skills/` folder of [OpenPresentation/opf](https://github.com/OpenPresentation/opf). Each stable OPF release copies the folder to [OpenPresentation/opf-plugin](https://github.com/OpenPresentation/opf-plugin), the repository Claude's directory reads. Change the plugin in OpenPresentation/opf, not in the copy.

## Support

Report a problem or ask a question in [OpenPresentation/opf issues](https://github.com/OpenPresentation/opf/issues). Documentation: <https://www.openpresentation.org/docs/mcp/claude>.

## License

MIT. See [LICENSE](LICENSE).
