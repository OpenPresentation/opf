---
type: changed
packages: [render]
---

Typing on a slide lays it out one time less. The browser font check composed an edited slide twice, once with estimated and once with real text widths; when the real widths ask only for fonts the page already holds, the estimate is now skipped. The fonts it asks for are unchanged.
