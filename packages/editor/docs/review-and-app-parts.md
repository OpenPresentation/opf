# Review, collaboration and parts for apps

What an app that embeds the editor can use beside it. Each part is its own import and works on an editor session (`editor.session`, or `createEditorSession(deck)`).

## Several edits as one

```js
session.transact((session) => {
  session.set("/slides/0/title", "Sales grew 14%");
  session.applyPatch([{ op: "remove", path: "/slides/3" }]);
}, { label: "Tidy up" });
```

One undo step and one event. The deck is checked once, at the end; an error takes everything back. `run` may not `await`.

## Decide what a person may edit

```js
createOpfEditor(element, {
  document,
  canEdit: (path, { slide }) => (slide?.id === "legal" ? "The legal slide is written by the legal team." : true),
});
session.setEditRule(null); // everything may be edited again
```

The rule holds for typing, dragging, menus, the source and patches from code. The controls for a refused part are off, with the sentence as their tip. The rule helps people; a server that stores the deck must check what it receives itself. An edit of the app's own passes `{ unrestricted: true }` as its meta.

### Locks

A deck can carry its own rule: [`locked`](../../../docs/locks.md) on the deck, a slide or a block. The editor follows it without any setup, the same way as `canEdit`. In the Studio people set and remove it with the padlock beside the name of what is selected, or from the right-click menu; a padlock in the layers and a badge on the slide card show what is locked.

```js
session.setLock("/slides/1", true);      // or "design", false (open inside a locked part), undefined (no lock of its own)
session.lockAt("/slides/1/blocks/0");    // { lock: true, lockedBy: "/slides/1" }
```

- Unlocking is an undo step of its own. Undo takes back a person's own steps, also on a part they locked afterwards.
- Edits from elsewhere (`origin: "remote"`) are not refused: the server that passes them on checks them with `checkLocks`.
- To keep some people from unlocking, refuse the path in `canEdit`: `(path) => !path.endsWith("/locked") || "Only the author can unlock this."`

## Suggested changes, comparison and merging

```js
import { createProposal, createMerge, deckChanges, changesSummary } from "@openpresentation/opf-editor/changes";
import { createChangesPanel } from "@openpresentation/opf-editor/changes-panel";

const panel = createChangesPanel(element, { editor: session, goToSlide: (index) => editor.goTo(index) });
panel.showProposal(createProposal(session, { document: suggested, title: "Shorter titles", author: "Dana" }));
panel.showComparison({ before: lastWeek, title: "Since last week" });
panel.showMerge(createMerge(session, { base, theirs }));
```

- **Suggestions.** Nothing changes until the person accepts, one by one or all at once. Each decision can be undone. `proposal.update({ document })` replaces a suggestion that is still being written.
- **Comparison.** `changesSummary(deckChanges(before, after))` gives the summary alone: "2 slides added and 1 slide edited."
- **Merging.** `base` is the version both copies grew out of. What only one person changed goes in; where both changed the same thing, the person picks. Two different kinds of content in one block are one such pick, and the whole merge is one undo step.

Slides and blocks are followed by their `id`, so a moved slide is a move and not a rewrite.

## History

```js
import { historyPanel } from "@openpresentation/opf-editor/history-panel";

createOpfEditor(element, {
  document, layout: "studio",
  studio: { hostPanels: [historyPanel({ versions: { list: () => api.versions(), load: (id) => api.version(id), save: (deck) => api.save(deck) } })] },
});
```

The tab lists every step of the session. A click goes back or forward to one. `versions` is optional and adds the versions the app has stored, each to compare or bring back; the panel stores nothing itself. `createHistoryPanel(element, { editor: session })` mounts it anywhere.

## Comments

```js
import { commentsPanel } from "@openpresentation/opf-editor/comments-panel";

createOpfEditor(element, {
  document, layout: "studio",
  studio: { hostPanels: [commentsPanel({ author: { name: "Dana Reyes" } })] },
});
```

The tab lists the [review comments](../../../docs/comments.md) of the deck, slide by slide, and people write, answer, resolve and delete them there. Each part of the slide with open comments has a marker that opens them. Without `author` the panel asks for a name. An `email` in `author` is written into the deck, where everyone who gets the file can read it. `createCommentsPanel(element, { editor: session, author })` mounts the panel anywhere, and `addComment`, `replyToComment`, `resolveComment` and `removeComment` make the same edits from code.

- In every session, a comment follows its block. When the block is deleted, the comment moves to its slide, and the comments of a deleted slide go with it, in the same undo step. Source typed by hand is left as it was typed.
- `session.assignIds()` also gives comments and replies their ids. Call it before a deck is shared, above all for one that came from PowerPoint.
- For people who may comment but not edit: `canEdit: (path) => path.startsWith("/comments") || "You can comment on this deck."`

## Pictures from the app

```js
createOpfEditor(element, {
  document, layout: "studio",
  assetStore: {
    search: async ({ text, cursor, signal }) => ({ items: [{ src, thumbnail, title, alt }], cursor: next }),
    upload: async ({ name, bytes, mediaType }) => ({ src: await api.upload(name, bytes, mediaType) }),
  },
});
```

Insert image and Replace picture then open a finder for these pictures in the place of the right panel. It is not a dialog, so the slide stays usable. Either half may be left out: without `upload`, a file is kept inside the deck.

## Several people, and AI agents, in one deck

The editor takes in other people's edits and shows where everyone is. Your server passes the edits on; the editor talks to no network.

```js
const session = createEditorSession(deck, { idPaths: true, randomIds: true });
const editor = createOpfEditor(element, { session, layout: "studio" });

// Out: every edit of this person, undo and redo included, by id. In: everyone else's.
session.subscribe((event) => { if (event.meta?.origin !== "remote" && event.idPatches?.length) socket.send({ edit: event.idPatches }); });
socket.on("edit", (patches) => session.applyPatch(patches, { origin: "remote" }));
// After a long gap, the whole document from the server: only what differs changes.
socket.on("document", (document) => session.replaceDocument(document, { origin: "remote" }));

// Who is where.
editor.on("presence", (place) => socket.send({ place })); // { at: "/slides/@intro/title", text: { start, end }, pointer: { x, y } }
socket.on("people", (list) => editor.setCollaborators(list));
```

- An edit from elsewhere is no undo step. Undo and redo take back only what this person did; where someone else has changed the same place since, their value stays.
- Edits may arrive faster than a slide draws. The document has each one at once and the shown slide follows right away; the slide list, the panels and the check follow in one update, the check once no edit has come for a moment. `editor.whenIdle()` resolves after that update. Pass patches on as they come (`applyPatch`) rather than a new document or `restoreState`, which make the editor look at everything again.
- What this person is typing goes on when an edit arrives, also when their slide moves. On commit, both edits of one text are kept when they are in different words; where they meet, the text typed last stays.
- `randomIds` keeps two people who add something at the same moment from making the same id. Give a deck its missing ids (`assignIds`) before it is shared.
- A collaborator is `{ id, name, color, kind, owner, status, at, text, pointer, holds }`; the first three are needed. People (`kind: "person"`) are drawn with a pointer, a caret and an outline. Agents (`"agent"`) get a dashed frame around each slide or block they hold and a line saying what they do (`reading`, `editing`, `waiting`, `stuck` or `done`). Dots on the slide cards and bars beside the source show the same. More than five on one slide fold into "+3".
- The server decides the order of edits and checks who may do what: `merge` from `@openpresentation/opf/diff` combines two edits made at the same moment.

## Forms

```js
import { createObjectForm } from "@openpresentation/opf-editor/object-form";
import { deckDetailsPanel } from "@openpresentation/opf-editor/deck-details";

createObjectForm(element, { session, path: "/slides/2/blocks/0/chart", first: ["type", "title"] });
createOpfEditor(element, { document, layout: "studio", studio: { hostPanels: [deckDetailsPanel()] } });
```

`createObjectForm` makes a form for any object of a deck from the schema: labels in words, choices as lists and an example in each field. `deckDetailsPanel` is a Studio tab for the deck's audience, speakers and brand.

## Filled decks

```js
import { automationPanel } from "@openpresentation/opf-editor/automation-panel";
import { createTemplateFill } from "@openpresentation/opf-editor/templates";

createOpfEditor(element, { document, layout: "studio", studio: { hostPanels: [automationPanel()] } });

createTemplateFill(session).refresh(csvText); // the deck's own row, one undo step
```

A filled deck keeps its [variables](../../../docs/templates-and-variables.md). Its slides, layers, slide list and name show the values; a template shows its blanks. A text shows its blanks while it is edited, so they can be moved or removed like any words.

The "Automation" tab lists the deck's variables with the values the slides show, then the ones the deck works out itself: slide numbers, the speaker, the organization, a logo. A row opens to change the value and to go to each place that shows it. "New numbers from a file" reads a CSV, TSV or JSON file; a value you typed over the file's stays (`keep: true`), and a check box gives it back to the file. Edits made on the slides stay. In a template, "Use as a presentation" makes a normal deck once every value is there.

## What strays from the brand

```js
import { brandPanel, checkBrand, fixBrand } from "@openpresentation/opf-editor/brand-panel";

createOpfEditor(element, { document, layout: "studio", studio: { hostPanels: [brandPanel()] } });

const { brand, findings } = checkBrand(session.presentation, { catalogs });
fixBrand(session, findings.filter((finding) => finding.near)); // one undo step
```

The brand is the deck's theme with its colors and fonts, including what that theme [builds on](../../../docs/extends.md). To compare with another one, name it: `brandPanel({ theme: "acme" })`. The tab lists, slide by slide:

- colors written as a number, with the brand color to use instead. One that is already a brand color is listed too, since it stays behind when the brand changes. Colors with transparency are listed without a fix;
- fonts the brand does not have;
- slides with a theme, colors or fonts of their own, and single colors the deck changed in the brand's scheme.

Shadows, picture overlays, color variables, and logos and pictures themselves are not checked.

## Where a value comes from

```js
import { valueOrigin } from "@openpresentation/opf-editor/value-origin";

valueOrigin(session.presentation, 0, "background", { catalogs }); // { value, source: "theme", sourceLabel: "Theme: Aurora", path }
```

## A deck in a link

```js
import { createDeckLink, readDeckLink } from "@openpresentation/opf-editor/deck-link";

const link = await createDeckLink(session.presentation, "https://example.com/view"); // null when the deck is too large
const found = await readDeckLink(location.hash); // { presentation, params } or null
```

The deck sits after the `#`, which browsers do not send to the server. Anyone with the link can read it.

## Diagrams

```js
import { editableDiagram, renameDiagramNode, connectDiagramNodes } from "@openpresentation/opf-editor/diagram-edit";

const next = renameDiagramNode(block.diagram, editableDiagram(block.diagram).nodes[0].id, "Pay the invoice");
```

The Studio edits flowcharts, state diagrams, DOT graphs and PlantUML component, state and use case diagrams on the slide (Enter or a double click). These functions make the same edits from code. Each one changes only the words of the source it is about; a diagram they cannot edit safely is refused with `diagram-text-only`.
