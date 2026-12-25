---
type: added
packages: [opf, cli, render]
---
opf#1865: `convert` writes a deck as a video (`deck.mp4`): every slide for the time the deck sets, with its clips, their sound and captions, and its transitions. A slide that waits for a click gets `clickSeconds` (`--click-seconds`, default 5). It is recorded with a Chrome or Edge that is installed on the computer, so nothing else has to be installed. `recordVideo` of `@openpresentation/opf-render/video` records in a web page, `toVideo` of `/video-node` from Node.
