---
type: changed
packages: [opf, render, pptx, editor, gallery, mcp]
---
The opener keys of the unreleased 0.38 title keys take PowerPoint's word, title slide (breaking, no alias, none of them was released): a layout record's flag `opener: true` is `titleSlide: true`, `design.opener` is `design.titleSlide` (the deck's, the theme's, a layout record's and a slide's, with `design.titleSlide.title` and `design.titleSlide.subtitle`), the schema definitions `OpenerStyle` and `OpenerTitleStyle` are `TitleSlideStyle` and `TitleSlideTitleStyle`, the core export `isOpenerLayout` is `isTitleSlideLayout`, the finding `opf/opener-style-ignored` is `opf/title-slide-style-ignored`, and the editor's design options `opener.title.align` and `opener.title.fontSize` are `titleSlide.title.align` and `titleSlide.title.fontSize`. Nothing draws differently: the example corpus renders to the same bytes. No `opf fix` rule moves the old keys, because no released version had them.
