// `opf fix` on the repository's example decks (examples/**/*.opf.json, every folder): the examples are written in the current form, so
// the safe fixes change nothing on them, and running `fix` a second time on its own output changes nothing either (no fix applied, the
// same document). Read with the catalogs the CLI registers (the gallery, then its icon sets), as `opf fix` reads a deck. A release that
// renames a key, or a gallery record that changes, without updating an example (its embedded record copy included) fails here.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { gallery } from "@openpresentation/gallery";
import { galleryIconSets } from "@openpresentation/gallery/icon-sets";
import { fix } from "@openpresentation/opf";

const root = new URL("../../../examples/", import.meta.url);
const files = readdirSync(fileURLToPath(root), { recursive: true })
	.map((file) => String(file).replaceAll("\\", "/"))
	.filter((file) => file.endsWith(".opf.json"))
	.sort();
const catalogs = [gallery, galleryIconSets()];
const applied = (result) => result.applied.map((entry) => `${entry.fixId} ${entry.path}`).join("; ");

test("opf fix changes no example, and a second run changes nothing", () => {
	assert.ok(files.length > 150, `${files.length} example decks`);
	for (const file of files) {
		const deck = JSON.parse(readFileSync(fileURLToPath(new URL(file, root)), "utf8"));
		const once = fix(structuredClone(deck), { catalogs });
		assert.equal(once.stopped, "stable", `${file}: the fixes settle`);
		assert.deepEqual(once.document, deck, `${file}: the first run changes nothing (${applied(once)})`);
		const twice = fix(structuredClone(once.document), { catalogs });
		assert.deepEqual(twice.applied, [], `${file}: the second run applies nothing (${applied(twice)})`);
		assert.deepEqual(twice.document, once.document, `${file}: the second run gives the same document`);
	}
});
