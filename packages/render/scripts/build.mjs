import { copyFile, mkdir, rm } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const dist = new URL("dist/", root);

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await copyFile(new URL("src/index.js", root), new URL("index.js", dist));
await copyFile(new URL("src/index.d.ts", root), new URL("index.d.ts", dist));

for (const name of ["svg.js","svg.d.ts","slide-sources.js","drawn-faces.js","charts.js","chart-style.js","annotations.js","shapes.js","chart-options.js","raster.js","raster-engine.js","raster-markers.js","font-files.js","raster-text.js","raster-images.js","pdf-vector.js","pdf-comments.js","pdf-text.js","pdf-fonts.js","pdf-subset.js","pdf-style.js","pdf-xml.js","pdf-writer.js","text-paths.js","hb-shape.js","fonts-browser.js","fonts-browser.d.ts","font-compatibility.js","font-manifest.js","font-registry.js","weight-faces.js","font-selection.js","font-selection-metadata.js","lazy-font-list.js","symbol-fonts.js","color-fonts.js","color-glyphs.js","color-subset.js","lazy-fonts.js","svg-internals.js","frozen-whole.js","script-fonts.js","script-font-pack.js","script-font-message.js","fonts.js","fonts.d.ts","fonts-node.js","fonts-node.d.ts","font-demand.js","node-resolve.js","font-subset.js","font-fstype.js","sha256.js","base64.js","embedded-face.js","export-browser.js","export-browser.d.ts"]) await copyFile(new URL(`src/${name}`,root),new URL(name,dist));

// RR-28: the player and the <opf-deck> element (`/player`, `/element`, `/element/define`), kept on their own line so other work on the list above does not collide.
for (const name of ["deck-names.js","deck-runtime.js","live-clips.js","slide-clock.js","morph.js","reveal-steps.js","slide-tools.js","preview-fonts.js","preview-fonts-node.js","preview-fonts-cli.js","element.js","element.d.ts","element-define.js","element-define.d.ts","player.js","player.d.ts","live-embeds.js","live-embeds.d.ts","preview-fonts.d.ts","preview-fonts-node.d.ts"]) await copyFile(new URL(`src/${name}`,root),new URL(name,dist));

// opf#1865: a deck as a web page that presents itself (`/web-page`), with the slideshow it carries.
for (const name of ["web-page.js","web-page.d.ts","web-page-player.js","clip-sources.js"]) await copyFile(new URL(`src/${name}`,root),new URL(name,dist));
await (await import("./build-web-page.mjs")).buildWebPage();
// opf#1865: a deck as an MP4, recorded in a browser (`/video`) or, from Node, in one it starts (`/video-node`).
for (const name of ["video.js","video.d.ts","video-plan.js","video-recorder.js","video-sound.js","mp4-writer.js","video-page.js","video-node.js","video-node.d.ts"]) await copyFile(new URL(`src/${name}`,root),new URL(name,dist));
await (await import("./build-web-page.mjs")).buildVideoPage();

// RR-63: the lazy converter loader and the PNG and PDF format entries (`/png`, `/pdf`).
for (const name of ["converters.js","png.js","png.d.ts","pdf.js","pdf.d.ts"]) await copyFile(new URL(`src/${name}`,root),new URL(name,dist));

// CE-02: PNG and PDF on edge servers (`/export-edge`), and the PNG engine as WebAssembly (`/raster.wasm`, committed in wasm/ with its notices).
for (const name of ["raster-output.js","picture-format.js","raster-wasm.js","raster.wasm.d.ts","export-edge.js","export-edge.d.ts"]) await copyFile(new URL(`src/${name}`,root),new URL(name,dist));
await copyFile(new URL("wasm/raster.wasm",root),new URL("raster.wasm",dist));
await copyFile(new URL("wasm/THIRD_PARTY_NOTICES.txt",root),new URL("raster.wasm.notices.txt",dist));

// opf#1971: font profiles and the font report (`/font-profile`).
for (const name of ["font-profile.js","font-profile.d.ts"]) await copyFile(new URL(`src/${name}`,root),new URL(name,dist));

// LH-145: measurePictures, the picture sampler of the automatic scrim (edge-safe core, and the Node decoder).
for (const name of ["measure-pictures.js","measure-pictures-node.js"]) await copyFile(new URL(`src/${name}`,root),new URL(name,dist));

// 3D models: their files read before the drawing (`/models`), and the still picture.
for (const name of ["models.js","models.d.ts","models-node.js","model-still.js","model-light.js","export-browser-models.js","live-models.d.ts"]) await copyFile(new URL(`src/${name}`,root),new URL(name,dist));
// The live view of them with three.js inside (`/live-models`), and as the script an exported web page carries.
await (await import("./build-live-models.mjs")).buildLiveModels();

// SH-03: the shape effects (SVG filters), kept on their own line so other work on the lists above does not collide.
for (const name of ["effects.js"]) await copyFile(new URL(`src/${name}`,root),new URL(name,dist));

// opf#509: the engine that draws equations (`/math`), loaded only for a deck that holds one.
for (const name of ["math.js","math.d.ts"]) await copyFile(new URL(`src/${name}`,root),new URL(name,dist));
await (await import("./build-math.mjs")).buildMath();

// The one-file browser build (`dist/opf-render.min.js`, the global `OPFRender`): scripts/build-standalone.mjs. It bundles core, so core is built first.
await (await import("./build-standalone.mjs")).buildStandalone();
