// Named colors in every ColorRef position (schema review of opf#1711, finding 6). No named color is all hex digits;
// a reader that tested for hex before it tested for a name must still draw the name. Each named color is written in every position the schema
// gives a ColorRef (or a SchemeColorName), enumerated from spec/schemas/opf.schema.json, and the deck must draw and export exactly as the
// same deck with the scheme's own hex for that name written as a literal: the preview's SVG and the PPTX's XML parts are compared.
// Text is the exception (#1732): a named color keeps 4.5:1 there against the slide, or the fill the text stands on, so where the scheme's value
// falls short the literal is core's lifted color. Chart marks keep 3:1, which every value here has on the light chart slide.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gallery } from "@openpresentation/gallery";
import { unzipDrawn } from "../../pptx/test/helpers/drawn-colors.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..", "..", "..");
const opf = await import(pathToFileURL(path.join(repo, "packages", "javascript", "dist", "index.js")).href);
const composition = await import(pathToFileURL(path.join(repo, "packages", "javascript", "dist", "composition.js")).href);
const schema = JSON.parse(fs.readFileSync(path.join(repo, "spec", "schemas", "opf.schema.json"), "utf8"));

// Every place in the schema's $defs that takes a ColorRef or a SchemeColorName, as "Def.property" (anyOf/oneOf/items steps dropped).
function colorPositions() {
	const found = new Set();
	const walk = (node, def, at) => {
		if (Array.isArray(node)) {
			for (const child of node) walk(child, def, at);
			return;
		}
		if (!node || typeof node !== "object") return;
		if (node.$ref === "#/$defs/ColorRef" || node.$ref === "#/$defs/SchemeColorName") found.add([def, ...at].join("."));
		for (const [key, child] of Object.entries(node)) {
			if (key === "$ref") continue;
			if (key === "properties") for (const [name, value] of Object.entries(child)) walk(value, def, [...at, name]);
			else walk(child, def, at);
		}
	};
	for (const [def, node] of Object.entries(schema.$defs)) if (def !== "ColorRef" && def !== "SchemeColorName") walk(node, def, []);
	return found;
}

const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

// The deck, with `c` in every position and `named` in the two that take only a scheme color name (a hex is not allowed there): each slide
// names the positions it covers.
function deck(c, colorScheme, named = c, text = () => c) {
	// A background's gradient and pattern are the ones a shape's fill takes (OPF 0.40), so the shapes' slide names those positions.
	const slides = [
		{ covers: ["ColorBackground.color"], slide: { title: "Solid", design: { background: { color: c } } } },
		{ covers: [], slide: { title: "Gradient", design: { background: { gradient: { angle: 0, stops: [{ color: c, position: 0 }, { color: "light1", position: 1 }] } } } } },
		{ covers: [], slide: { title: "Pattern", design: { background: { pattern: { preset: "ltUpDiag", foregroundColor: c, backgroundColor: c } } } } },
		{
			covers: ["ImageRecolor.dark", "ImageRecolor.light", "Overlay.color"],
			slide: { title: "Image", design: { background: { image: { src: "asset:pixel", recolor: { dark: c, light: c }, overlay: { color: c, opacity: 0.4 } } } } },
		},
		{
			covers: ["ShapeFill", "ColorTransform.color", "Stroke.color", "Shadow.color", "InnerShadow.color", "Glow.color", "IconStyle.color", "Gradient.stops.color", "Pattern.foregroundColor", "Pattern.backgroundColor"],
			slide: {
				title: "Shapes",
				shapes: [
					{ shape: { name: "rectangle", fill: c, stroke: { color: c, width: 3 }, shadow: { color: c } }, x: 0.05, y: 0.3, width: 0.2, height: 0.2, icon: { name: "lucide:users", color: c } },
					{ shape: { name: "ellipse", fill: { color: c, lighten: 0.3 }, innerShadow: { color: c }, glow: { color: c } }, x: 0.3, y: 0.3, width: 0.2, height: 0.2 },
					{ shape: { name: "rectangle", fill: { gradient: { stops: [{ color: c, position: 0 }, { color: "light1", position: 1 }] } } }, x: 0.55, y: 0.3, width: 0.2, height: 0.2 },
					{ shape: { name: "rectangle", fill: { pattern: { preset: "smGrid", foregroundColor: c, backgroundColor: c } } }, x: 0.78, y: 0.3, width: 0.17, height: 0.2 },
				],
			},
		},
		{
			covers: ["BlockRule.color", "ChipStyle.fill", "ChipStyle.color"],
			slide: { title: "Blocks", blocks: [{ shape: "roundedRectangle", text: "Margin held", icon: "lucide:users", rule: { position: "below", color: c } }, { list: [{ text: "Chip", icon: "lucide:users" }], icon: { chip: { shape: "ellipse", fill: c, color: c } } }] },
		},
		{ covers: ["SurfaceBar.color"], slide: { title: "Bars", design: { surface: "card", card: { bar: { color: c } } }, blocks: [{ text: "A card of the deck" }, { text: "Its own bar", surface: { preset: "card", bar: { edge: "top", color: c } } }] } },
		{
			covers: ["Numbering.color"],
			slide: { title: "Numbered", numbering: { style: "numbers", color: c, chip: { shape: "ellipse", fill: c, color: c } }, list: ["One", "Two"] },
		},
		{
			covers: ["TitleStyle.color", "TitleRule.color", "SubtitleStyle.color", "TagStyle.color", "ListBulletStyle.color", "HeaderFooterStyle.color"],
			slide: {
				title: "Styled",
				subtitle: "Below the title",
				tag: "Tag",
				bullets: ["First", "Second"],
				design: {
					title: { color: text("Styled"), rule: { position: "below", color: c } },
					subtitle: { color: text("Styled") },
					tag: { color: text("Styled", c), chip: { fill: c, color: text("Styled", c) } },
					list: { bullet: { character: "•", color: c } },
					footer: { center: { text: "Footer" }, color: text("Styled") },
				},
			},
		},
		{ covers: ["TitleSlideTitleStyle.color"], slide: { layout: "cover", title: "Title slide", subtitle: "Styled title slide", design: { titleSlide: { title: { color: text("Title slide") } } } } },
		{
			covers: ["Chart.colors", "ChartBand.color", "ChartLineStroke.color"],
			slide: {
				title: "Chart",
				chart: {
					type: "column",
					data: { columns: ["Quarter", "Sales", "Spread"], rows: [["Q1", 3, 0.5], ["Q2", 4, 0.4]] },
					mapping: { category: "Quarter", series: ["Sales"] },
					colors: [c],
					errorBars: [{ plus: { column: "Spread" }, stroke: { color: c } }],
					bands: [{ to: 2, color: named }, { to: 5 }],
					referenceLines: [{ value: 3.5, stroke: { color: c } }],
				},
			},
		},
		{ covers: ["ChartHighlight.color", "ChartHighlight.mutedColor", "ChartHighlight.relatedColor"], slide: { title: "Highlight", chart: { type: "column", data: { columns: ["Quarter", "Sales"], rows: [["Q1", 3], ["Q2", 4]] }, highlight: { categories: ["Q2"], related: ["Q1"], color: c, mutedColor: c, relatedColor: c } } } },
		{
			covers: ["TableCellStyle.fill", "TableCellStyle.color", "Line.color", "TableColorScale.colors"],
			slide: {
				title: "Table",
				table: {
					columns: ["Region", "Q1", "Q2"],
					rows: [
						[{ value: "North", style: { fill: c, color: text("Table", c), borders: { bottom: { color: c } } } }, 3, 4],
						["South", 2, 5],
					],
					colorScale: { columns: ["Q1", "Q2"], colors: [named, "surface"] },
				},
			},
		},
		{
			covers: ["TableSectionStyle.fill", "TableSectionStyle.color"],
			slide: { title: "Table style", table: { style: { preset: "lines", header: { fill: c, color: text("Table style", c) } }, columns: ["Region", "Q1"], rows: [["North", 3], ["South", 2]] } },
		},
		{
			covers: ["ChartAxis.labels.color", "ChartSeries.fill", "ChartSeries.dataLabels.color", "ChartSeries.dataLabels.chip"],
			slide: { title: "Chart axes and series", chart: { type: "column", data: { columns: ["Quarter", "Plan", "Actual"], rows: [["Q1", 3, 4], ["Q2", 4, 5]] }, axes: { value: { labels: { color: text("Chart axes and series") } } }, series: [{ name: "Plan", fill: c }, { name: "Actual", dataLabels: { color: text("Chart axes and series"), chip: "light1" } }] } },
		},
		{
			covers: ["ChartSeries.marker.fill", "ChartDataLabels.color", "ChartDataLabels.chip"],
			slide: { title: "Chart labels", chart: { type: "line", data: { columns: ["Quarter", "Plan"], rows: [["Q1", 3], ["Q2", 4]] }, series: [{ name: "Plan", marker: { shape: "square", fill: c } }], dataLabels: { color: "dark1", chip: c } } },
		},
		{ covers: ["Metric.color"], slide: { title: "Metric", metric: { value: "42%", label: "Share", color: text("Metric") } } },
		{ covers: ["DiagramHighlight.color", "DiagramHighlight.mutedColor"], slide: { title: "Diagram", diagram: { source: "flowchart LR\n  Build --> Ship", highlight: { nodes: ["Ship"], color: c, mutedColor: c } } } },
		{ covers: ["ListItem.color"], slide: { title: "Steps", layout: "process", list: [{ text: "Order", color: c }, "Pack", "Ship"] } },
		{ covers: ["TimelineEvent.color"], slide: { title: "Dates", timeline: { style: "gantt", events: [{ what: "Order", color: c, start: 1, duration: 2 }, { what: "Ship", duration: 1 }] } } },
		{ covers: ["TextRun.color"], slide: { title: "Runs", text: [{ text: "Churn up", color: text("Runs") }, " this quarter"] } },
	];
	return { covers: slides.flatMap((entry) => entry.covers), document: { name: "Every position", language: "en-US", assets: { pixel }, design: { theme: "studio", colorScheme }, slides: slides.map((entry) => entry.slide) } };
}

// The scheme's own value for each name: a hex (written as a literal in the export) and a slot (written as that theme slot).
const HEX = { positive: "#1A7F37", negative: "#9A1B1B", neutral: "#4B5563", highlight: "#7A3E00", related: "#5B6C8F", muted: "#D9D4CC" };
const SLOT = { positive: "accent2", negative: "accent4", neutral: "accent5", highlight: "accent6", related: "accent3", muted: "light2" };
const STUDIO = JSON.parse(fs.readFileSync(path.join(repo, "packages", "gallery", "catalog", "color-schemes", "studio.json"), "utf8"));
const EXPORT = { timestamp: "2026-01-01T00:00:00Z", seed: 1, date: "2026-12-18" };
const text = new TextDecoder();

const svgs = async (document) => (await opf.convert(document, { format: "svg" })).files.map((file) => text.decode(file.bytes));
async function pptxParts(document) {
	const result = await opf.convert(document, { format: "pptx", ...EXPORT });
	// As drawn: a named color lifted for contrast is written as a theme color with transforms, which follows PowerPoint's background styles,
	// while an authored hex stays fixed. Both must give the same color on the slide.
	const drawn = unzipDrawn(result.files[0].bytes, { masters: true });
	// The OPF round-trip tags (ppt/tags/) and the hex-encoded payloads in chart extensions record the authored name ('negative' or the
	// literal), as they should; everything drawn is compared.
	// A table style's id is made from what the style states, so it differs where a legible color is written as a literal; its content is compared.
	const compared = Object.entries(drawn).filter(([part]) => part.endsWith(".xml") && !part.startsWith("docProps/") && !part.startsWith("ppt/tags/"));
	return Object.fromEntries(compared.map(([part, bytes]) => [part, text.decode(bytes).replace(/(data|val)="[0-9A-F]{40,}"/g, '$1="…"').replaceAll("></a:srgbClr>", "/>").replace(/(<a:tableStyleId>|\bstyleId=")\{[0-9A-F-]{36}\}/g, "$1{…}")]));
}

test("the deck covers every ColorRef position the schema has", () => {
	const positions = colorPositions();
	assert.ok(positions.size >= 38, `the walk found ${positions.size} positions`);
	// TextRun.color is an open string (any ColorRef or a name of the scheme), so the walk does not find it; the deck covers it as well.
	assert.deepEqual([...positions].sort(), deck("negative", { id: "studio" }).covers.filter((position) => position !== "TextRun.color").sort());
});

for (const name of ["negative", "positive", "neutral", "highlight", "related", "muted"]) {
	for (const [form, values] of [["hex", HEX], ["slot", SLOT]]) {
		test(`'${name}' in every position draws and exports as the scheme's ${name} (a ${form}), never as a hex shorthand`, async () => {
			const colorScheme = { id: "studio", ...values };
			const value = values[name];
			// A hex cannot stand where only a scheme color name is allowed: there the hex run keeps the name on both sides (the slot run tests it).
			const named = deck(name, colorScheme).document;
			// The literal of a text in the name: the scheme's own value while it reads 4.5:1 on its ground, else core's color for it.
			const text = (title, fill) => {
				const roles = opf.resolveSlideContext(named, named.slides.findIndex((slide) => slide.title === title), { catalogs: [gallery] }).resolved.roles;
				const scheme = { ...STUDIO, ...colorScheme }, resolve = (reference, more) => composition.resolveColorRef(reference, { colorScheme: scheme, roles, fallback: "", ...more });
				const drawn = resolve(name, { namedColorContrast: 4.5, ...(fill ? { namedColorGround: resolve(name) } : {}) });
				return drawn === resolve(value) ? value : drawn;
			};
			const literal = deck(value, colorScheme, form === "hex" ? name : value, text).document;
			const findings = opf.validate(named, { only: ["format"] }).findings.filter((finding) => finding.severity === "error");
			assert.deepEqual(findings.map((finding) => `${finding.path}: ${finding.message}`), []);
			const [namedSvg, literalSvg] = [await svgs(named), await svgs(literal)];
			namedSvg.forEach((svg, index) => {
				assert.equal(svg, literalSvg[index], `slide ${index + 1} (${named.slides[index].title}) differs from the literal ${value}`);
			});
			const [namedParts, literalParts] = [await pptxParts(named), await pptxParts(literal)];
			for (const [part, xml] of Object.entries(namedParts)) {
				assert.equal(xml, literalParts[part], `${part} differs from the literal ${value}`);
			}
		});
	}
}

test("'negative' on a scheme that sets no named colors takes the engine's red everywhere", async () => {
	const colorScheme = { accent1: "#2F5597", accent2: "#C55A11", accent3: "#7F7F7F", accent4: "#BF9000", accent5: "#2E75B6", accent6: "#548235", dark1: "#000000", dark2: "#44546A", light1: "#FFFFFF", light2: "#E7E6E6" };
	const { document } = deck("negative", colorScheme);
	// The engine's red for the slide's ground: the text slide's ground here is accent1 (dark), so the light red, made legible on it.
	const runs = { ...document, slides: [document.slides.at(-1)] };
	const { background } = opf.resolveSlideContext(runs, 0).resolved.roles;
	const red = composition.sentimentColor("negative", background);
	assert.notEqual(red, "#B91C1C", "a dark ground takes the dark-ground red");
	assert.match((await svgs(runs))[0], new RegExp(`fill="${red}"`, "i"), `a text run in 'negative' on ${background} draws in ${red}`);
});
