---
type: added
packages: [opf, cli, render, pptx, odp, editor, mcp]
---
3D models: a slide or a block takes a `model`, a `.glb` file that the viewer can turn ([docs/content-payloads.md](https://github.com/OpenPresentation/opf/blob/main/docs/content-payloads.md#3d-model)).
- `view` sets the side (`turn`, `tilt`), how close the camera is (`zoom`) and the part it looks at (`at`). Two slides in a row with the same model make the camera fly from one view to the other.
- `labels` pin names to parts, and `apart` takes the model apart when the slide starts (`"auto"`) or on a click (`"click"`).
- The web page of `opf convert` shows the model live. The web player and the editor do with the option `models: () => import("@openpresentation/opf-render/live-models")`.
- PowerPoint gets a real 3D model that turns by hand, with Morph between slides, and import gives the block back with what was changed there.
- PDF, PNG, SVG, `.odp` and thumbnails get a still picture of the model with its labels, drawn from the file.
- New warning `opf/model-file-type`: the file is another kind of 3D file than `.glb`.
