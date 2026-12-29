# Changing the format

How a change to OPF's keys is made before 1.0, so that no slide moves and no older file is lost.

## Write the change once

A changed key is an entry in one of two tables in `packages/javascript/src/`:

- `KEY_RENAMES` in `renamed-keys.ts`, when a key only gets another name.
- `FORMAT_MOVES` in `format-moves.ts`, when a setting moves to another place or takes another form.

Three readers share the tables. Validation refuses the old form and names the new one, `opf fix` rewrites a deck, and the PowerPoint importer rewrites the records that an older file stores. A record the importer cannot rewrite does not validate, and its settings are then lost without an error, so a change made in only one of the three places is a fault.

`packages/javascript/test/format-moves.test.mjs` checks that `opf fix` and the importer write the same for every move. `packages/pptx/test/older-files-import.mjs` opens files that earlier releases saved. Their old form is the point, so never rewrite them.

## Prove that nothing moved

`pnpm compare:format` draws every deck of the repository, exports it to PowerPoint and imports the file again, in two checkouts, and names each slide and file part that differs. The comparison is exact.

```sh
git worktree add --detach ../opf-before origin/main   # the commit the change starts from
(cd ../opf-before && pnpm install && pnpm build)
pnpm build

(cd ../opf-before && pnpm compare:format capture /tmp/before)
pnpm compare:format capture /tmp/after --files /tmp/before
pnpm compare:format compare /tmp/before /tmp/after
```

A capture takes about eight minutes on four cores; `--only <text>` limits it to the decks whose path contains the text.

- `slides`: the drawing of a slide differs.
- `export`: a part of the PowerPoint file differs. The parts under `ppt/tags/` are left out: they hold the deck's own OPF text, which follows the format.
- `import`: the file that the earlier code wrote opens differently in the new code.

A capture keeps every drawing and XML part under `content/`, named by its hash and compressed with Brotli, so two versions can be read side by side.

A difference that was approved goes into a JSON file, the deck's path with the reason, given as `--expect <file>`. An entry that no longer differs fails too.
