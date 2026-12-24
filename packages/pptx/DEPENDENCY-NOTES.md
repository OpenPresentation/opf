# Dependency notes

## Coordinated `@openpresentation/opf` pin

PPTX 0.11.4 depends on published [`@openpresentation/opf@^0.11.3`](https://www.npmjs.com/package/@openpresentation/opf) (reference layer: ColorRef, document `variables`, exported `resolveColorRef()`). The optional renderer peer is [`@openpresentation/opf-render@^0.11.0`](https://www.npmjs.com/package/@openpresentation/opf-render) so editor 0.10.0 + render 0.11.0 + pptx 0.11.0 install together. CI checks out OPF [`b8a1faf`](https://github.com/OpenPresentation/opf/commit/b8a1faf24203635bd36b09ea19f44bcd53781f16) (`opf-v0.11.0`) for coordinated source linking. Named content colors resolve through core `resolveColorRef()`; eight-digit hex alpha stays a local export concern because core `normalizeHexColor` drops the alpha byte. The deck color scheme is written as the theme `clrScheme`, and named slot and role colors (text, table cells and borders, hyperlinks, backgrounds) are written as `schemeClr` where the deck theme holds exactly that color; card, timeline and media colors, literal hex, variables, translucent colors and slide-override colors stay literal `srgbClr`.

## PptxGenJS

OPF writes the PowerPoint package itself since 0.38.1 and ships no third-party code. `src/package-writer.js` receives the slides' objects and writes the package: slides, relationships, media and notes, with the properties, presentation, theme, master and layout parts of `src/package-parts.js`. Each kind of object has its own writer: classic charts and their workbooks `src/chart-writer.js` and `src/chart-workbook-writer.js`, tables `src/table-writer.js`, shapes and text boxes `src/shape-writer.js`, pictures `src/picture-writer.js`, and the text in all of them `src/text-writer.js`. An option or value that a writer does not know is an error with the reason, never an object left out.

Before, the package was written by [PptxGenJS](https://github.com/gitbrent/PptxGenJS) (4.0.1 from 0.5.1 to 0.12.x) and its fork [pptxgenjs-plus](https://github.com/lofcz/pptxgenjs-plus) 4.3.4 (0.13.0 to 0.38.0), shipped in `vendor/pptxgenjs`; [docs/pptxgenjs-plus-migration.md](docs/pptxgenjs-plus-migration.md) describes that time. The writers' XML is adapted from it, so that exported files stay the same and the rewrites in `src/index.js` find the text they expect. Its license:

```text
The MIT License (MIT)

Copyright (c) 2015-2022 Brent Ely
Copyright (c) 2026 lofcz

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

`pptxgenjs-plus` 4.3.4 is still a development dependency, for two uses. The import tests read decks that it writes. And `node scripts/compare-writers.mjs` exports every deck in `examples/` with OPF's writer and with PptxGenJS in its place (`scripts/pptxgenjs-package.mjs`, which also holds the corrections that every export made to PptxGenJS's files) and fails on any difference; `test/chart-writer.mjs`, `test/table-writer.mjs`, `test/shape-writer.mjs`, `test/picture-writer.mjs` and `test/package-writer.mjs` do the same on a small set of decks. Four differences are corrections, which those tests cover: a blank category name keeps its row in a chart's workbook; the colors of a chart with more slices or series than the palette start again in order, not at random; margins under a point are not read as inches; and a position 100 inches or more off the slide is not read as EMU (no exported file shows it: `src/shape-blocks.js` writes the position of a shape anyway).

`npm test` requires image-size to be absent, then blocks both ESM and CommonJS loading before running the full model suite and checking image-byte preservation for data URIs, local paths and host-resolved bytes. OPF supplies image geometry itself: it reads bounded PNG/JPEG/GIF/WebP dimension headers and inline JPEG EXIF orientation, and does not decode pixels.

## officeParser (`fromOdp`)

`src/odp-read.js` is adapted from [officeParser](https://github.com/harshankur/officeParser) 8.9.0 (commit [`3c536376`](https://github.com/harshankur/officeParser/commit/3c536376ca7f32a458b5644608dda0b80b3bfd47), MIT). It is not vendored: the parts `fromOdp` needs were rewritten as plain JavaScript on `Uint8Array` with the package's own ZIP reader (`src/input-safety.js`) and `@rgrove/parse-xml` (already a dependency), so officeParser, `@xmldom/xmldom` and Node's `Buffer` are not dependencies. Taken over: the style lookup through parent styles and the run formatting of `style:text-properties` (`OpenOfficeParser.ts`), lengths in points (`officeGenUtils.ts`), a shape's box, rotation, fill, line and preset (`placeOdpShape`, `shapeNames.ts`), the slide background, hidden slides and notes without the notes page's slide number, and the embedded chart's data table, title and type (`chartUtils.ts`). officeParser was chosen after a comparison of the MIT readers on 181 `.odp` files (99% of the words read, fonts and chart data kept); `@office-open/odp` rejected most LibreOffice files and `odf.js` read about two thirds of the words. Its license:

```text
MIT License

Copyright (c) 2019 Harsh Ankur

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Compatible raster decoding

Sharp 0.35.6 (Apache-2.0) is pinned for Node-only WebP-to-PNG conversion and loads lazily only when conversion is needed. Its platform packages include libvips and codec licenses; retain the upstream license files distributed by npm. This package requires Node 24 and normal optional-platform dependency installation. Browser builds use the browser's decoder/canvas and a conditional package import; a bundling check rejects Sharp or the Node adapter in browser output. Ordinary/preserved image exports are tested with Sharp loading blocked.

The candidate's complete npm audit reports no known vulnerabilities in the installed graph. The browser bundler esbuild 0.28.2 and Playwright are development-only. No hosted service, paid API or telemetry was added.

## Repeatable patch comparison

After `pnpm install` at the repository root, run `pnpm test` and `pnpm run test:packed` in this package. The packed check packs this package and its workspace siblings with `pnpm pack`, installs the actual tarballs into a fresh temporary consumer, audits its complete graph, checks shipped upstream hashes/license and exercises editable table export/reimport. The only consumer overrides point the lockstep sibling ranges (`^<version>`, not on the registry while the version is tested) at those tarballs.

Run `pnpm run test:browser` for real browser WebP pixel preservation and rich, conditional and merged/styled table import/preview/export/reimport checks. Local Windows runs use installed Microsoft Edge; other environments first run `npx playwright install --with-deps chromium`. CI and release jobs run the Chromium checks on their built candidate. These assertions cover the named fixtures, not arbitrary Office files.

For a comparison against the preceding release, create a separate empty directory, run `npm init -y` there, then `npm install --ignore-scripts --no-audit --no-fund @openpresentation/opf-pptx@0.5.0`. From this repository run `npm run test:compare-published -- <absolute-consumer-directory> <report.json>`. The script verifies the reference version and registry lockfile integrity, then compares every installed core example's PPTX bytes. The older reference deliberately contains the dependency being removed; it is only a comparison input. Explicit replacement images and fallback fonts make the comparison reproducible. Matching bytes do not establish original-asset fidelity or native viewer equivalence.

RR-81 final 0.19 acceptance uses local core candidate e21c472d88057d9d90cfa507fe91b89063f3f29a and gallery 2 candidate e0a7eee2dfe996e680b34a907cabfe41905e6d99, with renderer 9fbddcb78dbebcb87355922ca92af7d26c24c48d. The gallery is imported directly by the converter. Its final direct dependency declaration and registry lock reconciliation are release gates pending the actual gallery 2 registry release; local linking is not evidence of a published dependency graph. An attempted lock-only install was rejected by automatic approval review because gallery 2 registry reconciliation was explicitly deferred; no interim gallery 1 lock entry was adopted. Packed browser/package-consumer checks against released dependencies remain gated by the existing requiresUnreleasedCore 0.19 contract.
