---
type: added
packages: [opf, render, pptx, editor]
---
A chart can fix where its value axis starts and ends: `axes: { value: { min: 0, max: 30 } }`, on the secondary axis of a combo chart and on both axes of scatter and bubble charts too. An axis never cuts off its data: an end that would hide a value is not used, and the validator says so. The ends survive a PowerPoint round trip, and the editor's chart options have a field for each.
