---
type: changed
packages: [pptx]
---
`fromPptx` keeps what the slide master and layouts draw behind the content (bars, logos, pictures, fixed words) as `design.decoration`, the fill and line of a placeholder as a shape behind its text, and shapes that are filled with the slide background. A picture background of a slide that keeps its arrangement takes no scrim. A slide whose colors come from its layout, and a slide background in a second color of the theme on a dark slide, import with the colors PowerPoint shows. A shape in one of PowerPoint's outlined styles (a white box with a colored line) keeps its white fill and its line color, instead of the accent fill.
