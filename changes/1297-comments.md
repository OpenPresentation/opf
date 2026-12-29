---
type: added
packages: [opf, cli, pptx]
---
Comments ([#1297](https://github.com/OpenPresentation/opf/issues/1297)): a deck carries the review notes of the people who work on it, in one top-level `comments` list ([docs/comments.md](https://github.com/OpenPresentation/opf/blob/main/docs/comments.md)).
- A comment has an `author` and `text`, and optionally an `id`, an `email`, a `created` date, `replies` and `resolved`. It is about a `block`, a `slide` or, with neither, the whole deck. Naming both is an error, and a target the deck does not have is the warning `opf/comment-target-unknown`.
- `locateComments` finds what each comment is about, and `moveComments` keeps them in place after an edit: the comments of a deleted block move to its slide.
- Exports leave comments out. `opf convert deck.opf.json deck.pptx --comments` (`comments: true` in code) writes them as PowerPoint comments with their replies; without it the export says how many it left out (`comments-omitted`).
- Importing a PowerPoint file reads its comments, in the current form and the older one.
