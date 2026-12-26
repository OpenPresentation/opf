---
type: changed
packages: [editor, render]
---
opf#1865: the editor presents with the web viewer's slideshow, so a deck looks and behaves the same in both: clips, the view switch, slide timing and transitions, the overview of all slides, the laser pointer, the pen and the speaker view. An edit while presenting is drawn at once. The controls and the counter ("3 / 12") are the viewer's; `createPresenter` keeps its API and takes `baseUrl` for relative addresses. Hosts with their own dialog can use the new `mountShow` of `@openpresentation/opf-render/player`. In the viewer, a link to a hidden slide now opens it, as in PowerPoint.
