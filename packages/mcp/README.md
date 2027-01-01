# @openpresentation/mcp

The MCP server for OPF (Open Presentation Format). An agent or editor that speaks the [Model Context Protocol](https://modelcontextprotocol.io)
learns the format and checks decks through it, without shelling out and parsing text: documentation, schemas, the default catalog,
example decks and the six agent skills as resources, a `start_here` tool that gives a path for a goal, and `validate_deck`,
`get_schema`, `search_catalog`, `get_catalog_record`, `search_icons`, `search_shapes`, `convert`, `search_docs` and `list_examples` as tools.
`show_deck` opens a deck in the OPF viewer, an MCP App with Preview, Source and Both, inside a client that supports MCP Apps (such as
Claude on the web, on desktop and in the iOS app); the viewer renders, checks and edits the deck on the user's machine and sends the user's edits back to the model. `open_editor` opens the same viewer with a starter deck from no arguments (a direct entry point where the client offers one), and where the client calls tools in a view the model reads and edits the open deck in place (`read_deck`, `select_slide`, `edit_deck`).
It keeps no state (except the reports `send_feedback` hands a host that enables it), reads no file but the renderer's fonts, fetches nothing (a host can add a picture search, `search_pictures`, and pictures of the slides for the model, `draw_slides`), and needs no API key. Node 22 or later.

Claude Desktop: when the matching [GitHub release](https://github.com/OpenPresentation/opf/releases) lists `opf-<version>.mcpb` and its SHA-256 file, install that bundle. Release-bundle publication is planned from 0.34.0; 0.33.0 has no published bundle asset. `pnpm run build:mcpb` builds it from a checkout; see the docs. Or use the command below.

```sh
claude mcp add opf -- npx -y @openpresentation/mcp          # Claude Code
npx -y @openpresentation/mcp                                  # any MCP client: command npx, args -y @openpresentation/mcp
```

Tools, resources (`opf://docs/format-card`, `opf://schema/presentation#Chart`, `opf://catalog/layouts/two-column`, ...), prompts, client
setup (Claude Code, Grok Build, Antigravity, Claude Desktop) and a typical session: [the MCP server](https://github.com/OpenPresentation/opf/blob/main/docs/mcp.md).

## As a library

The server definition is separate from the transport and runs on an edge runtime (no Node builtin, no file read, precompiled
validators), for a hosted server:

```ts
import { createOpfServer } from "@openpresentation/mcp";           // with the bundled docs, examples, skills and release notes
import { createOpfMcpServer } from "@openpresentation/mcp/server"; // the same without that data: you pass `sources`

const server = createOpfServer({ version: "1.0.0" }); // your hosted server’s version
await server.connect(transport); // stdio, or Streamable HTTP in a Worker
```

`@openpresentation/mcp/stdio` is the Node stdio wrapper (`runStdio()`) that the `opf-mcp` binary and `opf mcp` of the CLI run. Layout
is measured with the real fonts when the optional peer `@openpresentation/opf-render` is installed beside it; otherwise it is estimated
and the report says so. The package is released with `@openpresentation/opf` and the other packages of
[OpenPresentation/opf](https://github.com/OpenPresentation/opf) at one version.
