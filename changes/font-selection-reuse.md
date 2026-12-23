---
type: changed
packages: [render]
---
Exports and previews of text-heavy decks are faster, with identical output. The font registry filtered and sorted every held face each time text was measured; it now keeps each selection until the held faces change. In a local measurement the PowerPoint export of an 11-slide deck took about 40% less time and that of a 62-slide deck about 27% less.
