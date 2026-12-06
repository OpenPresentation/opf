#!/usr/bin/env node
// DD-12: the small copies of the photographs the layout previews embed (scripts/sample-photos/).
//
// The previews are SVGs in a published package, so a preview carries a downscaled copy of a photograph of
// packages/photos, never the 1600 px file: the long edge named in WIDTHS below (the size a preview draws it at, at most
// 640 px), JPEG quality 60, no metadata. This script writes those copies and scripts/sample-photos/index.json, which
// records for each copy its size, bytes and sha256, and from the photo's manifest record the source file's sha256, the
// license, the author, the source page, the alt text and the focal points. The copies are committed, so the preview
// builder (render-previews.mjs) needs no image library and draws the same bytes on every machine.
//
//   node scripts/build-sample-photos.mjs     rewrite the copies and the index (needs sharp, a devDependency of the renderer)
//
// test/sample-photos.test.mjs checks the committed copies against the index and the index against the photo manifest.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..", "..");
const outRoot = path.join(here, "sample-photos");
const photosRoot = path.join(repoRoot, "packages", "photos");

/** The photographs the samples use, with the long edge of the copy in pixels. */
export const WIDTHS = {
  "shore-in-fog": 640,
  "kelp-coast-aerial": 640,
  "sea-and-sky": 640,
  "wharf-shed": 640,
  "harbor-town-aerial": 640,
  "worn-stone-stairs": 640,
  "storm-over-meadow": 640,
  "dune-ripples": 400,
  "driftwood-grain": 400,
  "fallen-leaves": 400,
};
export const QUALITY = 60;

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function main() {
  const sharp = createRequire(path.join(repoRoot, "packages", "render", "package.json"))("sharp");
  const manifest = JSON.parse(readFileSync(path.join(photosRoot, "photos.manifest.json"), "utf8"));
  mkdirSync(outRoot, { recursive: true });
  const photos = [];
  for (const [id, longEdge] of Object.entries(WIDTHS)) {
    const record = manifest.photos.find((photo) => photo.id === id);
    if (!record) throw new Error(`packages/photos has no photograph ${id}`);
    const source = readFileSync(path.join(photosRoot, record.file));
    const bytes = await sharp(source).resize({ width: longEdge, height: longEdge, fit: "inside" }).jpeg({ quality: QUALITY, mozjpeg: true }).toBuffer();
    const { width, height } = await sharp(bytes).metadata();
    writeFileSync(path.join(outRoot, `${id}.jpg`), bytes);
    photos.push({
      id, file: `${id}.jpg`, width, height, bytes: bytes.length, sha256: sha256(bytes),
      sourceSha256: record.sha256, license: record.license, licenseBasis: record.licenseBasis, author: record.author, source: record.source, page: record.page,
      alt: record.alt, focal: record.focal,
    });
  }
  for (const name of readdirSync(outRoot)) if (name.endsWith(".jpg") && !photos.some((photo) => photo.file === name)) rmSync(path.join(outRoot, name));
  const index = {
    description: "Downscaled copies of photographs of packages/photos (photos.manifest.json) for the layout previews: JPEG quality 60, no metadata. Written by scripts/build-sample-photos.mjs; never edit by hand.",
    quality: QUALITY,
    photos,
  };
  writeFileSync(path.join(outRoot, "index.json"), `${JSON.stringify(index, null, 2)}\n`);
  process.stdout.write(`Wrote ${photos.length} sample photographs, ${photos.reduce((sum, photo) => sum + photo.bytes, 0)} bytes.\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`${error.stack ?? error}\n`);
    process.exitCode = 1;
  });
}
