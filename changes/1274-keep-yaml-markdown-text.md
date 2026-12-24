---
type: fixed
packages: [editor]
---

An edit made on the slide, in the design controls or by a tool no longer rewrites a YAML or Markdown deck in the source pane. In YAML only the lines that changed are written, so comments, blank lines, key order and quoting stay. In Markdown the slides that did not change, the separators and the front matter keep their text. Undo and Redo bring the exact text back. A comment goes only when the entry it belongs to goes, and the pane then says so. (#1274)
