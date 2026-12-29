// CE-25: a small deck in a link.
import assert from "node:assert/strict";
import { gunzipSync, gzipSync } from "node:zlib";
import { createDeckLink, hasDeckLink, MAX_LINK_BYTES, readDeckLink } from "@openpresentation/opf-editor/deck-link";

const deck = { name: "Größe 日本 🙂", slides: [{ id: "a", title: "Hello & welcome", text: "x".repeat(500) }] };
const link = await createDeckLink(deck, "https://example.com/edit?mode=1#old", { params: { slide: "3", note: "a&b" } });
assert.match(link, /^https:\/\/example\.com\/edit\?mode=1#opf=[\w-]+&slide=3&note=a%26b$/u);
assert.ok(link.length < 400, "it is compressed");
assert.deepEqual(await readDeckLink(link), { presentation: deck, params: { slide: "3", note: "a&b" } });
assert.deepEqual((await readDeckLink(new URL(link).hash)).presentation, deck, "a page passes location.hash");
assert.ok(hasDeckLink(link));

// The same form that openpresentation.org and pptx.gallery already write and read.
assert.deepEqual((await readDeckLink(`#opf=${gzipSync(JSON.stringify(deck)).toString("base64url")}`)).presentation, deck);
assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(/opf=([\w-]+)/u.exec(link)[1], "base64url"))), deck);

for (const none of ["", "https://example.com/", "https://example.com/#slide=2", "https://example.com/?opf=abc"]) {
  assert.equal(hasDeckLink(none), false);
  assert.equal(await readDeckLink(none), null);
}
const packed = /opf=([\w-]+)/u.exec(link)[1];
for (const damaged of ["#opf=", "#opf=!!!", "#opf=abcd", `#opf=${packed.slice(0, packed.length / 2)}`, `#opf=${gzipSync("not json").toString("base64url")}`, `#opf=${gzipSync("[1]").toString("base64url")}`])
  await assert.rejects(readDeckLink(damaged), { code: "invalid-link" }, damaged);

const large = { slides: [{ text: "y".repeat(MAX_LINK_BYTES) }] };
assert.equal(await createDeckLink(large, "https://example.com/"), null);
await assert.rejects(readDeckLink(`#opf=${gzipSync(JSON.stringify(large)).toString("base64url")}`), { code: "link-too-large" });
assert.ok(await createDeckLink(large, "https://example.com/", { maxBytes: 1e6 }));
console.log("deck link: ok");
