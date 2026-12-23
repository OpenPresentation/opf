---
type: fixed
packages: [editor]
---
A title opened for editing before its slide is drawn is now edited on the slide. Adding a slide whose fonts were still loading, or calling `beginEdit(path)` that early, opened the "Edit title" panel over the slide; the canvas now waits until the slide is drawn, then opens the text in place.
