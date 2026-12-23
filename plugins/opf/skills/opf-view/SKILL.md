---
name: opf-view
description: Show a slide deck in the OPF viewer when the user asks to see, preview, open, present, edit or export a deck, slides or a presentation (PowerPoint, PDF, PNG), or says yes when you offer to show one.
license: MIT
---

# Show an OPF deck in the conversation

The OPF connector (the `opf` MCP server this plugin adds) opens decks in the OPF viewer, an app drawn inside the conversation. The viewer shows the slides (Preview), the deck's text (Source) or both, lets the user edit the deck, and exports PowerPoint, PDF and PNG from its Export menu.

Calling `show_deck` or `open_editor` sends the deck to the connector, so open the viewer only when the user asks for it: to see, preview, present, edit or export a deck. After you write or change a deck without such a request, offer to show it in one line and wait for the answer.

## Show a deck

1. Write the deck as OPF JSON. Use `opf-create` for content, `opf-layout` for arrangement and `opf-catalog` for themes and layouts.
2. Call `validate_deck` with the deck as `document`. Fix every error, then the warnings you can fix without changing what the user asked for. Repeat until it reports no errors.
3. When the user has asked to see the deck, call `show_deck` with the deck as `document`. Keep the deck's `name` the same across versions, so a later call for the same deck replaces this viewer instead of opening a second one. Pass `view: "source"` or `view: "both"` only when the user asks to see the JSON.
4. Reply in one or two lines: what the deck covers and that the user can edit it in the viewer or export it from the Export menu. Do not paste the deck JSON into the reply unless the user asks for it.

When the user asks to start from an example or an empty deck, call `open_editor` (with `example` set to a slug from `list_examples`, or with a `title`).

## Change a deck that is already open

When the client offers the viewer's own tools (`read_deck`, `select_slide`, `edit_deck`), change the open deck in place when the user asks for a change:

1. Call `read_deck`. It returns the deck as the user sees it, including their own edits, and its revision.
2. Call `edit_deck` with that revision and the change. If it reports a newer revision, read again and retry.

Send a new `show_deck` only for a new deck or a change to most of the slides. The user's edits in the viewer come back to you as context: continue from that version, not from the deck you first wrote.

## Export

Exports happen in the viewer, on the user's device: PowerPoint (`.pptx`), PDF, SVG and PNG from the Export menu. When the user asks for a file, point them to that menu in one line. If the viewer cannot save files on their device, or they need the file outside the conversation, give the deck as a `.opf.json` file and say that the [OPF playground](https://www.openpresentation.org/playground) opens it and exports PowerPoint.

## When something does not work

- **The OPF tools are not available.** The connector is not connected. Say so in one line: the user connects it once from this plugin's page in their app's settings, with no sign-in. Until then, write the deck and give it as a `.opf.json` file.
- **The viewer does not open** (the client does not draw apps, such as a terminal). `show_deck` still returns the slide titles and validation findings as text. Report them, give the deck as a `.opf.json` file, and mention that the viewer opens in a conversation on the web, desktop or mobile apps.
- **`show_deck` reports findings for a valid-looking deck.** The hosted server checks against the OPF version it runs; a deck that uses a newer feature gets a finding there. Say which field it names and offer to remove that feature.
- **An export fails or looks wrong.** Ask which format and what is wrong, check the deck with `validate_deck`, and use `opf-export` for fonts, images and PowerPoint fidelity.
- **A very large deck.** Images embedded as data can make a tool result too large for the viewer to load. Link images by `https://` URL instead of embedding them where you can.
