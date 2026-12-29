---
type: added
packages: [editor]
---
Parts for apps that embed the editor (#1964):
- `createDeckLink` and `readDeckLink` (`@openpresentation/opf-editor/deck-link`) put a small deck in a link and read it back; the deck stays in the browser.
- `valueOrigins` (`@openpresentation/opf-editor/value-origin`) says whether a design value comes from the slide, its layout, the deck or the theme.
- The `assetStore` option plugs in an app's own pictures: `upload` keeps a file, `search` lists pictures to choose from. Studio then opens a picture finder in the side panel for Insert and for the new "Replace picture" command, which also works without a store by keeping the upload in the deck.
- `createObjectForm` (`@openpresentation/opf-editor/object-form`) makes a plain form for any object of a deck from the schema, and `createDeckDetails` or the `deckDetailsPanel` Studio tab (`@openpresentation/opf-editor/deck-details`) shows a deck's audience, speakers and brand.
