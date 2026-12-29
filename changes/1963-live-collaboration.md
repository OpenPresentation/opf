---
type: added
packages: [opf, editor]
---
Several people and AI agents can work in one deck through a host's own server (#1963):
- `merge` keeps both edits of one text when they are in different words, with formatting; edits that touch are still one conflict. `mergeText` does the same for a single text.
- `session.applyPatch` and `replaceDocument` with `{ origin: "remote" }` take in someone else's edit without an undo step. Undo and redo then take back only the person's own work, and what is being typed goes on.
- `editor.setCollaborators(list)` shows who is where on the slide, the slide cards and the source: people with a pointer and caret, agents with a dashed frame around what they hold and what they are doing. The `presence` event reports this person's own place.
- The session option `randomIds` keeps two people from giving new slides or blocks the same id.
