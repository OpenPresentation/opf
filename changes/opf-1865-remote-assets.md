---
type: changed
packages: [opf, cli]
---
opf#1865: exports from Node and the CLI now download the pictures a deck names by an https address, so they are drawn and embedded. Only https addresses of public hosts are read, without credentials, with limits on size, time and redirects; a picture that cannot be read is drawn as its placeholder with a warning. `offline` (CLI: `--offline`) downloads nothing, as before.
