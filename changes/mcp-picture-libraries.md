---
type: added
packages: [mcp]
---
The deck viewer draws the pictures of libraries a deck names (`"image": "opf-maps:us-states"`), in the preview and in every export. A server registers libraries with `sources.pictureLibraries`; the viewer reads each picture through the new app-only tool `read_picture`, which takes a picture's name and never an address. `validate_deck`, `show_deck` and the viewer report a name no library has, with the nearest names. `deckApp.readPicture` replaces how the server reads a picture's file (default: `fetch`, no redirects, at most 8 MB). `opf-mcp` registers no library, so nothing changes there.
