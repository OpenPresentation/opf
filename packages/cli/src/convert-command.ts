// `opf convert <input> <output>` (RR-75): every change of format, the formats named by the file names or by --from and --to.
// It absorbed render, export, import, from-md, to-md, from-yaml and to-yaml. Input: a deck (.json, .opf.yaml, .yml, .opf.md, and a
// plain .md, read as OPF Markdown), a PowerPoint file (.pptx), a LibreOffice Impress file (.odp, .otp), a Keynote Interchange Format file (.keyx), or stdin (`-`, with --from or sniffed). Output: a deck form, a PDF,
// a PPTX, an ODP, a KEYX, one PNG or SVG per slide beside the output, a .zip of the slides, or stdout (`-`, with --to). A flag applies only when its
// format is involved; any other use is a usage error (exit 2). Drawing and PowerPoint run core's export engine
// (`@openpresentation/opf/internal/engine`, the engine of `convert` of `@openpresentation/opf`) through the optional peers.
import path from "node:path";
import type { ConvertOptions, ConvertedFile, Finding, FindingSeverity, Presentation } from "@openpresentation/opf";
import { fromYaml } from "@openpresentation/opf/yaml";
import { type ConversionPlan, OPFApiError, type ImportResult, type Importer, type SlideToolFormat, exportFormatOf, importFormatOf, importPresentation, fitsSlideTool, isMarpText, isSlideTool, slideToolOf, keynoteHint, loadImporter, planConversion, writePlanned } from "@openpresentation/opf/internal/engine";
import { fromMarkdown, toMarkdown } from "@openpresentation/opf/markdown";
import { type CommandSpec, oneOf, parseArgs, printHelp } from "./args.js";
import { CLI_CATALOGS } from "./catalogs.js";
import { WRITE_CHECK, reaches } from "./check.js";
import { DECK_MEDIA, type DeckFormat, checkText, fenceWarning, formatNamed, nameOf, namedFormatOf, readFailure, serialize } from "./deck.js";
import { CliError, fromApiError, usage } from "./errors.js";
import { type DoctorFormat, hasPictures, installHint } from "./install.js";
import { checkOutput, checkOutputPattern, json, readBytes, samePath, saveText } from "./io.js";
import { type Host, type OutputFact, documentFailure, envelope, failOnOf, inputFact, outputFact, printReport } from "./runtime.js";

/** The package that read or wrote a presentation file, as the report names it. */
const importedBy = ({ pptx, odp, keyx }: Pick<ImportResult, "pptx" | "odp" | "keyx">) => ({ ...(pptx ? { pptx } : {}), ...(odp ? { odp } : {}), ...(keyx ? { keyx } : {}) });
const isImport = (format: string): format is Importer["format"] => format === "pptx" || format === "odp" || format === "keyx" || isSlideTool(format);
type ExportTarget = "pdf" | "pptx" | "potx" | "odp" | "keyx" | "png" | "svg" | "html" | "mp4" | SlideToolFormat;
type Target = { kind: "deck"; format: DeckFormat } | { kind: "export"; format: ExportTarget; zip: boolean };

const MD_INPUT = ["split", "title"] as const;
const YAML_INPUT = ["aliases"] as const;
const PPTX_INPUT = ["signals"] as const;
const EXPORT_ONLY = ["slides", "include-hidden", "paginate", "keep-slides", "scale", "raster", "text", "charts", "diagrams", "provenance", "images", "body-text", "smart-art", "slide-numbers", "typefaces", "reader", "embed-fonts", "comments", "as", "date", "asset-dir", "offline", "click-seconds", "fps", "height", "reveal-path", "fonts"] as const;
const MEDIA: Record<string, string> = { svg: "image/svg+xml", png: "image/png", pdf: "application/pdf", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", potx: "application/vnd.openxmlformats-officedocument.presentationml.template", odp: "application/vnd.oasis.opendocument.presentation", keyx: "application/zip", zip: "application/zip", html: "text/html", mp4: "video/mp4", marp: "text/markdown", slidev: "text/markdown", reveal: "text/html" };

export const spec: CommandSpec = {
	name: "convert",
	usage: ["opf convert <input|-> <output|-> [--from <format>] [--to <format>] [--force] [--fail-on <level>] [format flags]"],
	summary: "Convert a deck, a .pptx, an .odp, a .keyx or a Marp, Slidev or reveal.js deck to another form: a deck form, PDF, PPTX, a PowerPoint template (POTX), ODP, KEYX, a Marp, Slidev or reveal.js deck, PNG or SVG per slide, a web page that presents itself, an MP4 video, a .zip of slides, or stdout.",
	operands: ["<input> (a deck, a .pptx or .potx, an .odp, a .keyx, or - for stdin)", "<output> (a file whose extension names the format, or - for stdout with --to)"],
	positional: [2, 2],
	values: ["from", "to", "fail-on", "split", "title", "signals", "slides", "scale", "text", "charts", "diagrams", "provenance", "images", "body-text", "smart-art", "slide-numbers", "typefaces", "reader", "embed-fonts", "as", "template-slides", "date", "asset-dir", "click-seconds", "fps", "height", "reveal-path"],
	repeated: ["fonts"],
	flags: ["force", "aliases", "schema-comment", "drop-unsupported", "include-hidden", "paginate", "keep-slides", "raster", "offline", "comments"],
	help: `Formats. Input: .json, .opf.yaml/.yaml/.yml, .opf.md and a plain .md (OPF Markdown, an outline included), .pptx, .potx (a PowerPoint
template: a deck that starts from its design and layouts), .ppsx, their macro forms .pptm, .potm and .ppsm (the macros stay behind), .odp and .otp (LibreOffice Impress), .keyx (Keynote, beta), a Marp, Slidev or
reveal.js deck (.marp.md, .slidev.md, .reveal.html; a plain .md or .html with --from marp|slidev|reveal, and a .md whose front matter says marp: true), or - (stdin: --from json|yaml|md|pptx|potx|odp|keyx|marp|slidev|reveal, else text starting with { or [ is JSON). Output: .json, .opf.yaml/.yml, .opf.md, .pdf, .pptx, .potx
(the design as a PowerPoint template, without the slides), .odp, .keyx, .marp.md, .slidev.md and .reveal.html (a plain .md or .html
with --to marp|slidev|reveal; the pictures, clips and fonts the deck names are written beside it, in deck.marp-media/, deck.reveal-media/ or, for Slidev, public/deck.slidev-media/),
.html (one page that presents the deck without a network, clips and speaker notes inside), .mp4 (a video of the whole deck at the times it sets, recorded with an installed Chrome or Edge), .png and .svg (one file per slide beside the output: slides/deck.png gives slides/deck-1.png, padded to the largest slide
number written, so deck-01.png from ten slides; one selected slide is written to the output itself; {n} in the output is the
slide number: slides/slide-{n}.png always numbers its files, even for one slide, and with --slides 2,5 writes slide-2.png and
slide-5.png; any other {key}, and {n} in a single-file output, is exit 2), .zip (the slides as png, or svg with --to svg;
entries named like slides/deck.png's files; with --to html an offline package: index.html, deck.opf.json,
media/ and inventory.json with the SHA-256 of each file), or - (stdout: --to json|yaml|md|pdf|pptx|potx|odp|keyx|png|svg|html|mp4|marp|slidev|reveal|zip; png and svg need exactly
one slide). --to that disagrees with the output's extension is refused.

Flags, each only where its format is involved (otherwise exit 2):
  Markdown input   --split <auto|rules|headings>  slides at --- lines, and in an outline with none at # headings (auto, the default)
                   --title <text>                 the deck name unless the front matter sets one
  YAML input       --aliases                      expand anchors, aliases and merge keys (at most 100)
  .pptx input      --signals <file>               also write the per-shape layout and style signals as JSON
  YAML output      --schema-comment               start with the yaml-language-server $schema line
  Markdown output  --drop-unsupported             leave out what the dialect has no syntax for (listed as loss) instead of
                                                  embedding it as YAML in a fence
  pdf, png, svg    --slides <1,3-5>  --include-hidden
  every export     --date <YYYY-MM-DD>  --fonts <dir|profile.json>... (.ttf and .otf files, or a font profile)  --asset-dir <dir>  --offline
                   --paginate                     split every slide that overflows, as opf paginate does. Without it a slide
                                                  of sibling blocks of one kind (eight timelines) that overflows continues on
                                                  further slides between whole blocks (slide-continued, report continued)
                   --keep-slides                  draw every slide as written, also one that overflows
  .potx in or out  --template-slides <none|keep>  none (the default): a template opens as a deck with one empty title slide,
                                                  and is saved with one; keep: with the sample slides, or the deck's slides
  pptx, potx       --charts <auto|native|picture>  --images <compatible|preserve>  --provenance <full|references-only|none>
                   --diagrams <shapes|picture>    shapes (the default): native shapes, text and connectors for the diagram
                                                  families that passed their comparison with the preview in PowerPoint; the
                                                  others stay pictures (diagram-shapes-unavailable). picture: each diagram one
                                                  SVG picture
                   --body-text <measured|native>  measured (the default): every wrapped line is its own text box, laid out as the
                                                  preview draws it. native: opt in to whole paragraphs, a wrapped title as the
                                                  Title placeholder and a text or list as one body, so PowerPoint and Keynote
                                                  re-wrap edited text; what it cannot carry stays measured (native-body-fallback)
                   --smart-art <live|shapes>      a pyramid, matrix or cycle layout: live (the default) writes live SmartArt where
                                                  PowerPoint draws it as the preview does, else native shapes (smartart-
                                                  unavailable says why); shapes writes native shapes always
                   --slide-numbers <static|live>  a footer like "{{slide.number}} / {{deck.slideCount}}": live (the default)
                                                  keeps the slide-number field, so PowerPoint renumbers it, but Keynote shows it
                                                  as the digit alone; static writes the number as fixed text, so Keynote shows
                                                  the words too. A bare {{slide.number}} stays a live field either way
                   --typefaces <selected|safe>    selected (the default): the families the deck chose; a viewer without one
                                                  substitutes another font (typeface-not-office-safe names them). safe: write
                                                  each Latin text family as Arial, Georgia, Courier New or Times New Roman,
                                                  on every Windows and macOS machine, and lay the text out with it, so every
                                                  viewer breaks lines where the file does (typeface-replaced)
                   --embed-fonts <open|none>      open (the default): write the open font faces the file names (OFL, Apache,
                                                  MIT or UFL licensed, and embeddable by their own permissions) into it,
                                                  whole, so PowerPoint shows them where they are not installed; a licensed
                                                  font (Aptos, Calibri) is never embedded (font-not-embedded names an open one
                                                  that could not be). none: embed no font, as earlier releases did
                   --comments                     write the deck's comments, with their replies: as comments of PowerPoint or LibreOffice (.pptx,
                                                  .odp, .potx with its slides kept) or as notes in a .pdf that is not --raster. Without it
                                                  they are left out and the report says how many (comments-omitted)
                   --reader <powerpoint|keynote>  the application the file is for. powerpoint (the default) sets nothing.
                                                  keynote sets --typefaces safe --slide-numbers static --smart-art shapes
                                                  (a flag given beside it wins), for a file read in Keynote; a PowerPoint
                                                  reader of it gets Arial, Georgia and Courier New, fixed slide numbers beside
                                                  words and no live SmartArt
  pptx             --as <native|images>           native (the default): editable shapes, text and charts. images: a
                                                  fidelity fallback, each slide one full-bleed PNG picture drawn like the
                                                  preview (--scale, default 2), with its speaker notes and its text as the
                                                  picture's alt text; it needs no fonts and has no editable text
  png, raster pdf, --scale <0.1-8>                1 draws the 1280 x 720 reference slide at 1280 x 720 pixels
  pptx --as images
  pdf              --raster                       each page a picture instead of selectable vector text
  mp4              --click-seconds <n>            seconds for each slide that waits for a click (default 5)
                   --fps <1-60>  --height <144-2160>  pictures per second (30) and height in pixels (1080)
  marp, slidev,    --embed-fonts <open|none>      open (the default): the open font files stand beside the deck; none: the text shows in
  reveal                                          the fonts of the computer that opens it
  reveal           --reveal-path <path>           where reveal.js is, such as reveal.js/dist beside the page, so that it opens without a
                                                  network. Without it the page loads version 6.0.2 from the jsDelivr network
  svg              --text <fonts|system|paths>    embed the faces the slide uses (fonts), none (system), or draw outlines (paths)

The deck is checked (format and references) first; findings at or above --fail-on (default error) write nothing (exit 1). An
existing output needs --force. Drawing never loads system fonts; images and clips resolve next to the input unless --asset-dir,
and those at https addresses are downloaded into the output unless --offline. PDF, PNG, SVG, HTML, MP4, PPTX, POTX, ODP, KEYX and the slide tools' decks need the optional @openpresentation/opf-render (and opf-pptx for .pptx and .potx, opf-odp for .odp, opf-keyx for .keyx); a missing one is
exit 2 with the one command that installs it (see opf doctor). The report: { command, ok, input, outputs: [{ file, sha256,
bytes, mediaType }], findings, counts, format, ... }, on stderr when the output is stdout.

Examples:
  opf convert deck.opf.md slides/deck.png --slides 1,3-5 --scale 2
  opf convert deck.opf.md "slides/slide-{n}.png"
  opf convert deck.pptx deck.opf.md --signals signals.json
  opf convert deck.opf.json brand.potx
  opf convert brand.potx deck.opf.json
  opf convert deck.opf.json deck.odp
  opf convert deck.odp deck.opf.json
  opf convert deck.opf.json deck.keyx
  opf convert outline.md deck.opf.yaml
  opf convert deck.opf.json talk.marp.md
  opf convert slides.md deck.opf.json --from slidev
  opf convert deck.opf.json index.html --to reveal
  opf convert deck.opf.json deck.opf.yaml --schema-comment
  opf convert deck.opf.json deck.pptx --typefaces safe
  opf convert deck.opf.json deck.pptx --reader keynote
  opf convert deck.opf.json deck.pptx --as images
  opf convert deck.opf.json deck.html
  opf convert deck.opf.json deck.zip --to html
  opf convert deck.opf.json deck.mp4 --click-seconds 8
  opf convert deck.opf.md - --to pdf > deck.pdf`,
};

const SOURCE_FORMATS = ["json", "yaml", "md", "markdown", "pptx", "potx", "odp", "keyx", "marp", "slidev", "reveal"] as const;
const TARGET_FORMATS = ["json", "yaml", "md", "markdown", "pdf", "pptx", "potx", "odp", "keyx", "png", "svg", "html", "mp4", "marp", "slidev", "reveal", "zip"] as const;

/** The flags of `names` that were given. */
const given = (options: Record<string, string | true>, repeated: Record<string, string[]>, names: readonly string[]) => names.filter((name) => options[name] !== undefined || repeated[name]?.length);
const flagList = (names: string[]) => names.map((name) => `--${name}`).join(", ");

function targetOf(output: string, to: (typeof TARGET_FORMATS)[number] | undefined): Target {
	const deckTo = formatNamed(to);
	if (output === "-") {
		if (to === undefined) throw usage("Writing to stdout needs --to: json, yaml, md, pdf, pptx, potx, odp, keyx, png, svg, html, mp4, marp, slidev, reveal or zip.", "missing-value", { option: "--to" });
		if (deckTo) return { kind: "deck", format: deckTo };
		return to === "zip" ? { kind: "export", format: "png", zip: true } : { kind: "export", format: to as ExportTarget, zip: false };
	}
	if (path.extname(output).toLowerCase() === ".zip") {
		if (to !== undefined && to !== "png" && to !== "svg" && to !== "html") throw usage(`A .zip output holds png or svg slides, or an html package; --to ${to} is none of them.`, "invalid-value", { option: "--to" });
		checkOutputPattern(output, false);
		return { kind: "export", format: (to ?? "png") as "png" | "svg" | "html", zip: true };
	}
	// A plain .md or .html is a deck of the slide tool that --to names.
	const exported = to !== undefined && isSlideTool(to) && slideToolOf(output) === undefined && fitsSlideTool(output, to) ? to : exportFormatOf(output);
	const deck = exported ? undefined : namedFormatOf(output);
	if (!exported && !deck) {
		if (/\.md$/i.test(output)) throw usage(`Name a Markdown deck output .opf.md (${output} is a plain .md, which only an input may be), or add --to marp or --to slidev for a deck of that tool.`, "invalid-output-name", { file: output });
		throw usage(`opf convert writes .json, .opf.yaml, .yml, .opf.md, .pdf, .pptx, .potx, .odp, .keyx, .png, .svg, .html, .mp4, .marp.md, .slidev.md, .reveal.html or .zip files, or - with --to; ${output} is none of them.`, "invalid-output-name", { file: output });
	}
	const named = (exported ?? deck) as string;
	if (to !== undefined && (deckTo ?? to) !== named) throw usage(`--to ${to} does not match the output ${output}, which is ${named === "markdown" ? "md" : named}.`, "invalid-value", { option: "--to" });
	// `{n}` in a .png or .svg output is the slide number; any other output is one file and takes no placeholder (exit 2).
	checkOutputPattern(output, exported === "png" || exported === "svg");
	return exported ? { kind: "export", format: exported, zip: false } : { kind: "deck", format: deck as DeckFormat };
}

/** The format the install hint is for. */
const hintFormat = (target: Extract<Target, { kind: "export" }>, raster: boolean): DoctorFormat => (target.format === "pdf" && raster ? "pdf-raster" : target.format === "potx" ? "pptx" : isSlideTool(target.format) ? "html" : target.format);

function sourceOf(input: string, raw: string, from: (typeof SOURCE_FORMATS)[number] | undefined): DeckFormat | Importer["format"] {
	if (from === "potx") return "pptx";
	if (from !== undefined && isImport(from)) return from;
	const imported = from === undefined && input !== "-" ? importFormatOf(input) : undefined;
	if (imported) return imported;
	// Markdown whose front matter says `marp: true` is a Marp deck; --from md reads it as OPF Markdown all the same.
	if (from === undefined && !namedFormatOf(input) && (input === "-" || /\.md$/i.test(input)) && isMarpText(raw)) return "marp";
	const format = formatNamed(from) ?? namedFormatOf(input, true);
	if (format) return format;
	if (/^[\s\uFEFF]*[[{]/.test(raw)) return "json";
	throw usage(`Cannot tell the form of ${nameOf(input)}: JSON starts with { or [. Pass --from yaml|md|pptx|potx|odp|keyx|marp|slidev|reveal (or --from json).${keynoteHint(input)}`, "unknown-input-format", { file: nameOf(input) });
}

export async function run(args: string[], host: Host): Promise<void> {
	const parsed = parseArgs(spec, args);
	if (parsed === "help") return printHelp(spec);
	const { positional, options, repeated } = parsed;
	const [input, output] = positional as [string, string];
	const from = oneOf("--from", options.from, SOURCE_FORMATS);
	const to = oneOf("--to", options.to, TARGET_FORMATS);
	const failOn = failOnOf(options);
	const target = targetOf(output, to);
	oneOf("--charts", options.charts, ["auto", "native", "picture"] as const);
	oneOf("--diagrams", options.diagrams, ["picture", "shapes"] as const);
	oneOf("--provenance", options.provenance, ["full", "references-only", "none"] as const);
	oneOf("--images", options.images, ["compatible", "preserve"] as const);
	oneOf("--body-text", options["body-text"], ["measured", "native"] as const);
	oneOf("--smart-art", options["smart-art"], ["live", "shapes"] as const);
	oneOf("--slide-numbers", options["slide-numbers"], ["static", "live"] as const);
	oneOf("--typefaces", options.typefaces, ["selected", "safe"] as const);
	oneOf("--reader", options.reader, ["powerpoint", "keynote"] as const);
	oneOf("--embed-fonts", options["embed-fonts"], ["open", "none"] as const);
	const templateSlides = oneOf("--template-slides", options["template-slides"], ["none", "keep"] as const);
	oneOf("--as", options.as, ["native", "images"] as const);
	oneOf("--text", options.text, ["fonts", "system", "paths"] as const);

	// Output-side scope, before anything is read.
	const exportFlags = given(options, repeated, EXPORT_ONLY);
	if (target.kind === "deck" && exportFlags.length) throw usage(`${flagList(exportFlags)} ${exportFlags.length === 1 ? "applies" : "apply"} to pdf, pptx, potx, odp, keyx, png, svg, html, mp4, marp, slidev and reveal outputs, not to a deck written as ${target.format === "markdown" ? "md" : target.format}.`, "option-not-applicable", { options: exportFlags.map((name) => `--${name}`) });
	if (options.paginate && options["keep-slides"]) throw usage("--paginate splits overflowing slides and --keep-slides draws every slide as written; choose one.", "invalid-value", { options: ["--paginate", "--keep-slides"] });
	if (options["schema-comment"] && !(target.kind === "deck" && target.format === "yaml")) throw usage("--schema-comment applies to a YAML output.", "option-not-applicable", { option: "--schema-comment" });
	if (options["drop-unsupported"] && !(target.kind === "deck" && target.format === "markdown")) throw usage("--drop-unsupported applies to a Markdown (.opf.md) output.", "option-not-applicable", { option: "--drop-unsupported" });
	const split = oneOf("--split", options.split, ["auto", "rules", "headings"] as const);
	const signalsFile = options.signals === undefined ? undefined : String(options.signals);
	if (signalsFile !== undefined && (signalsFile === "-" || (output !== "-" && samePath(signalsFile, output)))) throw usage("--signals needs a file of its own: not -, and not the output.", "invalid-value", { option: "--signals" });
	if (input !== "-" && output !== "-" && samePath(input, output)) throw usage(`The input and the output are the same file (${output}).`);

	// The input and its form.
	const bytes = await readBytes(input);
	const raw = Buffer.from(bytes).toString("utf8");
	const sourceFormat = sourceOf(input, raw, from);
	const scoped = (names: readonly string[], applies: boolean, what: string) => {
		const used = given(options, repeated, names);
		if (used.length && !applies) throw usage(`${flagList(used)} ${used.length === 1 ? "applies" : "apply"} to ${what}.`, "option-not-applicable", { options: used.map((name) => `--${name}`) });
	};
	scoped(MD_INPUT, sourceFormat === "markdown", "a Markdown input (.md, .opf.md or --from md)");
	scoped(YAML_INPUT, sourceFormat === "yaml", "a YAML input");
	scoped(PPTX_INPUT, sourceFormat === "pptx", "a .pptx input");
	const templateOut = target.kind === "export" && target.format === "potx";
	if (templateSlides !== undefined && !templateOut && sourceFormat !== "pptx") throw usage("--template-slides applies to a PowerPoint template (.potx), as input or output.", "option-not-applicable", { options: ["--template-slides"] });
	const importFormat = isImport(sourceFormat) ? sourceFormat : undefined;
	const inputReport = inputFact(input, bytes);
	const context = { input: inputReport, opfVersion: host.opfVersion, cli: host.cliVersion };

	try {
		if (importFormat && target.kind === "export") return await exportDeck(bytes, input, output, target, options, repeated, failOn, context, undefined, importFormat);
		// The deck, read and checked, every finding located in its text.
		let presentation: Presentation;
		let findings: Finding[];
		let signals: { version?: number } | undefined;
		let importer: ReturnType<typeof importedBy> | undefined;
		if (isImport(sourceFormat)) {
			const imported = await importPresentation(bytes, { catalogs: CLI_CATALOGS, signals: signalsFile !== undefined, templateSlides }, await loadImporter(sourceFormat));
			presentation = imported.result.presentation;
			findings = imported.result.findings;
			signals = imported.result.signals;
			importer = importedBy(imported.result);
		} else {
			const report =
				sourceFormat === "markdown"
					? fromMarkdown(raw, { catalogs: CLI_CATALOGS, validate: WRITE_CHECK, ...(split ? { split } : {}), ...(options.title !== undefined ? { defaults: { name: String(options.title) } } : {}) })
					: sourceFormat === "yaml"
						? fromYaml(raw, { catalogs: CLI_CATALOGS, validate: WRITE_CHECK, aliases: options.aliases === true })
						: (() => {
								const checked = checkText(raw, "json", WRITE_CHECK);
								return { ...checked.report, presentation: checked.deck as unknown as Presentation };
							})();
			if (sourceFormat === "json" ? report.schemaValid === null : report.findings.some((found) => found.severity === "error" && /^(yaml|markdown)\//.test(found.ruleId)))
				throw readFailure(nameOf(input), sourceFormat, report.findings.filter((found) => found.severity === "error" && (sourceFormat === "json" || /^(yaml|markdown)\//.test(found.ruleId))));
			if (!report.valid) throw documentFailure("convert", `${nameOf(input)} is not valid OPF; nothing was written.`, report.findings, { input: inputReport });
			presentation = report.presentation as Presentation;
			findings = report.findings;
		}
		if (target.kind === "export") return await exportDeck(presentation, input, output, target, options, repeated, failOn, context, findings);

		// A deck written as a deck.
		let text: string;
		let markdown: Record<string, unknown> | undefined;
		if (target.format === "markdown") {
			const written = toMarkdown(presentation, { unsupported: options["drop-unsupported"] ? "drop" : "embed" });
			text = written.markdown;
			markdown = { lossless: written.report.lossless, native: written.report.native, embedded: written.report.embedded, loss: written.report.loss };
			// A part the dialect has no syntax for is a warning, not an error: the Markdown is complete (embedded) or says what it left out.
			if (!written.report.native) {
				const dropped = options["drop-unsupported"] === true;
				const count = dropped ? written.report.loss.length : written.report.embedded.length;
				findings = [
					...findings,
					{
						ruleId: dropped ? "markdown/dropped" : "markdown/embedded",
						severity: "warning",
						category: "format",
						path: "",
						scope: "document",
						message: dropped ? `${count} part(s) have no Markdown syntax and were left out.` : `${count} part(s) have no Markdown syntax and are embedded as YAML in opf-slide or opf-block fences (nothing is lost).`,
						help: dropped ? "See markdown.loss in the report." : "See markdown.embedded in the report; --drop-unsupported leaves them out.",
					} as Finding,
				];
			}
		} else text = serialize(presentation, target.format, { schemaComment: options["schema-comment"] === true });
		const planned = [outputFact(output, text, DECK_MEDIA[target.format])];
		const extra = { format: target.format, ...(markdown ? { markdown } : {}), ...importer, opfVersion: host.opfVersion, cli: host.cliVersion };
		if (reaches(findings, failOn)) throw documentFailure("convert", `Findings at or above --fail-on ${failOn}; nothing was written.`, findings, { input: inputReport, outputs: planned.map((item) => ({ ...item, planned: true })) });
		const toStdout = output === "-";
		if (!toStdout) await checkOutput(output, options.force === true);
		if (signalsFile !== undefined) await checkOutput(signalsFile, options.force === true);
		const fences = target.format === "markdown" ? fenceWarning(text, isImport(sourceFormat) ? undefined : { format: sourceFormat, raw }, toStdout ? "the output" : output) : undefined;
		if (fences) process.stderr.write(fences);
		const outputs: OutputFact[] = [...planned];
		if (toStdout) process.stdout.write(text);
		else await saveText(output, text, options.force === true);
		if (signalsFile !== undefined && signals) {
			const signalsText = json(signals);
			await saveText(signalsFile, signalsText, options.force === true);
			outputs.push(outputFact(signalsFile, signalsText, "application/json", { signals: signals.version ?? null }));
		}
		printReport(envelope("convert", { input: inputReport, outputs, findings, ...extra, written: true }), toStdout);
	} catch (error) {
		throw explainPeer(error, target, options.raster === true, importFormat ? undefined : raw, sourceFormat);
	}
}

/** A missing or old peer, with the one command that installs what this conversion needs. */
function explainPeer(error: unknown, target: Target, raster: boolean, raw: string | undefined, sourceFormat: DeckFormat | Importer["format"]): unknown {
	if (!(error instanceof OPFApiError) || (error.code !== "peer-not-installed" && error.code !== "peer-too-old")) return error;
	// Font packages the deck's faces need: the renderer named exactly those and their install line, so the format's whole list is not added.
	if (Array.isArray(error.details?.packages)) return fromApiError(error);
	let pictures = false;
	try {
		pictures = raw !== undefined && (sourceFormat === "json" ? hasPictures(JSON.parse(raw.replace(/^\uFEFF/, ""))) : /\.(png|jpe?g|gif|webp)\b/i.test(raw));
	} catch {
		// not JSON: no pictures known
	}
	const formats: DoctorFormat[] = [...(isImport(sourceFormat) && !isSlideTool(sourceFormat) ? [`${sourceFormat}-import` as const] : []), ...(target.kind === "export" ? [hintFormat(target, raster)] : [])];
	const missing = [...new Set(formats.flatMap((format) => installHint(format, { pictures })?.missing ?? []))];
	if (!missing.length) return fromApiError(error);
	const install = installHint(formats.at(-1) as DoctorFormat, { pictures })?.install ?? "";
	const all = formats.length > 1 ? (installHint(formats[0] as DoctorFormat, { pictures })?.install ?? "") : "";
	const command = all && all !== install ? `${all} && ${install}` : install;
	return new CliError(`${error.message.split("\n")[0]}\nInstall what this conversion needs with:\n  ${command}`, error.code, 2, { ...error.details, missing, install: command });
}

/** Draw or export through core's engine, then write the files (or stdout). */
async function exportDeck(
	input: Presentation | Uint8Array,
	inputFile: string,
	output: string,
	target: Extract<Target, { kind: "export" }>,
	options: Record<string, string | true>,
	repeated: Record<string, string[]>,
	failOn: FindingSeverity,
	context: { input: ReturnType<typeof inputFact>; opfVersion: string; cli: string },
	located: Finding[] | undefined,
	imported?: Importer["format"],
): Promise<void> {
	const text = (key: string) => (options[key] === undefined ? undefined : String(options[key]));
	const toStdout = output === "-";
	const scale = text("scale");
	if (scale !== undefined && (scale.trim() === "" || Number.isNaN(Number(scale)))) throw usage("--scale must be a number from 0.1 to 8 (1 draws the 1280 x 720 reference slide at 1280 x 720 pixels).", "invalid-value", { option: "--scale" });
	const number = (key: string) => {
		const value = text(key);
		if (value !== undefined && (value.trim() === "" || Number.isNaN(Number(value)))) throw usage(`--${key} must be a number.`, "invalid-value", { option: `--${key}` });
		return value === undefined ? undefined : Number(value);
	};
	const convertOptions = Object.fromEntries(
		Object.entries({
			from: imported && isSlideTool(imported) ? imported : undefined,
			format: isSlideTool(target.format) || toStdout || target.zip ? target.format : undefined,
			zip: toStdout && target.zip ? true : undefined,
			slides: text("slides"),
			scale: scale === undefined ? undefined : Number(scale),
			date: text("date"),
			assetDir: text("asset-dir") ?? (inputFile === "-" ? process.cwd() : path.dirname(path.resolve(inputFile))),
			text: text("text"),
			raster: options.raster === true ? true : undefined,
			offline: options.offline === true ? true : undefined,
			clickSeconds: number("click-seconds"),
			fps: number("fps"),
			height: number("height"),
			revealPath: text("reveal-path"),
			charts: text("charts"),
			diagrams: text("diagrams"),
			provenance: text("provenance"),
			images: text("images"),
			bodyText: text("body-text"),
			smartArt: text("smart-art"),
			slideNumbers: text("slide-numbers"),
			typefaces: text("typefaces"),
			reader: text("reader"),
			// DD-30: a PPTX carries the open faces it names unless --embed-fonts none; a pictures-only PPTX has no text to draw.
			embedFonts: text("embed-fonts") ?? ((target.format === "pptx" || target.format === "potx") && text("as") !== "images" ? "open" : undefined),
			as: text("as"),
			comments: options.comments === true ? true : undefined,
			templateSlides: text("template-slides"),
			fonts: repeated.fonts,
			paginate: options.paginate === true ? true : options["keep-slides"] === true ? false : undefined,
			includeHidden: options["include-hidden"] === true ? true : undefined,
			// Files are named by the deck, else the input file (`deck` for stdin), as the commands always named them.
			...(toStdout ? { name: inputFile === "-" ? undefined : path.basename(inputFile).replace(/\.(opf\.)?(json|ya?ml|md)$|\.html?$|\.(p[po][ts][xm]|odp|otp|keyx)$/i, "") } : {}),
		}).filter(([, value]) => value !== undefined),
	) as ConvertOptions;
	let plan: ConversionPlan;
	try {
		plan = await planConversion(input, toStdout ? undefined : output, convertOptions, true);
	} catch (error) {
		if (error instanceof OPFApiError && error.findings.length && ["invalid-presentation", "export-failed", "import-failed"].includes(error.code)) throw documentFailure("convert", error.message, error.findings, { input: context.input, reason: error.code });
		throw error;
	}
	// The class of bug where `opf render --out deck.png` wrote SVG files: every file must be the format its name and --to say.
	const wanted = MEDIA[target.zip ? "zip" : target.format];
	// The files a Marp, Slidev or reveal.js deck names are pictures, clips, fonts and a style sheet.
	for (const file of isSlideTool(target.format) ? plan.files.slice(0, 1) : plan.files) if (file.type !== wanted) throw new CliError(`Internal error: ${file.path ?? file.name} would be written as ${file.type}, not ${wanted}. Nothing was written.`, "format-mismatch", 2);
	// The located findings of the check replace the engine's unlocated copy of them; the engines' own findings follow.
	const findings = located ? [...located, ...plan.findings.filter((found) => !located.some((original) => original.ruleId === found.ruleId && original.path === found.path && original.message === found.message))] : plan.findings;
	const factsOf = (file: ConvertedFile) => ({
		...(file.slide === undefined ? {} : { slide: file.slide, id: file.id }),
		...(file.width === undefined || file.height === undefined ? {} : { width: file.width, height: file.height }),
		...(file.pages === undefined ? {} : { pages: file.pages, slides: file.slides }),
		...(file.entries === undefined ? {} : { entries: file.entries }),
	});
	if (toStdout && isSlideTool(target.format) && plan.files.length > 1) throw usage(`stdout takes one file, but this deck names ${plan.files.length - 1} more (pictures and fonts) that stand beside it. Name an output file, such as deck.${target.format}.${target.format === "reveal" ? "html" : "md"}.`);
	if (toStdout && plan.files.length !== 1) throw usage(`stdout takes one file, but ${plan.files.length} slides were selected. Choose one slide with --slides, or --to zip, pdf, pptx, potx, odp or keyx.`);
	const outputs = plan.files.map((file) => outputFact(toStdout ? "-" : (file.path as string), file.bytes, file.type, factsOf(file)));
	const exported = plan.exported;
	const extra = {
		format: target.format,
		...(target.zip ? { zip: true } : {}),
		opfVersion: context.opfVersion,
		cli: context.cli,
		...(exported ? { renderer: exported.renderer, ...(plan.imported ? importedBy(plan.imported) : {}), ...importedBy(exported) } : {}),
		...(exported ? { fonts: exported.fonts, ...(exported.pagination ? { pagination: exported.pagination } : {}), ...(exported.continued ? { continued: exported.continued } : {}), ...(exported.pdf ? { pdf: exported.pdf } : {}), ...(!["pptx", "odp", "keyx", "marp", "slidev", "reveal"].includes(target.format) ? { skippedHidden: exported.skippedHidden } : {}) } : {}),
		checks: { ...plan.check.checks, layout: "measured", fonts: "checked", nativeExport: target.format === "pptx" || target.format === "potx" ? "checked" : "not-checked" },
	};
	if (reaches(findings, failOn)) throw documentFailure("convert", `Findings at or above --fail-on ${failOn}; nothing was written.`, findings, { input: context.input, outputs: outputs.map((item) => ({ ...item, planned: true })) });
	if (toStdout) process.stdout.write((plan.files[0] as ConvertedFile).bytes);
	else await writePlanned(plan.files, options.force === true, true);
	printReport(envelope("convert", { input: context.input, outputs, findings, ...extra, written: true }), toStdout);
}
