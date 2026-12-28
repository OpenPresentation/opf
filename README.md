<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/opf-logo-dark.svg">
    <img src="docs/brand/opf-logo.svg" alt="Open Presentation Format" width="64" height="64">
  </picture>
</p>

# Open Presentation

[![npm version](https://img.shields.io/npm/v/@openpresentation/opf?label=npm)](https://www.npmjs.com/package/@openpresentation/opf)
[![license](https://img.shields.io/npm/l/@openpresentation/opf)](./LICENSE)
[![CI](https://github.com/OpenPresentation/opf/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/OpenPresentation/opf/actions/workflows/ci.yml)
[![Follow @OpenPresFormat on X](https://img.shields.io/badge/follow-%40OpenPresFormat-000000?logo=x)](https://x.com/OpenPresFormat)

**Your agent writes the deck; you get a real, editable PowerPoint.**

The agent writes Open Presentation Format (OPF): what each slide says, in YAML, JSON or Markdown. The engine lays the slides out and exports native charts, tables and text you can edit in PowerPoint.

<table>
  <tr>
    <td align="center" width="33%">
      <a href="https://www.openpresentation.org/examples/gallery/design-and-media/data-story-academy-corporate-programs">
        <img src="docs/images/readme/data-story-academy-corporate-programs.png" alt="Three cards: find, design and present">
      </a>
      <br>
      <a href="https://www.openpresentation.org/examples/gallery/design-and-media/data-story-academy-corporate-programs">Data Story Academy</a>
    </td>
    <td align="center" width="33%">
      <a href="https://www.openpresentation.org/examples/gallery/presentation-types/monthly-board-update">
        <img src="docs/images/readme/monthly-board-update.png" alt="Stacked column chart of planned and unplanned work beside one sentence">
      </a>
      <br>
      <a href="https://www.openpresentation.org/examples/gallery/presentation-types/monthly-board-update">Board update</a>
    </td>
    <td align="center" width="33%">
      <a href="https://www.openpresentation.org/examples/gallery/presentation-types/customer-qbr-renewal-deck">
        <img src="docs/images/readme/customer-qbr-renewal-deck.png" alt="Dark slide with a bar chart of four sites before and after">
      </a>
      <br>
      <a href="https://www.openpresentation.org/examples/gallery/presentation-types/customer-qbr-renewal-deck">Customer QBR</a>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <a href="https://www.openpresentation.org/examples/gallery/presentation-types/seed-pitch-for-climate-risk-api">
        <img src="docs/images/readme/seed-pitch-for-climate-risk-api.png" alt="Three large numbers from the first phase">
      </a>
      <br>
      <a href="https://www.openpresentation.org/examples/gallery/presentation-types/seed-pitch-for-climate-risk-api">Seed pitch</a>
    </td>
    <td align="center" width="33%">
      <a href="https://www.openpresentation.org/examples/gallery/presentation-types/product-launch-narrative">
        <img src="docs/images/readme/product-launch-narrative.png" alt="Timeline of the next four quarters">
      </a>
      <br>
      <a href="https://www.openpresentation.org/examples/gallery/presentation-types/product-launch-narrative">Product launch</a>
    </td>
    <td align="center" width="33%">
      <a href="https://www.openpresentation.org/examples/gallery/presentation-types/developer-conference-talk">
        <img src="docs/images/readme/developer-conference-talk.png" alt="Three-step process diagram">
      </a>
      <br>
      <a href="https://www.openpresentation.org/examples/gallery/presentation-types/developer-conference-talk">Conference talk</a>
    </td>
  </tr>
</table>

One slide from each of six example decks. Click one to open the whole deck.

**Claude Code:** add the plugin, then ask for a deck.

```
/plugin install opf --marketplace OpenPresentation/opf
```

**Grok Build:** install the same plugin, then ask for a deck.

```sh
grok plugin install OpenPresentation/opf#plugins/opf --trust
```

**Google Antigravity:** install it with Antigravity's command-line tool.

```sh
agy plugin install https://github.com/OpenPresentation/opf-plugin
```

The plugin adds OPF's skills and its hosted MCP server. It has no hooks or scripts; `--trust` is how Grok Build asks you to confirm.

To save the PowerPoint file from a terminal, also install the [command-line tool](#make-a-deck-three-ways).

> **Why I built this:** AI got very good at writing text and code, and PowerPoint files are neither. So I made a presentation format that is, and that still gives you a real PowerPoint. [The longer story](#why-i-built-this)
>
> [Michael](https://github.com/michaeljgrimm), creator of Open Presentation

This repository holds the Open Presentation Format (OPF), its JSON Schemas, the default design catalog, the MCP server and the seven MIT packages that validate, render, edit and export it. Website and docs: [openpresentation.org](https://www.openpresentation.org). News and releases: [@OpenPresFormat](https://x.com/OpenPresFormat) on X.

## Make a deck three ways

**From your assistant.** Add the MCP server and ask for a deck. It writes it, validates it and shows it in the conversation. The hosted server needs no account or key. The plugin above already includes it; to add only the server:

```sh
claude mcp add --transport http opf https://openpresentation.org/mcp
```

In Claude on the web or desktop, add the [OpenPresentation (OPF) connector](https://claude.ai/plugins/id/plugin_01SCGgQbiq3NEM36BDRAAJ3M?via=directory) from Claude's directory instead.

Or run it locally with `npx -y @openpresentation/mcp`. Other clients take the same URL; see [the MCP guide](docs/mcp.md).

**In the browser.** Edit on the slide in the [playground](https://www.openpresentation.org/playground), with nothing to install and no account.

**As code.** Keep the deck as a text file: review it in a pull request, diff it, generate it from your data.

```sh
npm install -g @openpresentation/cli @openpresentation/opf-render @openpresentation/opf-pptx
opf create deck.opf.json
opf validate deck.opf.json --fail-on warning
opf convert deck.opf.json deck.pptx
```

That install covers PowerPoint, PDF and SVG. For PNG, run `opf doctor`: it prints the one install line for whatever is missing.

New to OPF? Run the [first deck](docs/first-deck/README.md) end to end, or start from the [developer quickstart](docs/quickstart.md).

A deck without a theme uses **Studio**. Set `design.theme` to `"night"` for dark slides or `"gazette"` for serif headings. The [OPF 0.38 explorer](https://www.openpresentation.org/explore/0.38) pairs each preview with the code that produced it.

## Why I built this

Before ChatGPT came out, I was already trying to get AI to make presentations. That was the vision for my company, [STORYD](https://storyd.ai). The hard part turned out to be the PowerPoint file.

People couldn't read the format, and neither could AI. The tools that could write it were expensive, had to run in containers, and were hard to install. Running them in production for hundreds or thousands of users was harder still.

But PowerPoint is how people get things done at work, so walking away from it was never an option. The format we write in had to change instead. I was coding with AI every day and could see how good it was at text and code. So I asked: what if a presentation were text too?

That is Open Presentation:

- **Light enough to run anywhere.** It is built for the web and runs in a browser or on a laptop, with no office suite behind it.
- **Good slides from the start.** Layouts, colors and type look right before you touch them, and your fonts show in the browser even where they aren't installed.
- **Real PowerPoint at the end.** Or a PDF, or just an image.
- **Yours to keep.** A deck is a text file. Save it in your codebase and share it on the web, and nobody needs to buy Office or install an app to see it.

I also wanted the format to hold the thinking, not only what is on the screen. A deck can say who it is for, what it should achieve, the story it follows and the one thing people should remember. AI can use that to plan the story, work with the data and apply your way of communicating. And when the deck has to change next quarter, the reasons behind it are still there.

**What I'm working on next.** I'm still building my vision for data storytelling at work, at [STORYD](https://storyd.ai). I'm also building a developer platform around OPF at [openpresentation.com](https://openpresentation.com), to make the compute, storage and AI around your decks easy. The format and the tools in this repository stay open source, and you don't need either product to use them.

[Michael](https://github.com/michaeljgrimm)

## Why the engine does the layout

Asking a model for slides goes wrong in three ways: it places boxes by coordinates and things overlap, it makes HTML or pictures nobody can edit, or it fills a rigid template that breaks when the content doesn't fit. All three come from making the model do layout. With Open Presentation the model only says what is on the slide. The engine sizes and places it, the validator names anything that doesn't fit and where, and the result opens in PowerPoint as real charts, tables and text.

Because a deck is plain text, it also lives in git like the rest of your work, and a person or a model can read and write it without guessing.

## What's here, and what isn't

This repository is the open format and the tools that run it on your own machine: the spec and schemas, the default catalog, validation, rendering, PPTX export and import, the embeddable editor, the CLI and the MCP server. Everything here runs locally, in Node, in the browser or at the edge, with no account, no API key and no network calls.

It has no hosted storage, AI generation or compute. Those are separate products built on top of OPF: developer resources and the hosted platform are at [openpresentation.com](https://openpresentation.com) and [pptx.dev](https://pptx.dev), and other SaaS products build on the same format. None of them is needed to use anything in this repository.

## Free at any size

MIT for personal and commercial use: every package and every feature, with no account, no seat count and no fee per deck. The same engine renders one deck or ten thousand on your own machines. Third-party tools may read, write, validate, render and convert Open Presentation Format without adopting any product branding.

Open Presentation is pre-1.0: expect breaking changes between minor versions until 1.0. See [schema versioning](docs/schema-versioning.md).

Stewarded by Data Advantage. Sponsored by [storyd.ai](https://www.storyd.ai), [openpresentation.com](https://openpresentation.com) and [pptx.dev](https://www.pptx.dev). The engine and every package here run without any of them.

## For agents

Use the [OPF skill set](docs/agent-skills.md) for authoring, layout, presets, editing, export and schema inspection. `npx @openpresentation/cli skills install` copies all six skills into your project without overwriting customized ones. For LLM authoring, start with [the authoring guide](docs/llm-authoring.md) and [dynamic composition](docs/dynamic-composition.md). Design presets (layouts, themes, color and font schemes, chart types, narratives) are browsable at [pptx.gallery](https://pptx.gallery).

## File naming

Open Presentation Format documents are JSON files. Use `*.opf.json` for complete OPF presentation documents, for example `board-review.opf.json` or `deck.opf.json`.

Avoid using bare `*.opf` for OPF JSON. The `.opf` extension is already used by other document and project formats, while `.opf.json` keeps the OPF identity and still makes the underlying JSON format clear to editors, validators, agents, and version-control tooling.

## JavaScript and TypeScript

The canonical JavaScript/TypeScript package is published at [`packages/javascript`](./packages/javascript) as [`@openpresentation/opf`](https://www.npmjs.com/package/@openpresentation/opf). The schema is pre-stable (0.x — expect breaking changes between minor versions until 1.0). Its responsibility is local and format-level only:

- export the canonical schemas from [`spec/`](./spec)
- register the pptx.gallery catalog of [`@openpresentation/gallery`](./packages/gallery) (a dependency, released with core at the same version) as the Node defaults, as the CLI does; a browser host registers it itself
- export a typed raw spec file manifest for package-addressable `spec/` content
- generate TypeScript types, with `Presentation` as the top-level type
- validate OPF JSON and catalog records locally

In Node (and Bun and Deno) its root also reads and writes files (`convert`, `open`, `save`) and draws them through the optional engines below; in a browser or a worker the same import is a browser-safe build with the same names, where those three reject with `node-only`. Every other entry runs in a browser. It does not generate content with AI, fetch remote catalogs, call hosted APIs, or provide managed services. Render/edit/convert packages live in this repository as separate MIT packages that depend on `@openpresentation/opf`. The format package also exposes pure composition geometry so those packages share layout behavior.

## Toolkit libraries

OPF is seven packages. **Core** (`@openpresentation/opf`) is the format and its API: it reads and writes the text formats (JSON, YAML, Markdown) and validates, and in Node reads and writes files, through the same import. **The gallery** (`@openpresentation/gallery`) is the pptx.gallery catalog of layouts, themes, color and font schemes and the other records, released with the other packages; core depends on it and registers it in Node. **The CLI** (`@openpresentation/cli`) is the `opf` command. **The MCP server** (`@openpresentation/mcp`, `npx -y @openpresentation/mcp`) lets an MCP-native agent learn OPF (docs, schemas, catalog, examples and skills as resources) and validate and convert decks. **Render** (`opf-render`), **PPTX** (`opf-pptx`) and **the editor** (`opf-editor`) are the engines: drawing, PowerPoint and editing, installed as needed. All seven live in this repository (`packages/`) and are released together at one version. See [ecosystem development](docs/ecosystem-development.md) for local builds and verification, and [dynamic composition](docs/dynamic-composition.md) for portable layout rules.

| Package | Role | Boundary |
|---|---|---|
| [`packages/javascript`](./packages/javascript) (`@openpresentation/opf`) | Core: format, schemas, validation, composition | The format and its API; reads and writes files in Node and draws through the optional engines |
| [`packages/gallery`](./packages/gallery) (`@openpresentation/gallery`) | The pptx.gallery catalog | Catalog records only, no runtime dependency; records are authored by pull request here, and a changed drawing or a removed record needs a minor release |
| [`packages/cli`](./packages/cli) (`@openpresentation/cli`) | `opf` command | Runs core's Node engine: reads and writes files and calls the engines below as optional peers |
| [`packages/mcp`](./packages/mcp) (`@openpresentation/mcp`) | MCP server and viewer | Docs, schemas, catalog lookup, validation, conversion and `show_deck` for MCP clients |
| [`packages/render`](./packages/render) (`@openpresentation/opf-render`) | OPF to SVG/PNG/PDF | Local and embeddable rendering library |
| [`packages/editor`](./packages/editor) (`@openpresentation/opf-editor`) | WYSIWYG bindings/components | Headless editor primitives plus optional UI components |
| [`packages/pptx`](./packages/pptx) (`@openpresentation/opf-pptx`) | OPF to PPTX and PPTX to OPF | Pure local import/export library for browser and server use where supported |

These packages provide OSS primitives only. Downstream applications own hosting, auth, storage, collaboration, queues, previews, analytics, support, and workflow UX.

## Usage

Install from npm:

```sh
pnpm add @openpresentation/opf
# or: npm install @openpresentation/opf
```

To work on the packages, clone this repo and build the workspace (all seven packages are in `packages/`; see [CONTRIBUTING](./CONTRIBUTING.md)):

```sh
pnpm install
pnpm build
```

Use the format package from JavaScript or TypeScript:

```ts
import { presentation, validate } from "@openpresentation/opf";
import { gallery } from "@openpresentation/gallery";

import type { Presentation } from "@openpresentation/opf";

const deck: Presentation = {
  name: "Quarterly Review",
  slides: [{ title: "Quarterly Review", list: ["Revenue", "Product", "Hiring"] }],
};

const report = validate(deck);
console.log(report.valid); // no finding has severity "error"
console.log(report.findings); // every finding: rule id, severity, category, JSON Pointer path, message, fixes
// Core ships no catalog records; in Node, validate registers the gallery when a call names no catalogs, and a host may name its own.
console.log(validate({ ...deck, design: { theme: "studio" } }, { catalogs: [gallery] }).valid);
console.log(Object.keys(gallery.audiences).length);
```

Convert, open and save files in Node with `@openpresentation/opf`, the same import a browser uses (the engines `@openpresentation/opf-render` and `@openpresentation/opf-pptx` are optional peers, installed as needed; see [OPF files in Node](docs/node.md)):

```ts
import * as opf from "@openpresentation/opf";

await opf.convert("deck.opf.md", "deck.pdf");
const deck = await opf.open("deck.opf.md");
deck.slides.push({ title: "Q4" });
await opf.save(deck, "deck.opf.md");
const { files } = await opf.convert(deck, { format: "pptx" }); // bytes, nothing written
```

Use focused imports when you only need one surface:

```ts
import { presentation } from "@openpresentation/opf/schemas";
import { specFileEntries } from "@openpresentation/opf/spec-files";
import { validate } from "@openpresentation/opf/validator";
import type { Presentation } from "@openpresentation/opf/types";
```

Use raw JSON when an engine or resolver needs package-addressable files:

```ts
import presentationSchema from "@openpresentation/opf/spec/schemas/opf.schema.json" with {
  type: "json",
};
```

Use the [installable OPF CLI](./packages/cli/README.md) to create, validate, and edit files locally:

```sh
pnpm --filter @openpresentation/cli build
node packages/cli/dist/index.js create deck.opf.json --title "Decision brief"
node packages/cli/dist/index.js validate deck.opf.json
node packages/cli/dist/index.js edit deck.opf.json --patch changes.json --in-place
```

See [CSV and JSON data import](./docs/data-import.md) for editable tables and charts in the editor, CLI, and package API, and [content conversions](./docs/conversions.md) for the pure converters (`@openpresentation/opf/convert`) that change a block's kind, nest list items, restructure a slide and split or merge slides, and [Markdown and outlines](./docs/markdown.md) for the deterministic Markdown dialect (`@openpresentation/opf/markdown`, `opf convert deck.md deck.opf.json`) that reads and writes a whole deck as text.

[OPF as YAML](./docs/yaml.md) describes the strict YAML form of a deck (`@openpresentation/opf/yaml`, `opf convert deck.opf.json deck.opf.yaml`, `.opf.yaml` files in every command, editor autocomplete); JSON stays the canonical form. A deck can equally be a Markdown file, `deck.opf.md`: every command reads and writes it (see [Markdown decks in every command](./docs/markdown.md#markdown-decks-in-every-command)), and `parse` / `stringify` read and write a deck in JSON, YAML or Markdown with one call.

See [Templates and variables](./docs/templates-and-variables.md) for fillable OPF templates: typed variables, `{{id}}` tokens, `opf fill` and `resolveVariables`.

## Layout

| Path | Contents |
|---|---|
| [`spec/schemas/opf.schema.json`](./spec/schemas/opf.schema.json) | Canonical JSON Schema for top-level OPF `Presentation` documents. |
| [`docs/how-opf-works.md`](./docs/how-opf-works.md) | Conceptual introduction: the document model, content shapes, catalog resolution, and the validation philosophy. Start here. |
| [`docs/slide-design-principles.md`](./docs/slide-design-principles.md) | Timeless principles for slide layout, typography, spacing, visual balance, and reviewing layout defaults. |
| [`docs/design-resolution.md`](./docs/design-resolution.md) | The design precedence algorithm (slide design → deck design → resolved theme → engine defaults) with worked examples. |
| [`docs/schema-reference.md`](./docs/schema-reference.md) | Author-facing reference for top-level OPF fields and every presentation schema `$defs` object/type. |
| [`docs/slide-sizes.md`](./docs/slide-sizes.md) | OPF's slide-size presets in inches, points and EMU, how they compare with PowerPoint's presets, and what PPTX export and import do with them. |
| [`docs/catalog-schema-reference.md`](./docs/catalog-schema-reference.md) | Author-facing reference for every companion catalog schema. |
| [`docs/content-payloads.md`](./docs/content-payloads.md) | Author-facing notes for slide and region content payloads, including chart and table object shapes. |
| [`docs/diagrams.md`](./docs/diagrams.md) | Mermaid, Graphviz DOT and PlantUML diagrams as a content kind: when to use one, the supported families, how the deck styles and sizes them, accessibility, export (native PowerPoint shapes by default) and limits. |
| [`docs/shapes.md`](./docs/shapes.md) | Shapes: the 187 DrawingML presets as blocks, custom outlines, slide overlays and connectors, and how PowerPoint export and import carry them. |
| [`docs/shape-effects.md`](./docs/shape-effects.md) | The six shape effects (shadow, glow, reflection, soft edge, blur, 3-D) and how each engine draws them. |
| [`docs/smartart.md`](./docs/smartart.md) | The pyramid, matrix, cycle, chevrons, process and vertical-process layouts: live SmartArt in PowerPoint where it holds the text, native shapes elsewhere. |
| [`docs/pictures.md`](./docs/pictures.md) | What a picture's source can be: a library's picture by name, a web address, a file path, a deck asset or embedded data |
| [`docs/icons.md`](./docs/icons.md) | Icons on list entries, metrics and groups, icon cards, and the Lucide, Tabler, Phosphor, Material Symbols and Health Icons icon sets in `@openpresentation/gallery/icon-sets`. |
| [`docs/mcp.md`](./docs/mcp.md) | The MCP server (`npx -y @openpresentation/mcp`): tools, resources, and `show_deck`, which opens the OPF viewer in clients such as Claude. |
| [`docs/comments.md`](./docs/comments.md) | Review comments: what they are about, keeping them in place after an edit, PowerPoint comments. |
| [`docs/footnotes-citations-captions.md`](./docs/footnotes-citations-captions.md) | Citations (`cite`), inline footnotes, the deck `references` list, captions on images, charts, tables and videos, and how every engine draws them. |
| [`docs/examples.md`](./docs/examples.md) | Guide to the expanded scenario-oriented examples under `examples/gallery/`. |
| [`docs/live-editor.md`](./docs/live-editor.md) | Browser canvas, live OPF editing, font loading, published packages, and current fidelity limits. |
| [`docs/release-process.md`](./docs/release-process.md) | Maintainer runbook for the one-click release: gate, tag, trusted npm publishing of all seven packages, verification, GitHub release notes, and the site bumps. |
| [`docs/governance.md`](./docs/governance.md) | Governance (proposed): the steward, how a spec change is proposed and decided, versioning and stability promises, implementation listings, security, the name and logo, and maintainers. |
| [`docs/conformance.md`](./docs/conformance.md) | The conformance suite in [`conformance/`](./conformance): valid and invalid documents with expected results, a runner to point at your tool, the levels (Core Reader and Core Writer today) and how to claim one. |
| [`spec/schemas/*.schema.json`](./spec/schemas) | Companion schemas for catalog records and sub-objects. |
| [`packages/gallery`](./packages/gallery) (`@openpresentation/gallery`) | The default catalog and layout previews, released with the other packages. |
| [`spec/openapi.yaml`](./spec/openapi.yaml) | Optional reference OpenAPI contract for downstream services that choose to expose OPF over HTTP. OpenPresentation does not host this API. |
| [`examples/technical/`](./examples/technical) | Focused OPF fixtures for validator, renderer, catalog-resolution, design, content-payload, and region behavior. |
| [`examples/gallery/`](./examples/gallery) | Broader OPF example decks organized by industry, function, education, government, presentation type, international, and design/media scenarios. |
| [`packages/javascript/`](./packages/javascript) | Public pre-stable source for `@openpresentation/opf`. |
| [`packages/cli/`](./packages/cli) | Installable local CLI for creating, validating, editing, and inspecting OPF. |

## Boundary

The packages here are local-first libraries: no required network calls, hosted callbacks, telemetry or managed infrastructure. Applications that build on them own hosting, auth, storage, collaboration and workflow UX. Future packages in other languages (Python, Go) should follow the same boundary: schemas, types, catalogs, validation and package-addressable assets.

The published `@openpresentation/opf` package carries the schemas, catalogs, reference assets and the optional reference [`spec/openapi.yaml`](./spec/openapi.yaml) from `spec/`, so downstream code can pin one canonical package instead of a separate spec package.

## License

MIT. See [LICENSE](./LICENSE).

## Building from a clone

Run `pnpm install --frozen-lockfile` at the repository root to [restore pinned fonts, photos and test data](docs/checkout.md) before building.
