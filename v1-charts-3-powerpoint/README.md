# Icon charts in PowerPoint for Windows, third trial deck

Input: `v1-chart-table-trials/built/charts3/charts-3.pptx` at 406e181be75f72b9e8868d4b213d02cb064614ee (sha256 eb6f85a5...7578).
PowerPoint 16.0 build 20625. Evidence only, never merged.

- `slides-pdf/`: the pages of PowerPoint's PDF export. `slides-png/`: PowerPoint's own PNG export at 2560x1440.
- `compare/`: OPF preview on the left, PowerPoint's PDF on the right.
- `trials/slide7-trial.png`: slide 7 as shipped and with a tall picture. `trials/shared-picture.png`: when a picture breaks in the PDF.
- `trials/measured-slides.txt`: measurements in slide px (1280x720). `trials/sizes-*.txt`: the picture-size trials.
  In `sizes-last.txt`, slide 6 of `min24` and `min32` was changed to 80 icons, so its "BAD" is only the script expecting 50.
  In `measured-slides.txt`, the PNG rows of slide 7 count two digits of the value as icons; the export draws about 98.5.
