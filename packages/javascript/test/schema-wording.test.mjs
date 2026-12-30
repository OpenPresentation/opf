// The schemas are the format's rules. A `description` states the rule as it is now; which release brought a key is in the
// release notes, and what OpenPresentation's own software writes stands beside the rule in `$comment` (docs/schema-versioning.md).
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const folder = new URL("../../../spec/schemas/", import.meta.url);

function* descriptions(value, at = "") {
  if (Array.isArray(value)) for (const [index, entry] of value.entries()) yield* descriptions(entry, `${at}/${index}`);
  else if (value && typeof value === "object") {
    if (typeof value.description === "string") yield [at, value.description];
    for (const [key, entry] of Object.entries(value)) yield* descriptions(entry, `${at}/${key}`);
  }
}

const all = readdirSync(folder)
  .filter((name) => name.endsWith(".schema.json"))
  .flatMap((name) => [...descriptions(JSON.parse(readFileSync(new URL(name, folder), "utf8")))].map(([at, text]) => [`${name}${at}`, text]));

test("a description states the rule, not the release that brought it", () => {
  assert.ok(all.length > 1000);
  assert.deepEqual(all.filter(([, text]) => /\bOPF 0\.\d|\b0\.\d+(\.\d+)? (wrote|removed|renamed)\b/.test(text)).map(([at]) => at), []);
});

test("what our PowerPoint export writes stands in $comment", () => {
  assert.deepEqual(all.filter(([, text]) => /(^|\. )(The |Native )?(PPTX|PowerPoint) export writes /.test(text)).map(([at]) => at), []);
});
