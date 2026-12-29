// opf#509: MathJax's typesetting with the STIX Two Math font, turned into one path per equation. Bundled into `dist/math-engine.js` by
// scripts/build-math.mjs; nothing else imports MathJax. The equation comes in as MathML that core wrote, so MathJax reads no LaTeX and
// loads nothing: the font files that core's alphabet needs are imported here.
import { mathjax } from "@mathjax/src/mjs/mathjax.js";
import { MathML } from "@mathjax/src/mjs/input/mathml.js";
import { SVG } from "@mathjax/src/mjs/output/svg.js";
import { liteAdaptor } from "@mathjax/src/mjs/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "@mathjax/src/mjs/handlers/html.js";
import { MathJaxStix2Font } from "@mathjax/mathjax-stix2-font/mjs/svg.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/accents.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/arrows.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/cyrillic.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/dingbats.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/double-struck.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/enclosed.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/fraktur.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/greek.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/latin-b.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/latin-i.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/latin.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/math.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/monospace.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/sans-serif.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/script.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/shapes.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/stretchy.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/symbols-other.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/symbols.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/upright.js";
import "@mathjax/mathjax-stix2-font/mjs/svg/dynamic/variants.js";

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const output = new SVG({ fontCache: "none", fontData: MathJaxStix2Font, linebreaks: { inline: false } });
const document = mathjax.document("", { InputJax: new MathML(), OutputJax: output });
// MathJax fetches a font file when it meets a sign of it; these are here already.
for (const file of Object.values(MathJaxStix2Font.dynamicFiles)) if (file.setup) { file.promise = Promise.resolve(); file.setup(output.font); }

const number = (node, name) => Number.parseFloat(adaptor.getAttribute(node, name) ?? "0") || 0;
/** `outer` after `inner`, as SVG matrices [a b c d e f]. */
const times = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
function matrix(transform) {
	let out = [1, 0, 0, 1, 0, 0];
	for (const [, name, list] of (transform ?? "").matchAll(/([a-z]+)\s*\(([^)]*)\)/gi)) {
		const [p = 0, q] = list.trim().split(/[\s,]+/).map(Number);
		if (name === "translate") out = times(out, [1, 0, 0, 1, p, q ?? 0]);
		else if (name === "scale") out = times(out, [p, 0, 0, q ?? p, 0, 0]);
		else if (name === "rotate") { const angle = p * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle); out = times(out, [cos, sin, -sin, cos, 0, 0]); }
		else throw new Error(`An equation has a transform that cannot be drawn: ${name}`);
	}
	return out;
}
const round = (value) => String(Math.round(value * 10) / 10_000).replace(/^(-?)0\./, "$1.");
/** Moves path data by a matrix. A stretched bar is cut to `box`, where MathJax shows only a part of a longer one. */
function movePath(d, [a, b, c, e, f, g], box) {
	let out = "";
	for (const [, command, list] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
		const values = (list.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
		if (command === "Z" || command === "z") { out += "Z"; continue; }
		if (!"MLC".includes(command)) throw new Error(`An equation has a path command that cannot be drawn: ${command}`);
		const points = [];
		for (let i = 0; i + 1 < values.length; i += 2) {
			let x = a * values[i] + c * values[i + 1] + f, y = b * values[i] + e * values[i + 1] + g;
			if (box) { x = Math.min(Math.max(x, box[0]), box[2]); y = Math.min(Math.max(y, box[1]), box[3]); }
			points.push(`${round(x)} ${round(y)}`);
		}
		out += command + points.join(" ");
	}
	return out;
}
/** Every shape under a node of MathJax's drawing, as one path. */
function collect(node, at, box, out) {
	const kind = adaptor.kind(node);
	if (kind === "#text" || kind === "#comment") return;
	if (kind === "text") throw new Error(`The equation font has no "${adaptor.textContent(node)}"`);
	let here = times(at, matrix(adaptor.getAttribute(node, "transform")));
	if (kind === "path") { const d = adaptor.getAttribute(node, "d"); if (d) out.push(movePath(d, here, box)); return; }
	if (kind === "rect") {
		const x = number(node, "x"), y = number(node, "y"), w = number(node, "width"), h = number(node, "height");
		if (w > 0 && h > 0 && adaptor.getAttribute(node, "fill") !== "none") out.push(movePath(`M${x} ${y}L${x + w} ${y}L${x + w} ${y + h}L${x} ${y + h}Z`, here, box));
		return;
	}
	if (kind === "svg") {
		const x = number(node, "x"), y = number(node, "y"), w = number(node, "width"), h = number(node, "height");
		const [left = 0, top = 0, wide = w, high = h] = (adaptor.getAttribute(node, "viewBox") ?? "").split(/\s+/).filter(Boolean).map(Number);
		const corners = [[x, y], [x + w, y + h]].map(([p, q]) => [here[0] * p + here[2] * q + here[4], here[1] * p + here[3] * q + here[5]]);
		box = [Math.min(corners[0][0], corners[1][0]), Math.min(corners[0][1], corners[1][1]), Math.max(corners[0][0], corners[1][0]), Math.max(corners[0][1], corners[1][1])];
		here = times(here, [w / wide, 0, 0, h / high, x - left * w / wide, y - top * h / high]);
	}
	for (const child of adaptor.childNodes(node)) collect(child, here, box, out);
}

/** Every outline ends where it began: LibreOffice fills only closed ones. */
const closed = (d) => d.replace(/([^Z])(?=M|$)/g, (_, last) => `${last}Z`);

export const engine = {
	name: "MathJax with STIX Two Math",
	/** One equation in em, from the start of its baseline, y down. */
	draw(mathml, display) {
		const root = adaptor.tags(document.convert(mathml, { display }), "svg")[0];
		const [left, top, width, height] = (adaptor.getAttribute(root, "viewBox") ?? "0 0 0 0").split(/\s+/).map(Number);
		const paths = [];
		for (const child of adaptor.childNodes(root)) collect(child, [1, 0, 0, 1, -left, 0], undefined, paths);
		return { width: width / 1000, ascent: -top / 1000, descent: (height + top) / 1000, d: closed(paths.join("")) };
	},
};
