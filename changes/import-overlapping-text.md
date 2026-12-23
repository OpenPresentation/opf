---
type: changed
packages: [pptx, opf]
---
`fromPptx` keeps the arrangement of slides whose text lies over other content. Text over a picture, chart, table or other text, and small labels the grid has no room for, become overlay shapes without fill or line at the same place and size; a picture that covers the slide behind everything becomes the slide's background. Only slides whose pictures, charts, tables or lists overlap each other still take a standard layout and report `arrangement-not-kept`. The text of shapes on a slide that keeps its arrangement keeps its font sizes.
