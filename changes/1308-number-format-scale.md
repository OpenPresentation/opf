---
type: fixed
packages: [opf]
---

**Commas at the end of a number format are reported.** In Excel `0.0,,"M"` shows 1284500 as 1.3M; OPF does not scale a number by its format and drew `1284500.0,,M` without a word. `opf validate` now warns with `opf/number-format-scale` in a table, chart, dataset or metric, and with `opf/variable-format` for a variable. The shapes guide also says that connectors do not route around other shapes (#1308).
