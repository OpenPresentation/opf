# Engine regression corpus (0.37)

The 100 generated gallery decks as `scripts/generate-example-suite.mjs` wrote them until OPF 0.37, byte for byte from commit `a3b80884d`. DD-13 rewrote the generator so the decks in `examples/gallery` follow the design standard (a theme and a layout per slide, nothing else); the old decks vary title alignment, font schemes, furniture, content boxes and title lengths, and the engine tests of `packages/render` and `packages/pptx`, the raster goldens and one native qualification deck were written against them.

`index.mjs` exports `regressionExamples`: core's `examples` with each of these decks in place of the current one (same slug, file and order). Tests import it instead of `@openpresentation/opf/examples` when they need the old variety. The raster golden keys `gallery/<folder>/<slug>.opf.json#<slide>` name these decks; the current generated decks are keyed `generated/<folder>/<slug>.opf.json#<slide>`.

This package is private and never published. Do not regenerate or edit the decks.
