// Generates docs/schema-reference.md, docs/catalog-schema-reference.md and docs/examples.md from spec/schemas/ and
// examples/. The three files are generated output: change this script (or the schemas), never the files by hand.
//   node scripts/generate-schema-docs.mjs           write the three files
//   node scripts/generate-schema-docs.mjs --check   fail when a committed file differs from a fresh build (drift)
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaRoot = path.join(repoRoot, "spec", "schemas");
const docsRoot = path.join(repoRoot, "docs");

function clean(value, max = 320) {
  if (!value) return "";
  const text = String(value)
    .replace(/\r?\n/g, " ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 3).trimEnd()}...`;
}

function refName(ref) {
  return ref.split("/").at(-1) ?? ref;
}

function typeOf(schema) {
  if (!schema || typeof schema !== "object") return "unknown";
  if (schema.$ref) return `ref:${refName(schema.$ref)}`;
  if (schema.const !== undefined) return `const:${JSON.stringify(schema.const)}`;
  if (schema.enum) return `enum:${schema.enum.map(String).join(" | ")}`;
  if (schema.oneOf) return `oneOf:${schema.oneOf.map(typeOf).join(" / ")}`;
  // An object whose anyOf only adds constraints (`{ required: [...] }` branches) is an object, not a union of forms.
  if (schema.anyOf && schema.type && schema.anyOf.every((branch) => typeOf(branch) === "schema")) return Array.isArray(schema.type) ? schema.type.join(" | ") : schema.type;
  if (schema.anyOf) return `anyOf:${schema.anyOf.map(typeOf).join(" / ")}`;
  if (schema.allOf) return `allOf:${schema.allOf.map(typeOf).join(" + ")}`;
  if (schema.type === "array") return `array<${typeOf(schema.items)}>`;
  if (Array.isArray(schema.type)) return schema.type.join(" | ");
  if (schema.type) return schema.type;
  if (schema.properties) return "object";
  if (schema.additionalProperties) return "object map";
  return "schema";
}

function requiredSet(schema) {
  return new Set(Array.isArray(schema.required) ? schema.required : []);
}

function propertyRows(schema) {
  if (!schema?.properties) return [];
  const required = requiredSet(schema);
  return Object.entries(schema.properties).map(([name, property]) => ({
    name,
    required: required.has(name) ? "yes" : "no",
    type: typeOf(property),
    description: clean(property.description, 220),
  }));
}

function table(rows) {
  if (rows.length === 0) return "_No named properties._\n";
  const lines = [
    "| Field | Required | Type | Notes |",
    "| --- | --- | --- | --- |",
  ];
  for (const row of rows) {
    lines.push(`| \`${row.name}\` | ${row.required} | \`${row.type.replaceAll("|", "\\|")}\` | ${row.description || ""} |`);
  }
  return `${lines.join("\n")}\n`;
}

// An if/then/else whose branches require fields, such as Table: `dataset` when present, otherwise `rows`.
function conditionalRequirement(schema) {
  const when = schema.if?.required;
  if (!Array.isArray(when) || when.length === 0) return "";
  const fields = (list) => list.map((field) => `\`${field}\``).join(" and ");
  const then = Array.isArray(schema.then?.required) ? schema.then.required : [];
  const otherwise = Array.isArray(schema.else?.required) ? schema.else.required : [];
  if (then.length === 0 && otherwise.length === 0) return "";
  const parts = [then.length > 0 ? `${fields(then)} when ${fields(when)} is present` : fields(when)];
  if (otherwise.length > 0) parts.push(`otherwise ${fields(otherwise)}`);
  return parts.join(", or ");
}

function definitionDoc(name, schema) {
  const lines = [];
  lines.push(`### ${name}`);
  lines.push("");
  lines.push(`- Type: \`${typeOf(schema)}\``);
  const required = Array.isArray(schema.required) && schema.required.length > 0
    ? schema.required.map((field) => `\`${field}\``).join(", ")
    : "none";
  lines.push(`- Required fields: ${required}`);
  const description = clean(schema.description, 500);
  if (description) lines.push(`- Purpose: ${description}`);
  const conditional = conditionalRequirement(schema);
  if (conditional) lines.push(`- Conditional requirement: ${conditional}`);
  if (schema.anyOf) {
    const options = schema.anyOf
      .map((option) => option.required?.map((field) => `\`${field}\``).join(" and "))
      .filter(Boolean)
      .join(" or ");
    if (options) lines.push(`- Conditional requirement: ${options}`);
  }
  lines.push("");
  lines.push(table(propertyRows(schema)));
  return lines.join("\n");
}

async function loadSchema(file) {
  return JSON.parse(await readFile(path.join(schemaRoot, file), "utf8"));
}

async function presentationReference() {
  const schema = await loadSchema("opf.schema.json");
  const lines = [
    "# OPF Presentation Schema Reference",
    "",
    "This reference documents the author-facing shape of a complete `*.opf.json` presentation document. It summarizes the canonical schema in `spec/schemas/opf.schema.json`; the schema remains the source of truth for validators.",
    "",
    "## Document Contract",
    "",
    `- Schema id: \`${schema.$id}\``,
    `- Required top-level fields: ${(schema.required ?? []).map((field) => `\`${field}\``).join(", ")}`,
    `- Additional top-level fields: ${schema.additionalProperties === false ? "not allowed" : "allowed"}`,
    "",
    "## Top-Level Fields",
    "",
    table(propertyRows(schema)),
    "## Object And Type Reference",
    "",
  ];

  for (const [name, def] of Object.entries(schema.$defs ?? {})) {
    lines.push(definitionDoc(name, def));
    lines.push("");
  }

  return { file: "schema-reference.md", content: `${lines.join("\n").trimEnd()}\n` };
}

async function catalogReference() {
  const files = (await readdir(schemaRoot))
    .filter((file) => file.endsWith(".schema.json") && file !== "opf.schema.json" && file !== "finding.schema.json")
    .sort((a, b) => a.localeCompare(b));

  const lines = [
    "# OPF Catalog Schema Reference",
    "",
    "Catalog records are reusable presets that OPF documents reference by id. This page summarizes every catalog companion schema in `spec/schemas/`. The top-level presentation schema has its own [schema reference](schema-reference.md), and the report format every tool shares has the [validation results reference](finding-schema-reference.md).",
    "",
    "OPF documents usually reference these records with string ids such as `design.theme = \"studio\"`, `tone = \"formal\"`, or `chart.type = \"line\"`. Dense examples may also embed catalog sources or inline records under `catalogs`.",
    "",
  ];

  for (const file of files) {
    const schema = await loadSchema(file);
    const title = clean(schema.title || file.replace(".schema.json", ""), 120);
    lines.push(`## ${title}`);
    lines.push("");
    lines.push(`- File: \`spec/schemas/${file}\``);
    lines.push(`- Schema id: \`${schema.$id ?? "none"}\``);
    lines.push(`- Type: \`${typeOf(schema)}\``);
    const required = Array.isArray(schema.required) && schema.required.length > 0
      ? schema.required.map((field) => `\`${field}\``).join(", ")
      : "none";
    lines.push(`- Required fields: ${required}`);
    const description = clean(schema.description, 500);
    if (description) lines.push(`- Purpose: ${description}`);
    lines.push("");
    lines.push(table(propertyRows(schema)));

    const defs = Object.entries(schema.$defs ?? {});
    if (defs.length > 0) {
      lines.push("### Nested Types");
      lines.push("");
      for (const [name, def] of defs) {
        lines.push(`#### ${name}`);
        lines.push("");
        lines.push(`- Type: \`${typeOf(def)}\``);
        const defRequired = Array.isArray(def.required) && def.required.length > 0
          ? def.required.map((field) => `\`${field}\``).join(", ")
          : "none";
        lines.push(`- Required fields: ${defRequired}`);
        const defDescription = clean(def.description, 420);
        if (defDescription) lines.push(`- Purpose: ${defDescription}`);
        lines.push("");
        lines.push(table(propertyRows(def)));
      }
    }
  }

  return { file: "catalog-schema-reference.md", content: `${lines.join("\n").trimEnd()}\n` };
}

async function findingReference() {
  const schema = await loadSchema("finding.schema.json");
  const lines = [
    `# ${schema.title}`,
    "",
    schema.description,
    "",
    "A finding is one thing a checker found at one place in a presentation, and a report lists them. `validate` in `@openpresentation/opf`, the Markdown and YAML converters, the editor's Review panel and hosted reviewers such as an AI review on the platform at openpresentation.com all produce this shape, so a host shows and applies findings from any of them the same way. This page summarizes `spec/schemas/finding.schema.json`; the schema remains the source of truth. How core produces findings is in [validate](validate.md).",
    "",
    "## Report Contract",
    "",
    `- Schema id: \`${schema.$id}\``,
    `- Required top-level fields: ${(schema.required ?? []).map((field) => `\`${field}\``).join(", ")}`,
    "- Additional top-level fields: allowed (`validate` adds `schemaValid`, `checks`, `template` and `unfilledVariables`)",
    "",
    "## Top-Level Fields",
    "",
    table(propertyRows(schema)),
    "## Object And Type Reference",
    "",
  ];
  for (const [name, def] of Object.entries(schema.$defs ?? {})) {
    lines.push(definitionDoc(name, def));
    lines.push("");
  }
  return { file: "finding-schema-reference.md", content: `${lines.join("\n").trimEnd()}\n` };
}

async function examplesGuide() {
  const lines = [
    "# OPF Examples Guide",
    "",
    "The `examples/` directory has two shipped layers, plus the showcase decks and a docs fixture kept outside the catalog:",
    "",
    "- `examples/technical/` contains compact fixtures that isolate one or two schema behaviors.",
    "- `examples/gallery/` contains scenario-oriented decks that show OPF working across industries, functions, education, government, international, presentation-type, and design/media use cases.",
    "- `examples/showcase/` contains one deck per theme (`studio`, `night`, `gazette`) that names only the theme and a layout per slide, on an invented subject with photographs from `packages/photos`: what the defaults draw with no per-slide design. `pnpm check:defaults-metrics` measures them against `scripts/defaults-targets.json`. They are in the repository only, outside the catalog and `@openpresentation/opf/examples`: each carries copies of its photographs, and they ship once they can name the photo package's files.",
    "- `examples/kinds/` contains one deck per slide kind (chart, list, metrics, picture and text, cards, title, diagram, timeline, closing, statement, process, agenda, references, questions, conclusion, roadmap, progress) that shows the same content in two to four treatments, each a different layout of the default catalog. They are in the catalog with category `kinds`, slugs `kind-<name>` and the slide kind as the group (`gallery` field), and the photographs they name ship with them.",
    `- The representative deck for [the published-package quickstart](quickstart.md) lives at [\`docs/quickstart/developer-quickstart.opf.json\`](quickstart/developer-quickstart.opf.json), outside the catalog, so it does not ship in \`@openpresentation/opf/examples\`.`,
    "- The runnable first deck lives at [`docs/first-deck/`](first-deck/README.md), also outside the catalog: the seven-slide starter of `opf create` filled in (a cover, an agenda, a picture beside text, three numbers, a chart, a statement, a closing) and a README that goes from install and `opf create` to validate, PNG, PPTX and opening the file in PowerPoint or Keynote, with the known limits.",
    "- `examples/markdown/` holds decks written in the [Markdown dialect](markdown.md) (`.opf.md`, not `.opf.json`, so they are outside the catalog count): `quarterly-review.opf.md` is a Markdown deck that every command reads (`opf validate examples/markdown/quarterly-review.opf.md`); it uses every block kind and is canonical, and `diagrams.opf.md` shows the `mermaid` fence (a diagram, with and without an `alt`). `outline.md` is a plain outline, not a deck (a plain `.md` file is never taken for one), read with `opf convert outline.md deck.opf.json` (a plain `.md` input is OPF Markdown, and an outline with no `---` is cut at its headings). The tests convert, validate, compose and round trip them.",
    "- The examples root is kept as an organizing directory rather than a home for standalone OPF files.",
    "",
    "## Technical Fixtures",
    "",
    "Use `examples/technical/` when you want a small file that exercises a specific schema surface:",
    "",
    "- content payloads, rich text, blocks, charts, tables, media, metrics, quotes, timelines, and diagrams",
    "- icons, shapes, connectors, and pyramid, matrix, cycle, chevrons, process, vertical-process, inverted-pyramid, organization chart, hierarchy, and Venn layouts",
    "- blocks placed in the cells of the slide grid (`region`), with span combinations",
    "- asset string/object forms and asset-backed chart data",
    "- design backgrounds, organization logo shapes, headers, footers, watermarks, and slide-level overrides",
    "- metadata array forms, language metadata, custom narrative records, and catalog overrides",
    "",
    "## Gallery Folders",
    "",
    "| Folder | What It Demonstrates |",
    "| --- | --- |",
    "| `industries/` | Vertical market decks with operating plans, investment briefs, readiness reviews, and launch coordination. |",
    "| `business-functions/` | Department-specific decks for sales, marketing, product, engineering, finance, HR, legal, security, support, procurement, and strategy. |",
    "| `education/` | K-12, higher education, research, advising, workforce, advancement, and student services scenarios. |",
    "| `government/` | Public health, transit, emergency management, utilities, regulators, courts, parks, workforce, tax, and civic engagement decks. |",
    "| `presentation-types/` | Reusable deck archetypes such as pitches, board updates, QBRs, conference talks, workshops, postmortems, launches, policy briefings, training, and research reports. |",
    "| `international/` | Region-specific decks in English, tagged with the English of their region (`en-JP`, `en-AE`), a school lesson in German and one in Arabic (right to left). The technical fixtures carry more languages. |",
    "| `design-and-media/` | Decks that emphasize design controls, image/video assets, data storytelling, and self-running orientation patterns. |",
    "",
    "## Patterns To Look For",
    "",
    "- Technical fixtures that isolate validator and renderer behavior.",
    "- Sparse gallery documents that use shorthand catalog references and a small slide list.",
    "- Medium documents with schema ids, metadata, organization and speaker records, design overrides, assets, and richer slide payloads.",
    "- Dense documents with their own records in `catalogs.custom`, blocks placed in the cells of the slide grid, `blocks`, media assets, code payloads, organization logo shapes, and extensions (no header, footer or watermark: DD-06; the furniture example is `technical/header-footer-logo-set`).",
    "- Mixed content payloads across text, bullets, lists, image, video, chart, table, code, metric, quote, timeline, and diagram slides.",
    "- Catalog references across narratives, layouts, themes, color schemes, font schemes, audiences, purposes and tones, every record embedded under `catalogs.default` or `catalogs.custom`, so each deck validates and renders with no catalog registered; chart types, languages and social platforms as engine vocabularies.",
    "",
    "## Adding an example",
    "",
    "Put the deck under `examples/` (a gallery deck in the matching `examples/gallery/<folder>/`, a fixture in `examples/technical/`) as an `.opf.json` file, then:",
    "",
    "1. `node packages/cli/dist/index.js format -i <file>` and `node packages/cli/dist/index.js validate <file> --fail-on warning`.",
    "2. Rebuild core (`pnpm build`): the `@openpresentation/opf/examples` export and `opf create --example <slug>` pick the deck up from the folder; there is no list to edit.",
    "3. `pnpm check:changed`, and a changelog fragment in `changes/`.",
    "",
    "No test counts the examples and no baseline has to change. The renderer's golden check reports a deck it has no hashes for as new and compares every recorded slide as before; run the golden workflow (`.github/workflows/golden.yml`, `workflow_dispatch` on your branch) when you want the new deck's slides recorded, then review them in its artifact. A gallery deck must not set `design.align` (LH-88). `examples/gallery/README.md` is generated by `scripts/generate-example-suite.mjs`, and this page by `scripts/generate-schema-docs.mjs`; edit the generators, not the files.",
    "",
    "## Validation",
    "",
    "Run the example validator after changing any `*.opf.json` file:",
    "",
    "```sh",
    "node scripts/validate-examples.mjs",
    "```",
    "",
    "The script walks every OPF document under `examples/` and reports schema or semantic validation issues with file paths.",
  ];

  return { file: "examples.md", content: `${lines.join("\n")}\n` };
}

async function main() {
  const docs = [await presentationReference(), await catalogReference(), await findingReference(), await examplesGuide()];
  if (process.argv.includes("--check")) {
    const stale = [];
    for (const { file, content } of docs) {
      const committed = await readFile(path.join(docsRoot, file), "utf8").catch(() => null);
      if (committed?.replace(/\r\n/g, "\n") !== content) stale.push(`docs/${file}`);
    }
    if (stale.length > 0) {
      console.error(`generated docs differ from scripts/generate-schema-docs.mjs: ${stale.join(", ")}`);
      console.error("These files are generated. Change the generator or the schemas, then run node scripts/generate-schema-docs.mjs");
      process.exit(1);
    }
    console.log("schema and examples docs match scripts/generate-schema-docs.mjs");
    return;
  }
  for (const { file, content } of docs) await writeFile(path.join(docsRoot, file), content, "utf8");
  console.log("wrote schema and examples docs");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
