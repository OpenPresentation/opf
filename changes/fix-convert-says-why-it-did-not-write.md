---
type: fixed
packages: [opf, cli]
native: none
native-reason: Error wording only; no exported file changes
---
Every refusal to write of `opf convert` (and `create`, `format`, `edit` and the other commands that share the check) says so in its message on stderr: an existing output reads "Output already exists: <file>. Nothing was written. Use --force to replace it.", and an output that is a directory or a symlink names the file ("Refusing to replace <file>: it is a symlink, a directory or another non-regular file. Nothing was written."), also in the CLI, where it left the file out. The exit status stays 1 and nothing is written to stdout. A test now runs every refusal of `convert` (an existing output of each form, a non-file, an invalid document, all slides hidden).
