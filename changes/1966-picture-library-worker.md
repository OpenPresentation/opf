---
type: fixed
packages: [editor]
---
The source pane's worker also runs when a host registers a picture library with a loader function. Before, sending it to the worker failed and the text was checked on the page's own thread.
