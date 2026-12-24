---
type: fixed
packages: [pptx]
---
opf#1563 (output-changing for PowerPoint files with these charts): a combo chart with its legend at the side shows every series name in PowerPoint. The box was too narrow for the wider keys PowerPoint draws in a combo chart, so a name could break over two lines and the next one be left out.
