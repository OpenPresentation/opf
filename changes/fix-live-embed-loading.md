---
type: fixed
packages: [render, editor]
---
Live embeds load eagerly so a frame hidden until its page loads cannot stall waiting for visibility. The static preview stays visible until the page loads; the sandbox and referrer policy are unchanged.
