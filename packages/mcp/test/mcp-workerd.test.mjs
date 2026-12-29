import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createOpfServer } from "../dist/index.js";
import { bundleWorker, startWorker, workerd } from "./helpers/workerd.mjs";
const DECK_WIDGET_DESCRIPTION = "The OPF viewer is showing the deck: slides (Preview), its OPF source, or both. The user can edit it here and export PowerPoint, PDF and PNG where the device saves files. Do not repeat the deck's content; say in a line or two what it covers.";

// The hostable MCP server (`@openpresentation/mcp`), CE-style: no Node builtin anywhere in its graph (the bundle below fails when
// there is one, with or without the workerd binary), and in the real workerd runtime, where Cloudflare Workers refuse code generation
// from strings, it serves the same tools, resources and prompts through the SDK's web-standard Streamable HTTP transport, with the
// findings the Node server gives. OPF_REQUIRE_WORKERD=1 (set in CI) turns "no workerd binary for this platform" into a failure.
const here = path.dirname(fileURLToPath(import.meta.url));
const examples = path.resolve(here, "../../../examples");
const available = workerd() !== undefined;
if (!available && process.env.OPF_REQUIRE_WORKERD) throw new Error("OPF_REQUIRE_WORKERD is set, but the workerd package has no binary for this platform.");

let bundle, lean;
before(async () => {
	bundle = await bundleWorker();
	lean = await bundleWorker("mcp-worker-lean.mjs");
});

test("bundles for a Worker: esbuild, platform neutral, fails on a Node builtin anywhere in the graph", () => {
	assert.ok(bundle.bytes > 1_000_000, `${bundle.bytes} bytes`);
});

test("lean Worker preserves data exclusions and production size budgets", async () => {
	assert.ok(lean.bytes < bundle.bytes - 7_000_000, `${lean.bytes} bytes against ${bundle.bytes} with the data`);
	const dataSource = source => /(?:^|\/)(?:src\/generated\/(?:docs|examples)\.ts|src\/data\.ts|app-dist\/deck-app\.html)$/.test(source);
	const retainedData = candidate => candidate.sourceInputs.filter(input => input.sources.some(dataSource));
	assert.deepEqual(retainedData(lean), [], "the host-supplied entry retains no docs, examples, skills/defaultSources or viewer HTML");
	const fullSources = retainedData(bundle).flatMap(input => input.sources);
	for (const source of ["src/generated/docs.ts", "src/generated/examples.ts", "src/data.ts", "app-dist/deck-app.html"]) {
		assert.ok(fullSources.some(name => name === source || name.endsWith("/" + source)), source + " is a positive audit control in the full entry");
	}
	// Reviewed v0.34 source076725b5b:8,273,467 lean unminified bytes, no retained data.
	// Exact source measurements and3% rounded headroom: docs/handoff/2026-11-07/mcp-size-budget-034.md.
	// RR-111 viewer size cut (vetoable, RR111-WORKER-CEILINGS): core's precompiled validators build their errors with helper
	// functions. On the integration-034 wave 3 head d27954fc3 the lean Worker measured 8,542,441 unminified / 5,577,531 minified /
	// 1,265,413 gzip bytes (over its own ceilings) and 7,333,178 / 4,677,145 / 1,219,884 with the cut, so all three ceilings come back
	// to the 3% headroom policy, rounded up to 1,000 bytes: 7,554,000, 4,818,000 and 1,257,000.
	// FR-09 (limits on a variable's value), measured on 2026-11-25 (vetoable): the validator gains the rule opf/variable-overflow and its
	// texts, and the lean Worker measures 7,563,294 unminified / 4,808,255 minified / 1,267,042 gzip bytes on the branch, 0.12% over the
	// unminified ceiling above and 0.2% under the minified one (no MCP source changed). The 0.37.0 format changes each add schema and
	// validator code, so both byte ceilings come back to the 3% headroom policy, rounded up to 1,000 bytes: 7,791,000 and 4,953,000.
	// The gzip ceiling holds, 2.6% above the branch.
	// FR-10 (translations and date names), measured on 2026-11-26 (vetoable): core's date table (month and weekday names, patterns and
	// digits for 88 languages) is in every entry that draws a date, and the lean Worker measures 7,760,793 unminified / 4,965,191 minified /
	// 1,299,800 gzip bytes on the branch (no MCP source changed): 0.25% over the minified ceiling above, 0.39% under the unminified one and
	// 200 bytes under the gzip one. All three come back to the 3% headroom policy, rounded up to 1,000 bytes: 7,994,000, 5,115,000 and
	// 1,339,000.
	// FR-15 (#1693, anchor { x, y } with explicit placement in grid cells), measured on 2026-12-16 (vetoable, release operator's FR-21
	// rule above): CI on the branch head c41d5ca6e measures 8,026,245 unminified bytes, over 7,994,000; main 5ba65e8fb already sits 0.35%
	// under it (7,966,266 locally). The growth is FR-15's own code (no MCP source changed): composition.ts +13.2 KB minified, the
	// precompiled validators +7.3 KB, the schemas +6.8 KB, the fix help +2.8 KB, rule texts +1.8 KB. Both byte ceilings come back to the
	// 3% headroom over the branch, rounded up to 1,000 bytes: 8,268,000 and 5,282,000 (minified 5,127,759 locally, over 5,115,000).
	// FR-14 (surface on any block, group or layout region), measured on 2026-12-05 (vetoable): core's composition gains the surface
	// presets, padding and paint, and the validator the surface rules and their texts, and the lean Worker measures 7,955,063
	// unminified / 5,082,554 minified / 1,343,660 gzip bytes on the branch (no MCP source changed): 0.35% over the gzip ceiling above,
	// 0.49% under the unminified one and 0.63% under the minified one. All three come back to the 3% headroom policy, rounded up to
	// 1,000 bytes: 8,194,000, 5,236,000 and 1,384,000. Re-measured after the merge with origin/main e3fa92df4 (DD-07b, DD-30) and the
	// delta schema review's fixes (blockSurfaceLayers, the padding sides): 7,959,306 / 5,085,238 / 1,344,582 bytes (main alone:
	// 7,873,333 / 5,026,954 / 1,331,244), so the ceilings come back to 3% again: 8,199,000, 5,238,000 and 1,385,000.
	// Re-measured on 2026-12-12 after the merge with origin/main db89201c8 (DD-06 to DD-44, the engine defects E7 and E9): 7,980,629 /
	// 5,099,230 / 1,349,548 bytes on the branch (main alone: 7,894,639 / 5,040,940 / 1,336,210; no MCP source changed), so the ceilings
	// come back to 3% above the branch, rounded up to 1,000 bytes: 8,221,000, 5,253,000 and 1,391,000.
	// FR-14, re-measured on 2026-12-16 (vetoable) after the merge with origin/main 255147cec (FR-16, FR-21), whose ceilings are
	// 7,994,000 / 5,115,000 / 1,381,000: 8,036,182 unminified / 5,136,282 minified / 1,358,111 gzip bytes on the branch (no MCP source
	// changed). The unminified and minified sizes are over main's ceilings, so only those two come back to 3% above the branch, rounded
	// up to 1,000 bytes: 8,278,000 and 5,291,000. The gzip size fits under main's 1,381,000, which stays (FR-14's earlier raise is dropped).
	// Re-checked on 2026-12-16 after the merge with origin/main ffa628e64 (FR-20; its ceilings are main's above): 8,058,915 / 5,151,818 /
	// 1,362,315 bytes, under all three ceilings, which stay.
	// FR-15 merged with main's FR-14 (2026-12-16, vetoable): the lean Worker measures 8,114,433 unminified / 5,189,519 minified /
	// 1,373,175 gzip bytes locally (no MCP source changed). It carries FR-14's surface schema, presets and paint and FR-15's anchor
	// placement, grid row packing, verticalAlign and context-aware fix. All three fit under the larger ceilings, FR-14's 8,278,000 and
	// 5,291,000 and the shared 1,381,000, which stay; FR-15's 8,268,000 and 5,282,000 are dropped.
	// The chord, circle packing, arc and tile map diagram families (#1721) with diagram.highlight, measured on 2026-12-17 (vetoable): the lean Worker
	// measures 8,288,666 unminified / 5,304,182 minified / 1,402,508 gzip bytes on the branch, against 8,249,010 / 5,282,441 / 1,394,233 on
	// origin/main 71d25e43d (no MCP source changed). The growth is the four families' layout code in core, which the Worker's validate and
	// convert tools load with the diagram module. Both byte ceilings come back to 3% above the branch, rounded up to 1,000 bytes: 8,538,000
	// and 5,464,000. The gzip size fits under 1,424,000, which stays.
	// 2026-12-17 (vetoable), the title keys (#1690) merged with origin/main a1969ceeb. The growth since main's ceilings were set, in
	// gzip bytes (unminified / minified where measured; no MCP source changed in any of them):
	//   FR-15 head e755e54c4 (with #1711): 1,382,312, which set the gzip ceiling 1,424,000;
	//   #1712, #1715, #1718, #1720 (main 71d25e43d): 1,394,233 (+11,921), 8,249,010 / 5,282,441;
	//   #1721 (diagram families, above): 1,402,508 (+8,275), 8,288,666 / 5,304,182, which set 8,538,000 and 5,464,000;
	//   FR-12 #1626 (icon chips; DD-46 #1700 and #1713 add no core code): 1,421,438 (+18,930), 8,389,856 / 5,375,617;
	//   LH-200 #1668: 1,421,810 (+372), 8,392,694 / 5,378,440, measured on a head before its last one;
	//   LH-200's last head d85e70744 and its squash a1969ceeb on main (the same tree, git diff empty): 1,422,109 (+299), 8,394,305 /
	//   5,380,051, so the 299 bytes are LH-200's last commits after the 1,421,810 measurement, not a commit of main;
	//   the title keys (#1690: the style objects, the one design cascade, the title rule, opf/design-precedence), main 23e930a90:
	//   1,448,000 (+25,891), 8,597,471 / 5,521,504 (re-measured on 2026-12-17 on a clean build of 23e930a90: the same three figures);
	//   the block rules (FR-18 #1617, BlockRule, SlideComposition.blockRules, opf/rule-not-drawn), merged with main 23e930a90:
	//   1,450,450 (+2,450), 8,614,121 (+16,650) / 5,532,922 (+11,418).
	// The title keys' merged tree was over all three of main's earlier ceilings, so all three came back to 3% above it, rounded up to
	// 1,000 bytes: 8,856,000, 5,688,000 and 1,492,000. The gzip ceiling's +68,000 over 1,424,000 is the +65,688 of growth from 1,382,312
	// to 1,448,000 listed above plus 3% of it, rounded up. The block rules (2026-12-17) fit under all three, which stay: the growth
	// listed from 1,382,312 is +68,138 (to 1,450,450), 41,550 bytes under 1,492,000.
	// 2026-12-22 (vetoable): the shaded map's state and country outlines (about 27 KB gzipped), the related tier, dataLabels.marks by tier
	// and by name and the table's rowHeight and columnWidth measure 8,904,926 / 5,736,484 / 1,499,541 bytes (no MCP source changed). The
	// unminified and gzip ceilings come back to 3% above, rounded up to 1,000 bytes: 9,173,000 and 1,545,000. The minified ceiling holds.
	// The bar of a surface and a card (#1782), the place of linked pictures (#1777) and the other 0.39 fixes, measured on 2026-12-26
	// (vetoable): 9,180,750 exact bytes (no MCP source changed); back to 3% above, rounded up to 1,000 bytes: 9,457,000. The minified
	// (5,905,108 against 6,046,000) and gzip (1,543,176 against 1,545,000) ceilings still hold.
	// 0.40 (settings inside shape, image and connector, backgrounds as fills, and the table of moved settings): 9,526,621 exact bytes,
	// most of it validators; back to 3% above, rounded up to 1,000 bytes: 9,813,000.
	// Extending themes, drawings in the deck's colors and the table options (opf#1953) on top of that: 9,842,116 exact bytes; back to 3% above,
	// rounded up to 1,000 bytes: 10,138,000.
	assert.ok(lean.bytes < 10_138_000, `${lean.bytes} unminified bytes`);
	const production = await bundleWorker("mcp-worker-lean.mjs", { minify: true });
	assert.deepEqual(retainedData(production), [], "production also excludes every data source");
	const compressed = gzipSync(production.text, { level: 9 }).length;
	// The minified ceiling, measured on 2026-11-12 (vetoable, RR111-WORKER-BUDGET): the reviewed v0.34 production bundle was 5,397,634
	// bytes (1,232,153 gzip) and 5,560,000 was 3% above it. This branch's base (origin/codex/rr-034-next-source-20261112) already
	// measures 5,558,585 (0.03% under that ceiling), and RR-111 (open_editor, the derived session keys, the in-place instructions and
	// tool descriptions) brings it to 5,563,948. 5,565,000 is 3.1% above the reviewed 5,397,634, 0.12% above the base and 0.02% above
	// this branch: it is no longer a 3% headroom, so the release assembly must re-measure it. The unminified and gzip ceilings keep
	// their 3% policy. RR-111's viewer size cut (above) replaces that ceiling with one at 3% again.
	// FR-10 (above) set it to 5,115,000 and FR-14 (above) to 5,291,000 (2026-12-16); FR-15's 5,282,000 is dropped in the merge with FR-14.
	// The diagram families (#1721, above) set it to 5,464,000.
	// The title keys (#1690) set it to 5,688,000 on 2026-12-17 (see the unminified ceiling above).
	// 0.38.0 batch 3 (2026-12-19, vetoable): the cleanup A and B key forms with their repairs and helpers, row alignment, the layout type and the
	// header and footer style measure 5,689,385 exact bytes, over 5,688,000; back to 3% above, rounded up to 1,000 bytes: 5,861,000. The
	// unminified (8,835,450 against 8,856,000) and gzip (1,486,784 against 1,492,000) ceilings still hold.
	// Views, clip playback, slide timing and transitions (#1865), measured on 2026-12-25 (vetoable): the schemas, the validators, the
	// composition of views and the new rules' texts bring the branch to 5,869,656 exact bytes, against 5,819,613 with the published core
	// 0.38.2 (no MCP source changed); back to 3% above, rounded up to 1,000 bytes: 6,046,000. The unminified (9,119,022 against 9,173,000)
	// and gzip (1,533,273 against 1,545,000) ceilings still hold.
	// 0.40 (above, with chart axes and series, styled small texts and the version a file names): 6,140,337 bytes; back to 3% above, rounded up
	// to 1,000 bytes: 6,325,000.
	assert.ok(production.bytes < 6_325_000, `${production.bytes} minified bytes`);
	// LH-194 to LH-199 (the layout-sweep fixes, opf#1425), measured on 2026-11-24: core's composition engine grew by the sweep's rules, and
	// the lean Worker went from 7,489,056 / 4,765,387 / 1,253,969 bytes on origin/main af413076e to 7,533,524 / 4,787,568 / 1,261,424 on
	// the branch (no MCP source changed). The gzip ceiling comes back to the 3% headroom policy, rounded up to 1,000 bytes: 1,300,000.
	// The unminified and minified ceilings still hold, 0.27% and 0.63% above the branch.
	// FR-10 (above) sets it to 1,339,000.
	// FR-21 (#1613, sized blocks at their region's anchor), measured on 2026-12-16 (vetoable, release operator): CI on the branch head ff5f7f792 measures 1,340,113 gzip bytes, over
	// 1,339,000; main already sits within 0.07% of that ceiling. The growth is FR-21 (#1613, sized blocks at their region's anchor)'s own engine code, so the ceiling comes back to the 3%
	// headroom over the head's bytes, rounded up to 1,000 bytes: 1,381,000. The unminified and minified ceilings are unchanged.
	// FR-14 (above) fits under it on 2026-12-16 (1,358,111 gzip bytes), so it stays.
	// FR-15 merged with FR-14 (above) fits under it on 2026-12-16 (1,373,175 gzip bytes), so it stays.
	// FR-15 merged with origin/main 74bcfd02e (#1711 named colors, #1674 fromOdp), measured on 2026-12-17 (vetoable, release operator):
	// CI on the head e755e54c4 measures 1,382,312 gzip bytes, over 1,381,000 (1,373,175 before this merge, so +9,137 with main's named
	// colors: ColorRef names in the schema and their resolution). No MCP source changed. The gzip ceiling comes back to the 3% headroom
	// over the head's bytes, rounded up to 1,000 bytes: 1,424,000. The unminified and minified ceilings still hold.
	// The title keys (#1690) set it to 1,492,000 on 2026-12-17 (see the unminified ceiling above).
	// Picture libraries (`<library>:<picture>`, src/pictures.ts and its documentation), measured on 2026-12-27 with main c11ef62b2: the
	// branch measures 1,545,514 gzip bytes, 514 over 1,545,000. No MCP source changed. The gzip ceiling comes back to the 3% headroom over
	// the branch's bytes, rounded up to 1,000 bytes: 1,592,000. The unminified and minified ceilings still hold.
	// The key renames of 0.39 (`tags` to `keywords`, a speaker's `title` to `role`) with their findings, fixes and hints, measured on
	// 2026-12-27: they add 966 gzip bytes to main c11ef62b, which fits under the ceiling set for the picture libraries.
	// Extending themes, drawings in the deck's colors and the table options (opf#1953): 1,599,852 gzip bytes; back to 3% above, rounded up to
	// 1,000 bytes: 1,648,000.
	assert.ok(compressed < 1_648_000, `${compressed} gzip bytes`);
});

describe("the MCP server in workerd", { skip: !available && "the workerd package has no binary for this platform" }, () => {
	let worker;
	let rpc = 0;
	before(async () => {
		worker = await startWorker(bundle.text);
	});
	after(async () => worker?.stop());

	const call = async (method, params) => {
		const response = await fetch(worker.url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rpc, method, params }) });
		const body = await response.text();
		assert.equal(response.status, 200, body.slice(0, 1500));
		const message = JSON.parse(body);
		assert.equal(message.error, undefined, JSON.stringify(message.error));
		return message.result;
	};

	// The same server in Node, with Ajv, over a linked in-memory pair: what the Worker must answer. RR-63: a Worker has no installed icon
	// files to read, so its defaultSources() registers no icon sets (test/icon-sets-worker.test.mjs); the Node server it is compared with
	// leaves them out too.
	let local;
	before(async () => {
		const [a, b] = InMemoryTransport.createLinkedPair();
		await createOpfServer({ version: "0.0.0-test", sources: { iconSets: undefined } }).connect(b);
		local = new Client({ name: "local", version: "1" });
		await local.connect(a);
	});
	after(async () => local?.close());
	const wire = (value) => JSON.parse(JSON.stringify(value));

	test("initializes, and lists the tools, resources and prompts", async () => {
		const init = await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
		assert.equal(init.serverInfo.name, "opf");
		assert.ok(init.capabilities.tools && init.capabilities.resources && init.capabilities.prompts);
		const tools = (await call("tools/list", {})).tools.map((tool) => tool.name).sort();
		assert.deepEqual(tools, ["convert", "get_catalog_record", "get_schema", "list_examples", "open_editor", "read_example_files", "search_catalog", "search_docs", "search_icons", "search_shapes", "show_deck", "start_here", "validate_deck"]);
		assert.deepEqual(wire(await call("tools/list", {})), wire(await local.listTools()));
		assert.ok((await call("resources/list", {})).resources.length > 100);
		assert.deepEqual((await call("prompts/list", {})).prompts.map((prompt) => prompt.name).sort(), ["author_deck", "choose_layout", "fix_validation_findings", "learn_opf"]);
	});

	test("serves the example decks' image files to the viewer from the bundle, as Node does", async () => {
		const args = { example: "asset-source-forms", names: ["./assets/logo.svg", "./assets/cover.png", "./assets/../../package.json", "https://example.com/logo.png"] };
		const got = await call("tools/call", { name: "read_example_files", arguments: args });
		assert.deepEqual(got.structuredContent.missing, ["./assets/../../package.json", "https://example.com/logo.png"]);
		assert.match(got.structuredContent.files["./assets/cover.png"], /^data:image\/png;base64,iVBORw0KGgo/);
		assert.deepEqual(got.structuredContent, wire((await local.callTool({ name: "read_example_files", arguments: args })).structuredContent));
	});

	test("validates decks with the precompiled validators, with the findings Node gives with Ajv", async () => {
		const files = ["technical/columns", "technical/full-feature-tour", "technical/rows-chart"].map((name) => path.join(examples, `${name}.opf.json`));
		const mutant = JSON.stringify({ name: "x", language: "en-US", slides: [{ title: "A", chart: { type: "column", data: 4 } }, { title: ["not", "text"] }] });
		for (const document of [...files.map((file) => readFileSync(file, "utf8")), mutant, '{ "slides": [ }']) {
			const got = await call("tools/call", { name: "validate_deck", arguments: { document } });
			const want = await local.callTool({ name: "validate_deck", arguments: { document } });
			assert.deepEqual(got.structuredContent, wire(want.structuredContent), document.slice(0, 80));
		}
		const bad = await call("tools/call", { name: "validate_deck", arguments: { document: mutant } });
		assert.equal(bad.structuredContent.ok, false);
		assert.ok(bad.structuredContent.findings.some((finding) => finding.severity === "error"));
	});

	test("checks diagrams as Node does: the Worker loads each diagram type a deck draws before it validates", async () => {
		// A Worker loads diagram types on demand (the lazy engine); a type nobody loaded would leave its diagrams unchecked.
		const deck = JSON.stringify({
			name: "diagrams",
			language: "en-US",
			slides: [
				{ title: "Every request is reviewed", diagram: "flowchart LR\n  A[Request] --> B{Approved?}\n  B -->|yes| C[Build]\n  B -->|no| A" },
				{ title: "The client calls the API", diagram: "sequenceDiagram\n  Client->>API: POST /decks\n  API-->>Client: 201 Created" },
				{ title: "A broken one", diagram: "stateDiagram-v2\n  [*] --> " },
			],
		});
		const forms = [{ document: deck }];
		for (const to of ["yaml", "markdown"]) forms.push({ document: (await local.callTool({ name: "convert", arguments: { document: deck, to } })).structuredContent.text, format: to });
		for (const args of forms) {
			const got = await call("tools/call", { name: "validate_deck", arguments: args });
			const want = await local.callTool({ name: "validate_deck", arguments: args });
			assert.deepEqual(got.structuredContent, wire(want.structuredContent), args.format ?? "json");
			const diagramFindings = got.structuredContent.findings.filter((finding) => /diagram cannot be drawn/.test(finding.message));
			assert.deepEqual(diagramFindings.map((finding) => finding.path), ["/slides/2/diagram"], args.format ?? "json");
		}
	});

	test("converts, searches the catalog and the docs, and reads resources", async () => {
		const deck = readFileSync(path.join(examples, "technical/columns.opf.json"), "utf8");
		for (const to of ["yaml", "markdown"]) assert.deepEqual((await call("tools/call", { name: "convert", arguments: { document: deck, to } })).structuredContent, wire((await local.callTool({ name: "convert", arguments: { document: deck, to } })).structuredContent));
		const layouts = await call("tools/call", { name: "search_catalog", arguments: { kind: "layouts", query: "two columns" } });
		assert.equal(layouts.structuredContent.records[0].id, "two-column");
		const chart = await call("tools/call", { name: "get_schema", arguments: { name: "Chart" } });
		assert.equal(chart.structuredContent.schema.type, "object");
		const found = await call("tools/call", { name: "search_docs", arguments: { query: "chart highlight series", limit: 3 } });
		assert.equal(found.structuredContent.results[0].uri, "opf://docs/chart-options");
		for (const uri of ["opf://docs/format-card", "opf://schema/presentation#Chart", "opf://catalog/layouts/two-column", "opf://examples/columns", "opf://skills/opf-author"]) {
			const got = await call("resources/read", { uri });
			assert.deepEqual(wire(got), wire(await local.readResource({ uri })), uri);
		}
		for (const goal of [undefined, "a board update with a revenue chart"]) {
			const args = goal === undefined ? {} : { goal };
			assert.deepEqual((await call("tools/call", { name: "start_here", arguments: args })).structuredContent, wire((await local.callTool({ name: "start_here", arguments: args })).structuredContent));
		}
		assert.deepEqual(wire(await call("resources/read", { uri: "opf://docs/whats-new" })), wire(await local.readResource({ uri: "opf://docs/whats-new" })));
		const prompt = await call("prompts/get", { name: "choose_layout", arguments: { content: "three metrics" } });
		assert.match(prompt.messages[0].content.text, /three metrics/);
	});
});

describe("the server without the bundled data (@openpresentation/mcp/server)", () => {
	let leanWorker;
	before(async () => {
		if (available) leanWorker = await startWorker(lean.text);
	});
	after(async () => leanWorker?.stop());


	test("serves the sources it is given", { skip: !available && "the workerd package has no binary for this platform" }, async () => {
		const post = async (method, params) => {
			const response = await fetch(leanWorker.url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
			const message = JSON.parse(await response.text());
			assert.equal(message.error, undefined, JSON.stringify(message.error));
			return message.result;
		};
		const docs = (await post("resources/list", {})).resources.filter((resource) => resource.uri.startsWith("opf://docs/"));
		assert.deepEqual(docs.map((resource) => resource.uri).sort(), ["opf://docs/format-card", "opf://docs/index"]);
		const validated = await post("tools/call", { name: "validate_deck", arguments: { document: { name: "x", slides: [{ title: "A" }] } } });
		assert.equal(validated.structuredContent.valid, true);
		const listed = await post("tools/call", { name: "list_examples", arguments: {} });
		assert.equal(listed.structuredContent.total, 0);
	});
});

describe("a site that hosts the deck view (deckApp with siteFontFiles)", () => {
	let site;
	let siteWorker;
	before(async () => {
		site = await bundleWorker("mcp-worker-site.mjs");
		if (available) siteWorker = await startWorker(site.text);
	});
	after(async () => siteWorker?.stop());

	test("opens the view and reads its fonts from the site's own files", { skip: !available && "the workerd package has no binary for this platform" }, async () => {
		const post = async (method, params) => {
			const response = await fetch(siteWorker.url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
			const message = JSON.parse(await response.text());
			assert.equal(message.error, undefined, JSON.stringify(message.error));
			return message.result;
		};
		const tools = (await post("tools/list", {})).tools;
		const viewUri = tools.find((tool) => tool.name === "show_deck")._meta.ui.resourceUri;
		assert.match(viewUri, /^ui:\/\/opf\/deck\/[0-9a-f]{12}$/, "the viewer's URI names its HTML");
		assert.deepEqual(tools.find((tool) => tool.name === "read_font_file")._meta.ui, { visibility: ["app"] });
		assert.equal((await post("resources/read", { uri: viewUri })).contents[0].text, "<!doctype html><title>OPF deck</title>");
		assert.deepEqual((await post("resources/read", { uri: viewUri })).contents[0]._meta, { ui: { prefersBorder: false, preferredDisplayMode: "fullscreen", csp: { connectDomains: [], resourceDomains: [] } }, "openai/widgetDomain": "https://openpresentation.org", "openai/widgetDescription": DECK_WIDGET_DESCRIPTION });
		// A host holding a tool list from before an update still gets the view by the URI it has.
		assert.equal((await post("resources/read", { uri: "ui://opf/deck" })).contents[0].text, "<!doctype html><title>OPF deck</title>");
		// The entry point runs in the Worker with no arguments: a starter deck and server-minted viewer keys, and nothing stored.
		assert.deepEqual(tools.find((tool) => tool.name === "open_editor")._meta, { ui: { resourceUri: viewUri }, "ui/resourceUri": viewUri, "openai/ui": { entrypoints: [{ type: "global" }] } });
		const studio = await post("tools/call", { name: "open_editor", arguments: {} });
		assert.equal(studio.isError, undefined, JSON.stringify(studio.content));
		assert.equal(studio.structuredContent.document.slides.length, 7);
		assert.match(studio.structuredContent.viewer.session, /^deck-[0-9a-f]{32}$/, "derived from the starter deck's name");
		const shown = await post("tools/call", { name: "show_deck", arguments: { document: { name: "Hosted", slides: [{ title: "A" }] } } });
		assert.equal(shown.structuredContent.checked, true, "the hosted server keeps its quick check");
		const read = async (file) => {
			const result = await post("tools/call", { name: "read_font_file", arguments: { file } });
			return result.isError ? JSON.parse(result.content[0].text).code : atob(result.structuredContent.bytes);
		};
		assert.equal(await read("embedded/Carlito-700-normal.ttf"), "font:/opf-fonts/base/carlito/Carlito-Bold.ttf");
		assert.equal(await read("fonts/intos/Intos-Regular.ttf"), "font:/opf-fonts/lazy/fonts/intos/Intos-Regular.ttf");
		assert.equal(await read("script-fonts/noto-sans-jp/400Regular/NotoSansJP_400Regular.ttf"), "font:/opf-fonts/scripts/noto-sans-jp/400Regular/NotoSansJP_400Regular.ttf");
		assert.equal(await read("fonts/../../etc/passwd.ttf"), "unknown-font");

		// RR-111: the site serves the icon files and passes sources.iconSets, so the viewer reads icons through the app-only read_icons
		// (the Worker without icon sets above does not list it). Only Lucide's set-level files are served here.
		const readIcons = tools.find((tool) => tool.name === "read_icons");
		assert.deepEqual(readIcons?._meta?.ui, { visibility: ["app"] }, "read_icons is offered to the view only");
		assert.deepEqual(shown.structuredContent.iconSets, ["lucide", "tabler", "phosphor", "phosphor-fill", "material-symbols", "material-symbols-fill", "health-icons", "health-icons-fill"], "show_deck names the sets the view can read");
		const icons = await post("tools/call", { name: "read_icons", arguments: { set: "lucide", names: ["rocket", "chek"], index: true } });
		assert.equal(icons.isError, undefined, JSON.stringify(icons.content));
		assert.deepEqual(Object.keys(icons.structuredContent.icons), ["rocket"], "an icon the set has, from the whole-set file; a name it lacks is left out");
		assert.equal(icons.structuredContent.index.license, "ISC");
		assert.ok(icons.structuredContent.index.names.includes("check"));
		const tabler = await post("tools/call", { name: "read_icons", arguments: { set: "tabler", names: ["rocket"] } });
		assert.equal(tabler.isError, true, "a set whose files the site does not serve is an error the view settles");

		// Picture libraries: read_picture runs in the Worker, with its own fetch for a library's https address (here one that has no host).
		assert.deepEqual(shown.structuredContent.pictureLibraries, ["test-maps"]);
		const square = await post("tools/call", { name: "read_picture", arguments: { name: "test-maps:square" } });
		assert.deepEqual([square.structuredContent.mediaType, square.structuredContent.picture], ["image/svg+xml", { alt: "A square", license: "CC0-1.0" }]);
		const web = await post("tools/call", { name: "read_picture", arguments: { name: "test-maps:web" } });
		assert.equal(JSON.parse(web.content[0].text).code, "picture-unloaded");
	});
});
