// The frozen 0.37 corpus (fixtures/corpus-0.37) is historical input: its files stay byte for byte as written, and whatever exports or
// renders a deck of it reads the deck as a user upgrading would, after the safe fixes of `opf fix` (core's `fix`). The engine tests
// read it through `regressionExamples`, whose `frozenDeck` applies core's rename table (cheap enough for every test file). This test
// keeps that shortcut honest: for every frozen deck, the rename table gives exactly the deck the safe fixes give (with the catalogs the
// CLI registers), and that deck is valid. When a release adds a safe fix the rename table does not cover, this fails, and frozenDeck
// has to apply it too. The release qualification exports its corpus deck through `opf fix` itself (qualification/build.mjs).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { gallery } from "@openpresentation/gallery";
import { galleryIconSets } from "@openpresentation/gallery/icon-sets";
import { fix } from "@openpresentation/opf";
import { frozenDeck, frozenFiles } from "../fixtures/corpus-0.37/index.mjs";

const catalogs = [gallery, galleryIconSets()];
const canonical = (value) => JSON.stringify(value, (_key, item) => (item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]])) : item));

test("every frozen 0.37 deck reads as its safe fixes give it, and is valid", () => {
	assert.equal(frozenFiles.size, 100);
	for (const file of frozenFiles) {
		const raw = JSON.parse(readFileSync(fileURLToPath(new URL(`../fixtures/corpus-0.37/${file.replace(/^examples\//, "")}`, import.meta.url)), "utf8"));
		const fixed = fix(raw, { catalogs });
		assert.equal(fixed.report.valid, true, `${file}: valid after the safe fixes (${fixed.findings.filter((finding) => finding.severity === "error").map((finding) => `${finding.ruleId} ${finding.path}`).join("; ")})`);
		assert.equal(canonical(frozenDeck(file)), canonical(fixed.document), `${file}: frozenDeck reads the deck the safe fixes give`);
	}
});
