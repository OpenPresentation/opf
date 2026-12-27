---
type: fixed
packages: [opf, cli, mcp]
---
`opf validate` reports a text that names a built-in variable that does not exist (`{{speaker.foo}}`), or a required variable with no value, as a finding with its line. Before, the command stopped with an internal error and no report.
