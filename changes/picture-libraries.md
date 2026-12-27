---
type: added
packages: [opf, cli, pptx, editor]
---
Name a picture of a library as `<library>:<picture>` wherever a deck shows one (`"image": "opf-maps:us-states"`): images, backgrounds, logos, photos and icons. A host registers libraries with `pictureLibraries` on a catalog; `expandPictures` gives a deck the pictures it names, with their descriptions and credits, and `resolvePicture` looks one up. An editor that draws the deck as written passes `remember: true`, so its slides match the export. What the deck writes wins. A name that no library has is `picture-unknown`, with the nearest names. The string form of `background`, and `icon`, also accept plain file paths (`photos/team.jpg`, `/srv/team.jpg`, `C:/Pictures/team.jpg`), as `image` did.
