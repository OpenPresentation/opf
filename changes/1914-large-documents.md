---
type: fixed
packages: [opf, editor]
---
Opening and editing a document with a very large embedded picture no longer blocks the editor for seconds: reading the session's document copies its structure and shares its text ([#1914](https://github.com/OpenPresentation/opf/issues/1914)). A 19 MB document that held the page for 7 seconds now holds it for under 2.
