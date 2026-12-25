---
type: added
packages: [pptx, opf, cli]
---
opf#1865: a clip exports to PowerPoint as a native video that plays from inside the file, with its preview, trim, loop and mute, and `design.advance` and `design.transition` become PowerPoint's own slide timing and transitions. Import brings them all back. `convert` and the CLI read MP4 files beside the deck and at https addresses; `toPptx` takes them from the new `clipResolver`. A clip that cannot be read keeps its linked placeholder. PowerPoint shows the first of a slide's `views`. In PowerPoint, a slide with both an autoplaying clip and a timed advance takes a second click to move on early, as it does in a slide made there.
