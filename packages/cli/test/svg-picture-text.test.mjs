// The words of an SVG picture, and of a diagram exported as a picture, are in the files `opf convert` writes, whichever family the picture
// asks for: the command loads the deck's own faces only, which leave the renderer's fallback family (Roboto) out. Counted as ink: OPF's
// preview would lose the words the same way, so a comparison with it proves nothing.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import sharp from "sharp";

const executable = process.env.OPF_TEST_BIN ?? fileURLToPath(new URL("../dist/index.js", import.meta.url));
const temp = await mkdtemp(path.join(tmpdir(), "opf-svg-text-"));
after(() => rm(temp, { recursive: true, force: true }));

const logo = (family) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270"><rect width="480" height="270" fill="#1F4E79"/>${family ? `<text x="240" y="150" font-family="${family}" font-size="40" fill="#FFFFFF" text-anchor="middle">Our ${family} day</text>` : ""}</svg>`).toString("base64")}`;
const picture = (family) => ({ image: { src: logo(family), alt: "Product day" } });
const diagram = { diagram: { source: "flowchart LR\n  A[Draft] --> B[Review] --> C[Ship]", alt: "Draft, review, ship" } };

/** The PNG parts of a .pptx, by name (its central directory). */
function pngParts(bytes) {
  const parts = [];
  for (let at = bytes.readUInt32LE(bytes.length - 6), end = bytes.length - 22; at < end; ) {
    const nameLength = bytes.readUInt16LE(at + 28), name = bytes.toString("utf8", at + 46, at + 46 + nameLength), local = bytes.readUInt32LE(at + 42);
    if (/^ppt\/media\/.*\.png$/u.test(name)) {
      const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28), data = bytes.subarray(start, start + bytes.readUInt32LE(at + 20));
      parts.push(bytes.readUInt16LE(at + 10) === 0 ? data : inflateRawSync(data));
    }
    at += 46 + nameLength + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
  }
  return parts;
}
async function convert(slides, extension, design, ...flags) {
  const input = path.join(temp, "deck.opf.json"), output = path.join(temp, `out.${extension}`);
  await writeFile(input, JSON.stringify({ name: "Words", ...(design ? { design } : {}), slides }));
  const result = spawnSync(process.execPath, [executable, "convert", input, output, "--force", ...flags], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return output;
}
const rgb = async (bytes) => (await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true })).data;
const count = (data, hit) => { let found = 0; for (let i = 0; i < data.length; i += 3) if (hit(data[i], data[i + 1], data[i + 2])) found++; return found; };
const white = (r, g, b) => r > 250 && g > 250 && b > 250;

test("the PNG beside an SVG picture in a .pptx holds its words", async () => {
  const families = [undefined, "Arial", "Inter", "Roboto", "Georgia, serif"];
  const parts = pngParts(await readFile(await convert(families.map((family) => ({ title: "Our product", ...picture(family) })), "pptx")));
  assert.equal(parts.length, families.length);
  const ink = await Promise.all(parts.map(async (part) => count(await rgb(part), white)));
  const blank = Math.min(...ink);
  assert.equal(ink.filter((value) => value > blank + 500).length, families.length - 1, `every picture with words draws them (white pixels ${ink.join(", ")})`);
});

test("the PNG of a slide holds the words of its SVG picture, beside a title and alone", async () => {
  for (const title of [{ title: "Our product" }, {}]) {
    const drawn = [];
    for (const family of [undefined, "Arial"]) drawn.push(count(await rgb(await convert([{ ...title, ...picture(family) }], "png")), white));
    assert.ok(drawn[1] > drawn[0] + 500, `${title.title ? "beside a title" : "alone"}: ${drawn[1]} white pixels over ${drawn[0]}`);
  }
});

test("the PNG of a diagram exported as a picture holds its labels", async () => {
  // Aptos is measured with a stand-in face the picture does not name.
  const [part] = pngParts(await readFile(await convert([{ title: "Steps", ...diagram }], "pptx", { fontScheme: "aptos" }, "--diagrams", "picture")));
  const letters = count(await rgb(await sharp(part).flatten({ background: "#FFFFFF" }).png().toBuffer()), (r, g, b) => r + g + b < 200);
  assert.ok(letters > 500, `the labels draw in the dark text color, which no box or arrow has (${letters} pixels)`);
});
