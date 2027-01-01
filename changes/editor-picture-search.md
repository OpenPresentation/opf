---
type: added
packages: [editor]
---
People can search for a picture where they add content. With `canvas: { pictureSearch: galleryPictureSearch() }` (`@openpresentation/opf-editor/picture-search`), Add content, Image has a search over the free pictures of opf.gallery, or over a service of your own. A click copies the picture into the deck with its source and license. Without the option the editor asks nobody. Content that needs a font which is still loading is now added once the font is there; before, the first click did nothing.
