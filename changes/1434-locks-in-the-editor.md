---
type: added
packages: [editor, opf]
---
Locks in the editor ([#1434](https://github.com/OpenPresentation/opf/issues/1434)): the editor refuses every edit of a locked slide or block, whichever control, shortcut or pasted source makes it, and switches those controls off with the reason as their tip.
- The Studio locks and unlocks the deck, a slide or blocks: a padlock in the Design panel and three commands (`studio.lock`, `studio.lock.design`, `studio.unlock`). The layers and the slide cards show what is locked.
- `session.setLock(path, lock)` and `session.lockAt(path)`; `session.canEdit(path, { change })` also answers for locks.
- Core: `lockRefusal(document, pointer, change)` says whether a control for a part should be off.
