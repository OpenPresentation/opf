// A gradient whose stops are transparent (the scrim behind a picture's text) is a luminosity soft mask in the vector PDF:
// it fades what is under it instead of covering it with an opaque fill. Checked on pdf.js's pixels, plain and inside a transform.
import assert from "node:assert/strict";
import sharp from "sharp";
import {toPdf} from "../dist/index.js";
import {openPdf, renderPdfPage} from "./pdf-helpers.mjs";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 200 100">
<defs><linearGradient id="fade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0000FF" stop-opacity="0"/><stop offset="1" stop-color="#0000FF" stop-opacity="1"/></linearGradient></defs>
<rect width="200" height="100" fill="#FF0000"/>
<rect x="0" y="0" width="100" height="100" fill="url(#fade)"/>
<g transform="translate(100 0) scale(0.5 1)"><rect x="0" y="0" width="200" height="100" fill="url(#fade)"/></g>
</svg>`;
const diagnostics = [];
const pdf = await toPdf([svg], {onDiagnostic: (d) => diagnostics.push(d.code)});
assert.ok(!diagnostics.includes("pdf-unsupported-paint"), `no unsupported-paint note: ${diagnostics}`);
const {png} = await renderPdfPage(await openPdf(pdf), 1);
const {data, info} = await sharp(png).raw().toBuffer({resolveWithObject: true});
const at = (x, y) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
const near = (actual, expected, label) => assert.ok(actual.every((value, index) => Math.abs(value - expected[index]) <= 6), `${label}: ${actual} is not near ${expected}`);
near(at(2, 50), [254, 0, 2], "left edge of the first fade shows the red under it");
near(at(50, 50), [128, 0, 127], "middle of the first fade is half red, half blue");
near(at(98, 50), [4, 0, 250], "right edge of the first fade is blue");
near(at(102, 50), [254, 0, 2], "start of the fade inside the transform shows red again");
near(at(150, 50), [128, 0, 127], "middle of the fade inside the transform");
near(at(198, 50), [4, 0, 250], "end of the fade inside the transform");
console.log("pdf-gradient-alpha: ok");
