---
type: changed
packages: [pptx, opf]
---
`fromPptx` keeps the arrangement of slides whose text lies over other content. Text over a picture, chart, table or other text, and small labels the grid has no room for, become overlay shapes without fill or line at the same place and size; a picture that covers the slide behind everything becomes the slide's background. Of pictures that overlap each other or a list, the smallest become pictures placed on the slide. Only slides whose charts, tables or lists overlap each other still take a standard layout and report `arrangement-not-kept`. Lists keep the size of their text: `composition.maxFontSizePx` carries it, a frame lower than its text grows into the free room around it, and blank entries take the room they have in PowerPoint. The text of shapes on a slide that keeps its arrangement keeps its font sizes.
