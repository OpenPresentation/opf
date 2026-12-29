---
type: changed
packages: [opf, cli]
---
`opf/contract`, the rule for a host's own house rules (brand layouts, fonts), is a warning by default instead of an error, since a deck outside them is still valid OPF. A contract that sets `severity: "error"`, or `--fail-on warning`, keeps the stricter result. Errors are for invalid OPF only: design, style and brand findings warn or inform (#1962).
