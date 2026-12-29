---
type: added
packages: [opf, cli, pptx]
---
Locks ([#1434](https://github.com/OpenPresentation/opf/issues/1434)): `"locked": true` on the deck, a slide or a block keeps it as it is, except for its variables; `"design"` lets people change the words but not the look; `false` opens a part inside a locked one ([docs/locks.md](https://github.com/OpenPresentation/opf/blob/main/docs/locks.md)).
- A locked slide or block cannot be deleted or moved. `opf edit` and `edit` refuse a patch that changes a locked part, say why and write nothing; `--unlock` (`unlock: true`) applies it.
- New: `checkLocks(document, patch)` returns the first refused change with its path and reason, `lockAt` the lock that holds at a path, and `hasLocks`.
- PowerPoint files carry the locks as PowerPoint's own object locks, and an import gives `locked` back.
