---
type: changed
packages: [editor]
---
The Studio opens no popups over the page (#1963). Keyboard shortcuts, "Insert a video", a section's name, the agent handoff and the picture finder stand in the side panel, and the question about unsaved layout changes stands in the layout's own bar. The crop tool stays in the slide's area on a small screen. Parts mounted on their own keep their dialogs; `createSlideManager` and `createExportMenu` take `openPanel(element, onClose)` and `createCanvasEditor` takes `cropArea` to do the same.
