# PptxGenJS runtime provenance

The workspace pins `pptxgenjs-plus@4.3.4` as a development dependency. Each build verifies the installed ESM file against `UPSTREAM.json` and stages it under the browser mapping below. The npm tarball retains that verified copy. The source checkout tracks the license, hashes and mapping.

## Coordinated `@openpresentation/opf` pin

PPTX 0.11.4 depends on published [`@openpresentation/opf@^0.11.3`](https://www.npmjs.com/package/@openpresentation/opf) (reference layer: ColorRef, document `variables`, exported `resolveColorRef()`). The optional renderer peer is [`@openpresentation/opf-render@^0.11.0`](https://www.npmjs.com/package/@openpresentation/opf-render) so editor 0.10.0 + render 0.11.0 + pptx 0.11.0 install together. CI checks out OPF [`b8a1faf`](https://github.com/OpenPresentation/opf/commit/b8a1faf24203635bd36b09ea19f44bcd53781f16) (`opf-v0.11.0`) for coordinated source linking. Named content colors resolve through core `resolveColorRef()`; eight-digit hex alpha stays a local export concern because core `normalizeHexColor` drops the alpha byte. The deck color scheme is written as the theme `clrScheme`, and named slot and role colors (text, table cells and borders, hyperlinks, backgrounds) are written as `schemeClr` where the deck theme holds exactly that color; card, timeline and media colors, literal hex, variables, translucent colors and slide-override colors stay literal `srgbClr`.

Since RR-17 (opf-pptx#162) the vendored engine is [pptxgenjs-plus](https://github.com/lofcz/pptxgenjs-plus) 4.3.4, the maintained MIT fork of PptxGenJS (same public API and default export): `vendor/pptxgenjs/pptxgen.es.js` is the exact, unmodified `package/dist/pptxgen.es.js` of the npm archive, with its MIT license, the archive's SHA-512 integrity, per-file SHA-256 hashes and the source commit of its npm SLSA provenance (`lofcz/pptxgenjs-plus@ecfa5086`) in `UPSTREAM.json`. Its imports are declared directly and pinned: `@node-projects/jszip` 4.3.0 (replacing `jszip` 3.10.2), `@rgrove/parse-xml` 5.1.0 and `pako` 3.0.2. `@node-projects/jszip` declares `@types/node` as a runtime dependency (type declarations, no code), so it is installed too. opf-pptx's own package reading and writing stays on `fflate`. Every output change and how it was measured is in [docs/pptxgenjs-plus-migration.md](docs/pptxgenjs-plus-migration.md); `src/vendor-compat.js` keeps the PptxGenJS 4.0.1 output where opf-pptx's contracts need it.

The unreleased 0.34 dependency update selects parse-xml 5.1.0 for its DTD internal-subset boundary correction. Only the direct production dependency changes; the vendored engine and upstream provenance hashes stay byte-exact. PPTX input still rejects DTDs, and malformed markup remains an error. See [the source review and qualification gates](../../docs/handoff/2026-11-10/dependency-integration/README.md).

The engine is being replaced part by part. Column, bar, line and area charts, alone or combined on one or two pairs of axes (one category level), and their workbooks are written by `src/chart-writer.js` and `src/chart-workbook-writer.js`; the engine still places the chart frame and writes a stand-in part, which `attachOwnChart` replaces. A chart those files do not cover stays with the engine as a whole. `node scripts/compare-chart-writer.mjs` exports every deck in `examples/` with both writers, fails on any difference and counts the charts the engine still writes, with the reason for each. `test/chart-writer.mjs` checks the same on a small set of decks.

Browser builds of the engine's ZIP dependency (RR-20, 0.13.1): `@node-projects/jszip` 4.3.0's `lib/support.js` probes `require("readable-stream")` inside try/catch. Node ESM has no `require`, so the probe always fails there, but bundlers follow the literal: when the consumer's tree holds readable-stream 2 (for example through jszip 3, as in opf-editor's packed consumer), esbuild bundles it and fails on `events` and `buffer`, and Turbopack pulls it in with Node polyfills. `vendor/jszip/index-min.js` is the exact, unmodified `package/lib/index-min.js` of the pinned npm archive (the package's own prepublish bundle of `lib/`, which esbuild 0.28.2 reproduces byte for byte; it calls the probe through a wrapper bundlers do not follow), with its license (`LICENSE.md`, MIT or GPL-3.0-or-later; opf-pptx uses it under MIT), the archive's SHA-512 integrity and per-file SHA-256 hashes in `UPSTREAM.json`. The browser field of `vendor/pptxgenjs/package.json` maps the engine's `@node-projects/jszip` import to it (esbuild, webpack and Turbopack honour it); Node ignores the browser field and keeps the installed package. Every build (`scripts/verify-vendor.mjs`) requires the vendored version to equal the pinned dependency and the lockfile integrity, and its bytes to equal the installed package's bundle, so a dependency bump without re-vendoring fails. Refresh it by copying `node_modules/@node-projects/jszip/lib/index-min.js` and `LICENSE.md` after `npm ci` and updating `UPSTREAM.json`. `test/zip-bundle-boundary.mjs` (offline) and the browser suite `test/packed-bundle-browser.mjs` (packed tarball installed next to readable-stream, bundled with esbuild, the core examples exported in Chromium byte-identical to Node) guard it.

Before RR-17: OPF PPTX 0.5.1 to 0.12.x ship the exact, unmodified PptxGenJS 4.0.1 ESM distribution in `vendor/pptxgenjs`, with its MIT license, upstream archive integrity and per-file SHA-256 hashes. Its actual JSZip dependency is declared directly. Ordinary npm installations therefore omit the unused image-size parser without requiring consumer overrides. This removes the affected dependency; it does not patch the parser. Published OPF PPTX 0.5.0 retains the older graph.

The inspected PptxGenJS 4.0.1 ESM/CommonJS distributions do not import `image-size`, and neither does pptxgenjs-plus 4.3.4 (no `image-size` dependency). The only sizing-module reference is in a commented, unused helper. OPF supplies image geometry itself. The image-fit follow-up reads bounded PNG/JPEG/GIF/WebP dimension headers and inline JPEG EXIF orientation; it does not load image-size or decode pixels.

`npm test` requires image-size to be absent, then blocks both ESM and CommonJS loading before running the full model suite and checking image-byte preservation for data URIs, local paths and host-resolved bytes. Browser bundling retains upstream's Node built-in exclusions through the vendor directory's package metadata (pptxgenjs-plus has no static `node:` import; it loads `fs`, `http` and `https` with a runtime `import()` only in Node, for media given by `path`). This is not a guarantee about every upstream PptxGenJS API or future version.

Every build checks the vendored code and license against `UPSTREAM.json`. `node scripts/vendor-pptxgenjs.mjs` is an explicit maintainer command that fetches the pinned official npm archive, verifies its SHA-512 integrity and reads only the named distribution/license entries. It is never run by builds or installations. Review the upstream source, actual imports, license and audit before changing versions; retain tests and reassess [GHSA-w3rx-r6r6-pgpr](https://github.com/advisories/GHSA-w3rx-r6r6-pgpr) and [GHSA-5p2g-fcmc-qvqq](https://github.com/advisories/GHSA-5p2g-fcmc-qvqq). Do not accept npm's incompatible PptxGenJS downgrade suggestion.

Package normalization removes PptxGenJS 4.0.1 content-type declarations for generated slide-master parts that do not exist (pptxgenjs-plus no longer writes them; the filter stays as a guard), without changing the vendor bytes or existing package parts. The smoke regression requires every override to target an actual part. This ports the independently audited correction from [commit 1363a65](https://github.com/OpenPresentation/opf-pptx/commit/1363a653c8b0e80c50d970bc30db3587bcf6f14e). Its notes-master SDK/native-order disagreement remains separate; the native ordering is unchanged.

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

Sharp 0.35.5 (Apache-2.0) is pinned for Node-only WebP-to-PNG conversion and loads lazily only when conversion is needed. Its platform packages include libvips and codec licenses; retain the upstream license files distributed by npm. This package requires Node 24 and normal optional-platform dependency installation. Browser builds use the browser's decoder/canvas and a conditional package import; a bundling check rejects Sharp or the Node adapter in browser output. Ordinary/preserved image exports are tested with Sharp loading blocked.

The candidate's complete npm audit reports no known vulnerabilities in the installed graph. npm does not audit vendored source as an installed PptxGenJS package: maintainers must also review upstream PptxGenJS advisories and releases when updating or auditing the vendor directory. The browser bundler esbuild 0.28.2 and Playwright are development-only. No hosted service, paid API or telemetry was added.

## Repeatable patch comparison

After `pnpm install` at the repository root, run `pnpm test` and `pnpm run test:packed` in this package. The packed check packs this package and its workspace siblings with `pnpm pack`, installs the actual tarballs into a fresh temporary consumer, audits its complete graph, checks shipped upstream hashes/license and exercises editable table export/reimport. The only consumer overrides point the lockstep sibling ranges (`^<version>`, not on the registry while the version is tested) at those tarballs.

Run `pnpm run test:browser` for real browser WebP pixel preservation and rich, conditional and merged/styled table import/preview/export/reimport checks. Local Windows runs use installed Microsoft Edge; other environments first run `npx playwright install --with-deps chromium`. CI and release jobs run the Chromium checks on their built candidate. These assertions cover the named fixtures, not arbitrary Office files.

For a comparison against the preceding release, create a separate empty directory, run `npm init -y` there, then `npm install --ignore-scripts --no-audit --no-fund @openpresentation/opf-pptx@0.5.0`. From this repository run `npm run test:compare-published -- <absolute-consumer-directory> <report.json>`. The script verifies the reference version and registry lockfile integrity, then compares every installed core example's PPTX bytes. The older reference deliberately contains the dependency being removed; it is only a comparison input. Explicit replacement images and fallback fonts make the comparison reproducible. Matching bytes do not establish original-asset fidelity or native viewer equivalence.

RR-81 final 0.19 acceptance uses local core candidate e21c472d88057d9d90cfa507fe91b89063f3f29a and gallery 2 candidate e0a7eee2dfe996e680b34a907cabfe41905e6d99, with renderer 9fbddcb78dbebcb87355922ca92af7d26c24c48d. The gallery is imported directly by the converter. Its final direct dependency declaration and registry lock reconciliation are release gates pending the actual gallery 2 registry release; local linking is not evidence of a published dependency graph. An attempted lock-only install was rejected by automatic approval review because gallery 2 registry reconciliation was explicitly deferred; no interim gallery 1 lock entry was adopted. Packed browser/package-consumer checks against released dependencies remain gated by the existing requiresUnreleasedCore 0.19 contract.
