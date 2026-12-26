// The files the bundled examples reference (./assets/logo.svg) are published under dist/example-files/, so `opf create --example`
// can copy them next to a new deck.
import assert from "node:assert/strict";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { localAssetSources } from "../dist/index.js";
import { examples } from "../dist/examples.js";

const root = fileURLToPath(new URL("../dist/example-files/", import.meta.url));
const sourceRoot = fileURLToPath(new URL("../../../examples/", import.meta.url));

// DD-11: the showcase decks carry 3.3 MB of photograph copies, so they stay in the repository and out of the published catalog and
// files (core and, through them, the MCP bundle) until they can name the photo package's files.
test("examples/showcase is in the repository and not in the package", () => {
  assert.ok(existsSync(path.join(sourceRoot, "showcase", "studio", "studio.opf.json")), "the showcase decks exist");
  assert.deepEqual(examples.filter((example) => example.file.startsWith("examples/showcase/")), []);
  assert.equal(existsSync(path.join(root, "showcase")), false, "dist/example-files/showcase");
  // K1: the slide-kind decks (DD-13) are published, with the photographs they name.
  assert.equal(examples.filter((example) => example.file.startsWith("examples/kinds/")).length, 12);
  assert.ok(existsSync(path.join(root, "kinds", "photos", "stove-embers.jpg")), "dist/example-files/kinds/photos");
  let bytes = 0;
  for (const name of readdirSync(root, { recursive: true })) { const stat = statSync(path.join(root, name)); if (stat.isFile()) bytes += stat.size; }
  // opf#1865: the playback example's two clips are 0.6 MB of it.
  assert.ok(bytes < 2_500_000, `dist/example-files is ${bytes} bytes`);
});

test("every local image an example names, that exists in examples/, is published with the package", () => {
  let checked = 0;
  for (const example of examples) {
    const folder = path.posix.dirname(example.file.replace(/^examples\//, ""));
    for (const source of localAssetSources(example.deck)) {
      if (!source.startsWith("./") || !existsSync(path.join(sourceRoot, folder, source))) continue;
      assert.ok(existsSync(path.join(root, folder, source)), `${example.slug}: ${source} is not in dist/example-files/${folder}`);
      checked += 1;
    }
  }
  assert.ok(checked >= 13, `expected the technical examples' assets, checked ${checked}`);
});
