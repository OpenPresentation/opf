---
type: added
packages: [opf, cli, render, pptx, editor]
---
Bold, italic, color, links, citations and footnotes work in a quote's `attribution`, `role` and `source`, a metric's `label` and `description`, and a timeline's `description` and its events' `what` and `description`. Each takes a string or a list of text runs, as titles and list items do, is drawn and exported that way, and comes back from PowerPoint with its formatting. Conversions and Markdown keep it where the target takes it. A quote whose words carry a color name is again a quote after a PowerPoint round trip; it came back as loose text.
