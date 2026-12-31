# Locks

Lock the parts of a deck that must stay as they are, such as the terms of an offer, and leave the rest open.

```json
{
  "variables": { "client": { "type": "text", "value": "Globex" } },
  "slides": [
    { "title": "Offer for {{client}}", "locked": "design" },
    { "title": "Terms", "locked": true, "blocks": [{ "text": "{{client}} pays within 30 days." }] },
    { "title": "Next steps", "list": ["Sign", "Start"] }
  ]
}
```

| `locked` | What people can change |
| --- | --- |
| `true` | Nothing but the values of the variables, so `{{client}}` can always be filled in |
| `"design"` | The words and numbers. Not the look, the kind of content or its place |
| `false` | Everything, inside a part that is locked |

It goes on the deck, a slide or a block. A group's lock covers everything in it. The nearest setting counts: block, group, slide, deck.

## What a lock does

- A locked slide or block cannot be deleted or moved. Other slides can still be added, deleted or moved around it.
- In a locked deck no slide is added, deleted or moved, and the design stays. `"locked": false` on a slide opens that slide's content.
- Comments, variables and the record of where a deck came from are never locked.
- A lock covers what is written in the slide. A new theme for the whole deck still changes how a locked slide looks, unless the deck is locked.
- Adding a lock is always allowed on an open part. Taking one away is a step of its own.

A lock tells tools what to refuse. It is not security: anyone can take `locked` out of the file, so a service that needs real
protection checks edits on its own side with `checkLocks`.

## Who refuses

The editor, the command line and agents refuse a change to a locked part and say why. In the editor's Studio, the padlock in the Design panel locks and unlocks what is selected.

```text
$ opf edit offer.opf.json --patch patch.json -i
Slide 2 is locked: only its variables can be filled in. Nothing was written. Use --unlock to change it anyway.
```

`--unlock` applies the patch for that one edit and leaves the locks in the file.

`opf fill`, `opf convert`, `opf embed`, `opf format` and `opf fix` are not edits of the content and work on a locked deck.

## In PowerPoint

An exported file carries the locks. PowerPoint then refuses to move, resize or restyle a locked object, and with `true` to type in it.
PowerPoint has no lock for a whole slide, so there a locked slide can be deleted, and the cells of a table and the data of a chart
can be changed. Import gives `locked` back on the deck, its slides and its blocks. A PowerPoint template that keeps its slides carries them the same way. Marp, Slidev and reveal.js files keep `locked` as data, so
it comes back when OPF opens the file, but those tools do not enforce it. PDF, pictures, web pages and video have no locks
([what each format keeps](export-formats.md)).

A LibreOffice file carries the locks as LibreOffice's own protection of position, size and content, and opening it gives `locked` back. LibreOffice drops
the protection of the content when it saves, so `true` then comes back as `"design"`.

A Keynote `.keyx` file marks locked objects too, and opening it in OPF gives `locked` back. Keynote itself ignores the marks and opens every object
unlocked, and a lock on the design alone has none.

## In code

```js
import { checkLocks, edit, lockAt, lockRefusal } from '@openpresentation/opf';

const refusal = checkLocks(deck, patch); // or the edited deck
// { path: "/slides/1/title", lockedBy: "/slides/1", lock: true, change: "change", message: "Slide 2 is locked: ..." }

lockAt(deck, '/slides/1/blocks/0');      // { lock: true, lockedBy: "/slides/1" }
lockRefusal(deck, '/slides/1', 'remove'); // for a control that switches itself off: 'change', 'add', 'remove' or 'move'
edit(deck, patch);                       // throws OPFLockError with the same refusal
edit(deck, patch, { unlock: true });     // applies it
```

`change` is `change`, `remove`, `move`, `add` or `unlock` (the patch changes the lock itself).
