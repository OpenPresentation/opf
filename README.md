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

**Version 1 is on the way.** 0.39 is the current release. A few more 0.x releases come first, to finish the format and add the last features. [What that means for you](#on-the-way-to-version-1).

Website and docs: [openpresentation.org](https://www.openpresentation.org). News and releases: [@OpenPresFormat](https://x.com/OpenPresFormat) on X.

## What a deck looks like

This is a whole deck, in one text file:

```yaml
name: Q3 review
language: en-US
audience: Leadership team
takeaway: Move two sales hires to the self-serve team.
slides:
  - title: Self-serve overtook sales in Q3
    text: It brought in $3.2M of new revenue, up from $1.1M in Q1.
    chart:
      type: column
      alt: New revenue by quarter. Self-serve passes sales in Q3.
      data:
        columns: [Quarter, Self-serve, Sales]
        rows:
          - [Q1, 1.1, 2.4]
          - [Q2, 1.9, 2.5]
          - [Q3, 3.2, 2.6]
```

And this is the slide it makes:

<img src="docs/images/readme/text-to-slide.png" alt="Column chart titled Self-serve overtook sales in Q3, with the two Q3 columns in green and the earlier quarters in gray" width="720">

Nothing in the file says where anything goes, how big it is or what color it is. The engine worked that out. It even read "Q3" in the title and highlighted those columns. In PowerPoint the chart is a real chart: choose Edit Data and change a number.

The same deck can be JSON, YAML or Markdown. The file also says who the deck is for and the one thing they should remember, so the next person or agent to edit it knows why it exists.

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

A deck without a theme uses **Studio**. Set `design.theme` to `"night"` for dark slides, `"gazette"` for serif headings or `"boardroom"` for a board paper. Browse every theme, layout and chart at [pptx.gallery](https://www.pptx.gallery).

## What you can make

- **Put on a slide:** Text, lists, [charts](docs/chart-options.md), [tables](docs/chart-table-data.md), big numbers, quotes, timelines, code, [diagrams](docs/diagrams.md), [shapes](docs/shapes.md), [icons](docs/icons.md), [pictures](docs/pictures.md) and video.
- **Export to:** PowerPoint, PDF, PNG, SVG, a web page that presents itself, or an MP4 video.
- **Bring in:** An existing PowerPoint file, [Markdown](docs/markdown.md), a [Marp, Slidev or reveal.js deck](docs/marp-slidev-reveal.md), or [CSV and JSON data](docs/data-import.md).
- **Reuse:** [Templates with blanks](docs/templates-and-variables.md) that fill from your data, and a catalog of layouts, themes, color schemes, fonts and story outlines.
- **Check:** [`opf validate`](docs/validate.md) names what is wrong and where, down to text that won't fit, and `opf fix` makes the safe repairs.

## Why the engine does the layout

Asking a model for slides goes wrong in three ways:

- It places boxes by coordinates, and things overlap.
- It makes HTML or pictures that nobody can edit.
- It fills a rigid template that breaks when the content doesn't fit.

All three come from making the model do layout. Here the model only says what is on the slide. The engine sizes and places it, and the validator names anything that doesn't fit.

## On the way to version 1

**Today, on 0.x.** A minor release, such as 0.38 to 0.39, can rename or remove part of the format. A patch release, such as 0.39.0 to 0.39.1, never breaks a deck. When you update, `opf fix` rewrites the old names it knows, and the [migration notes](docs/migrations) list what changed:

```sh
opf fix deck.opf.json -i
```

**From 1.0.** This is what version 1 will promise. The last two still have to be built:

- **Your decks stay valid.** A deck that is valid in version 1 stays valid in every 1.x release. See [schema versioning](docs/schema-versioning.md).
- **Your decks keep their look.** A theme you name keeps its colors, fonts and layouts, and so does the default theme. Fixes may still move things slightly. New looks arrive as new themes.
- **Older tools open newer decks.** A 1.0 tool given a deck written for a later 1.x release draws what it knows and warns about the rest.

**Should you wait?** No. Pin the version you build on and update when it suits you; `opf fix` helps bring older decks along. If a name confuses you or something is missing, [open an issue](https://github.com/OpenPresentation/opf/issues) before 1.0, while it is still easy to change.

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

## Free and open source

Everything here is MIT-licensed, for personal and commercial use, with no account, no seat count and no fee per deck. The same engine draws one deck or ten thousand, on your own machines, in a browser or at the edge. It sends no telemetry. The only files it downloads are the pictures and clips your deck links to on the web, and `--offline` turns that off.

This repository has no hosted storage, AI generation or accounts. Those are separate products built on the format, and you don't need any of them to use what is here. Any tool may read and write OPF without adopting our branding.

Stewarded by Data Advantage. Sponsored by [storyd.ai](https://www.storyd.ai), [openpresentation.com](https://openpresentation.com) and [pptx.dev](https://www.pptx.dev).

## For agents

- **Skills.** `npx @openpresentation/cli skills install` copies the six [OPF skills](docs/agent-skills.md) into your project: writing, layout, design presets, editing, export and schema lookup. It never overwrites one you changed.
- **MCP server.** Docs, schemas, examples, validation and a live deck viewer, hosted or local. See [the MCP guide](docs/mcp.md).
- **Writing decks with a model.** Start with [the authoring guide](docs/llm-authoring.md) and the [format card](docs/format-card.md), which fits the format on one page.

## Use it in your code

```sh
npm install @openpresentation/opf @openpresentation/opf-render @openpresentation/opf-pptx
```

```ts
import * as opf from "@openpresentation/opf";

const deck: opf.Presentation = {
  name: "Quarterly review",
  language: "en-US",
  slides: [{ title: "Revenue grew 18%", text: "Renewals did most of the work." }],
};

const report = opf.validate(deck);
console.log(report.valid, report.findings); // each finding says what is wrong and where

await opf.save(deck, "review.opf.yaml");
await opf.convert(deck, "review.pptx");
```

Validation and layout run in a browser too, and so do `open` and `convert` on decks in memory, also on [edge servers](docs/node.md#exports-without-a-file-system). File names and `save` need Node, Bun or Deno. More: [OPF in Node](docs/node.md), the [package guide](packages/javascript/README.md) and the [live editor](docs/live-editor.md).

Name your files `deck.opf.json`, `deck.opf.yaml` or `deck.opf.md`. Avoid a bare `.opf`, because other programs already use that extension.

## The packages

Nine packages, released together at one version:

| Package | What it does |
|---|---|
| [`@openpresentation/opf`](packages/javascript) | The format: schemas, types, validation, layout, and reading and writing files |
| [`@openpresentation/cli`](packages/cli) | The `opf` command |
| [`@openpresentation/mcp`](packages/mcp) | The MCP server and the deck viewer |
| [`@openpresentation/opf-render`](packages/render) | Draws decks as SVG, PNG, PDF, web pages and video |
| [`@openpresentation/opf-pptx`](packages/pptx) | Writes and reads PowerPoint files |
| [`@openpresentation/opf-odp`](packages/odp) | Writes and reads LibreOffice Impress files (.odp) |
| [`@openpresentation/opf-keyx`](packages/keyx) | Writes and reads Keynote's open format (.keyx), beta |
| [`@openpresentation/opf-editor`](packages/editor) | An editor you can embed in your own app |
| [`@openpresentation/gallery`](packages/gallery) | The catalog of layouts, themes, colors, fonts and icons |

## Docs

- **Start:** [your first deck](docs/first-deck/README.md), [developer quickstart](docs/quickstart.md), [how OPF works](docs/how-opf-works.md), [examples](docs/examples.md)
- **Look things up:** [schema reference](docs/schema-reference.md), [the schema itself](spec/schemas/opf.schema.json), [content on a slide](docs/content-payloads.md), [catalog records](docs/catalog-schema-reference.md), [command line](docs/cli.md), [what each file format keeps](docs/export-formats.md)
- **Design:** [slide design principles](docs/slide-design-principles.md), [how design settings combine](docs/design-resolution.md), [layout rules](docs/dynamic-composition.md), [slide sizes](docs/slide-sizes.md), [your own fonts](docs/custom-fonts.md), [themes that build on a theme](docs/extends.md)
- **More on content:** [SmartArt](docs/smartart.md), [shape effects](docs/shape-effects.md), [footnotes and citations](docs/footnotes-citations-captions.md), [equations](docs/math.md), [review comments](docs/comments.md), [filled decks](docs/filled-decks.md), [locks](docs/locks.md), [reveals](docs/reveals.md), [converting content](docs/conversions.md), [YAML](docs/yaml.md)
- **Build a tool on OPF:** [conformance tests](docs/conformance.md), [governance](docs/governance.md), [optional HTTP API contract](spec/openapi.yaml)

Read them online at [openpresentation.org/docs](https://www.openpresentation.org/docs).

## Work on OPF

```sh
pnpm install --frozen-lockfile
pnpm build
```

The install also [restores the pinned fonts, photos and test data](docs/checkout.md). Then read [CONTRIBUTING](CONTRIBUTING.md) and the [release process](docs/release-process.md). Report a security problem [privately](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
