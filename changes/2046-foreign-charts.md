---
type: fixed
packages: [pptx]
---
opf#2046: the import keeps the numbers of PowerPoint charts OPF has no type for, and says what changed. A high-low-close stock chart no longer stops the whole file from opening (it imports as lines), a stock chart with volume keeps its prices (columns with lines), and a surface chart imports as lines instead of a placeholder. Scatter charts with smooth lines keep their lines, drawn straight. A 100% stacked line, a pie of pie, a 3-D chart, a trendline, a logarithmic axis, a data table and drop lines are reported when they change or go, and so is a series in a combination OPF cannot show. A chart whose settings are not valid OPF imports as a plain chart of the same values. A series whose numbers have a format, such as `0%`, keeps its look on import: a line without markers, a dashed or smooth line, square markers.
