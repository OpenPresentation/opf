---
type: changed
packages: [opf, render, pptx]
---
Slides with little text use their space better ([#1412](https://github.com/OpenPresentation/opf/issues/1412)): two or three one-line texts stand under each other instead of side by side, four or more short texts or lists in a row sit in the middle of the slide instead of right under the title, and a short text or list beside a quote is drawn larger. A slide with its own `composition.mode`, `columns`, `weights` or `gap` keeps its columns. The rich text guide says that a run's `fontSize` does not grow with a short body ([#1301](https://github.com/OpenPresentation/opf/issues/1301)).
