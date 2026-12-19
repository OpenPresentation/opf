---
type: fixed
packages: [pptx]
---
Chart text in the PowerPoint export follows a theme font change. Every chart text element (axes, data labels, legends, titles; classic charts, chartex charts and their style parts) named the deck's body font, so after Design > Variants > Fonts the chart labels kept the old font while the rest of the slide changed. They now name the theme's body font (`+mn-lt`, with `+mn-ea` and `+mn-cs` where the East Asian and complex-script slots repeated it), as PowerPoint's own charts do. The look of the exported deck and its import are unchanged; the typeface inventory resolves a chart's references against the theme of its slide.
