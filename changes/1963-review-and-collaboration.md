---
type: added
packages: [editor]
---
Review and collaboration for hosts that embed the editor (#1963):
- `session.transact(run)` makes several edits as one undo step and one event.
- `@openpresentation/opf-editor/changes`: `createProposal` suggests changes a person accepts or rejects one by one or all at once, `deckChanges` and `changesSummary` say in plain words what differs between two versions, and `createMerge` brings in another person's version and asks where both changed the same thing. `createChangesPanel` (`./changes-panel`) shows all three.
- The `canEdit` option (and `session.setEditRule`) decides which parts of a deck a person may edit, whichever way the edit is made.
- `createHistoryPanel` and the `historyPanel` Studio tab (`./history-panel`) list every step of the session, go back or forward to one, and compare with or bring back the versions the host has saved.
