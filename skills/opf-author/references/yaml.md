# Authoring a deck as YAML

Use this when the user wants a deck they can write and read by hand, or a file called `*.opf.yaml`. A YAML deck is the same data as the JSON deck: the parsed YAML is the OPF document and the same schema validates it. JSON stays the canonical form; convert at the edge. The conversion is deterministic<!-- plugin:omit --> and local<!-- /plugin:omit -->: core's `@openpresentation/opf/yaml` (`fromYaml`, `toYaml`)<!-- plugin:omit --> and the CLI's `opf convert` (CLI 0.18; `opf from-yaml` and `opf to-yaml` before it)<!-- /plugin:omit --><!-- plugin:text  and the connector's `convert` tool -->. The full guide is `docs/yaml.md` in the OpenPresentation/opf repository.

<!-- plugin:omit -->
```sh
opf validate deck.opf.yaml                       # every command reads .yaml and .yml files
opf convert deck.opf.yaml deck.opf.json         # YAML to a validated JSON deck
opf convert deck.opf.json deck.opf.yaml --schema-comment   # canonical YAML with the editor modeline
opf create deck.opf.yaml --title "Q3 review"     # a new deck, written as YAML
opf edit deck.opf.yaml --patch changes.json -i            # edits keep the file YAML
```

<!-- /plugin:omit -->
## Write it like this

```yaml
# yaml-language-server: $schema=https://openpresentation.org/schema/opf/v1
name: Q3 Business Review
slides:
  - title: Revenue grew every quarter
    layout: list
    items:
      - Faster onboarding
      - "yes"            # quote text that looks like another type
    notes: |
      Two minutes on the agenda.
      Then straight into the numbers.
```

The first line gives editors (YAML language server) validation and completion against the schema. Keys follow the schema order when OPF writes the file; reading accepts any order.

## The strict dialect

- One document, a mapping at the root. No `---` between documents.
- Plain YAML 1.2 types only: `2026-10-01`, `yes`, `no`, `on` and `off` are **text**; `true`/`false`, `null` and numbers are typed. Quote anything that must stay text: `"123"`, `"null"`, `"12:30"`, and any text starting or ending with a space, containing `#` after a space, or `: `.
- No duplicate keys, no non-string keys (`"1":`, not `1:`), no custom tags, no `.inf` or `.nan`.
- No anchors (`&x`), aliases (`*x`) or merge keys (`<<`). If the user's file already uses them, convert with <!-- plugin:omit -->`opf convert deck.opf.yaml deck.opf.json --aliases` (or <!-- /plugin:omit -->`fromYaml(text, { aliases: true })`<!-- plugin:omit -->)<!-- /plugin:omit -->, which expands them to plain data, at most 100 aliases.
- A block scalar (`|`) keeps line breaks in `notes`, `text` and code `source`.

## Errors and rewriting

A YAML error exits 2 with the line and column (`Invalid YAML in deck.opf.yaml at line 5, column 5: ...`)<!-- plugin:omit -->; `opf validate deck.opf.yaml` locates its findings at YAML lines<!-- /plugin:omit --><!-- plugin:text ; validation locates its findings at YAML lines -->. Commands that rewrite a YAML file (`edit`, `format`, `merge`, `fill`, `convert`...) write canonical YAML and **do not preserve comments**: they print a warning on stderr. Keep notes that must survive in `description`, `notes` or `extensions`, not in comments. Never hand-edit a file that a tool also rewrites without telling the user<!-- plugin:omit -->; use `opf edit --patch` for repeatable changes<!-- /plugin:omit -->.

Configuration (`--config`) files are JSON. The second positional `fill` data input and the `ingest` source accept CSV, TSV or JSON.
