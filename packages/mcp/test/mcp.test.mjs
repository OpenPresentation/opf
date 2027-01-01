import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { DOC_SLUGS, defaultSources } from "../dist/index.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { BIN, CLI, connect, failure } from "./helpers/mcp-client.mjs";

// A skill file as the server serves it: the plugin for Claude's markers (scripts/claude-plugin.mjs) taken out, its omitted steps kept.
const withoutPluginMarkers = (text) =>
	text
		.replace(/^<!-- plugin:text (?:(?!-->)[\s\S])*-->\n/gmu, "")
		.replace(/<!-- plugin:text (?:(?!-->)[\s\S])*-->/gu, "")
		.replace(/^<!-- \/?plugin:omit -->\n/gmu, "")
		.replace(/<!-- \/?plugin:omit -->/gu, "");

// `opf-mcp`: the local MCP server over stdio, driven by the official SDK client. The tools return what the CLI commands return
// (validate, schema, catalog, convert); the resources and prompts teach the format; the process keeps no state and reads no file.
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
const examples = path.join(root, "examples");
const cli = (args, input, timeout = 120000) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", input, timeout, maxBuffer: 256 * 1024 * 1024 });
// `opf validate examples/` checks every example deck in one process: about 45 s on a developer machine, and past 120 s on the
// slowest leg (Node 22 in the nightly and release gate, run 50413249863), where a killed process left empty stdout behind.
const VALIDATE_ALL_TIMEOUT = 360000;

const deckFiles = (directory) =>
	readdirSync(directory, { withFileTypes: true })
		.flatMap((entry) => (entry.isDirectory() ? deckFiles(path.join(directory, entry.name)) : /\.opf\.(json|md)$/.test(entry.name) ? [path.join(directory, entry.name)] : []))
		.sort();
const countsOf = (findings) => findings.reduce((counts, finding) => ({ ...counts, [finding.severity]: counts[finding.severity] + 1 }), { error: 0, warning: 0, info: 0 });
// `opf validate` also looks for the local images of a deck beside it; the server reads no file, so it has no cli/asset-* findings.
const withoutAssets = (findings) => findings.filter((finding) => !finding.ruleId.startsWith("cli/asset-"));

describe("opf-mcp", () => {
	let client;
	before(async () => {
		client = await connect();
	});
	after(async () => client?.close());

	test("serves the server, its instructions and its tools with input and output schemas", async () => {
		const info = client.getServerVersion();
		assert.equal(info.name, "opf");
		assert.match(client.getInstructions(), /format-card/);
		const { tools } = await client.listTools();
		assert.deepEqual(tools.map((tool) => tool.name).sort(), ["convert", "get_catalog_record", "get_schema", "list_examples", "open_editor", "read_example_files", "read_font_file", "read_icons", "search_catalog", "search_docs", "search_icons", "search_shapes", "show_deck", "start_here", "validate_deck"]);
		for (const tool of tools) {
			assert.equal(tool.inputSchema.type, "object", tool.name);
			assert.equal(tool.outputSchema?.type, "object", tool.name);
			assert.ok(tool.description.length > 40, tool.name);
			assert.equal(tool.annotations?.readOnlyHint, true, tool.name);
		}
		const validate = tools.find((tool) => tool.name === "validate_deck");
		assert.deepEqual(validate.inputSchema.required, ["document"]);
		assert.deepEqual(validate.inputSchema.properties.format.enum, ["json", "yaml", "markdown"]);
		assert.deepEqual(validate.inputSchema.properties.failOn.enum, ["error", "warning", "info"]);
	});

	describe("validate_deck", () => {
		test("gives the findings of opf validate for every deck in examples/", async () => {
			const files = deckFiles(examples);
			assert.ok(files.length >= 100, `${files.length} example decks`);
			const run = cli(["validate", examples, "--fail-on", "warning"], undefined, VALIDATE_ALL_TIMEOUT);
			assert.ifError(run.error);
			assert.equal(run.signal, null, `opf validate ended by ${run.signal}`);
			const reports = JSON.parse(run.stdout).files;
			assert.equal(reports.length, files.length);
			for (const report of reports) {
				const file = report.file;
				const text = readFileSync(file, "utf8");
				const format = file.endsWith(".opf.md") ? "markdown" : "json";
				const result = await client.callTool({ name: "validate_deck", arguments: { document: text, format, failOn: "warning" } });
				assert.ok(!result.isError, `${file}: ${result.content[0].text}`);
				const got = result.structuredContent;
				const findings = withoutAssets(report.findings);
				assert.deepEqual(got.findings, findings, file);
				assert.deepEqual(got.counts, countsOf(findings), file);
				assert.equal(got.valid, report.valid, file);
				assert.equal(got.schemaValid, report.schemaValid, file);
				assert.deepEqual(got.checks, report.checks, file);
				assert.equal(got.format, format);
				assert.equal(got.ok, !findings.some((finding) => finding.severity !== "info"), file);
			}
		});

		test("takes a deck object, and fails on the severity asked for", async () => {
			const deck = { name: "Faint", language: "en-US", design: { background: "#FFFFFF" }, slides: [{ title: "Hello", text: [{ text: "faint", color: "#CCCCCC" }, " and normal"] }] };
			const lenient = (await client.callTool({ name: "validate_deck", arguments: { document: deck } })).structuredContent;
			assert.equal(lenient.ok, true);
			assert.equal(lenient.valid, true);
			assert.ok(lenient.findings.some((finding) => finding.ruleId === "opf/text-contrast" && finding.severity === "warning"));
			const finding = lenient.findings.find((item) => item.ruleId === "opf/text-contrast");
			for (const key of ["ruleId", "severity", "path", "message", "help"]) assert.ok(key in finding, key);
			const strict = (await client.callTool({ name: "validate_deck", arguments: { document: deck, failOn: "warning" } })).structuredContent;
			assert.equal(strict.ok, false);
			assert.equal(strict.valid, true, "a warning does not make a deck invalid");
		});

		test("asOf checks data freshness against the date the caller gives; an unknown data source is an error", async () => {
			const deck = { name: "Fresh", language: "en-US", datasources: { warehouse: { refreshEvery: "P1D" } }, datasets: { sales: { columns: ["Quarter", "Revenue"], rows: [["Q1", 12]], datasource: "warehouse", retrieved: "2026-01-01" } }, slides: [{ title: "Sales", table: { data: { dataset: "sales" } } }] };
			const call = async (document, extra = {}) => (await client.callTool({ name: "validate_deck", arguments: { document, ...extra } })).structuredContent;
			assert.ok(!(await call(deck)).findings.some((finding) => finding.ruleId === "opf/dataset-stale"), "no date, nothing is stale");
			const stale = (await call(deck, { asOf: "2026-11-25" })).findings.find((finding) => finding.ruleId === "opf/dataset-stale");
			assert.equal(stale?.severity, "warning");
			assert.equal(stale?.path, "/datasets/sales/retrieved");
			const unknown = await call({ ...deck, datasets: { sales: { ...deck.datasets.sales, datasource: "wharehouse" } } });
			assert.equal(unknown.valid, false);
			assert.ok(unknown.findings.some((finding) => finding.ruleId === "opf/datasource-unknown" && finding.severity === "error"));
		});

		test("reports syntax errors with a location, and invalid decks as not ok", async () => {
			const broken = (await client.callTool({ name: "validate_deck", arguments: { document: '{ "name": "x", "slides": [ }' } })).structuredContent;
			assert.equal(broken.ok, false);
			assert.equal(broken.valid, false);
			assert.equal(broken.schemaValid, null);
			assert.equal(broken.findings[0].ruleId, "opf/json-syntax");
			assert.ok(broken.findings[0].location.line >= 1);
			const wrong = (await client.callTool({ name: "validate_deck", arguments: { document: { name: "x", slides: [{ title: "A", chart: 4 }] } } })).structuredContent;
			assert.equal(wrong.ok, false);
			assert.ok(wrong.findings.some((item) => item.severity === "error"));
			const yaml = (await client.callTool({ name: "validate_deck", arguments: { document: "name: Y\nslides:\n  - title: [\n", format: "yaml" } })).structuredContent;
			assert.equal(yaml.ok, false);
			assert.match(yaml.findings[0].ruleId, /^yaml\//);
		});

		test("asks for the format of text that does not start with { or [", async () => {
			const result = await client.callTool({ name: "validate_deck", arguments: { document: "name: Y\nslides: []\n" } });
			assert.equal(result.isError, true);
			assert.equal(result.structuredContent, undefined, "an error carries no structured content, which a client would check against the output schema");
			assert.equal(failure(result).code, "unknown-input-format");
			const object = await client.callTool({ name: "validate_deck", arguments: { document: { name: "x", slides: [] }, format: "yaml" } });
			assert.equal(failure(object).code, "invalid-input");
		});

		test("convert names its own from argument when it cannot tell the form", async () => {
			const result = await client.callTool({ name: "convert", arguments: { document: "name: Y\nslides: []\n", to: "json" } });
			assert.equal(result.isError, true);
			const error = failure(result);
			assert.equal(error.code, "unknown-input-format");
			assert.equal(error.argument, "from");
			assert.match(error.error, /Pass from:/);
			const ok = (await client.callTool({ name: "convert", arguments: { document: "name: Y\nslides:\n  - title: A\n", from: "yaml", to: "json" } })).structuredContent;
			assert.equal(ok.ok, true);
			assert.equal(JSON.parse(ok.text).slides[0].title, "A");
		});
	});

	describe("get_schema", () => {
		test("returns a $defs name, as opf schema does with a pointer", async () => {
			const got = (await client.callTool({ name: "get_schema", arguments: { name: "Chart" } })).structuredContent;
			const expected = JSON.parse(cli(["schema", "presentation", "/$defs/Chart"]).stdout);
			assert.equal(got.name, "presentation");
			assert.equal(got.pointer, "/$defs/Chart");
			assert.deepEqual(got.schema, expected);
			assert.equal(got.schema.type, "object");
		});

		test("returns a schema by name and a part by pointer or $defs name", async () => {
			const whole = (await client.callTool({ name: "get_schema", arguments: {} })).structuredContent;
			assert.deepEqual(whole.schema, JSON.parse(cli(["schema"]).stdout));
			const slides = (await client.callTool({ name: "get_schema", arguments: { name: "presentation", pointer: "/properties/slides" } })).structuredContent;
			assert.deepEqual(slides.schema, JSON.parse(cli(["schema", "presentation", "/properties/slides"]).stdout));
			const byDef = (await client.callTool({ name: "get_schema", arguments: { name: "presentation", pointer: "Chart" } })).structuredContent;
			assert.equal(byDef.pointer, "/$defs/Chart");
			const layout = (await client.callTool({ name: "get_schema", arguments: { name: "layout" } })).structuredContent;
			assert.deepEqual(layout.schema, JSON.parse(cli(["schema", "layout"]).stdout));
		});

		test("says what it could not find and what is there", async () => {
			const unknown = failure(await client.callTool({ name: "get_schema", arguments: { name: "Charrt" } }));
			assert.equal(unknown.code, "unknown-schema");
			assert.match(unknown.error, /Did you mean Chart\?/);
			assert.ok(unknown.schemas.includes("presentation"));
			const pointer = failure(await client.callTool({ name: "get_schema", arguments: { pointer: "/properties/nope" } }));
			assert.equal(pointer.code, "unknown-schema-pointer");
		});
	});

	describe("catalog", () => {
		test("plain style, color and occasion words find a fitting record first", async () => {
			const first = async (kind, query) => (await client.callTool({ name: "search_catalog", arguments: { kind, query } })).structuredContent.records.map((record) => record.id);
			const themes = { professional: ["studio", "boardroom", "sidebar"], corporate: ["boardroom", "sidebar"], modern: ["signal", "studio"], simple: ["studio", "swiss"], clean: ["signal", "swiss"], minimal: ["minimal", "swiss"] };
			for (const [word, fitting] of Object.entries(themes)) assert.ok(fitting.includes((await first("themes", word))[0]), `${word}: ${await first("themes", word)}`);
			const colors = { white: "slate-gray", blue: "cobalt", navy: "navy-brass", green: "forest-green", red: "bold-red", black: "night", gold: "golden-yellow", orange: "burnt-orange" };
			for (const [word, id] of Object.entries(colors)) assert.equal((await first("color-schemes", word))[0], id, `${word}: ${await first("color-schemes", word)}`);
			for (const [words, id] of Object.entries({ lesson: "lesson", explainer: "explainer", "business plan": "business-plan", "case study": "case-study", comparison: "comparison", history: "history", thesis: "research-project" })) assert.equal((await first("narratives", words))[0], id, `${words}: ${await first("narratives", words)}`);
		});

		test("search_catalog finds layouts by words, like the records of opf catalog layouts", async () => {
			const all = JSON.parse(cli(["catalog", "layouts"]).stdout);
			const listed = (await client.callTool({ name: "search_catalog", arguments: { kind: "layouts", limit: 200 } })).structuredContent;
			assert.equal(listed.total, all.length);
			assert.deepEqual(listed.records.map((record) => record.id).sort(), all.map((record) => record.id).sort());
			const found = (await client.callTool({ name: "search_catalog", arguments: { kind: "layouts", query: "two columns" } })).structuredContent;
			assert.equal(found.records[0].id, "two-column");
			assert.ok(found.records[0].summary);
			assert.ok(found.records.every((record) => /two/i.test(JSON.stringify(record))));
			const limited = (await client.callTool({ name: "search_catalog", arguments: { kind: "layouts", limit: 3 } })).structuredContent;
			assert.equal(limited.returned, 3);
			assert.equal(limited.total, all.length);
			const hyphen = (await client.callTool({ name: "search_catalog", arguments: { kind: "color-schemes" } })).structuredContent;
			assert.equal(hyphen.kind, "color-schemes");
			assert.equal(hyphen.total, JSON.parse(cli(["catalog", "color-schemes"]).stdout).length);
		});

		test("get_catalog_record returns the record opf catalog prints", async () => {
			const got = (await client.callTool({ name: "get_catalog_record", arguments: { kind: "layouts", id: "two-column" } })).structuredContent;
			assert.deepEqual(got.record, JSON.parse(cli(["catalog", "layouts", "two-column"]).stdout));
			assert.equal(got.uri, "opf://catalog/layouts/two-column");
			const example = (await client.callTool({ name: "get_catalog_record", arguments: { kind: "examples", id: "full-feature-tour" } })).structuredContent;
			assert.deepEqual(example.record, JSON.parse(cli(["catalog", "examples", "full-feature-tour"]).stdout));
		});

		test("search_icons finds icons by name and keyword, and validate_deck reports an unknown icon with the nearest names (LH-14)", async () => {
			const found = (await client.callTool({ name: "search_icons", arguments: { query: "truck" } })).structuredContent;
			assert.equal(found.icons[0].icon, "lucide:truck");
			assert.ok(found.icons.some((icon) => icon.set === "tabler"));
			assert.deepEqual(found.sets.map((set) => [set.id, set.license]), [["lucide", "ISC"], ["tabler", "MIT"], ["phosphor", "MIT"], ["phosphor-fill", "MIT"], ["material-symbols", "Apache-2.0"], ["material-symbols-fill", "Apache-2.0"], ["health-icons", "CC0-1.0"], ["health-icons-fill", "CC0-1.0"]]);
			const keyword = (await client.callTool({ name: "search_icons", arguments: { query: "delivery", set: "lucide", limit: 5 } })).structuredContent;
			assert.ok(keyword.returned > 0 && keyword.icons.every((icon) => icon.set === "lucide"));
			const set = failure(await client.callTool({ name: "search_icons", arguments: { query: "x", set: "lucid" } }));
			assert.equal(set.code, "unknown-id");
			const deck = { name: "Icons", language: "en", slides: [{ title: "Why", list: [{ text: "Fast", icon: "lucide:truk" }] }] };
			const report = (await client.callTool({ name: "validate_deck", arguments: { document: deck } })).structuredContent;
			const unknown = report.findings.find((finding) => finding.ruleId === "opf/icon-unknown");
			assert.ok(unknown, JSON.stringify(report.findings));
			assert.ok(unknown.suggestions.some((entry) => entry.value === "lucide:truck"));
		});

		test("search_shapes finds presets by DrawingML name and common words, with adjust handles and a drawing (SH-06)", async () => {
			const shapes = async (arguments_) => (await client.callTool({ name: "search_shapes", arguments: arguments_ })).structuredContent;
			const arrow = await shapes({ query: "rightArrow" });
			assert.equal(arrow.shapes[0].shape, "rightArrow");
			assert.deepEqual(Object.keys(arrow.shapes[0]).sort(), ["adjust", "aspect", "category", "categoryTitle", "shape", "svg"]);
			assert.equal(arrow.shapes[0].category, "blockArrows");
			assert.equal(arrow.shapes[0].categoryTitle, "Block Arrows");
			assert.equal(arrow.shapes[0].aspect, 2);
			assert.deepEqual(arrow.shapes[0].adjust, [
				{ name: "adj1", default: 0.5, min: 0, max: 1, unit: "fraction", handle: true },
				{ name: "adj2", default: 0.5, min: 0, max: 1, unit: "fraction", handle: true },
			]);
			assert.match(arrow.shapes[0].svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 96 48"[^>]*><path d="M0 12 L72 12 L72 0 L96 24/);
			assert.ok(!/<script|href=/.test(arrow.shapes[0].svg));
			assert.deepEqual(arrow.categories.map((category) => category.id), ["lines", "rectangles", "basic", "blockArrows", "equations", "flowchart", "starsBanners", "callouts", "actionButtons"]);
			assert.equal(arrow.categories.reduce((sum, category) => sum + category.shapes, 0), 187);
			assert.equal((await shapes({ query: "wedgeRectCallout" })).shapes[0].shape, "rectangleCallout");
			assert.equal((await shapes({ query: "speech bubble" })).shapes[0].shape, "rectangleCallout");
			assert.equal((await shapes({ query: "cylinder" })).shapes[0].shape, "cylinder");
			const star = await shapes({ query: "star", category: "starsBanners", limit: 3 });
			assert.equal(star.returned, 3);
			assert.ok(star.total >= 12 && star.shapes.every((shape) => shape.category === "starsBanners"));
			const browse = await shapes({ category: "equations" });
			assert.deepEqual(browse.shapes.map((shape) => shape.shape), ["mathPlus", "mathMinus", "mathMultiply", "mathDivide", "mathEqual", "mathNotEqual"]);
			// The angle handles are degrees, and a value no handle moves is listed without one.
			const pie = (await shapes({ query: "pie", limit: 1 })).shapes[0];
			assert.deepEqual(pie.adjust.map((entry) => [entry.name, entry.unit, entry.handle]), [["adj1", "degrees", true], ["adj2", "degrees", true]]);
			const hexagon = (await shapes({ query: "hexagon", limit: 1 })).shapes[0];
			assert.deepEqual(hexagon.adjust.map((entry) => [entry.name, entry.handle]), [["adj", true], ["vf", false]]);
			assert.equal((await shapes({ query: "zzzzzz" })).total, 0);
		});

		test("names a kind or id that does not exist, with a suggestion", async () => {
			const kind = failure(await client.callTool({ name: "search_catalog", arguments: { kind: "layout" } }));
			assert.equal(kind.code, "unknown-catalog");
			assert.match(kind.error, /Did you mean layouts\?/);
			const id = failure(await client.callTool({ name: "get_catalog_record", arguments: { kind: "layouts", id: "two-colum" } }));
			assert.equal(id.code, "unknown-id");
			assert.match(id.error, /Did you mean two-column\?/);
		});
	});

	describe("convert", () => {
		const sample = ["technical/columns", "markdown/quarterly-review", "technical/full-feature-tour"].map((name) => path.join(examples, `${name}.opf.${name.startsWith("markdown") ? "md" : "json"}`));
		const deckOf = (text, format) => JSON.parse(cli(["convert", "-", "-", "--from", format, "--to", "json"], text).stdout);

		test("converts between json, yaml and markdown as opf convert does, and every form reads back to the same deck", async () => {
			for (const file of sample) {
				const text = readFileSync(file, "utf8");
				const from = file.endsWith(".md") ? "markdown" : "json";
				const original = deckOf(text, from);
				for (const to of ["json", "yaml", "markdown"]) {
					const result = await client.callTool({ name: "convert", arguments: { document: text, from, to } });
					assert.ok(!result.isError, `${file} to ${to}: ${result.content[0].text}`);
					const got = result.structuredContent;
					assert.equal(got.ok, true);
					assert.equal(got.from, from);
					assert.equal(got.to, to);
					const cliText = cli(["convert", "-", "-", "--from", from, "--to", to], text);
					assert.equal(got.text, cliText.stdout, `${file} to ${to} is what opf convert writes`);
					// JSON and YAML read back to the same deck. Markdown reads back to what opf convert reads back (it normalizes a few defaults,
					// such as a list level of 0), which is what the tool must also give.
					const readBack = deckOf(got.text, to);
					if (to !== "markdown") assert.deepEqual(readBack, original, `${file} through ${to}`);
					else if (!file.endsWith("full-feature-tour.opf.json")) assert.deepEqual(readBack, original, `${file} through ${to}`);
					const back = (await client.callTool({ name: "convert", arguments: { document: got.text, from: to, to: "json" } })).structuredContent;
					assert.deepEqual(JSON.parse(back.text), readBack, `${file} through ${to} and back, through the tool`);
				}
			}
		});

		test("takes a deck object and reports what Markdown could not carry", async () => {
			const deck = JSON.parse(readFileSync(sample[2], "utf8"));
			const got = (await client.callTool({ name: "convert", arguments: { document: deck, to: "markdown" } })).structuredContent;
			assert.equal(got.from, "json");
			assert.equal(typeof got.markdown.lossless, "boolean");
			if (!got.markdown.native) assert.ok(got.findings.some((finding) => finding.ruleId === "markdown/embedded"));
		});

		test("refuses a deck that is not valid, with its findings, and text that does not parse", async () => {
			const invalid = failure(await client.callTool({ name: "convert", arguments: { document: { name: "x", slides: [{ chart: 4 }] }, to: "yaml" } }));
			assert.equal(invalid.code, "invalid-document");
			assert.ok(invalid.findings.some((finding) => finding.severity === "error"));
			assert.ok(invalid.counts.error > 0);
			const broken = failure(await client.callTool({ name: "convert", arguments: { document: '{ "slides": [', to: "yaml" } }));
			assert.equal(broken.code, "invalid-json");
			const yaml = failure(await client.callTool({ name: "convert", arguments: { document: "slides: [", from: "yaml", to: "json" } }));
			assert.equal(yaml.code, "invalid-yaml");
		});
	});

	describe("search_docs and list_examples", () => {
		test("search_docs ranks pages, with a snippet and a resource URI that reads", async () => {
			const found = (await client.callTool({ name: "search_docs", arguments: { query: "chart highlight series", limit: 5 } })).structuredContent;
			assert.ok(found.results.length === 5 && found.total >= 5);
			assert.equal(found.results[0].uri, "opf://docs/chart-options");
			for (const hit of found.results) {
				assert.ok(hit.snippet.length > 20 && hit.score > 0);
				const read = await client.readResource({ uri: hit.uri });
				assert.ok(read.contents[0].text.length > 100, hit.uri);
			}
			assert.deepEqual(found.results.map((hit) => hit.score), found.results.map((hit) => hit.score).sort((a, b) => b - a));
			const rules = (await client.callTool({ name: "search_docs", arguments: { query: "opf/text-contrast" } })).structuredContent;
			assert.equal(rules.results[0].uri, "opf://docs/validate");
			const none = (await client.callTool({ name: "search_docs", arguments: { query: "zzzxqj" } })).structuredContent;
			assert.deepEqual(none, { query: "zzzxqj", total: 0, results: [] });
			const skill = (await client.callTool({ name: "search_docs", arguments: { query: "json patch undo editor" } })).structuredContent;
			assert.ok(skill.results.some((hit) => hit.kind === "skill"));
		});

		test("a model reads a variable's limits before it fills (FR-09): the schema and the docs name them, and validate_deck reports an overflow", async () => {
			const text = (await client.callTool({ name: "get_schema", arguments: { name: "TextVariable" } })).structuredContent;
			assert.deepEqual(Object.keys(text.schema.properties).filter((key) => key.startsWith("max")).sort(), ["maxLength", "maxLines"]);
			const list = (await client.callTool({ name: "get_schema", arguments: { name: "ListVariable" } })).structuredContent;
			assert.deepEqual(Object.keys(list.schema.properties).filter((key) => key.startsWith("max")), ["maxItems"]);
			const found = (await client.callTool({ name: "search_docs", arguments: { query: "maxLength maxLines maxItems variable-overflow", limit: 3 } })).structuredContent;
			assert.ok(found.results.some((hit) => hit.uri === "opf://docs/templates-and-variables"));
			const deck = { name: "Limits", template: true, variables: { headline: { type: "text", value: "A headline that is far too long", maxLength: 10 } }, slides: [{ title: "{{headline}}" }] };
			const report = (await client.callTool({ name: "validate_deck", arguments: { document: deck } })).structuredContent;
			assert.deepEqual(report.findings.filter((finding) => finding.ruleId === "opf/variable-overflow").map((finding) => [finding.severity, finding.path]), [["warning", "/variables/headline"]]);
			assert.equal(report.ok, true);
		});

		test("a model reads a variable's translations (FR-10): the schema and the docs name them, and validate_deck takes and reports them", async () => {
			for (const name of ["TextVariable", "ListVariable", "UrlVariable", "ImageVariable", "DateVariable"]) {
				const variable = (await client.callTool({ name: "get_schema", arguments: { name } })).structuredContent;
				assert.ok(Object.keys(variable.schema.properties).includes("translations"), name);
			}
			const number = (await client.callTool({ name: "get_schema", arguments: { name: "NumberVariable" } })).structuredContent;
			assert.equal(Object.keys(number.schema.properties).includes("translations"), false);
			const found = (await client.callTool({ name: "search_docs", arguments: { query: "variable translations language tag fall back", limit: 3 } })).structuredContent;
			assert.ok(found.results.some((hit) => hit.uri === "opf://docs/templates-and-variables"));
			const deck = { name: "Bilingual", language: "de", variables: { cta: { type: "text", value: "Book", translations: { de: { value: "Buchen" }, fr: { value: "Réserver" } } } }, slides: [{ title: "{{cta}}" }] };
			const report = (await client.callTool({ name: "validate_deck", arguments: { document: deck } })).structuredContent;
			assert.deepEqual(report.findings.filter((finding) => finding.ruleId.includes("translation")).map((finding) => [finding.ruleId, finding.path]), [["opf/variable-translation-unused", "/variables/cta/translations/fr"]]);
			assert.equal(report.ok, true);
		});

		test("list_examples lists the bundled decks and filters them", async () => {
			const all = (await client.callTool({ name: "list_examples", arguments: {} })).structuredContent;
			assert.equal(all.total, JSON.parse(cli(["catalog", "examples"]).stdout).length);
			assert.ok(all.categories.includes("technical"));
			for (const example of all.examples.slice(0, 5)) assert.equal(example.uri, `opf://examples/${example.slug}`);
			const technical = (await client.callTool({ name: "list_examples", arguments: { category: "technical", query: "chart" } })).structuredContent;
			assert.ok(technical.total > 0 && technical.examples.every((example) => example.category === "technical"));
			const bad = failure(await client.callTool({ name: "list_examples", arguments: { category: "technicl" } }));
			assert.equal(bad.code, "unknown-category");
		});
	});

	describe("resources", () => {
		test("lists docs, schemas, examples, catalog records and skills, and reads every one", async () => {
			const { resources } = await client.listResources();
			const uris = resources.map((resource) => resource.uri);
			assert.equal(new Set(uris).size, uris.length, "no duplicate URIs");
			for (const prefix of ["opf://docs/", "opf://schema/", "opf://examples/", "opf://catalog/", "opf://skills/"]) assert.ok(uris.some((uri) => uri.startsWith(prefix)), prefix);
			for (const uri of ["opf://docs/index", "opf://docs/format-card", "opf://schema/presentation", "opf://catalog/layouts/two-column", "opf://skills/opf-author", "opf://skills/opf-inspect"]) assert.ok(uris.includes(uri), uri);
			assert.equal(uris.filter((uri) => /^opf:\/\/skills\/opf-[a-z]+$/.test(uri)).length, 6);
			assert.equal(uris.filter((uri) => uri.startsWith("opf://examples/")).length, JSON.parse(cli(["catalog", "examples"]).stdout).length);
			for (const resource of resources) {
				const read = await client.readResource({ uri: resource.uri });
				const [content] = read.contents;
				assert.equal(content.uri, resource.uri);
				assert.equal(content.mimeType, resource.mimeType, resource.uri);
				assert.ok(content.text.length > 0, resource.uri);
				if (content.mimeType.includes("json")) JSON.parse(content.text);
			}
		});

		test("serves only the documentation meant for users", async () => {
			const { resources } = await client.listResources();
			const docs = resources.filter((resource) => resource.uri.startsWith("opf://docs/")).map((resource) => resource.uri.slice("opf://docs/".length));
			assert.ok(docs.length >= 30);
			for (const slug of ["format-card", "how-opf-works", "validate", "schema-reference", "cli", "mcp"]) assert.ok(docs.includes(slug), slug);
			assert.deepEqual(docs.filter((slug) => /handoff|evidence|status|backlog|security|pr-backlog|next-agent|\d{4}-\d{2}-\d{2}/i.test(slug)), []);
			assert.ok(!docs.includes("release-process") && !docs.includes("ecosystem-development"));
		});

		test("has resource templates for every kind, and reads a URI that no list names", async () => {
			const { resourceTemplates } = await client.listResourceTemplates();
			assert.deepEqual(resourceTemplates.map((template) => template.uriTemplate).sort(), ["opf://catalog/{kind}/{id}", "opf://docs/{slug}", "opf://examples/{slug}", "opf://schema/{+name}", "opf://skills/{+path}", "ui://opf/deck", "ui://opf/deck/{hash}"]);
			const slides = await client.readResource({ uri: "opf://schema/presentation#/properties/slides" });
			assert.deepEqual(JSON.parse(slides.contents[0].text), JSON.parse(cli(["schema", "presentation", "/properties/slides"]).stdout));
			const chart = await client.readResource({ uri: "opf://schema/presentation#Chart" });
			assert.deepEqual(JSON.parse(chart.contents[0].text), JSON.parse(cli(["schema", "presentation", "/$defs/Chart"]).stdout));
			assert.deepEqual(JSON.parse((await client.readResource({ uri: "opf://schema/Chart" })).contents[0].text), JSON.parse(chart.contents[0].text));
			const whole = await client.readResource({ uri: "opf://schema/layout" });
			assert.deepEqual(JSON.parse(whole.contents[0].text), JSON.parse(cli(["schema", "layout"]).stdout), "a whole schema carries the release it came from in its $comment, as opf schema prints it");
			assert.match(JSON.parse(whole.contents[0].text).$comment, /This copy is from @openpresentation\/opf \d+\.\d+\.\d+\.$/);
			const record = await client.readResource({ uri: "opf://catalog/color-schemes/burnt-orange" });
			assert.equal(JSON.parse(record.contents[0].text).id, "burnt-orange");
			const camel = await client.readResource({ uri: "opf://catalog/colorSchemes/burnt-orange" });
			assert.equal(camel.contents[0].text, record.contents[0].text);
			const reference = await client.readResource({ uri: "opf://skills/opf-author/references/content.md" });
			assert.match(reference.contents[0].text, /\S/);
		});

		test("names what it could not find", async () => {
			for (const uri of ["opf://docs/nope", "opf://schema/Nope", "opf://examples/nope", "opf://catalog/layouts/nope", "opf://catalog/nope/x", "opf://skills/nope", "opf://skills/opf-author/nope.md", "opf://elsewhere/x"]) {
				await assert.rejects(client.readResource({ uri }), /./, uri);
			}
			await assert.rejects(client.readResource({ uri: "opf://docs/handoff" }), /Unknown documentation page handoff/);
		});

		test("serves the bundled skills as the six entrypoints, without their scripts", async () => {
			const { resources } = await client.listResources();
			const skills = resources.filter((resource) => resource.uri.startsWith("opf://skills/"));
			assert.ok(skills.some((resource) => resource.uri === "opf://skills/opf-author/references/content.md"));
			assert.ok(!skills.some((resource) => /scripts|agents/.test(resource.uri)));
			const author = (await client.readResource({ uri: "opf://skills/opf-author" })).contents[0].text;
			// The repository's text: the plugin for Claude's markers (scripts/claude-plugin.mjs) are taken out, its omitted steps kept.
			const source = readFileSync(path.join(root, "skills/opf-author/SKILL.md"), "utf8").replaceAll("\r\n", "\n");
			assert.match(source, /<!-- plugin:omit -->/, "the source skill carries plugin markers");
			assert.doesNotMatch(author, /plugin:(omit|text)/);
			assert.equal(author, withoutPluginMarkers(source));
			assert.match(author, /## CLI workflow/, "a step the plugin leaves out is still served");
			assert.doesNotMatch(author, /When the user asks to see the deck, call `show_deck`/, "the plugin's own wording is not served");
		});
	});

	describe("start_here", () => {
		const start = async (goal) => (await client.callTool({ name: "start_here", arguments: goal === undefined ? {} : { goal } })).structuredContent;
		test("the path and the server instructions say to follow the brief, its language first", async () => {
			const { steps } = await start("a German lesson on renewable energy");
			assert.ok(steps.some((step) => /in their language and set language to match; keep the slide count, outline, colors, fonts/.test(step.action)));
			assert.match(client.getInstructions(), /person's language, set language to match, and keep the slide count, outline, colors and fonts/);
		});

		test("with no goal, gives the general learning path", async () => {
			const path = await start();
			assert.equal(path.goal, null);
			assert.deepEqual(path.docs.map((doc) => doc.uri), ["opf://docs/format-card", "opf://docs/how-opf-works"]);
			assert.deepEqual(path.skills.map((skill) => skill.name), ["opf-author"]);
			assert.ok(path.examples.length >= 2 && path.examples.every((example) => example.uri.startsWith("opf://examples/")));
			assert.ok(path.layouts.length >= 2 && path.themes.length >= 1);
			assert.deepEqual(path.validate.arguments.failOn, "warning");
			assert.equal(path.validate.tool, "validate_deck");
			assert.deepEqual(path.steps.map((step) => step.step), path.steps.map((_, at) => at + 1));
			assert.equal(path.steps[0].uri, "opf://docs/format-card");
			assert.ok(path.steps.some((step) => step.tool === "validate_deck" && step.arguments.failOn === "warning"));
			// DD-14: the design standard is a step of every path that writes a deck, and the default theme leads.
			const standard = path.steps.find((step) => step.uri === "opf://skills/opf-author/references/design-standard.md");
			assert.ok(standard && /showcase/.test(standard.why), JSON.stringify(path.steps));
			assert.match((await client.readResource({ uri: standard.uri })).contents[0].text, /^# Design standard/);
			assert.equal(path.themes[0].id, "studio");
			assert.deepEqual(path.layouts.map((layout) => layout.id), ["cover-split", "numbers", "chart-beside"]);
			assert.ok(!(await start("fix the validation errors in my deck")).steps.some((step) => step.uri === standard.uri));
		});

		test("for a goal, names the skill, the pages, examples, layouts and themes that fit it", async () => {
			const chart = await start("a quarterly board update with a revenue chart and a timeline");
			assert.equal(chart.goal, "a quarterly board update with a revenue chart and a timeline");
			assert.deepEqual(chart.skills.map((skill) => skill.name), ["opf-author"]);
			assert.equal(chart.docs[0].uri, "opf://docs/format-card");
			assert.ok(chart.docs.some((doc) => /chart/.test(doc.uri)), JSON.stringify(chart.docs));
			assert.ok(chart.examples.some((example) => /chart|timeline|quarter|board/.test(`${example.slug} ${example.name}`)), JSON.stringify(chart.examples));
			assert.ok(chart.layouts.some((layout) => /chart|timeline/.test(JSON.stringify(layout))), JSON.stringify(chart.layouts));
			for (const layout of chart.layouts) assert.match(layout.uri, /^opf:\/\/catalog\/layouts\//);
			for (const theme of chart.themes) assert.match(theme.uri, /^opf:\/\/catalog\/themes\//);
			assert.deepEqual(chart.validate.arguments.failOn, "warning");
			for (const uri of [...chart.docs, ...chart.skills, ...chart.examples, ...chart.layouts, ...chart.themes].map((item) => item.uri)) assert.ok((await client.readResource({ uri })).contents[0].text.length > 0, uri);

			const fix = await start("fix the validation errors in my deck");
			assert.equal(fix.skills[0].name, "opf-inspect");
			const theme = await start("change the theme and fonts to match our brand");
			assert.equal(theme.skills[0].name, "opf-presets");
			const patch = await start("undo a change and patch an existing deck");
			assert.equal(patch.skills[0].name, "opf-edit");
			const exportPath = await start("export to PowerPoint and PDF");
			assert.equal(exportPath.skills[0].name, "opf-export");
			const overflow = await start("text overflows, paginate it");
			assert.equal(overflow.skills[0].name, "opf-layout");
		});

		test("still returns a path for a goal that matches nothing", async () => {
			const odd = await start("zzzxqj");
			assert.deepEqual(odd.skills.map((skill) => skill.name), ["opf-author"]);
			assert.ok(odd.examples.length >= 2 && odd.layouts.length >= 2);
			assert.ok(odd.steps.length >= 6);
		});
	});

	describe("whats-new and the docs index", () => {
		test("opf://docs/whats-new carries the last releases of the changelog, newest first", async () => {
			const { resources } = await client.listResources();
			assert.ok(resources.some((resource) => resource.uri === "opf://docs/whats-new"));
			const text = (await client.readResource({ uri: "opf://docs/whats-new" })).contents[0].text;
			const changelog = readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
			const versions = [...changelog.matchAll(/^## (\d+\.\d+\.\d+)/gm)].map((match) => match[1]);
			const shown = [...text.matchAll(/^## (\d+\.\d+\.\d+)/gm)].map((match) => match[1]);
			// The newest release always, then older ones while there are at most five and the page stays within its budget
			// (tsup.config.ts): the 0.34.0 changelog made five releases 214,836 characters and this test red on main.
			const sizes = changelog.replaceAll("\r\n", "\n").split(/^(?=## )/m).filter((section) => /^## \d+\.\d+\.\d+/.test(section)).map((section) => section.length);
			let fit = 1;
			for (let size = sizes[0]; fit < Math.min(5, sizes.length) && size + sizes[fit] <= 120_000; fit++) size += sizes[fit];
			assert.deepEqual(shown, versions.slice(0, fit));
			assert.match(text, /^# What's new in OPF/);
			assert.match(text, fit === 1 ? /^The last release from the CHANGELOG/m : new RegExp(`^The last ${fit} releases from the CHANGELOG`, "m"));
			assert.ok(text.includes(changelog.split(/^## /m).find((section) => section.startsWith(versions[0])).split("\n")[2].slice(0, 60)), "the newest section's first entry");
			assert.ok(text.length > 2000 && (fit === 1 || text.length < 121_000), `${text.length} characters`);
		});

		test("opf://docs/index lists it, and carries the one neutral pointer to openpresentation.com", async () => {
			const index = (await client.readResource({ uri: "opf://docs/index" })).contents[0].text;
			assert.match(index, /opf:\/\/docs\/whats-new/);
			assert.match(index, /Hosted rendering, PPTX export, AI generation and storage are being built into the platform at openpresentation\.com\./);
			assert.equal(index.split("openpresentation.com").length - 1, 1);
			// Nowhere else: not in the tool descriptions, the instructions, the prompts or the other resources the server writes itself.
			const { tools } = await client.listTools();
			assert.ok(!client.getInstructions().includes("openpresentation.com"));
			assert.ok(!tools.some((tool) => JSON.stringify(tool).includes("openpresentation.com")));
			const { prompts } = await client.listPrompts();
			for (const prompt of prompts) {
				const got = await client.getPrompt({ name: prompt.name, arguments: { brief: "x", document: "{}", content: "x" } });
				assert.ok(!JSON.stringify(got.messages.filter((message) => message.content.type === "text")).includes("openpresentation.com"), prompt.name);
			}
		});
	});

	describe("prompts", () => {
		test("lists learn_opf, author_deck, fix_validation_findings and choose_layout, and fills them in", async () => {
			const { prompts } = await client.listPrompts();
			assert.deepEqual(prompts.map((prompt) => prompt.name).sort(), ["author_deck", "choose_layout", "fix_validation_findings", "learn_opf"]);
			const author = await client.getPrompt({ name: "author_deck", arguments: { brief: "Q3 results for the board", audience: "board", slides: "6" } });
			const text = author.messages.map((message) => (message.content.type === "text" ? message.content.text : message.content.resource.uri)).join("\n");
			assert.match(text, /Q3 results for the board/);
			assert.match(text, /validate_deck/);
			assert.ok(author.messages.some((message) => message.content.type === "resource" && message.content.resource.uri === "opf://docs/format-card"));
			assert.ok(author.messages.some((message) => message.content.type === "resource" && message.content.resource.uri === "opf://skills/opf-author"));
			// DD-14: the prompt asks for a theme and no styling, and carries the design standard.
			assert.ok(text.includes("design.theme (studio is the default; night for a dark deck, gazette for an editorial one)"));
			assert.match(text, /15 to 36 words on a slide/);
			assert.equal(author.messages.at(-1).content.resource.uri, "opf://skills/opf-author/references/design-standard.md");
			assert.equal(author.messages.at(-1).content.resource.text, withoutPluginMarkers(readFileSync(path.join(root, "skills/opf-author/references/design-standard.md"), "utf8").replaceAll("\r\n", "\n")));
			const fix = await client.getPrompt({ name: "fix_validation_findings", arguments: { document: '{"slides":[]}' } });
			assert.match(fix.messages[0].content.text, /\{"slides":\[\]\}/);
			const layout = await client.getPrompt({ name: "choose_layout", arguments: { content: "three metrics and a chart" } });
			assert.match(layout.messages[0].content.text, /three metrics and a chart/);
			assert.ok((await client.getPrompt({ name: "learn_opf" })).messages.length >= 2);
			await assert.rejects(client.getPrompt({ name: "author_deck", arguments: {} }), /./, "the brief is required");
		});
	});
});

describe("the bundled sources", () => {
	test("every listed doc page exists, none is a maintainer note, and the skills carry no scripts", () => {
		const sources = defaultSources();
		assert.deepEqual(sources.docs.map((doc) => doc.slug), DOC_SLUGS, "every slug in DOC_SLUGS is a page of docs/ (docs/mcp.md and docs/format-card.md included)");
		assert.equal(new Set(DOC_SLUGS).size, DOC_SLUGS.length);
		assert.deepEqual(DOC_SLUGS.filter((slug) => /handoff|evidence|status|backlog|security|next-agent|native-|\d{4}-\d{2}-\d{2}/i.test(slug)), []);
		assert.deepEqual(Object.keys(sources.skills).sort(), ["opf-author", "opf-edit", "opf-export", "opf-inspect", "opf-layout", "opf-presets"]);
		for (const [name, files] of Object.entries(sources.skills)) {
			assert.ok(files["SKILL.md"], name);
			assert.deepEqual(Object.keys(files).filter((file) => /^(scripts|agents)\//.test(file)), [], name);
		}
		assert.ok(sources.examples.length >= 100);
		const bytes = sources.docs.reduce((total, doc) => total + Buffer.byteLength(doc.markdown), 0);
		// Serve the exact checked-in public pages; byte growth must not be hidden by trimming documentation.
		for (const doc of sources.docs) assert.equal(doc.markdown, readFileSync(path.join(root, "docs", doc.slug + ".md"), "utf8").replaceAll("\r\n", "\n"), doc.slug);
		// Reviewed for v0.34.0 on 2026-11-12: 1,351,126 exact bytes over the same public pages (1,310,537 at 4e03508b6). The growth is
		// reviewed guidance, not maintainer notes: icon loading per host (icons.md), the viewer tools and set icons (mcp.md), the new rules
		// (validate.md), digits by language (design-resolution.md). The limit keeps the same 3% headroom over the reviewed size.
		// Reviewed for the 0.35 layout simplification on 2026-11-20, after merging v0.34.2: 1,392,535 exact bytes over the same public pages.
		// Main's part, 1,351,126 to 1,390,261 (v0.34.2 shortened mcp.md by 967), is the guidance merged since v0.34.0: the viewer in other hosts and adding the hosted server (mcp.md), the CLI findings
		// (cli.md), org-chart assistants and Venn overlaps (diagrams.md, smartart.md), the lone icon list by direction (icons.md), chart data
		// and shapes (chart-table-data.md, shapes.md). The 0.35 branch adds 2,274 net: the layout vocabulary (layout-templates.md +4,201,
		// smartart.md +666) less the removed keys (design-resolution.md, catalog-schema-reference.md, schema-reference.md). Same 3% headroom.
		// Reviewed for 0.35 step 9 (docs in the 0.35 vocabulary) on 2026-11-20: 1,395,487 exact bytes (main at cc8dbb14e: 1,395,272, after
		// steps 8 and the fix command). Step 9 adds 215 net: the composition model and layouts in llm-authoring.md (+420), the refusing
		// commands' opf fix hint in cli.md (+238) and the unresolved-reference rule's removed-layout sentence (validate.md +31), less the
		// removed 0.34 words (layout-templates.md -347, content-payloads.md -82, how-opf-works.md -42, yaml.md -6; dynamic-composition.md
		// +3). The limit is unchanged.
		// Reviewed for the 0.35 safe-fix promise (#1385) on 2026-11-20: 1,397,584 exact bytes (main at 0da537b11: 1,395,487). It adds
		// 2,097: what safe means, the repair-check default and the drawing mark in validate.md (+934), cli.md (+596) and node.md (+284),
		// and changesDrawing in the generated finding-schema-reference.md (+283). The limit is unchanged.
		// Reviewed for the chartPrimary replacement on 2026-11-20: 1,397,930 exact bytes (after #1385: 1,397,584). It adds 346: the slide
		// composition that keeps a removed design.chartPrimary's split, in design-resolution.md (+215) and dynamic-composition.md (+131),
		// where both pages named the chart-beside layout, which has no region for a table. The limit is unchanged.
		// Reviewed for the example decks' pictures in the viewer on 2026-11-20: 1,399,982 exact bytes (after the chartPrimary replacement:
		// 1,397,930). It adds 2,052 in mcp.md: the app-only read_example_files (its table row, the viewer's images paragraph, the server
		// tools row and the examples' files in the sources), and how a hosted viewer gets the pictures. The limit is unchanged.
		// Reviewed for the 0.35 examples on 2026-11-20, measured before the spelling change below (1,400,113 against 1,399,982). It adds 131 in
		// examples.md: the international gallery decks are English tagged with their region's English (they named ja, pt, de and a
		// right-to-left ar), and the arrangement layouts are the 0.35 ones (process, vertical-process, inverted-pyramid for flow).
		// The limit is unchanged.
		// Reviewed for American spelling on 2026-11-20: 1,399,865 exact bytes (main at ddf6580e0: 1,399,982). Spelling only: "colour" to
		// "color", "centre" to "center", "behaviour" to "behavior" and the like remove 117 bytes over 18 pages (validate.md -66). The limit is unchanged.
		// Reviewed for the 0.35 alignment (fixes write the new form, no 0.34 drawing emulation) on 2026-11-20: 1,399,907 exact bytes
		// (main at c58cf0ba6: 1,399,865). It adds 42: the removed keys' fixes say the engine composes the slide and a composition sets a
		// specific arrangement (design-resolution.md +75, dynamic-composition.md -33), fix() returns the 0.35 form (node.md +39), embed
		// replaces a stale copy with the current record (default-catalog.md +32), and opf fix drops layoutWithCells (cli.md -71). The
		// limit is unchanged.
		// Reviewed for the always-listed read_example_files on 2026-11-22: 1,400,272 exact bytes (main at 9523eddc3: 1,400,038).
		// It adds 234 in mcp.md: the tool is listed whenever the viewer is offered, and a host that leaves the examples' files out
		// answers every path as missing. The limit is unchanged.
		// Reviewed for the 0.35 font defaults (a deck that declares no language) on 2026-11-23: 1,402,000 exact bytes (main at cf79e66a7:
		// 1,400,272). It adds 1,728: the section on a deck with no language whose text is Arabic or Hebrew (design-resolution.md +1,558)
		// and the missing-language rule naming the slides it read (validate.md +170). The limit is unchanged.
		// Reviewed for the 0.37.0 format changes on 2026-11-25 (vetoable): 1,437,909 exact bytes with the document id (FR-01) on main at
		// 04f265afc, which already documents the limits on a variable's value, the ids on list items, bullets, events and rows, and slide
		// links, and was under the limit without it. Every 0.37.0 item documents a new part of the format (data sources, typed columns,
		// the computed metric and the rest are still to come), so the limit comes back to the 3% headroom, rounded up to 1,000 bytes:
		// 1,482,000.
		// Reviewed for the computed metric (FR-06) on 2026-11-26 (vetoable): 1,496,616 exact bytes on main at a0421001c (typed columns,
		// translations and embed are documented there) with FR-06, 14,616 over the limit above. The table color scale, bands with the bullet
		// chart, the gauge and the key renames each document a new part of the format too, so the limit comes back to the 3% headroom,
		// rounded up to 1,000 bytes: 1,542,000.
		// Reviewed for FR-21 (#1613, sized blocks at their region's anchor) on 2026-12-16 (vetoable, release operator): 1,547,581 exact bytes on the branch head ff5f7f792 (CI), over 1,542,000;
		// main already sits within 0.21% of that limit. FR-21 (#1613, sized blocks at their region's anchor) documents a new part of the format, so the limit comes back to the 3% headroom over
		// the head's bytes, rounded up to 1,000 bytes: 1,595,000.
		// Reviewed for the surfaces (FR-14) on 2026-12-16 after the merge with origin/main 255147cec: 1,566,521 exact bytes, under the limit
		// above, which stays (FR-14's earlier raise to 1,599,000 is dropped).
		// Re-checked after the merge with origin/main ffa628e64 (FR-20): 1,575,336 exact bytes, under the limit, which stays.
		// Reviewed for FR-15 (#1693, anchors in two directions and the block anchor) on 2026-12-16 (vetoable, release operator): 1,597,410 exact
		// bytes on the branch head fb802872e (CI), over 1,595,000; main at 542396f8e was under it. FR-15 documents a new part of the format
		// (dynamic-composition.md about +7,600, the 0.38 migration +3,900, the schema reference +2,900, validate.md +2,500, the opf-layout
		// skill +2,300), so the limit comes back to the 3% headroom over the head's bytes, rounded up to 1,000 bytes: 1,646,000.
		// 2026-12-17 (vetoable): the icon chips (FR-12, #1626) measured 1,616,498 exact bytes after the merge with origin/main 5d9f9d15e (FR-15,
		// #1711), under the limit; origin/main a1969ceeb (with FR-12 and LH-200 #1668) measures 1,644,393. The title keys (#1690), merged with
		// it, document design.title, design.subtitle, design.titleSlide and design.tag, the title rule, the one design order, opf/design-precedence
		// and opf fix's keep step, and take it to 1,683,393 exact bytes, over 1,646,000, so the limit comes back to the 3% headroom over the
		// merged tree's bytes, rounded up to 1,000 bytes: 1,734,000.
		// 2026-12-17: the block rules (FR-18, #1617), merged with origin/main 23e930a90 (1,683,393 exact bytes), document BlockRule, the
		// block rule paragraph of layout-templates.md, opf/rule-not-drawn (validate.md) and the schema reference rows, and measure
		// 1,686,303 (+2,910), under the limit, which stays.
		// 2026-12-19 (0.38.0 batch 3, vetoable): the documentation of the cleanup A and B key forms, the placement page, row alignment, the layout
		// type and the header and footer style measure 1,740,637 exact bytes, over 1,734,000; back to 3% above, rounded up to 1,000 bytes: 1,793,000.
		// Reviewed for playback (#1865) on 2026-12-25 (vetoable), after the merge with origin/main f162a443d: clips, views, slide timing and
		// transitions, asset downloads and the web page and video exports document new parts of the format and tools, and the tree measures
		// 1,794,527 exact bytes, over 1,793,000; back to 3% above, rounded up to 1,000 bytes: 1,849,000.
		// 0.40: the format changes, themes that build on others, drawings, the table options, the list diagrams and the overlay shape options
		// document new parts of the format; the tree measures 1,858,950 exact bytes, over 1,849,000; back to 3% above, rounded up to
		// 1,000 bytes: 1,915,000.
		// 2026-12-30 (0.41.0): trendlines, axes in powers of ten, smooth scatter lines, 100% stacked lines, stock charts without an opening price,
		// Morph and the built-in table styles document new parts of the format; the tree measures 1,915,478 exact bytes, over 1,915,000; back
		// to 3% above, rounded up to 1,000 bytes: 1,973,000.
		assert.ok(bytes < 1_973_000, `${bytes} bytes of documentation`);
	});
});

describe("opf-mcp as a process", () => {
	test("has a help that names the setup and a version, and refuses arguments", () => {
		const run = (args) => spawnSync(process.execPath, [BIN, ...args], { encoding: "utf8", timeout: 30000 });
		const help = run(["--help"]);
		assert.equal(help.status, 0);
		assert.match(help.stdout, /npx -y @openpresentation\/mcp/);
		assert.match(help.stdout, /opf:\/\/docs\//);
		assert.equal(run(["--version"]).stdout.trim(), JSON.parse(readFileSync(path.join(here, "../package.json"), "utf8")).version);
		assert.equal(run(["serve"]).status, 2);
	});

	test("exits when the client closes stdin, and writes only protocol on stdout", async () => {
		const child = spawn(process.execPath, [BIN], { stdio: ["pipe", "pipe", "pipe"] });
		let out = "";
		child.stdout.on("data", (chunk) => (out += chunk));
		const exited = new Promise((resolve) => child.once("exit", (code) => resolve(code)));
		child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "raw", version: "1" } } })}\n`);
		await new Promise((resolve) => setTimeout(resolve, 1500));
		child.stdin.end();
		assert.equal(await exited, 0);
		const lines = out.split("\n").filter(Boolean);
		assert.equal(lines.length, 1);
		assert.equal(JSON.parse(lines[0]).result.serverInfo.name, "opf");
	});

	test("opf mcp of the CLI runs it when the package is installed (here: the working directory is this package)", async () => {
		const transport = new StdioClientTransport({ command: process.execPath, args: [CLI, "mcp"], cwd: path.resolve(here, ".."), stderr: "pipe" });
		const client = new Client({ name: "via-cli", version: "1.0.0" });
		await client.connect(transport);
		try {
			assert.equal(client.getServerVersion().name, "opf");
			const found = await client.callTool({ name: "get_schema", arguments: { name: "Chart" } });
			assert.equal(found.structuredContent.pointer, "/$defs/Chart");
		} finally {
			await client.close();
		}
	});

	test("the entries that run on an edge import no Node builtin and no file API at their top level", () => {
		const dist = path.resolve(here, "../dist");
		for (const entry of ["index.js", "server.js"]) {
			const seen = new Set();
			const walk = (file) => {
				if (seen.has(file)) return;
				seen.add(file);
				for (const match of readFileSync(path.join(dist, file), "utf8").matchAll(/^(?:import|export)\b[^;]*?from\s*["']\.\/([^"']+)["']/gm)) walk(match[1]);
			};
			walk(entry);
			for (const file of seen) assert.doesNotMatch(readFileSync(path.join(dist, file), "utf8").split("\n").filter((line) => /^(?:import|export)\b/.test(line)).join("\n"), /["'](?:node:|\.\/stdio)/, `${entry} reaches ${file}, which imports a Node builtin or the stdio wrapper`);
		}
	});
});
