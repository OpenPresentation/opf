---
type: added
packages: [opf, render, pptx, cli, editor, mcp]
---
Formulas: a number or text variable can say how it is worked out instead of holding a value, such as `"formula": "{{saved}} / {{stores}}"` ([docs](https://github.com/OpenPresentation/opf/blob/main/docs/templates-and-variables.md#formulas)). It follows whenever a value it reads changes, in the preview, every export and `opf refresh`.
- Math with `+ - * /` and brackets, `round` and `abs`.
- Totals over a column of a table or chart: `sum('regions', 'Saved')`, `average`, `min`, `max` and `count`.
- Words that follow a number: `if({{growth}} < 0, 'down', 'up')`.
- New rules: `opf/variable-formula` (error: it can never be right) and `opf/variable-formula-result` (warning: no answer with these values, or cells left out).
- A deck with a formula needs this version or later: 0.40.0 does not know the key and refuses the file.
