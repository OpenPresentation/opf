---
type: changed
packages: [opf, render, pptx, editor]
native: [technical/portrait-slides#1, technical/portrait-slides#3, technical/portrait-slides#5, technical/portrait-slides#8]
---
Output-changing for slides taller than they are wide (`9:16`, `4:5`, custom sizes); slides as wide as they are tall, or wider, draw as before. What a layout sets side by side now stacks at the full width of the slide: a cover's picture goes over its title, text goes under its picture or chart, and columns, steps and figures run down the slide with each step's number beside it. Lone pictures, timelines, trees, pyramids and charts use the height of the slide instead of sitting small or at the top. Slides without a layout are composed the same way. New example deck: `portrait-slides`.
