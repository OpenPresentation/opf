---
type: added
packages: [editor]
---
Review comments in the editor (#1963):
- The `commentsPanel` Studio tab (`./comments-panel`) lists the comments of a deck slide by slide, to read, write, answer, resolve and delete, and marks each part of the slide that has open ones. `createCommentsPanel` mounts the panel anywhere.
- In every session, the comment of a deleted block moves to its slide, and the comments of a deleted slide go with it, in the same undo step.
- `session.assignIds()` also gives comments and replies the ids they are missing.
- A host panel's `mount` gets a third argument with the element the slide is drawn in and `show()`, which brings its tab to the front.
