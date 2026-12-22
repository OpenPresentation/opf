# The raster engine is resvg-napi, and the goldens hash pixels

Three changes, in this order:

1. The baselines hash the decoded pixels of each slide (`format: pixels-sha256`, `svg-pixels-sha256` for the templates) in place of the PNG file. The two engines pack the same pixels into different files, so file hashes would have moved for every slide.
2. `resvg-napi` 0.15.2 (resvg 0.50) replaces `@resvg/resvg-js` 2.6.2 (resvg 0.34).
3. An SVG picture with text stays vector instead of being drawn to a bitmap first. This moves slides 2 and 4 of `technical/variable-translations.opf.json`: the picture's text is smoother, in the same place.

Both engines drew the 2,080 slides of the corpus on Linux at the golden scale (0.25). With changes 1 and 2, no slide changed size and 82 have at least one different pixel; in 26 of them no channel moves by more than 2 of 255. The largest changes are in `technical/shape-effects.opf.json` slides 2 to 4 (blurred shadows and soft edges), at most 253 pixels of a slide with a change above 16 of 255.

Of the 849 template slides, 149 move, all with a picture that is drawn at another size than its own; their SVG is unchanged. At full size at most 0.005% of a slide's color values change by more than 16 of 255.
