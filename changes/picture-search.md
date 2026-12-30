---
type: added
packages: [mcp]
---
Agents can find a picture for a slide by words: a host that passes `searchPictures` to the MCP server offers the tool `search_pictures` ([docs](https://github.com/OpenPresentation/opf/blob/main/docs/mcp.md#picture-search-search_pictures)). `galleryPictureSearch()` searches the photos, graphics, maps, flags, logos and other pictures of opf.gallery. Each result gives the value to write in the deck and what the picture's license asks for. The local server (`opf mcp`) does not offer it and still fetches nothing.
