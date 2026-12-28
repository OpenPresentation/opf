# Schema versioning

The OPF schemas carry a `v1` in their `$id`, such as `https://openpresentation.org/schema/opf/v1`. Before OPF 1.0 that number names the **pre-1.0 line**, not a frozen contract.

- **`v1` may change in any 0.x minor release.** A 0.x minor bump is a breaking-change bump (a patch release is never breaking). Fields are renamed, removed and tightened before 1.0 without deprecation aliases, so the same `$id` can describe different documents in 0.26 and 0.27.
- **The release that produced a schema copy is the package version.** The `@openpresentation/opf` package ships `spec/schemas/` unchanged, so a schema copy belongs to the version of the package it came from. Each schema carries the same statement in its `$comment`.
- **The `$id` is a name, not a version pin.** `$schema: "https://openpresentation.org/schema/opf/v1"` in a document says which line it is written for; [`opf`](#the-version-a-file-names) says which version of it.

## Rules and notes in a schema

- **`description` is the rule.** It says what a key means and how it is drawn, as it is in this version. Another tool that follows the descriptions reads and draws a deck the way OPF does.
- **`$comment` is a note.** It says what OpenPresentation's own software does with the key, for example which element its PowerPoint export writes. It is information, not a rule, and it can change in any release.
- Which release brought or renamed a key is in the [changelog](../CHANGELOG.md) and the [migration notes](migrations/), not in the schema.

## Find the version

```sh
opf --version      # { "cli": "0.27.0", "opf": "0.27.0", "schema": "https://openpresentation.org/schema/opf/v1" }
opf schemas        # [{ "name": "presentation", "file": "schemas/opf.schema.json", "id": ".../v1", "version": "0.27.0" }, ...]
opf schema         # the whole presentation schema; its $comment ends "This copy is from @openpresentation/opf 0.27.0."
```

`opf schemas` and `opf --version` read the version of the `@openpresentation/opf` package the CLI runs on, so the schema you read through the CLI is the one `opf validate` checks with. A part of a schema printed with a JSON Pointer (`opf schema presentation '/$defs/Chart'`) is printed exactly as it is, without the added sentence. In a source checkout, `spec/schemas/` is the schema of the checked-out commit and `packages/javascript/package.json` has its version.

## Pin it

- Read and validate with the schema of the package version you target: install `@openpresentation/opf@<version>` (and `@openpresentation/cli@<version>` with it) and use its `opf schema`, or `schemaEntries` from the package.
- A schema fetched from the web (`https://openpresentation.org/schema/opf/v1`) is the latest release's copy. Use it for editor completion, not as a contract for an older document. Versioned URLs on the website are a separate piece of work.
- Check a document against the version it was written for before you migrate it; a breaking change is listed in the [changelog](../CHANGELOG.md), and `opf fix` rewrites the renamed and moved keys of an older deck.

## The version a file names

A file can say which version of the format it is written for. This is optional: no file needs it, and a file without it is just as valid. It is a hint that helps validation and drawing when an older tool meets a newer file.

```json
{ "opf": "1.2", "slides": [{ "title": "Results" }] }
```

It is text with the major and minor number: `"1.10"` comes after `"1.9"`. OPF's own tools never add it. When a file has it, the editor keeps it right on saving: core's `withFormatVersion(deck)` raises an earlier version to the tool's own, never lowers a later one and leaves a deck without the key alone. Add it when a file uses something new and people with older tools will open it. In YAML and Markdown write it in quotes; the readers also take `opf: 1.10` as written, not as the number 1.1.

What a tool does with a file depends on the two versions:

| The file is for | The tool |
| --- | --- |
| no version, the tool's own or an earlier one | Reads it as its own version. An unknown key is an error, so a typo is caught. |
| a later version of the same line (a 1.0 tool, a 1.2 file) | Opens it and draws what it knows. Each part it does not know is a warning, `opf/newer-version`. |
| a later line (a 1.x tool, a 2.0 file) | Refuses it and names the version it needs, `opf/unsupported-version`. |

Every 0.x release leads up to version 1, so 0.x and 1.x files share a line.

In a file for a later version of the same line, the tool

- leaves out a setting it does not know;
- leaves out a value it does not know, such as the name of a new shape, so the default applies;
- draws a labeled box in the place of content it does not know, such as a new chart type.

The file itself is not changed: `opf fix`, `opf convert` to JSON, YAML or Markdown and the editor keep every part they do not know. A PowerPoint, PDF or picture export holds what was drawn. In code, core's `deckForThisVersion(deck)` returns the deck as this version draws it (`presentation`) and what it left out (`parts`); the renderer and the PowerPoint export call it themselves.

## A key the validator does not know

In a file that names no later version an unknown key is an error ("must NOT have additional properties"). When the key is not close to a known one (a typo gets a "did you mean" instead), the finding says which OPF release the validator is and that a later release may define the key; the version is also in `validation.params.validatorVersion`. Then update `@openpresentation/opf` (and the CLI with it), or check the key against the schema of the release that wrote the document (`opf schema` of that package version).

At 1.0 the line becomes a contract: `v1` then changes only in ways that keep every valid `v1` document valid, and a file keeps its look ([governance](governance.md#versioning-and-stability)).
