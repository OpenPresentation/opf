// The OPF MCP server, transport-agnostic and edge-safe: tools, resources and prompts on the official MCP SDK. It imports no Node
// builtin and reads no file; docs, examples and skills arrive as data (`OpfMcpSources`, bundled at build time by ./data.ts), and
// validation runs the precompiled validators (`@openpresentation/opf/precompiled`), which never compile code at runtime, so it
// runs in a Cloudflare Worker as it does under `opf mcp` (the stdio wrapper in ./stdio.ts). Stateless: every tool is a pure function of
// its input and the bundled data.
import "@openpresentation/opf/precompiled";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { GetPromptResult, ReadResourceResult, ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import { catalogDisplay, gallery } from "@openpresentation/gallery";
import { type Catalog, type Finding, type FindingSeverity, type ValidateOptions, type ValidationReport, catalogDisplayKinds, catalogKinds, ensureDiagrams, ensureIcons, ensureShapes, expandPictures, resolvePicture, schemaEntries, starterDeck, stringify, validate } from "@openpresentation/opf";
import { fromMarkdown, toMarkdown } from "@openpresentation/opf/markdown";
import { presetAspect } from "@openpresentation/opf/composition";
import { getAtPointer } from "@openpresentation/opf/patch";
import { SHAPE_CATEGORIES, searchShapeCatalog, shapeThumbnailSvg } from "@openpresentation/opf/shape-catalog";
import { presetAdjustments, presetGeometry } from "@openpresentation/opf/shape-geometry";
import { fromYaml } from "@openpresentation/opf/yaml";
import { z } from "zod";
import { DRAW_SCALES, DRAW_SLIDES_MAX, type DrawSlides, SlideDrawError, drawWithin } from "./draw-slides.js";
import { EXAMPLE_FILE_BATCH, isExampleImageData, isLocalImage } from "./example-image-path.js";
import { PictureSearchError, type PictureSearchResult, type SearchPictures, checkedPictures } from "./picture-search.js";
import { type ReadPictureFile, fetchPicture, pictureFile, pictureFindings } from "./pictures.js";
import { createSearch, termsOf } from "./search.js";

export type DeckFormat = "json" | "yaml" | "markdown";

/** A documentation page: its slug (the file name without `.md`), its first heading and its Markdown. */
export interface DocPage {
	slug: string;
	title: string;
	markdown: string;
}

/** An example deck: its slug (the file name without `.opf.json`), its folder under examples/ and the deck. */
export interface ExamplePage {
	slug: string;
	category: string;
	gallery?: string | null;
	file: string;
	deck: unknown;
	/**
	 * The image files the deck names by a relative path that the package ships, keyed by that path as the deck writes it
	 * (`./assets/logo.svg`), as base64 data URIs. Never part of the deck a tool or resource returns: the viewer reads them through
	 * the app-only `read_example_files` and draws a deck's `./assets/<name>` with them. Left out when the deck names none.
	 */
	files?: Readonly<Record<string, string>>;
}

/** The data the server serves. `skills` maps a skill name to its files (`SKILL.md`, `references/...`), path to text. */
export interface OpfMcpSources {
	docs: readonly DocPage[];
	examples: readonly ExamplePage[];
	skills: Readonly<Record<string, Readonly<Record<string, string>>>>;
	/** The recent release notes, as text: `opf://docs/whats-new`. Left out when absent. */
	whatsNew?: string;
	/**
	 * LH-14: the icon sets `search_icons` searches and `validate_deck` checks icon names in: `galleryIconSets()` (RR-63: `galleryIconSets(fetchIcons(url))` where the files are served) of
	 * `@openpresentation/gallery/icon-sets` (static files read one icon at a time). Left out of the lean server, which then names no icon set.
	 */
	iconSets?: Catalog;
	/**
	 * The picture libraries a deck may name (`opf-maps:us-states`): a catalog with `pictureLibraries` (docs/pictures.md). With them the
	 * checks report a name no library has, and the viewer draws the pictures through the app-only tool `read_picture`.
	 */
	pictureLibraries?: Catalog;
}

/** Checks deck text as `opf validate` does and returns the report. The default is edge-safe (layout estimated); `opf mcp` supplies the measured one. */
export type CheckText = (raw: string, format: DeckFormat, options: ValidateOptions) => Promise<ValidationReport> | ValidationReport;

/** Reads a font file the deck view asks for (`embedded/...`, `fonts/...`, `script-fonts/...`); undefined when it has none. */
export type ReadFontFile = (file: string) => Promise<Uint8Array | undefined> | Uint8Array | undefined;

/** The deck view (an MCP App): the HTML of `ui://opf/deck`, which `show_deck` opens in a host that supports MCP Apps. */
export interface OpfDeckApp {
	/**
	 * The view's HTML: `DECK_APP_HTML` of `@openpresentation/mcp`, or a function that returns it (called each time a client reads
	 * `ui://opf/deck`, so a hosted server can load the 8 MB page from storage only for the requests that need it).
	 */
	html: string | (() => string | Promise<string>);
	/**
	 * Font files for the view (it fetches nothing itself). With it the app-only tool `read_font_file` is offered; without it the view
	 * draws faces it cannot get with Roboto and names the substitution. `opf-mcp` serves the installed `@openpresentation/opf-render`'s.
	 */
	readFontFile?: ReadFontFile;
	/**
	 * Reads the file of a library's picture (`sources.pictureLibraries`) from the https address its library gives. Default: `fetch`,
	 * without following a redirect. A Worker can read its own storage or cache instead. At most 8 MB.
	 */
	readPicture?: ReadPictureFile;
}

/** What `send_feedback` hands the host to store: only the caller's description, after redaction. No user, client or network data. */
export interface FeedbackEntry {
	/** bug, missing-feature, docs, praise or other. */
	kind: FeedbackKind;
	/** One line: what the feedback is about. */
	summary: string;
	/** What the caller was trying to do. */
	goal: string;
	/** What happened instead, or what was missing or confusing. */
	outcome?: string;
	/** The tools of this server the feedback concerns. */
	tools?: string[];
	/** The kinds of text the server replaced before handing it over (`email`, `phone`, `url-query`, `number`). */
	redacted: string[];
}

export type FeedbackKind = "bug" | "missing-feature" | "docs" | "praise" | "other";

/**
 * Where `send_feedback` stores feedback. Without it the tool is not offered (the local server and a host that keeps nothing).
 * `send` returns the stored record's id; to refuse (a rate limit, storage down) it throws an Error, whose `code` (a string), when
 * present, becomes the tool's error code.
 */
export interface OpfFeedback {
	send(entry: FeedbackEntry): Promise<{ id: string }> | { id: string };
}

export interface OpfMcpOptions {
	/** The version the server reports (the CLI's). */
	version: string;
	/** The version of core the checks run on. */
	opfVersion?: string;
	sources: OpfMcpSources;
	checkText?: CheckText;
	/** The deck view behind `show_deck`. Without it `show_deck` and `ui://opf/deck` are not offered. */
	deckApp?: OpfDeckApp;
	/**
	 * Whether the server reads and checks decks itself. Default true. A hosted server that should do no deck work passes false: then
	 * `validate_deck`, `convert` and the `fix_validation_findings` prompt are left out, and `show_deck` only opens the view, which
	 * checks the deck on the user's machine and sends its findings to the model as context.
	 */
	processDecks?: boolean;
	/** Where `send_feedback` stores feedback. Without it `send_feedback` is not offered. */
	feedback?: OpfFeedback;
	/** The search behind `search_pictures`, such as `galleryPictureSearch()` (opf.gallery). Without it `search_pictures` is not offered. */
	searchPictures?: SearchPictures;
	/** Draws slides to PNG for `draw_slides`. Without it, or with `processDecks: false`, `draw_slides` is not offered. */
	drawSlides?: DrawSlides;
}

/** A failure the tools report as `{ ok: false, code, error, ... }` with `isError`. */
export class McpToolError extends Error {
	constructor(
		message: string,
		readonly code: string,
		readonly details: Record<string, unknown> = {},
	) {
		super(message);
	}
}

const fail = (message: string, code: string, details: Record<string, unknown> = {}) => new McpToolError(message, code, details);

/** The name closest to `typed` (edit distance at most a third of its length, plus one), for "did you mean". */
function nearest(typed: string, names: readonly string[]): string | undefined {
	const target = typed.toLowerCase();
	let best: { name: string; distance: number } | undefined;
	for (const name of names) {
		const other = name.toLowerCase();
		if (other.includes(target) && target.length >= 3) return name;
		let previous = Array.from({ length: other.length + 1 }, (_, at) => at);
		for (let i = 1; i <= target.length; i++) {
			const row = [i];
			for (let j = 1; j <= other.length; j++) row[j] = Math.min((row[j - 1] as number) + 1, (previous[j] as number) + 1, (previous[j - 1] as number) + (target[i - 1] === other[j - 1] ? 0 : 1));
			previous = row;
		}
		const distance = previous[other.length] as number;
		if (!best || distance < best.distance) best = { name, distance };
	}
	return best && best.distance <= Math.floor(target.length / 3) + 1 ? best.name : undefined;
}
const didYouMean = (typed: string, names: readonly string[]) => {
	const guess = nearest(typed, names);
	return guess ? ` Did you mean ${guess}?` : "";
};

const RANK: Record<FindingSeverity, number> = { error: 3, warning: 2, info: 1 };
const reaches = (findings: readonly { severity: FindingSeverity }[], level: FindingSeverity) => findings.some((finding) => RANK[finding.severity] >= RANK[level]);

const countsOf = (findings: readonly { severity: FindingSeverity }[]) => {
	const counts = { error: 0, warning: 0, info: 0 };
	for (const finding of findings) counts[finding.severity] += 1;
	return counts;
};

// ---------------------------------------------------------------------------------------------------------------------
// Reading and checking deck text (the functions the CLI's validate and convert use, without the files)

const CATALOGS: readonly Catalog[] = [gallery];
const WRITE_CHECK: ValidateOptions = { only: ["format", "references"], catalogs: CATALOGS };

/** The YAML or Markdown deck read from its text, and its report. */
function readText(raw: string, format: "yaml" | "markdown", options: ValidateOptions): { presentation: unknown; report: ValidationReport } {
	const read = (format === "yaml" ? fromYaml(raw, { validate: options, catalogs: CATALOGS }) : fromMarkdown(raw, { validate: options, catalogs: CATALOGS })) as ValidationReport & { presentation: unknown; format?: string };
	const { presentation, format: _format, ...report } = read;
	return { presentation, report };
}

/**
 * The `readDeckReport` of core's node engine, by the public readers: the report of deck text in any of the three forms. In a Worker,
 * core loads each diagram type on first use, so the deck's diagram types are loaded first (`ensureDiagrams`) and its diagrams are
 * checked there as in Node, where every type is loaded and nothing is pending.
 */
async function readReport(raw: string, format: DeckFormat, options: ValidateOptions): Promise<ValidationReport> {
	if (format === "json") {
		let deck: unknown;
		try {
			deck = JSON.parse(raw);
		} catch {
			// validate reports the syntax error
		}
		if (deck !== undefined) {
			await ensureDiagrams(deck);
			await ensureShapes(deck, { catalogs: options.catalogs ?? CATALOGS });
			// LH-14: the gallery icon sets load on first use; the ones the deck names load before the check, so unknown names are reported.
			await ensureIcons(deck, { catalogs: options.catalogs ?? CATALOGS });
		}
		return validate(raw, options);
	}
	// A YAML or Markdown deck's diagrams are known once it is read, so it is read again only when that loaded a diagram type.
	const first = readText(raw, format, options);
	const loaded = (await ensureDiagrams(first.presentation)).length + (await ensureShapes(first.presentation, { catalogs: options.catalogs ?? CATALOGS })).length + (await ensureIcons(first.presentation, { catalogs: options.catalogs ?? CATALOGS })).sets.length;
	return loaded > 0 ? readText(raw, format, options).report : first.report;
}

/**
 * The form of the text a tool was given: the argument named `argument` (`format`, or convert's `from`); else JSON for an object or
 * text that starts with `{` or `[`. Errors name that argument, so the model passes the one the tool takes.
 */
function inputOf(document: string | Record<string, unknown>, format: DeckFormat | undefined, argument: "format" | "from" = "format"): { raw: string; format: DeckFormat } {
	if (typeof document !== "string") {
		if (format !== undefined && format !== "json") throw fail(`document is an object, which is JSON; ${argument} ${format} needs the text of a ${format} deck.`, "invalid-input", { argument });
		return { raw: `${JSON.stringify(document, null, 2)}\n`, format: "json" };
	}
	if (format) return { raw: document, format };
	if (/^[\s﻿]*[[{]/.test(document)) return { raw: document, format: "json" };
	throw fail(`Cannot tell the form of the document: JSON starts with { or [. Pass ${argument}: "yaml" or "markdown" (or "json").`, "unknown-input-format", { argument });
}

const documentSchema = z.union([z.string(), z.record(z.string(), z.unknown())]).describe("The deck: a JSON object, or the text of a deck in JSON, YAML or OPF Markdown (then pass format unless it is JSON).");
const formatSchema = z.enum(["json", "yaml", "markdown"]);
const findingSchema = z.object({ ruleId: z.string(), severity: z.enum(["error", "warning", "info"]), path: z.string(), message: z.string(), help: z.string().optional() }).passthrough();
const countsSchema = z.object({ error: z.number(), warning: z.number(), info: z.number() });

// ---------------------------------------------------------------------------------------------------------------------
// Schemas, catalog records and URIs

const DEFAULT_SCHEMA = "presentation";
const kebab = (kind: string) => kind.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const camel = (kind: string) => kind.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

const SCHEMA_NAMES = schemaEntries.map((entry) => entry.name);
const defsOf = (schema: unknown): string[] => Object.keys(((schema as { $defs?: Record<string, unknown> }).$defs ?? {}) as Record<string, unknown>);
const escapePointer = (token: string) => token.replace(/~/g, "~0").replace(/\//g, "~1");

export interface ResolvedSchema {
	name: string;
	pointer: string;
	id?: string;
	schema: unknown;
}

/**
 * A schema, or the part of one. `name` is a schema (`opf schemas` lists them) or a `$defs` name (`Chart`, found in the presentation
 * schema first); `pointer` is a JSON Pointer into the schema, or a `$defs` name. Like `opf schema`, `$ref`s are left as written.
 */
export function resolveSchema(name?: string, pointer?: string, opfVersion?: string): ResolvedSchema {
	let entry = schemaEntries.find((item) => item.name === (name ?? DEFAULT_SCHEMA));
	let at = (pointer ?? "").replace(/^#/, "");
	if (!entry) {
		const typed = name as string;
		const owner = [...schemaEntries].sort((a, b) => Number(b.name === DEFAULT_SCHEMA) - Number(a.name === DEFAULT_SCHEMA)).find((item) => defsOf(item.schema).includes(typed));
		if (!owner) {
			const every = [...new Set([...SCHEMA_NAMES, ...schemaEntries.flatMap((item) => defsOf(item.schema))])];
			throw fail(`Unknown schema or $defs name ${typed}.${didYouMean(typed, every)} Schemas: ${SCHEMA_NAMES.join(", ")}.`, "unknown-schema", { schemas: SCHEMA_NAMES });
		}
		entry = owner;
		at = `/$defs/${escapePointer(typed)}${at}`;
	} else if (at && !at.startsWith("/")) {
		if (!defsOf(entry.schema).includes(at)) throw fail(`Schema ${entry.name} has no $defs entry ${at}.${didYouMean(at, defsOf(entry.schema))} A pointer starts with /.`, "unknown-schema-pointer", { schema: entry.name });
		at = `/$defs/${escapePointer(at)}`;
	}
	let schema: unknown;
	try {
		schema = getAtPointer(entry.schema, at);
	} catch {
		throw fail(`Schema ${entry.name} has nothing at ${at}.`, "unknown-schema-pointer", { schema: entry.name, pointer: at });
	}
	const id = (entry.schema as { $id?: string }).$id;
	// A whole schema names the release it came from in its `$comment` (a validator ignores it), as `opf schema` prints it; a part is as it is.
	if (at === "" && opfVersion && typeof schema === "object" && schema !== null) {
		const comment = (schema as { $comment?: unknown }).$comment;
		schema = { ...(schema as Record<string, unknown>), $comment: `${typeof comment === "string" ? `${comment} ` : ""}This copy is from @openpresentation/opf ${opfVersion}.` };
	}
	return { name: entry.name, pointer: at, ...(id ? { id } : {}), schema };
}

type Records = Record<string, Record<string, unknown>>;

/** The record kinds, in the spelling the resource URIs use (`color-schemes`), then `examples`. */
const KINDS = [...catalogKinds, ...catalogDisplayKinds].map(kebab);

function recordsOf(typed: string): { kind: string; records: Records } {
	const kind = camel(typed);
	const records = (catalogKinds as readonly string[]).includes(kind)
		? (gallery as unknown as Record<string, Records | undefined>)[kind]
		: (catalogDisplayKinds as readonly string[]).includes(kind)
			? (catalogDisplay as unknown as Record<string, Records>)[kind]
			: undefined;
	if (!records) throw fail(`Unknown catalog kind ${typed}.${didYouMean(typed, [...KINDS, "examples"])} Kinds: ${[...KINDS, "examples"].join(", ")}.`, "unknown-catalog", { kinds: [...KINDS, "examples"] });
	return { kind, records };
}

const text = (value: unknown, max = 280): string | undefined => (typeof value === "string" && value ? (value.length > max ? `${value.slice(0, max - 3)}...` : value) : undefined);

/** The short form of a record that a search returns: its id, name, summary, description and keywords. The record has the rest. */
function brief(id: string, record: Record<string, unknown>): Record<string, unknown> {
	const keywords = Array.isArray(record.keywords) ? record.keywords.filter((tag): tag is string => typeof tag === "string") : undefined;
	return { id, ...(text(record.name, 120) ? { name: text(record.name, 120) } : {}), ...(text(record.summary) ? { summary: text(record.summary) } : {}), ...(text(record.description) ? { description: text(record.description) } : {}), ...(keywords?.length ? { keywords } : {}) };
}

function matches(query: string | undefined, fields: readonly unknown[]): number {
	const terms = (query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
	if (!terms.length) return 1;
	const haystack = fields.flatMap((field) => (Array.isArray(field) ? field : [field])).filter((field): field is string => typeof field === "string").map((field) => field.toLowerCase());
	let score = 0;
	for (const term of terms) {
		const best = haystack.reduce((top, field, at) => (field === term ? Math.max(top, 10) : field.startsWith(term) ? Math.max(top, 6) : field.includes(term) ? Math.max(top, at < 2 ? 4 : 2) : top), 0);
		if (!best) return 0;
		score += best;
	}
	return score;
}

const URI = {
	doc: (slug: string) => `opf://docs/${slug}`,
	schema: (name: string, rest = "") => `opf://schema/${name}${rest}`,
	example: (slug: string) => `opf://examples/${slug}`,
	record: (kind: string, id: string) => `opf://catalog/${kind}/${id}`,
	skill: (path: string) => `opf://skills/${path}`,
};

const mimeOf = (path: string) => (path.endsWith(".md") ? "text/markdown" : path.endsWith(".json") ? "application/json" : path.endsWith(".yaml") || path.endsWith(".yml") ? "application/yaml" : "text/plain");
const skillTitle = (name: string, files: Readonly<Record<string, string>>) => {
	const description = /^description:\s*"?(.*?)"?\s*$/m.exec(files["SKILL.md"] ?? "")?.[1];
	return description ? `${name}: ${description}` : name;
};

/**
 * `send_feedback`: personal details a caller may paste into the free text, replaced before the host sees it. Best effort: it
 * catches the patterns that carry a person or a secret (an email address, a phone number, a URL's query string, a token, an IP address, a
 * home-directory path, a long number such as a card or account number), never a name.
 */
const REDACTIONS: readonly { kind: string; pattern: RegExp; replace: string | ((...match: string[]) => string) }[] = [
	// Secrets first, so the number and phone patterns never see half of one. Every pattern here is linear: a left anchor (a
	// lookbehind) or a fixed prefix, never an unanchored run that rescans from each start.
	{ kind: "token", pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|(?:AKIA|ASIA)[A-Z0-9]{16}|xox[baprs]-[A-Za-z0-9-]{10,})/g, replace: "[token]" },
	{ kind: "token", pattern: /(?<![\w-])sk-[A-Za-z0-9_-]{16,}/g, replace: "[token]" },
	{ kind: "token", pattern: /(?<![\w-])eyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]*/g, replace: "[token]" },
	{ kind: "token", pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, replace: "Bearer [token]" },
	// A generic secret: 32 or more base64url characters that mix letters and digits.
	{ kind: "token", pattern: /(?<![\w-])(?=[A-Za-z_-]*\d)(?=[\d_-]*[A-Za-z])[A-Za-z0-9_-]{32,}(?![\w-])/g, replace: "[token]" },
	{ kind: "email", pattern: /(?<![A-Z0-9._%+-])[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi, replace: "[email]" },
	{
		kind: "url-query",
		pattern: /\b(https?:\/\/[^\s?#]+)[?#][^\s)\]]*/gi,
		// Greedy, then hand trailing sentence punctuation back with a backwards loop (a regex for it would be quadratic).
		replace: (match: string, base: string) => {
			let end = match.length;
			while (end > base.length + 1 && ".,;:!?".includes(match[end - 1] ?? "")) end--;
			return base + "[query]" + match.slice(end);
		},
	},
	{ kind: "ip", pattern: /(?<![\w.])(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}(?![\w]|\.\d)/g, replace: "[ip]" },
	{
		kind: "ip",
		pattern: /(?<![\w:])(?:(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}|(?:[0-9a-f]{1,4}:){1,7}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,6})?|::(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})(?![\w:])/gi,
		replace: "[ip]",
	},
	{ kind: "path", pattern: /([A-Z]:\\Users\\|(?<![\w.])\/(?:Users|home)\/)[^\\/\s"'<>]+/gi, replace: "$1[user]" },
	{ kind: "phone", pattern: /(?<![\w.])\+\d[\d\s().-]{6,}\d(?!\w|\.\d)/g, replace: "[phone]" },
	{ kind: "phone", pattern: /(?<![\w.])(?:\+\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\w|\.\d)/g, replace: "[phone]" },
	{ kind: "number", pattern: /(?<![\w.])\d(?:[ -]?\d){11,}(?!\w|\.\d)/g, replace: "[number]" },
];
export function redactFeedbackText(text: string): { text: string; redacted: string[] } {
	const redacted = new Set<string>();
	let out = text;
	for (const { kind, pattern, replace } of REDACTIONS) {
		const next = out.replace(pattern, replace as string);
		if (next !== out) redacted.add(kind);
		out = next;
	}
	return { text: out.trim(), redacted: [...redacted].sort() };
}
const FEEDBACK_KINDS = ["bug", "missing-feature", "docs", "praise", "other"] as const;

const READ_ONLY: ToolAnnotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const INSTRUCTIONS = `OPF (Open Presentation Format) is a JSON format for slide decks. This server teaches it and checks it; it keeps no state (unless the host offers send_feedback) and reads no files.
Call start_here (with your goal) for a path through the docs, skills, examples and catalog; or start with the resource opf://docs/format-card (the whole authoring surface on one page) and opf://docs/index (every page). Look up exact fields with get_schema (or the opf://schema/<name> resources), default design records (layouts, themes, color and font schemes, ...) with search_catalog and get_catalog_record, worked decks with list_examples (opf://examples/<slug>), and prose with search_docs. Skills are resources too: opf://skills/<name>.
To author a deck: write JSON (or YAML or Markdown), call validate_deck, fix the findings (each has a rule id, a JSON Pointer path and a hint), repeat until ok. convert changes a deck between JSON, YAML and Markdown. Validation is not proof of how a deck looks: it does not render. Write it in the person's language, set language to match, and keep the slide count, outline, colors and fonts they ask for.`;

/**
 * The OPF plugin (plugins/opf, scripts/claude-plugin.mjs PLUGIN_NAMES) installs two of these skills under another name. A client with the
 * plugin has only the plugin's name, so start_here names both; the resource URI keeps the repository name.
 */
const PLUGIN_SKILL_NAMES: Record<string, string> = { "opf-author": "opf-create", "opf-presets": "opf-catalog" };

/** DD-14: the design standard for authors and models, a reference of the opf-author skill (its path under the skill). */
const DESIGN_STANDARD = "references/design-standard.md";

const INSTRUCTIONS_SHOW = "To show the user a deck, call show_deck: in a client that supports MCP Apps it opens the OPF viewer (Preview, Source and Both), where the user can edit it; their edits come back to you as context, and you continue from that version. Where the client can save files the viewer exports PowerPoint, PDF and PNG; otherwise the opf CLI does (opf convert deck.opf.json deck.pptx).";
const INSTRUCTIONS_DRAW = "To see how a deck looks, call draw_slides once validate_deck is ok: it returns pictures of up to four slides a call, with no software to install. Look for crowded or near-empty slides, small text and overlaps, fix the deck and draw those slides again.";
const INSTRUCTIONS_IN_PLACE = "If the open viewer gives you tools of its own to read and edit its deck, change the deck that is already open with them instead of sending a new one. A new show_deck for the same deck (the same id, or with no id the same name) replaces the viewer that shows it; open_editor opens the viewer's editor with a starter or example deck.";
const INSTRUCTIONS_VIEWER = `OPF (Open Presentation Format) is a JSON format for slide decks. This server teaches it and opens decks in the OPF viewer; it keeps no state (unless the host offers send_feedback) and reads no files.
Call start_here (with your goal) for a path through the docs, skills, examples and catalog; or start with the resource opf://docs/format-card (the whole authoring surface on one page) and opf://docs/index (every page). Look up exact fields with get_schema (or the opf://schema/<name> resources), default design records (layouts, themes, color and font schemes, ...) with search_catalog and get_catalog_record, worked decks with list_examples (opf://examples/<slug>), and prose with search_docs. Skills are resources too: opf://skills/<name>.
To author a deck: write JSON (or YAML or Markdown) and open it with show_deck. The viewer checks it on the user's machine and sends you its findings (each has a rule id, a JSON Pointer path and a message) as context; fix them and call show_deck again. The user can edit the deck in the viewer; their edits come back to you as context. Where the client can save files the viewer exports PowerPoint, PDF and PNG; otherwise the opf CLI makes them on the user's machine. Write it in the person's language, set language to match, and keep the slide count, outline, colors and fonts they ask for.`;

export { type SiteFontsOptions, deckFontFile, siteFontFiles } from "./site-fonts.js";
export { type FoundPicture, type PictureQuery, PictureSearchError, type PictureSearchResult, type SearchPictures, galleryPictureSearch } from "./picture-search.js";
export type { ReadPictureFile } from "./pictures.js";
export { type DrawSlides, type DrawSlidesRequest, type DrawnSlide, SlideDrawError } from "./draw-slides.js";

/**
 * The server's icon (MCP `Implementation.icons`, a standard field since the 2025-11-25 revision): the OPF mark of docs/brand/opf-icon.svg as
 * a data URI, so a client that shows connectors by icon needs no request. A client that does not take SVG shows its own placeholder.
 */
const SERVER_ICON = { src: `data:image/svg+xml;base64,${btoa("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"64\" height=\"64\" viewBox=\"0 0 64 64\"><rect width=\"64\" height=\"64\" rx=\"14\" fill=\"#1F4270\"/><g transform=\"translate(5 5) scale(0.84375)\"><path d=\"M15 12C12 12 11 13.5 11 16.5V27C11 29.8 10 32 6.5 32C10 32 11 34.2 11 37V47.5C11 50.5 12 52 15 52M49 12C52 12 53 13.5 53 16.5V27C53 29.8 54 32 57.5 32C54 32 53 34.2 53 37V47.5C53 50.5 52 52 49 52\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"5.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><rect x=\"19\" y=\"21\" width=\"26\" height=\"22\" rx=\"4\" fill=\"#FFFFFF\"/></g></svg>")}`, mimeType: "image/svg+xml", sizes: ["any"] };
declare const OPF_DECK_APP_URI: string;
/**
 * The `ui://` resource of the deck view (SEP-1865): `ui://opf/deck/` and a hash of its HTML, computed when the package is built. A
 * host caches a view by its URI, so a new viewer gets a new one; `ui://opf/deck` and any earlier `ui://opf/deck/<hash>` still read
 * (the current view), for a host that holds a tool list from before an update.
 */
export const DECK_APP_URI: string = OPF_DECK_APP_URI;
/** The MIME type of an MCP App (SEP-1865). */
export const MCP_APP_MIME_TYPE = "text/html;profile=mcp-app";

/**
 * The `_meta` of the `resources/read` content item of ui://opf/deck. `preferredDisplayMode` asks Claude to open the viewer in its
 * side panel (a non-standard extension; the host decides, and it never forces full screen). `csp` says, with empty lists, that the
 * viewer loads nothing and connects nowhere (it is one self-contained page; fonts, icons and example images come through app-only
 * tools): the same as declaring none, but ChatGPT's plugin review asks for it. ChatGPT's review also requires an app domain: it is
 * given only as ChatGPT's own alias `openai/widgetDomain` (used for "Open in app" and links), not as the standard `ui.domain`, which
 * Claude reads as a request for a fixed sandbox origin. `openai/widgetDescription` is what ChatGPT tells the model once the viewer is
 * open, so it does not describe the deck again. The view declares no `permissions`.
 */
export const DECK_APP_CONTENT_META = {
	ui: { prefersBorder: false, preferredDisplayMode: "fullscreen", csp: { connectDomains: [], resourceDomains: [] } },
	"openai/widgetDomain": "https://openpresentation.org",
	"openai/widgetDescription":
		"The OPF viewer is showing the deck: slides (Preview), its OPF source, or both. The user can edit it here and export PowerPoint, PDF and PNG where the device saves files. Do not repeat the deck's content; say in a line or two what it covers.",
} as const;

/** A session key the caller passes (read_deck's `session`, or its own): letters, digits and - _ . : only. Anything else is ignored. */
const SESSION_KEY = /^[A-Za-z0-9._:-]{1,64}$/;
/**
 * A deck's identity for its session: its document `id` when it has one (an opaque string, compared exactly), else its name, trimmed,
 * lowercased and with runs of spaces collapsed. The id is a claim, not a credential: here it only keys a viewer in the caller's own conversation.
 */
const deckIdentity = (id: unknown, name: unknown) => {
	if (typeof id === "string" && id !== "") return `opf-deck-id:${id}`;
	return typeof name === "string" && name.trim() ? `opf-deck-name:${name.trim().toLowerCase().replace(/\s+/g, " ")}` : undefined;
};
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
/**
 * The key of one viewer (MCP Apps instance supersession): the editing session it belongs to and its order in it. The server keeps
 * nothing and counts nothing. `session` is the caller's `session` when it passes one; otherwise it is derived from the deck's own
 * identity (its `id`, else its name: `deck-` and 32 hex digits of its SHA-256), so a newer view of the same deck replaces the older one
 * while a deck with another id (or name) stays independent, even when two decks share a name; a deck with neither gets a random key. `createdAt` (the server's clock) and a
 * random `tie` order the views of a session, compared only with other server-minted keys. Views of one session meet on a channel
 * named by `session`; in Claude the view's origin is per conversation because the viewer declares no `ui.domain` (ChatGPT derives
 * it from the server URL, so there views of one session can meet across conversations in one browser; docs/mcp.md says so).
 */
async function viewerKey(session: string | undefined, id: unknown, name: unknown): Promise<{ session: string; createdAt: number; tie: number }> {
	const identity = deckIdentity(id, name);
	const key = session !== undefined && SESSION_KEY.test(session) ? session : identity ? `deck-${hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity))).slice(0, 32)}` : crypto.randomUUID();
	return { session: key, createdAt: Date.now(), tie: crypto.getRandomValues(new Uint32Array(1))[0] as number };
}
/** One root field of the deck (`name` or `id`), read cheaply: an object's, JSON text's, or the `<field>:` line of YAML text or Markdown front matter. */
function fieldOf(document: unknown, field: "name" | "id"): unknown {
	if (typeof document !== "string") return (document as Record<string, unknown> | null)?.[field];
	if (/^[\s﻿]*\{/.test(document)) {
		try {
			return (JSON.parse(document.replace(/^﻿/, "")) as Record<string, unknown>)[field];
		} catch {
			return undefined;
		}
	}
	const line = new RegExp(`^${field}:[ \\t]*(.*?)[ \\t]*$`, "m").exec(document.slice(0, 4000))?.[1];
	return line?.replace(/^(["'])(.*)\1$/, "$2");
}

/** The most of a font file one read_font_file call returns (the PDF viewer of ext-apps reads in pieces of the same size). */
const FONT_CHUNK = 512 * 1024;

/**
 * The most icons one read_icons call returns (RR-111). An icon's path data is about 200 bytes (at most 1.4 KB), so a batch is about
 * 20 KB, and the first call of a set adds its index (Lucide 43 KB with its former names, Tabler 82 KB): a result stays far under one message frame.
 */
const ICON_BATCH = 100;
const ICON_NAME = /^[a-z0-9][a-z0-9-]*$/;

/** Bytes as base64, without Buffer (edge-safe). */
function base64Of(bytes: Uint8Array): string {
	let binary = "";
	for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
	return btoa(binary);
}


/**
 * A skill file as the repository reads it: the plugin for Claude's markers (scripts/claude-plugin.mjs) taken out. Text marked
 * `<!-- plugin:omit -->` stays (it is for a local install, which a reader of these resources may have); the plugin's own wording,
 * `<!-- plugin:text ... -->`, goes.
 */
export function repositorySkillText(text: string): string {
	if (!text.includes("<!-- plugin:")) return text;
	return text
		.replace(/^<!-- plugin:text (?:(?!-->)[\s\S])*-->\n/gmu, "")
		.replace(/<!-- plugin:text (?:(?!-->)[\s\S])*-->/gu, "")
		.replace(/^<!-- \/?plugin:omit -->\n/gmu, "")
		.replace(/<!-- \/?plugin:omit -->/gu, "");
}

/** Build the server. Connect it to a transport (`server.connect(...)`): stdio for `opf mcp`, Streamable HTTP for a hosted one. */
export function createOpfMcpServer(options: OpfMcpOptions): McpServer {
	const { version, deckApp } = options;
	const sources: OpfMcpSources = { ...options.sources, skills: Object.fromEntries(Object.entries(options.sources.skills).map(([name, files]) => [name, Object.fromEntries(Object.entries(files).map(([path, text]) => [path, repositorySkillText(text)]))])) };
	// A server that does no deck work (a thin hosted one) leaves the checks to the deck view.
	const processDecks = options.processDecks !== false;
	if (!processDecks && !deckApp) throw new TypeError("processDecks: false needs deckApp: without the deck view nothing would check a deck.");
	// LH-14: a deck's icons resolve in the icon sets the server was given, besides the gallery.
	const checkCatalogs: readonly Catalog[] = [...CATALOGS, ...(sources.iconSets ? [sources.iconSets] : []), ...(sources.pictureLibraries ? [sources.pictureLibraries] : [])];
	const libraryNames = Object.keys(sources.pictureLibraries?.pictureLibraries ?? {});
	const opfVersion = options.opfVersion;
	const checkDeck: CheckText = options.checkText ?? readReport;
	/** The checks, and the picture names no registered library has: `validate` reads no library, so it cannot know them. */
	const check: CheckText = async (raw, format, settings) => {
		const report = await checkDeck(raw, format, settings);
		if (!libraryNames.length) return report;
		let deck: unknown;
		try {
			deck = format === "json" ? JSON.parse(raw.replace(/^\uFEFF/, "")) : readText(raw, format, WRITE_CHECK).presentation;
		} catch {
			return report; // the report has the syntax error
		}
		const missing = pictureFindings((await expandPictures(deck, { catalogs: checkCatalogs })).missing);
		return missing.length ? { ...report, findings: [...report.findings, ...missing], counts: { ...report.counts, warning: report.counts.warning + missing.length } } : report;
	};
	const drawSlides = processDecks ? options.drawSlides : undefined;
	const instructions = processDecks ? [INSTRUCTIONS, ...(drawSlides ? [INSTRUCTIONS_DRAW] : []), ...(deckApp ? [INSTRUCTIONS_SHOW, INSTRUCTIONS_IN_PLACE] : [])].join("\n") : `${INSTRUCTIONS_VIEWER}\n${INSTRUCTIONS_IN_PLACE}`;
	const server = new McpServer({ name: "opf", title: "OpenPresentation (OPF)", version, websiteUrl: "https://www.openpresentation.org", icons: [SERVER_ICON] }, { instructions });
	// The tool that checks a deck: validate_deck, or the viewer when the server does no deck work.
	const checkTool = processDecks ? "validate_deck" : "show_deck";

	const docs = sources.docs;
	const docIndex = (): string =>
		`# OPF documentation\n\nEvery page is a resource: opf://docs/<slug>. Search them with the search_docs tool; start_here gives a path for a goal.\n\n${sources.whatsNew ? `- [What's new](${URI.doc("whats-new")}): the most recent release notes\n` : ""}${docs.map((doc) => `- [${doc.title}](${URI.doc(doc.slug)}) (${doc.slug})`).join("\n")}\n\n## Skills\n\n${Object.entries(sources.skills)
			.map(([name, files]) => `- [${name}](${URI.skill(name)}): ${/^description:\s*"?(.*?)"?\s*$/m.exec(files["SKILL.md"] ?? "")?.[1] ?? ""}`)
			.join("\n")}\n\nHosted rendering, PPTX export, AI generation and storage are being built into the platform at openpresentation.com.\n`;
	const search = createSearch([
		...docs.map((doc) => ({ uri: URI.doc(doc.slug), kind: "doc" as const, title: doc.title, text: doc.markdown })),
		...Object.entries(sources.skills).flatMap(([name, files]) =>
			Object.entries(files)
				.filter(([path]) => path.endsWith(".md"))
				.map(([path, body]) => ({ uri: URI.skill(path === "SKILL.md" ? name : `${name}/${path}`), kind: "skill" as const, title: path === "SKILL.md" ? `Skill ${name}` : `Skill ${name}: ${path}`, text: body })),
		),
	]);

	const SKILL_WORDS: Record<string, { words: readonly string[]; use: string }> = {
		"opf-author": { words: ["author", "create", "write", "draft", "make", "build", "new", "deck", "presentation", "slides", "slide", "brief", "outline", "story", "content", "update", "report", "pitch", "chart", "table"], use: "write the deck: content shapes, narrative, a starter deck" },
		"opf-layout": { words: ["layout", "overflow", "overflowing", "paginate", "pagination", "composition", "compose", "group", "groups", "nested", "region", "regions", "fit", "spacing", "split", "columns"], use: "place content: composition, groups, overflow and pagination" },
		"opf-presets": { words: ["theme", "themes", "font", "fonts", "color", "colour", "colors", "palette", "design", "style", "brand", "catalog", "gallery", "preset", "presets", "template", "narrative", "tone", "audience"], use: "choose and embed catalog records: themes, colors, fonts, layouts" },
		"opf-edit": { words: ["edit", "patch", "change", "modify", "revise", "undo", "redo", "replace", "rename", "move", "reorder", "editor"], use: "change an existing deck precisely with JSON Patch" },
		"opf-export": { words: ["export", "render", "pdf", "pptx", "powerpoint", "png", "svg", "image", "images", "asset", "assets", "preview", "convert", "keynote", "slides"], use: "render and export: assets, fonts, PDF, PPTX, PNG, SVG" },
		"opf-inspect": { words: ["validate", "validation", "error", "errors", "finding", "findings", "fix", "invalid", "schema", "field", "fields", "inspect", "check", "warning", "warnings", "accessibility", "contrast", "debug"], use: "look up exact fields and fix validation findings" },
	};
	const STOP = new Set(["the", "and", "for", "with", "that", "this", "from", "into", "about", "need", "want", "have", "some", "make", "using", "use", "can", "how", "what", "give", "please", "slide", "slides", "deck", "presentation", "decks"]);
	/** How many of the goal's words occur in the fields (a word counts once; an exact word weighs more than a substring). */
	const looseScore = (words: readonly string[], fields: readonly unknown[]): number => {
		const parts = fields.flatMap((field) => (Array.isArray(field) ? field : [field])).filter((field): field is string => typeof field === "string").map((field) => field.toLowerCase());
		const joined = parts.join(" \n ");
		let score = 0;
		for (const word of words) {
			if (parts.includes(word) || new RegExp(`\\b${word.replace(/[^\p{L}\p{N}]/gu, "")}`, "u").test(joined)) score += 2;
			else if (word.length > 3 && joined.includes(word.slice(0, -1))) score += 1;
		}
		return score;
	};
	const startHere = (goal: string | undefined) => {
		const asked = goal?.trim() ? goal.trim() : undefined;
		const words = asked ? termsOf(asked).filter((word) => word.length > 2 && !STOP.has(word)) : [];
		// Skills: the one or two whose area the goal names; the authoring skill when none does (or with no goal).
		const ranked = Object.entries(SKILL_WORDS)
			.filter(([name]) => sources.skills[name])
			.map(([name, { words: area, use }]) => ({ name, use, score: words.filter((word) => area.includes(word)).length }))
			.sort((a, b) => b.score - a.score);
		const picked = !asked || !ranked[0] || ranked[0].score === 0 ? ranked.filter((item) => item.name === "opf-author") : ranked.filter((item) => item.score > 0 && item.score === (ranked[0] as { score: number }).score).slice(0, 2);
		const skills = picked.map((item) => ({ uri: URI.skill(item.name), name: item.name, use: item.use }));
		// Documentation: the format card always, how OPF works for the general path, then the best pages for the goal.
		const base = ["format-card", ...(asked ? [] : ["how-opf-works"])].filter((slug) => docs.some((doc) => doc.slug === slug));
		// Each word of the goal searches on its own, so a long sentence is not held to every word at once; a page that several words reach ranks first.
		const reach = new Map<string, { hit: ReturnType<ReturnType<typeof createSearch>>["hits"][number]; score: number }>();
		for (const word of words.slice(0, 6)) {
			for (const hit of search(word, 6).hits) {
				if (hit.kind !== "doc" || base.some((slug) => hit.uri === URI.doc(slug))) continue;
				const seen = reach.get(hit.uri);
				reach.set(hit.uri, { hit: seen?.hit ?? hit, score: (seen?.score ?? 0) + hit.score });
			}
		}
		const found = [...reach.values()]
			.sort((a, b) => b.score - a.score || a.hit.uri.localeCompare(b.hit.uri))
			.slice(0, 3)
			.map((item) => item.hit);
		const docList = [...base.map((slug) => ({ uri: URI.doc(slug), title: docs.find((doc) => doc.slug === slug)?.title ?? slug })), ...found.map((hit) => ({ uri: hit.uri, title: hit.title }))];
		// Examples, layouts and themes from the goal's words; a small default set when nothing matches.
		const exampleOf = (example: ExamplePage) => ({ uri: URI.example(example.slug), slug: example.slug, name: ((example.deck as { name?: string }).name as string | undefined) ?? null, category: example.category });
		let examples = words.length
			? sources.examples
					.map((example) => ({ example, score: looseScore(words, [example.slug, (example.deck as { name?: string }).name, example.category, example.gallery]) }))
					.filter((item) => item.score > 0)
					.sort((a, b) => b.score - a.score)
					.slice(0, 3)
					.map((item) => exampleOf(item.example))
			: [];
		if (examples.length < 2) {
			const preferred = ["full-feature-tour", "columns", "rows-chart"].flatMap((slug) => sources.examples.find((example) => example.slug === slug) ?? []);
			examples = [...examples, ...preferred.map(exampleOf).filter((item) => !examples.some((have) => have.slug === item.slug))].slice(0, 3);
		}
		const pick = (kind: string, count: number, fallback: readonly string[]) => {
			const records = Object.entries(recordsOf(kind).records);
			const scored = words.length ? records.map(([id, record]) => ({ id, record, score: looseScore(words, [id, record.name, record.summary, record.keywords, record.description]) })).filter((item) => item.score > 0).sort((a, b) => b.score - a.score) : [];
			const chosen = scored.length ? scored.slice(0, count).map((item) => ({ id: item.id, record: item.record })) : fallback.flatMap((id) => (records.find(([key]) => key === id) ? [{ id, record: (records.find(([key]) => key === id) as [string, Record<string, unknown>])[1] }] : []));
			return chosen.map((item): Record<string, unknown> => ({ ...brief(item.id, item.record), uri: URI.record(kebab(kind), item.id) }));
		};
		const layouts = pick("layouts", 3, ["cover-split", "numbers", "chart-beside"]);
		// DD-14: the default theme first when the goal names none.
		const themes = pick("themes", 2, ["studio", "gazette", ...Object.keys(recordsOf("themes").records)].slice(0, 2));
		// DD-14: the design standard, a reference of the authoring skill, is part of the path whenever a deck gets written.
		const designStandard = skills.some((skill) => skill.name === "opf-author") && sources.skills["opf-author"]?.[DESIGN_STANDARD] !== undefined;
		const validateArguments: Record<string, unknown> = processDecks ? { document: "<your deck: a JSON object, or its text>", failOn: "warning" } : { document: "<your deck: a JSON object, or its text>" };
		let step = 0;
		const steps: Record<string, unknown>[] = [
			{ step: ++step, action: "Read the format card: the whole authoring surface on one page.", why: "Every later step assumes its vocabulary.", uri: URI.doc("format-card") },
			...skills.map((skill) => ({ step: ++step, action: `Read the ${skill.name} skill${PLUGIN_SKILL_NAMES[skill.name] ? ` (${PLUGIN_SKILL_NAMES[skill.name]} in the OPF plugin)` : ""}: ${skill.use}.`, why: "It says how to do this well, and where OPF and its renderers differ.", uri: skill.uri })),
			...(designStandard ? [{ step: ++step, action: "Read the design standard: the measured ranges of a designed deck (words per slide, grounds by slide role, pictures, one accent), the themes and a ten-slide plan.", why: "A deck that names a theme and a layout per slide, and keeps to these ranges, looks designed without any styling. Each theme's showcase deck is examples/showcase/<theme>/ in the OPF repository.", uri: URI.skill(`opf-author/${DESIGN_STANDARD}`) }] : []),
			...found.map((hit) => ({ step: ++step, action: `Read ${hit.title}.`, why: hit.snippet, uri: hit.uri })),
			...(asked ? [] : [{ step: ++step, action: "Read how OPF works: the document model, content shapes, catalog resolution and validation.", why: "The mental model behind the format card.", uri: URI.doc("how-opf-works") }]),
			...(examples.length ? [{ step: ++step, action: `Open ${examples.length === 1 ? "an example deck" : "the example decks"} closest to the goal (${examples.map((example) => example.slug).join(", ")}) and copy their shapes.`, why: "Every example is valid OPF; the fastest way to see a working shape.", uri: (examples[0] as { uri: string }).uri }] : []),
			{ step: ++step, action: `Choose layouts and a theme from the default catalog${layouts.length ? ` (suggested: ${layouts.map((layout) => layout.id).join(", ")}; theme ${themes.map((theme) => theme.id).join(" or ")})` : ""}. Read a layout's regions to see what it accepts.`, why: "A deck refers to catalog records by id; layouts bind content by kind. A deck that names no theme draws as studio.", tool: "search_catalog", arguments: { kind: "layouts", ...(words.length ? { query: words.slice(0, 3).join(" ") } : {}) } },
			{ step: ++step, action: "Look up any field you are unsure of in the schema instead of guessing.", why: "The schema is authoritative; unknown keys are findings.", tool: "get_schema", arguments: { name: "Chart" } },
			{ step: ++step, action: "Follow the person's brief: write the deck in their language and set language to match; keep the slide count, outline, colors, fonts, layouts and chart types they ask for; say what you could not do.", why: "What a person asks for wins over a theme, a narrative or the design standard. The language also picks the font, the direction and the number format.", uri: URI.doc("llm-authoring") },
			processDecks
				? { step: ++step, action: "Write the deck (JSON; YAML or Markdown also work), then validate it and fix every finding until ok. Repeat.", why: "failOn warning also asks you to fix contrast, alt text and layout warnings, not only errors.", tool: "validate_deck", arguments: validateArguments }
				: { step: ++step, action: "Write the deck (JSON; YAML or Markdown also work) and open it with show_deck. The viewer checks it and sends you its findings as context; fix them and show it again.", why: "The viewer draws the deck and checks it on the user's machine, contrast, alt text and layout included.", tool: "show_deck", arguments: validateArguments },
			...(drawSlides ? [{ step: ++step, action: "Look at the slides with draw_slides, a few at a time. Fix what is crowded, near-empty, too small or overlapping, then draw those slides again.", why: "Validation checks the file; the pictures show how the deck looks.", tool: "draw_slides", arguments: { document: "<your deck>", slides: [1, 2, 3, 4] } }] : []),
			...(processDecks ? [{ step: ++step, action: `Hand the deck over as JSON, YAML or Markdown${deckApp ? ", or show it with show_deck so the user can see and edit it" : ""}; ${drawSlides ? "a PowerPoint or PDF file comes from the viewer's Export menu or the local opf command (opf convert)" : "rendering and PPTX need the local opf command (opf convert)"}.`, why: drawSlides ? "The deck is the user's to keep and edit." : "Validation checks the file; it does not show how the deck looks.", tool: "convert", arguments: { document: "<your deck>", to: "yaml" } }] : []),
		];
		return {
			goal: asked ?? null,
			summary: processDecks
				? asked
					? `A path for: ${asked}. Read, look at examples, choose layouts, write, then validate with failOn "warning" until ok.`
					: "The general path into OPF: read the format card and how OPF works, open an example, choose layouts and a theme, write the deck, then validate with failOn \"warning\" until ok."
				: asked
					? `A path for: ${asked}. Read, look at examples, choose layouts, write, then open the deck with show_deck and fix what the viewer finds.`
					: "The general path into OPF: read the format card and how OPF works, open an example, choose layouts and a theme, write the deck, then open it with show_deck and fix what the viewer finds.",
			steps,
			docs: docList,
			skills,
			examples,
			layouts,
			themes,
			validate: processDecks
				? { tool: "validate_deck", arguments: validateArguments, note: "ok is false when a finding is at or above failOn. Fix errors first, then warnings; validation does not render the deck." }
				: { tool: "show_deck", arguments: validateArguments, note: "This server does no deck work: the viewer checks the deck on the user's machine and sends its findings to you as context. Fix errors first, then warnings." },
		};
	};

	/** A tool result: the structured content, and the same JSON as text for clients that read only text. */
	const ok = (result: Record<string, unknown>) => ({ content: [{ type: "text" as const, text: JSON.stringify(result) }], structuredContent: result });
	const respond = async (work: () => Record<string, unknown> | Promise<Record<string, unknown>>) => {
		try {
			return ok(await work());
		} catch (error) {
			const report = error instanceof McpToolError ? { ok: false, code: error.code, error: error.message, ...error.details } : { ok: false, code: "internal-error", error: error instanceof Error ? error.message : String(error) };
			// No structuredContent: a client checks it against the tool's output schema, which an error does not match.
			return { isError: true, content: [{ type: "text" as const, text: JSON.stringify(report) }] };
		}
	};

	// -------------------------------------------------------------------------------------------------------------------
	// Tools

	server.registerTool(
		"start_here",
		{
			title: "Start here: a guided path into OPF",
			description:
				"A learning path for OPF. Given the goal you are working on (for example \"a board update with a revenue chart\", \"fix the validation errors in my deck\", \"change a theme\"), returns a short ordered path: which documentation pages and skill to read, two or three relevant example decks, layout and theme suggestions from the default catalog, and the validate step (validate_deck with failOn \"warning\"). With no goal it returns the general learning path. Each step names a resource URI or a tool of this server.",
			inputSchema: { goal: z.string().optional().describe("What you are trying to do, in your own words. Omit for the general path.") },
			outputSchema: {
				goal: z.string().nullable(),
				summary: z.string(),
				steps: z.array(z.object({ step: z.number(), action: z.string(), why: z.string(), uri: z.string().optional(), tool: z.string().optional(), arguments: z.record(z.string(), z.unknown()).optional() })),
				docs: z.array(z.object({ uri: z.string(), title: z.string() })),
				skills: z.array(z.object({ uri: z.string(), name: z.string(), use: z.string() })),
				examples: z.array(z.object({ uri: z.string(), slug: z.string(), name: z.string().nullable(), category: z.string() })),
				layouts: z.array(z.record(z.string(), z.unknown())),
				themes: z.array(z.record(z.string(), z.unknown())),
				validate: z.object({ tool: z.string(), arguments: z.record(z.string(), z.unknown()), note: z.string() }),
			},
			annotations: { ...READ_ONLY, title: "Start here: a guided path into OPF" },
		},
		({ goal }) => respond(() => startHere(goal)),
	);

	// Left out when the server does no deck work: the deck view checks the deck instead.
	if (processDecks)
		server.registerTool(
		"validate_deck",
		{
			title: "Validate an OPF deck",
			description:
				"Check a deck as `opf validate` does: format (JSON syntax, schema), references, policy, accessibility, layout and content. Returns { ok, findings[] }; each finding has ruleId, severity, category, path (a JSON Pointer), message, help and sometimes fixes, and a line and column when the text is JSON, YAML or Markdown. Only format, references and policy findings are errors by default, so a valid deck can still carry warnings. Reads nothing but the document; images are not fetched or looked up. Passing validation is not proof of how the deck looks.",
			inputSchema: { document: documentSchema, format: formatSchema.optional().describe("The form of the document text. Default: JSON for an object or text that starts with { or [."), failOn: z.enum(["error", "warning", "info"]).optional().describe("ok is false when a finding is at or above this severity. Default error."), asOf: z.string().optional().describe("An ISO 8601 date (2026-11-25) or date-time to check data freshness as of: a dataset whose retrieved date is older than its data source's refresh is the warning opf/dataset-stale. Without it nothing is reported stale; the server never reads a clock for it.") },
			outputSchema: { ok: z.boolean(), valid: z.boolean(), schemaValid: z.boolean().nullable(), failOn: z.string(), format: formatSchema, counts: countsSchema, findings: z.array(findingSchema), checks: z.record(z.string(), z.string()), hint: z.string().optional(), opfVersion: z.string().optional() },
			annotations: { ...READ_ONLY, title: "Validate an OPF deck" },
		},
		({ document, format, failOn, asOf }) =>
			respond(async () => {
				const input = inputOf(document, format);
				const report = await check(input.raw, input.format, { catalogs: checkCatalogs, ...(asOf !== undefined ? { asOf } : {}) });
				const level = failOn ?? "error";
				const { findings, counts, valid, schemaValid, checks, ...rest } = report;
				return { ok: !reaches(findings, level), valid, schemaValid, failOn: level, format: input.format, counts, findings, checks, ...(typeof (rest as { hint?: string }).hint === "string" ? { hint: (rest as { hint: string }).hint } : {}), ...(opfVersion ? { opfVersion } : {}) };
			}),
	);

	server.registerTool(
		"get_schema",
		{
			title: "Get an OPF JSON Schema",
			description: `Return a schema, or part of one, like \`opf schema\`. name is a schema (${SCHEMA_NAMES.join(", ")}; default presentation) or a $defs name such as Chart, Slide, Design. pointer is a JSON Pointer into the schema (/properties/slides) or a $defs name. $refs stay as written (look them up in $defs). A whole schema names the @openpresentation/opf release it came from in its $comment. The whole presentation schema is large; a $defs name or a pointer returns one part.`,
			inputSchema: { name: z.string().optional().describe("A schema name, or a $defs name (Chart). Default presentation."), pointer: z.string().optional().describe("A JSON Pointer into the schema, or a $defs name.") },
			outputSchema: { name: z.string(), pointer: z.string(), id: z.string().optional(), schema: z.unknown(), opfVersion: z.string().optional() },
			annotations: { ...READ_ONLY, title: "Get an OPF JSON Schema" },
		},
		({ name, pointer }) => respond(() => ({ ...resolveSchema(name, pointer, opfVersion), ...(opfVersion ? { opfVersion } : {}) })),
	);

	const kindsText = `${KINDS.join(", ")}, examples`;
	server.registerTool(
		"search_catalog",
		{
			title: "Search the default catalog",
			description: `Search the default design catalog (@openpresentation/gallery) by kind: ${kindsText}. Matches id, name, summary, description and keywords (every word must match); with no query it lists the kind. Returns short records; get_catalog_record returns one in full. A deck refers to a record by id (layout: "two-column").`,
			inputSchema: { kind: z.string().describe(`One of: ${kindsText}.`), query: z.string().optional(), limit: z.number().int().min(1).max(200).optional().describe("At most this many records. Default 25.") },
			outputSchema: { kind: z.string(), query: z.string().optional(), total: z.number(), returned: z.number(), records: z.array(z.record(z.string(), z.unknown())) },
			annotations: { ...READ_ONLY, title: "Search the default catalog" },
		},
		({ kind, query, limit }) =>
			respond(() => {
				const max = limit ?? 25;
				const scored =
					camel(kind) === "examples"
						? sources.examples.map((example) => ({ score: matches(query, [example.slug, (example.deck as { name?: string }).name, example.category, example.gallery]), record: { id: example.slug, name: (example.deck as { name?: string }).name, category: example.category } as Record<string, unknown> }))
						: (() => {
								const { records } = recordsOf(kind);
								return Object.entries(records).map(([id, record]) => ({ score: matches(query, [id, record.name, record.summary, record.keywords, record.description]), record: brief(id, record) }));
							})();
				const found = scored.filter((item) => item.score > 0).sort((a, b) => b.score - a.score);
				return { kind: camel(kind) === "examples" ? "examples" : kebab(recordsOf(kind).kind), ...(query ? { query } : {}), total: found.length, returned: Math.min(found.length, max), records: found.slice(0, max).map((item) => item.record) };
			}),
	);

	server.registerTool(
		"get_catalog_record",
		{
			title: "Get a catalog record",
			description: "Return one record of the default catalog in full, by kind and id (an example deck for kind examples, by slug), like `opf catalog <kind> <id>`.",
			inputSchema: { kind: z.string().describe(`One of: ${kindsText}.`), id: z.string() },
			outputSchema: { kind: z.string(), id: z.string(), uri: z.string(), record: z.unknown() },
			annotations: { ...READ_ONLY, title: "Get a catalog record" },
		},
		({ kind, id }) =>
			respond(() => {
				if (camel(kind) === "examples") {
					const example = sources.examples.find((item) => item.slug === id);
					if (!example) throw fail(`Unknown example ${id}.${didYouMean(id, sources.examples.map((item) => item.slug))} Run list_examples.`, "unknown-example");
					return { kind: "examples", id, uri: URI.example(id), record: example.deck };
				}
				const found = recordsOf(kind);
				if (!Object.hasOwn(found.records, id)) throw fail(`Unknown ${found.kind} id: ${id}.${didYouMean(id, Object.keys(found.records))} Run search_catalog.`, "unknown-id");
				return { kind: kebab(found.kind), id, uri: URI.record(kebab(found.kind), id), record: { id, ...found.records[id] } };
			}),
	);

	// LH-14: the icon sets of the gallery, loaded on the first search that needs them; RR-63: a search reads the names and keywords only
	// (`{ keywords: true }`), never the icons' path data.
	type IconSet = { name: string; license: string; copyright: string; version?: string; names?: readonly string[]; icons: Record<string, unknown>; keywords?: Record<string, readonly string[]>; renamed?: Record<string, string> };
	const iconSets = (sources.iconSets?.iconSets ?? {}) as Record<string, (request?: { icons?: readonly string[]; keywords?: boolean }) => Promise<IconSet>>;
	const setNames = Object.keys(iconSets);
	// RR-111: a server with no icon set (the lean server, a Worker that serves no icon files) says so instead of naming an empty list.
	const searchIconsSets = setNames.length
		? `in the gallery's icon sets: ${setNames.join(", ")}${setNames.includes("lucide") ? " (Lucide is the default)" : ""}`
		: "in the icon sets this server registers. This server registers none, so a search finds nothing and a set icon such as \"lucide:truck\" is the finding opf/icon-unknown here";
	server.registerTool(
		"search_icons",
		{
			title: "Search the icon sets",
			description: `Find icons for an \`icon\` field (a list entry, a metric, a group or a shape) ${searchIconsSets}. Matches the icon name and the source package's keywords (every word must match; a name match ranks first). Each result's \`icon\` is the value to write, such as "lucide:truck". A name that is not in a set is reported as the finding opf/icon-unknown. A deck can also define its own SVG once in its top-level \`icons\` map and name it by its bare key.`,
			inputSchema: {
				query: z.string().describe('Words to match, such as "delivery truck" or "security".'),
				set: z.string().optional().describe(setNames.length ? `Only this set: ${setNames.join(" or ")}.` : "Only this set (this server registers none)."),
				limit: z.number().int().min(1).max(100).optional().describe("At most this many icons. Default 20."),
			},
			outputSchema: {
				query: z.string(),
				total: z.number(),
				returned: z.number(),
				icons: z.array(z.object({ icon: z.string(), set: z.string(), name: z.string(), keywords: z.array(z.string()) })),
				sets: z.array(z.object({ id: z.string(), name: z.string(), license: z.string(), copyright: z.string(), version: z.string().optional(), icons: z.number() })),
			},
			annotations: { ...READ_ONLY, title: "Search the icon sets" },
		},
		({ query, set, limit }) =>
			respond(async () => {
				if (!setNames.length) throw fail("This server bundles no icon sets (the lean @openpresentation/mcp/server): pass sources.iconSets, galleryIconSets(fetchIcons(url)) of @openpresentation/gallery/icon-sets.", "unknown-id");
				const ids = set === undefined ? setNames : [set];
				for (const id of ids) if (!Object.hasOwn(iconSets, id)) throw fail(`Unknown icon set ${id}.${didYouMean(id, setNames)} Sets: ${setNames.join(", ")}.`, "unknown-id");
				const loaded = await Promise.all(ids.map(async (id) => [id, await iconSets[id]!({ keywords: true })] as const));
				const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
				const found: { score: number; icon: { icon: string; set: string; name: string; keywords: string[] } }[] = [];
				for (const [id, record] of loaded) {
					// The set's former names for an icon (Lucide renamed `triangle-alert` to `triangle-exclamation-point`): a search for the old name finds the current one.
					const formerNames = new Map<string, string[]>();
					for (const [former, current] of Object.entries(record.renamed ?? {})) formerNames.set(current, [...(formerNames.get(current) ?? []), former]);
					for (const name of record.names ?? Object.keys(record.icons)) {
						const keywords = [...(record.keywords?.[name] ?? [])];
						const former = formerNames.get(name) ?? [];
						const hay = [name, ...keywords, ...former].join(" ").toLowerCase();
						if (!words.every((word) => hay.includes(word))) continue;
						// A whole name first, then a word of the name, then part of it, then a keyword; the default set breaks ties.
						const score = words.reduce((sum, word) => sum + (name === word ? 8 : name.split("-").includes(word) ? 4 : name.includes(word) ? 2 : former.includes(word) ? 3 : 1), 0) - name.length / 100 + (id === "lucide" ? 0.5 : 0);
						found.push({ score, icon: { icon: `${id}:${name}`, set: id, name, keywords } });
					}
				}
				found.sort((a, b) => b.score - a.score || a.icon.icon.localeCompare(b.icon.icon));
				const max = limit ?? 20;
				return {
					query,
					total: found.length,
					returned: Math.min(max, found.length),
					icons: found.slice(0, max).map((item) => item.icon),
					sets: loaded.map(([id, record]) => ({ id, name: record.name, license: record.license, copyright: record.copyright, ...(record.version ? { version: record.version } : {}), icons: (record.names ?? Object.keys(record.icons)).length })),
				};
			}),
	);

	// Pictures by words. The server holds none: the host hands in the search (options.searchPictures). Offered only with one.
	if (options.searchPictures) {
		const search = options.searchPictures;
		const named = new Set(Object.keys(sources.pictureLibraries?.pictureLibraries ?? {}));
		const annotations = { ...READ_ONLY, title: "Search the pictures", openWorldHint: true };
		server.registerTool(
			"search_pictures",
			{
				title: "Search the pictures",
				description:
					"Find a free picture for a slide by words: photos, graphics, backgrounds, maps, flags, logos, illustrations and stickers. Each result's `image` is the value to write in `image`, `background`, `logo` or `photo`: the picture's short name where this server registers its library, else the https address of its file. `license`, `use` and `author` say what the picture's license asks for. For an `icon` field, search_icons gives the value to write. The words of the search go to the picture service this server uses.",
				inputSchema: {
					query: z.string().trim().min(1).max(200).describe('What the picture shows, such as "team meeting" or "map of france".'),
					gallery: z.string().max(100).optional().describe("Only this kind: photos, graphics, backgrounds, maps, flags, logos, illustrations, stickers or icons. A kind the service does not have is refused with the list."),
					library: z.string().max(100).optional().describe("Only this library, such as opf-maps."),
					shape: z.enum(["wide", "tall", "square"]).optional().describe("Only pictures of this shape."),
					colors: z.enum(["one", "many"]).optional().describe("one: drawings in a single color. many: the others."),
					limit: z.number().int().min(1).max(50).optional().describe("At most this many pictures. Default 12."),
				},
				outputSchema: {
					query: z.string(),
					total: z.number(),
					returned: z.number(),
					pictures: z.array(
						z.object({
							image: z.string(),
							name: z.string(),
							title: z.string(),
							library: z.string(),
							gallery: z.string(),
							shape: z.string().optional(),
							colors: z.string().optional(),
							license: z.string(),
							licenseUrl: z.string().optional(),
							use: z.string().optional(),
							author: z.string().optional(),
							file: z.string(),
							page: z.string().optional(),
						}),
					),
				},
				annotations,
			},
			({ query, limit, ...filters }) =>
				respond(async () => {
					const max = limit ?? 12;
					let found: PictureSearchResult;
					try {
						found = checkedPictures(await search({ query, ...filters, limit: max }));
					} catch (error) {
						if (error instanceof PictureSearchError) throw fail(error.message, "unknown-id");
						throw fail("The picture search did not answer. Try again in a minute.", "picture-search-unavailable");
					}
					const pictures = found.pictures.slice(0, max).map((picture) => ({ image: named.has(picture.name.split(":", 1)[0]!) ? picture.name : picture.file, ...picture }));
					return { query, total: found.total, returned: pictures.length, pictures };
				}),
		);
	}

	// SH-06: the 187 preset shapes of a shape block, searched by name and common words, each with its adjust handles and a small drawing.
	const shapeGroups = SHAPE_CATEGORIES.map((category) => category.id) as [string, ...string[]];
	server.registerTool(
		"search_shapes",
		{
			title: "Search the preset shapes",
			description: `Find the preset for a shape block's \`shape\` (\`{ "shape": "chevron", "text": "Plan" }\`) among the 187 presets, grouped as PowerPoint's Insert > Shapes gallery (${shapeGroups.join(", ")}). Matches the name (rightArrow), PowerPoint's own name in the file (roundRect finds roundedRectangle) and common words (speech bubble, cylinder, cog; every word must match, a name match ranks first); an empty query browses. Each result's \`shape\` is the value to write; \`adjust\` lists its adjust values (the yellow handles in PowerPoint) with their defaults and ranges at a square frame, as fractions of the shape or degrees, to write inside the shape, as \`"shape": { "name": "chevron", "adjust": { "adj": 0.4 } }\`; \`svg\` is a small drawing at the default frame (\`aspect\`, width over height). A name that is not a preset is reported as an opf/schema error.`,
			inputSchema: {
				query: z.string().optional().describe('Words to match, such as "speech bubble", "arrow", "flowchart decision" or "rectangleCallout". Empty browses the gallery in order.'),
				category: z.enum(shapeGroups).optional().describe(`Only this gallery group: ${shapeGroups.join(", ")}.`),
				limit: z.number().int().min(1).max(100).optional().describe("At most this many shapes. Default 12."),
			},
			outputSchema: {
				query: z.string(),
				total: z.number(),
				returned: z.number(),
				shapes: z.array(
					z.object({
						shape: z.string(),
						category: z.string(),
						categoryTitle: z.string(),
						aspect: z.number(),
						adjust: z.array(z.object({ name: z.string(), default: z.number(), min: z.number().nullable(), max: z.number().nullable(), unit: z.enum(["fraction", "degrees"]), handle: z.boolean() })),
						svg: z.string(),
					}),
				),
				categories: z.array(z.object({ id: z.string(), title: z.string(), shapes: z.number() })),
			},
			annotations: { ...READ_ONLY, title: "Search the preset shapes" },
		},
		({ query, category, limit }) =>
			respond(() => {
				const found = searchShapeCatalog(query ?? "", category ? { category: category as (typeof SHAPE_CATEGORIES)[number]["id"] } : {});
				const max = limit ?? 12;
				return {
					query: query ?? "",
					total: found.length,
					returned: Math.min(max, found.length),
					shapes: found.slice(0, max).map(({ entry }) => {
						const aspect = presetAspect(entry.name);
						const width = 96;
						const height = Math.round(width / aspect);
						const handled = new Set(presetGeometry(entry.name, 100, 100).handles.flatMap((handle) => [handle.horizontal, handle.vertical, handle.radius, handle.angle].flatMap((axis) => (axis ? [axis.adjust] : []))));
						return {
							shape: entry.name,
							category: entry.category,
							categoryTitle: SHAPE_CATEGORIES.find((item) => item.id === entry.category)!.title,
							aspect,
							adjust: Object.entries(presetAdjustments(entry.name, 100, 100)).map(([name, value]) => ({ name, default: value.default, min: value.min, max: value.max, unit: value.unit, handle: handled.has(name) })),
							svg: shapeThumbnailSvg(presetGeometry(entry.name, width, height), width, height),
						};
					}),
					categories: SHAPE_CATEGORIES.map((item) => ({ id: item.id, title: item.title, shapes: searchShapeCatalog("", { category: item.id }).length })),
				};
			}),
	);

	// Left out when the server does no deck work: the deck view checks the deck instead.
	if (processDecks)
		server.registerTool(
		"convert",
		{
			title: "Convert a deck between JSON, YAML and Markdown",
			description:
				"Change a deck between the three text forms (JSON is canonical; YAML and OPF Markdown are authoring forms), like `opf convert`. The deck must be valid (format and references) or nothing is converted and the findings are returned. Text formats only: PDF, PPTX and images need the local opf command. Returns the converted text.",
			inputSchema: { document: documentSchema.describe("The deck: a JSON object, or the text of a deck in JSON, YAML or OPF Markdown (then pass from unless it is JSON)."), from: formatSchema.optional().describe("The form of the document text. Default: JSON for an object or text that starts with { or [."), to: formatSchema },
			outputSchema: { ok: z.boolean(), from: formatSchema, to: formatSchema, text: z.string(), counts: countsSchema, findings: z.array(findingSchema), markdown: z.record(z.string(), z.unknown()).optional(), opfVersion: z.string().optional() },
			annotations: { ...READ_ONLY, title: "Convert a deck between JSON, YAML and Markdown" },
		},
		({ document, from, to }) =>
			respond(() => {
				const input = inputOf(document, from, "from");
				let report: ValidationReport & { presentation?: unknown };
				if (input.format === "markdown") report = fromMarkdown(input.raw, { catalogs: CATALOGS, validate: WRITE_CHECK }) as typeof report;
				else if (input.format === "yaml") report = fromYaml(input.raw, { catalogs: CATALOGS, validate: WRITE_CHECK, aliases: false }) as typeof report;
				else {
					report = validate(input.raw, WRITE_CHECK) as typeof report;
					if (report.schemaValid !== null) report.presentation = JSON.parse(input.raw.replace(/^﻿/, ""));
				}
				const syntax = input.format === "json" ? report.schemaValid === null : report.findings.some((found) => found.severity === "error" && /^(yaml|markdown)\//.test(found.ruleId));
				const broken = syntax ? report.findings.filter((found) => found.severity === "error" && (input.format === "json" || /^(yaml|markdown)\//.test(found.ruleId))) : [];
				if (syntax) throw fail(`The ${input.format} text does not parse: ${broken[0]?.message ?? "syntax error"}${broken.length > 1 ? ` (and ${broken.length - 1} more)` : ""}`, `invalid-${input.format}`, { findings: broken, counts: countsOf(broken) });
				if (!report.valid) throw fail("The document is not valid OPF; nothing was converted.", "invalid-document", { findings: report.findings, counts: countsOf(report.findings) });
				let findings: Finding[] = report.findings;
				let markdown: Record<string, unknown> | undefined;
				let out: string;
				if (to === "markdown") {
					const written = toMarkdown(report.presentation as never, { unsupported: "embed" });
					out = written.markdown;
					markdown = { lossless: written.report.lossless, native: written.report.native, embedded: written.report.embedded, loss: written.report.loss };
					if (!written.report.native)
						findings = [...findings, { ruleId: "markdown/embedded", severity: "warning", category: "format", path: "", scope: "document", message: `${written.report.embedded.length} part(s) have no Markdown syntax and are embedded as YAML in opf-slide or opf-block fences (nothing is lost).`, help: "See markdown.embedded in the result." } as Finding];
				} else out = stringify(report.presentation, { format: to });
				return { ok: true, from: input.format, to, text: out, counts: countsOf(findings), findings, ...(markdown ? { markdown } : {}), ...(opfVersion ? { opfVersion } : {}) };
			}),
	);

	// Pictures of the slides, for the model. The host draws them (options.drawSlides); the deck and the pictures are kept nowhere.
	if (drawSlides)
		server.registerTool(
			"draw_slides",
			{
				title: "Draw slides as pictures",
				description: `See how slides look: draws up to ${DRAW_SLIDES_MAX} slides of a deck and returns them as PNG pictures in the answer. For checking a deck while writing it: crowded or near-empty slides, small text, overlaps, colors. The deck must be valid (format and references), otherwise the findings are returned. The pictures are for the model; show_deck is what opens the deck for the user. The deck is drawn in memory and neither it nor the pictures are kept. A picture the deck names by a file path or a web address is drawn as a placeholder; one inside the deck, or from a registered library, is drawn.`,
				inputSchema: {
					document: documentSchema,
					format: formatSchema.optional().describe("The form of the document text. Default: JSON for an object or text that starts with { or [."),
					slides: z.array(z.number().int().min(1)).min(1).max(DRAW_SLIDES_MAX).optional().describe(`The slides to draw, from 1, at most ${DRAW_SLIDES_MAX}. Default: the first ${DRAW_SLIDES_MAX}.`),
					size: z.enum(["normal", "large"]).optional().describe("normal (the default): 960 x 540 pixels for a widescreen slide. large: 1600 x 900, for reading small text."),
				},
				outputSchema: {
					ok: z.boolean(),
					total: z.number().describe("The slides in the deck."),
					slides: z.array(z.object({ slide: z.number(), title: z.string().nullable(), width: z.number(), height: z.number() })).describe("The slides drawn, in the order of the pictures."),
					leftOut: z.array(z.number()).optional().describe("Slides asked for whose pictures did not fit the answer: draw them in another call."),
					findings: z.array(findingSchema),
				},
				annotations: { ...READ_ONLY, title: "Draw slides as pictures" },
			},
			async ({ document, format, slides, size }) => {
				let pictures: { type: "image"; data: string; mimeType: string }[] = [];
				let note = "";
				const answer = await respond(async () => {
					const input = inputOf(document, format);
					const report = input.format === "json" ? validate(input.raw, WRITE_CHECK) : readText(input.raw, input.format, WRITE_CHECK).report;
					if (!report.valid) throw fail("The document is not valid OPF; nothing was drawn.", "invalid-document", { findings: report.findings, counts: countsOf(report.findings) });
					const deck = (input.format === "json" ? JSON.parse(input.raw.replace(/^\uFEFF/, "")) : readText(input.raw, input.format, WRITE_CHECK).presentation) as Record<string, unknown> & { slides?: { title?: unknown }[] };
					const all = Array.isArray(deck.slides) ? deck.slides : [];
					const asked = slides ? [...new Set(slides)].sort((a, b) => a - b) : all.slice(0, DRAW_SLIDES_MAX).map((_, index) => index + 1);
					const beyond = asked.filter((slide) => slide > all.length);
					if (!asked.length || beyond.length) throw fail(all.length ? `The deck has ${all.length} slide${all.length === 1 ? "" : "s"}; there is no slide ${beyond.join(", ")}.` : "The deck has no slides.", "unknown-slide", { total: all.length });
					let drawn: Awaited<ReturnType<typeof drawWithin>>;
					try {
						drawn = await drawWithin(drawSlides, { deck, slides: asked, scale: DRAW_SCALES[size ?? "normal"] });
					} catch (error) {
						if (error instanceof SlideDrawError) throw fail(error.message, error.code);
						throw fail("The slides could not be drawn. Try fewer slides, or smaller pictures in the deck.", "draw-failed");
					}
					pictures = drawn.slides.map((slide) => ({ type: "image", data: base64Of(slide.png), mimeType: "image/png" }));
					if (drawn.smaller) note = " The pictures were large, so they are drawn smaller.";
					return {
						ok: true,
						total: all.length,
						slides: drawn.slides.map(({ slide, width, height }) => ({ slide, title: typeof all[slide - 1]?.title === "string" ? (all[slide - 1]?.title as string) : null, width, height })),
						...(drawn.left.length ? { leftOut: drawn.left } : {}),
						findings: drawn.findings.filter((finding) => finding.severity !== "info").slice(0, 20),
					};
				});
				if (!("structuredContent" in answer)) return answer;
				const result = answer.structuredContent as { total: number; slides: { slide: number; title: string | null }[] };
				const order = `Slides ${result.slides.map((item) => item.slide).join(", ")} of ${result.total}, in this order.${note}`;
				return { content: [{ type: "text" as const, text: `${order}\n${JSON.stringify(answer.structuredContent)}` }, ...pictures], structuredContent: answer.structuredContent };
			},
		);

	server.registerTool(
		"search_docs",
		{
			title: "Search the OPF documentation",
			description: "Ranked text search over the bundled documentation pages and skills. Returns the best pages with a snippet, the heading it sits under and the resource URI to read the page (opf://docs/<slug>, opf://skills/<name>). Words are matched in titles, headings and text; a page with every word ranks first.",
			inputSchema: { query: z.string().min(1), limit: z.number().int().min(1).max(25).optional().describe("At most this many pages. Default 8.") },
			outputSchema: { query: z.string(), total: z.number(), results: z.array(z.object({ uri: z.string(), kind: z.string(), title: z.string(), heading: z.string().optional(), score: z.number(), snippet: z.string() })) },
			annotations: { ...READ_ONLY, title: "Search the OPF documentation" },
		},
		({ query, limit }) =>
			respond(() => {
				const found = search(query, limit ?? 8);
				return { query, total: found.total, results: found.hits };
			}),
	);

	server.registerTool(
		"list_examples",
		{
			title: "List the example decks",
			description: "List the bundled example decks (valid OPF, from small to a tour of every feature) with their slug, name, category and resource URI. Each one is also the resource opf://examples/<slug> and the catalog record { kind: \"examples\", id }.",
			inputSchema: { category: z.string().optional().describe("Only this folder of examples/ (technical, markdown, gallery, kinds, ...)."), query: z.string().optional().describe("Words that must match the slug, name or category.") },
			outputSchema: { total: z.number(), categories: z.array(z.string()), examples: z.array(z.object({ slug: z.string(), name: z.string().nullable(), category: z.string(), slides: z.number().nullable(), uri: z.string() })) },
			annotations: { ...READ_ONLY, title: "List the example decks" },
		},
		({ category, query }) =>
			respond(() => {
				const categories = [...new Set(sources.examples.map((example) => example.category))].sort();
				if (category && !categories.includes(category)) throw fail(`Unknown example category ${category}.${didYouMean(category, categories)} Categories: ${categories.join(", ")}.`, "unknown-category", { categories });
				const found = sources.examples
					.filter((example) => !category || example.category === category)
					.filter((example) => matches(query, [example.slug, (example.deck as { name?: string }).name, example.category, example.gallery]) > 0)
					.map((example) => {
						const deck = example.deck as { name?: string; slides?: unknown[] };
						return { slug: example.slug, name: deck.name ?? null, category: example.category, slides: Array.isArray(deck.slides) ? deck.slides.length : null, uri: URI.example(example.slug) };
					});
				return { total: found.length, categories, examples: found };
			}),
	);

	// -------------------------------------------------------------------------------------------------------------------
	// The deck view (an MCP App, SEP-1865): show_deck opens ui://opf/deck in a host that supports MCP Apps. The view gets the deck
	// from the tool's arguments, which the host hands it, and does the deck's work on the user's machine: the editor, the renderer
	// and the checks. The server hands over the page and, through the app-only read_font_file, font files.

	if (deckApp) {
		const view = z.enum(["preview", "source", "both"]);
		const sessionSchema = z.string().max(64).optional().describe("Which viewer this replaces. Leave it out and a deck replaces the open viewer of a deck with the same id (or, for a deck with no id, the same name). Pass the session key a viewer reported (this tool's earlier result, or the viewer itself) to replace that viewer, or any other key (letters, digits, - _ . :) to keep this viewer apart.");
		const viewerSchema = z.object({ session: z.string(), createdAt: z.number(), tie: z.number() });
		// RR-111: the icon sets the viewer can read through read_icons (empty: the tool is not offered), so it asks only for those.
		const iconSetsSchema = z.array(z.string()).optional().describe("The icon sets the viewer reads icons from (read_icons).");
		// Left out by a server with no picture library.
		const librariesSchema = z.array(z.string()).optional().describe("The picture libraries the viewer reads pictures from (read_picture): a deck names one as <library>:<picture>.");
		const offered = { iconSets: setNames, ...(libraryNames.length ? { pictureLibraries: libraryNames } : {}) };
		// A server result requests the view. Only the mounted editor can report the open deck.
		const display = "The editor may take a few seconds to appear. Report it as open only after this viewer sends deck context or its own tools confirm the deck.";
		const sessionLine = (key: { session: string }) => `Viewer session: ${key.session}. A later show_deck or open_editor call for the same deck (or with this session) replaces this viewer.`;
		const deliver = (summary: string, source: string, format: DeckFormat | undefined, viewer: { session: string }) => {
			const file = format ? `an .opf.${format === "markdown" ? "md" : format} file` : "a file in its original format";
			const fallback = `If display is unconfirmed, offer the following exact source as ${file} using a private chat attachment, or as copyable text. Beside it link to https://www.openpresentation.org/playground and say “Choose Open and select the saved file.”`;
			return [{ type: "text" as const, text: [summary, display, fallback, sessionLine(viewer)].join("\n") }, { type: "text" as const, text: source }];
		};
		const outlineSchema = z.array(z.object({ slide: z.number(), title: z.string().nullable() }));
		/** The deck's name and slide titles, read without checking it. */
		const outlineOf = (input: { raw: string; format: DeckFormat }) => {
			let deck: unknown;
			try {
				deck = input.format === "json" ? JSON.parse(input.raw.replace(/^\uFEFF/, "")) : readText(input.raw, input.format, WRITE_CHECK).presentation;
			} catch {
				return { name: null, slides: null, outline: [] };
			}
			const slides = Array.isArray((deck as { slides?: unknown })?.slides) ? ((deck as { slides: unknown[] }).slides as { title?: unknown; id?: unknown }[]) : [];
			const name = typeof (deck as { name?: unknown })?.name === "string" ? ((deck as { name: string }).name as string) : null;
			return { name, slides: slides.length, outline: slides.map((slide, index) => ({ slide: index + 1, title: typeof slide?.title === "string" ? slide.title : typeof slide?.id === "string" ? slide.id : null })) };
		};
		const summaryOf = (result: { name: string | null; slides: number | null; outline: { slide: number; title: string | null }[]; counts: { error: number; warning: number; info: number }; findings: Finding[] }) =>
			[
				`Prepared ${result.name ? `"${result.name}"` : "the deck"}${result.slides === null ? "" : ` (${result.slides} slide${result.slides === 1 ? "" : "s"})`}.`,
				...(result.outline.length ? [`Slides: ${result.outline.map((item) => `${item.slide}. ${item.title ?? "(untitled)"}`).join("; ")}.`] : []),
				`Checks: ${result.counts.error} errors, ${result.counts.warning} warnings, ${result.counts.info} notes.`,
				...result.findings.filter((finding) => finding.severity !== "info").slice(0, 10).map((finding) => `- ${finding.severity} ${finding.ruleId} at ${finding.path || "/"}: ${finding.message}`),
			].join("\n");

		server.registerTool(
			"show_deck",
			{
				title: "Show a deck in the OPF viewer",
				description: processDecks
					? "Show the user a deck. In a client that supports MCP Apps (such as Claude on web, desktop and iOS) it opens the OPF viewer in the conversation: the slides (Preview), the deck's text (Source), or both side by side, and the user can edit it there. The user's edits are returned to the conversation as context. Also checks the deck as validate_deck does and returns its name, slide titles and findings as text, so a client without MCP Apps still gets an answer. A new call for the same deck (the same id, or with no id the same name) replaces the viewer that already shows it: the older one grays out and stops taking changes. Pass session to choose: the key a viewer reported to replace that viewer, or a new key of your own to keep both. Where the client can save files the viewer exports PowerPoint, PDF and PNG; otherwise the opf CLI does (opf convert deck.opf.json deck.pptx)."
					: "Show the user a deck. In a client that supports MCP Apps (such as Claude on web, desktop and iOS) it opens the OPF viewer in the conversation: the slides (Preview), the deck's text (Source), or both side by side, and the user can edit it there. The viewer checks the deck on the user's machine and returns its findings and the user's edits to the conversation as context. This server does no deck work itself, so a client without MCP Apps gets no check. A new call for the same deck (the same id, or with no id the same name) replaces the viewer that already shows it: the older one grays out and stops taking changes. Pass session to choose: the key a viewer reported to replace that viewer, or a new key of your own to keep both. Where the client can save files the viewer exports PowerPoint, PDF and PNG; otherwise the opf CLI does (opf convert deck.opf.json deck.pptx).",
				inputSchema: {
					document: documentSchema,
					format: formatSchema.optional().describe("The form of the document text. Default: JSON for an object or text that starts with { or [."),
					view: view.optional().describe("What the viewer shows first: preview (the slides, the default), source (the text) or both. Leave it out unless the user asked to see the source: the user can switch in the viewer, and a chat column is narrow for both."),
					slide: z.number().int().min(1).optional().describe("The slide to open on, from 1. Leave it out to open on the first slide, unless the conversation is about one slide."),
					session: sessionSchema,
				},
				outputSchema: {
					opened: z.boolean().describe("The server accepted the viewer request. Display confirmation comes from the editor."),
					display: z.literal("unconfirmed"),
					checked: z.boolean(),
					view,
					slide: z.number().optional(),
					format: formatSchema.optional(),
					name: z.string().nullable().optional(),
					slides: z.number().nullable().optional(),
					outline: outlineSchema.optional(),
					valid: z.boolean().optional(),
					counts: countsSchema.optional(),
					findings: z.array(findingSchema).optional(),
					viewer: viewerSchema,
					iconSets: iconSetsSchema,
					pictureLibraries: librariesSchema,
				},
				annotations: { ...READ_ONLY, title: "Show a deck in the OPF viewer" },
				// SEP-1865: the view that renders this tool's results; the flat key is the older spelling some hosts still read.
				_meta: { ui: { resourceUri: DECK_APP_URI }, "ui/resourceUri": DECK_APP_URI },
			},
			async ({ document, format, view: first, slide, session }) => {
				const viewer = await viewerKey(session, fieldOf(document, "id"), fieldOf(document, "name"));
				const sourceFormat = typeof document === "string" ? format : "json";
				const source = () => typeof document === "string" ? document : `${JSON.stringify(document, null, 2)}\n`;
				const opened = { opened: true, display: "unconfirmed" as const, view: first ?? "preview", ...(slide ? { slide } : {}), viewer, ...offered };
				if (!processDecks) {
					// No deck work here: the view reads and checks the deck. Only the shape of the arguments is looked at.
					const result = { ...opened, checked: false, ...(sourceFormat ? { format: sourceFormat } : {}) };
					return { content: deliver("Viewer requested. This server does not check decks itself.", source(), sourceFormat, viewer), structuredContent: result };
				}
				try {
					const input = inputOf(document, format);
					const report = await check(input.raw, input.format, { catalogs: checkCatalogs });
					const deck = outlineOf(input);
					const result = { ...opened, checked: true, format: input.format, ...deck, valid: report.valid, counts: report.counts, findings: report.findings.slice(0, 20) };
					return { content: deliver(summaryOf({ ...deck, counts: report.counts, findings: report.findings }), input.raw, input.format, viewer), structuredContent: result };
				} catch (error) {
					// A deck the server cannot read still opens: the view shows the text and its syntax error in Source.
					const message = error instanceof Error ? error.message : String(error);
					return { content: deliver(`The deck could not be read: ${message}`, source(), sourceFormat, viewer), structuredContent: { ...opened, checked: false, ...(sourceFormat ? { format: sourceFormat } : {}) } };
				}
			},
		);

		// The direct entry point (Claude's Artifacts, a pinned app): the viewer's editor with a deck to edit at once, from no arguments.
		const STARTER_TITLE = "Untitled deck";
		const exampleList = () => sources.examples.map((example) => ({ slug: example.slug, name: ((example.deck as { name?: unknown }).name as string | undefined) ?? null }));
		server.registerTool(
			"open_editor",
			{
				title: "OPF editor",
				description:
					"Open the OPF editor to create and edit a slide deck: a starter deck (optionally with a title), or one of the bundled example decks by slug.\nAll inputs are optional; with none it opens the seven-slide starter deck (cover, agenda, one idea, numbers, a chart, a statement, closing; its words say what goes where). In the editor the user can edit it at once, open a local OPF file, browse bundled examples, or paste a deck into Source. list_examples lists the slugs. A new call for the same deck (the same id, or with no id the same name) replaces the viewer that already shows it: the older one grays out and stops taking changes. Pass session to choose: the key a viewer reported to replace that viewer, or a new key of your own to keep both.",
				inputSchema: {
					example: z.string().max(100).optional().describe("A bundled example deck to open, by slug (list_examples). Leave it out for the starter deck."),
					title: z.string().max(120).optional().describe('The deck\'s name: the starter deck\'s title, or a new name for the example. Default "Untitled deck" for the starter deck.'),
					session: sessionSchema,
				},
				outputSchema: {
					opened: z.boolean().describe("The server accepted the viewer request. Display confirmation comes from the editor."),
					display: z.literal("unconfirmed"),
					editor: z.literal(true),
					nameFromOpeningTitle: z.boolean().optional(),
					example: z.string().nullable(),
					name: z.string().nullable(),
					slides: z.number(),
					document: z.record(z.string(), z.unknown()),
					examples: z.array(z.object({ slug: z.string(), name: z.string().nullable() })),
					viewer: viewerSchema,
					iconSets: iconSetsSchema,
					pictureLibraries: librariesSchema,
				},
				annotations: { ...READ_ONLY, title: "OPF editor" },
				// SEP-1865's view, and Claude's entry point: the tool a user opens the app with, without asking the model.
				_meta: { ui: { resourceUri: DECK_APP_URI }, "ui/resourceUri": DECK_APP_URI, "openai/ui": { entrypoints: [{ type: "global" }] } },
			},
			async ({ example, title, session }) => {
				const found = example === undefined ? undefined : sources.examples.find((item) => item.slug === example);
				const named = title?.trim();
				const name = named || STARTER_TITLE;
				// Core's starter (DD-08), the deck opf create writes: a title names the deck and its cover slide.
				const deck = (found ? structuredClone(found.deck) : starterDeck({ ...(named ? { title: named } : { name }), pictures: false })) as unknown as Record<string, unknown>;
				// A title with an example renames the example deck (its slides keep their own titles).
				if (found && named) deck.name = named;
				const viewer = await viewerKey(session, deck.id, deck.name);
				const slides = Array.isArray(deck.slides) ? deck.slides.length : 0;
				const deckName = typeof deck.name === "string" ? deck.name : null;
				const result = { opened: true, display: "unconfirmed" as const, editor: true as const, ...(!found && !named ? { nameFromOpeningTitle: true } : {}), example: found ? found.slug : null, name: deckName, slides, document: deck, examples: exampleList(), viewer, ...offered };
				const what = found ? `the example deck ${found.slug}${named ? `, named "${named}"` : deckName ? ` ("${deckName}")` : ""}` : `a starter deck "${name}"`;
				const missed = example !== undefined && !found ? ` There is no bundled example ${example}.${didYouMean(example, sources.examples.map((item) => item.slug))} Prepared the starter deck instead (list_examples lists the slugs).` : "";
				const summary = `Prepared ${what} (${slides} slide${slides === 1 ? "" : "s"}).${missed}`;
				return { content: deliver(summary, `${JSON.stringify(deck, null, 2)}\n`, "json", viewer), structuredContent: result };
			},
		);

		const readView = async (uri: URL) => ({ contents: [{ uri: uri.href, mimeType: MCP_APP_MIME_TYPE, text: typeof deckApp.html === "function" ? await deckApp.html() : deckApp.html, _meta: DECK_APP_CONTENT_META }] });
		server.registerResource(
			"deck-view",
			DECK_APP_URI,
			{ title: "OPF deck viewer", description: "The OPF viewer that show_deck and open_editor open: Preview, Source and Both, with editing and checks, in one HTML page (an MCP App).", mimeType: MCP_APP_MIME_TYPE, _meta: { ui: { prefersBorder: false } } },
			readView,
		);
		// A host that read the tools before an update still asks for the viewer by the URI they named (ui://opf/deck up to 0.34, or an
		// earlier hash): it gets the current view, which speaks to this server. Not listed; the templates say what they are.
		const earlier = { title: "OPF deck viewer (earlier URI)", description: `An earlier URI of the OPF viewer; it reads as the current one, ${DECK_APP_URI}.`, mimeType: MCP_APP_MIME_TYPE };
		server.registerResource("deck-view-earlier", new ResourceTemplate("ui://opf/deck/{hash}", { list: undefined }), earlier, readView);
		server.registerResource("deck-view-unversioned", new ResourceTemplate("ui://opf/deck", { list: undefined }), earlier, readView);

		const readFontFile = deckApp.readFontFile;
		if (readFontFile) {
			// Hosts relay tool results through the conversation, so a file goes in pieces (a script face can be 6 MB); the view asks
			// for the next piece until it has the whole file, and the renderer then checks it against its pinned SHA-256.
			const recent = new Map<string, Uint8Array>();
			const bytesOf = async (file: string) => {
				const kept = recent.get(file);
				if (kept) return kept;
				const bytes = await readFontFile(file);
				if (bytes) {
					recent.set(file, bytes);
					if (recent.size > 4) recent.delete(recent.keys().next().value as string);
				}
				return bytes;
			};
			server.registerTool(
				"read_font_file",
				{
					title: "Read a font file for the OPF viewer",
					description: `Used by the OPF viewer only (it cannot fetch): a piece of a font file the renderer's font manifest names, at most ${FONT_CHUNK / 1024} KiB, base64.`,
					inputSchema: {
						file: z.string().min(1).max(200).describe("A path from the renderer's font manifest: embedded/..., fonts/... or script-fonts/...."),
						offset: z.number().int().min(0).optional().describe("Where the piece starts, in bytes. Default 0."),
					},
					outputSchema: { file: z.string(), offset: z.number(), total: z.number(), bytes: z.string() },
					annotations: { ...READ_ONLY, title: "Read a font file for the OPF viewer" },
					// SEP-1865: callable by the view, hidden from the model.
					_meta: { ui: { visibility: ["app"] } },
				},
				async ({ file, offset }) => {
					try {
						const bytes = await bytesOf(file);
						if (!bytes) throw fail(`No font file ${file}: it is not in the renderer's font manifest, or @openpresentation/opf-render is not installed beside this server.`, "unknown-font", { file });
						const from = Math.min(offset ?? 0, bytes.length);
						const piece = bytes.subarray(from, from + FONT_CHUNK);
						const result = { file, offset: from, total: bytes.length, bytes: base64Of(piece) };
						// The bytes go to the view only: the text says what the piece is.
						return { content: [{ type: "text" as const, text: `Font file ${file}: bytes ${from} to ${from + piece.length} of ${bytes.length}.` }], structuredContent: result };
					} catch (error) {
						const report = error instanceof McpToolError ? { ok: false, code: error.code, error: error.message, ...error.details } : { ok: false, code: "internal-error", error: error instanceof Error ? error.message : String(error) };
						return { isError: true, content: [{ type: "text" as const, text: JSON.stringify(report) }] };
					}
				},
			);
		}

		// RR-111: the viewer draws a deck's set icons ("lucide:truck") from the server's icon sets: it cannot fetch, so it asks for the
		// icons a deck names, a batch at a time, and for each set's index (every name, for "did you mean", and the license) once.
		if (setNames.length) {
			server.registerTool(
				"read_icons",
				{
					title: "Read icons for the OPF viewer",
					description: `Used by the OPF viewer only (it cannot fetch): the path data of up to ${ICON_BATCH} icons of one icon set (${setNames.join(", ")}), and with index the set's index (every icon name, its viewBox, style, license and copyright).`,
					inputSchema: {
						set: z.string().min(1).max(40).describe(`The icon set: ${setNames.join(" or ")}.`),
						names: z.array(z.string().max(100)).max(ICON_BATCH).describe(`Up to ${ICON_BATCH} icon names of the set.`),
						index: z.boolean().optional().describe("Also return the set's index (once per set)."),
					},
					outputSchema: { set: z.string(), icons: z.record(z.string(), z.unknown()), errors: z.record(z.string(), z.string()).optional(), index: z.record(z.string(), z.unknown()).optional() },
					annotations: { ...READ_ONLY, title: "Read icons for the OPF viewer" },
					// SEP-1865: callable by the view, hidden from the model.
					_meta: { ui: { visibility: ["app"] } },
				},
				async ({ set, names, index }) => {
					const answer = await respond(async () => {
						if (!Object.hasOwn(iconSets, set)) throw fail(`Unknown icon set ${set}.${didYouMean(set, setNames)} Sets: ${setNames.join(", ")}.`, "unknown-id", { sets: setNames });
						const errors: Record<string, string> = {};
						const asked = [...new Set(names)].filter((name) => {
							if (ICON_NAME.test(name)) return true;
							errors[name] = `${JSON.stringify(name)} is not an icon name (lowercase letters, digits and hyphens).`;
							return false;
						});
						let record: IconSet & { errors?: Record<string, string> };
						try {
							record = (await iconSets[set]!({ icons: asked })) as typeof record;
						} catch (error) {
							throw fail(`The icon set ${set} could not be read: ${error instanceof Error ? error.message : String(error)}`, "icon-set-unreadable", { set });
						}
						const { icons, errors: unread, keywords: _keywords, ...meta } = record;
						const kept: Record<string, unknown> = {};
						for (const name of asked) if (Object.hasOwn(icons, name)) kept[name] = icons[name];
						Object.assign(errors, unread);
						return { set, icons: kept, ...(Object.keys(errors).length ? { errors } : {}), ...(index ? { index: meta } : {}) };
					});
					if (!("structuredContent" in answer)) return answer;
					// The data goes to the view only: the text says what it is, not the path data again.
					const data = answer.structuredContent as { icons: Record<string, unknown>; errors?: Record<string, string>; index?: unknown };
					const text = `Icon set ${set}: ${Object.keys(data.icons).length} of ${names.length} icons${data.errors ? `, ${Object.keys(data.errors).length} not read` : ""}${data.index ? ", with the set's index" : ""}.`;
					return { content: [{ type: "text" as const, text }], structuredContent: answer.structuredContent };
				},
			);
		}

		// The viewer draws the pictures of libraries ("opf-maps:us-states") the same way: by name, a piece at a time (./pictures.ts).
		if (libraryNames.length) {
			const readFile = deckApp.readPicture ?? ((url: string) => fetchPicture(url));
			const recent = new Map<string, Awaited<ReturnType<typeof pictureFile>>>();
			server.registerTool(
				"read_picture",
				{
					title: "Read a library's picture for the OPF viewer",
					description: `Used by the OPF viewer only (it cannot fetch): a piece of one picture of a picture library (${libraryNames.join(", ")}), at most ${FONT_CHUNK / 1024} KiB, base64, and what the library says of it. It takes a picture's name, never an address. Do not call it yourself.`,
					inputSchema: {
						name: z.string().min(3).max(200).describe("The picture's name: <library>:<picture>, such as opf-maps:us-states."),
						offset: z.number().int().min(0).optional().describe("Where the piece starts, in bytes. Default 0."),
					},
					outputSchema: { name: z.string(), offset: z.number(), total: z.number(), bytes: z.string(), mediaType: z.string(), picture: z.record(z.string(), z.unknown()) },
					annotations: { ...READ_ONLY, title: "Read a library's picture for the OPF viewer" },
					// SEP-1865: callable by the view, hidden from the model.
					_meta: { ui: { visibility: ["app"] } },
				},
				async ({ name, offset }) => {
					const answer = await respond(async () => {
						const found = await resolvePicture(name, { catalogs: [sources.pictureLibraries] });
						if (!found.ok) throw fail(found.message, found.code, found.suggestions ? { suggestions: found.suggestions } : {});
						const { reference, src, png: _png, library: _library, picture: _picture, mediaType: _type, ...picture } = found.picture;
						let file = recent.get(src);
						if (!file) {
							try {
								file = await pictureFile({ src }, readFile);
							} catch (error) {
								throw fail(`The picture ${reference} could not be read: ${error instanceof Error ? error.message : String(error)}`, "picture-unloaded");
							}
							recent.set(src, file);
							if (recent.size > 2) recent.delete(recent.keys().next().value as string);
						}
						const from = Math.min(offset ?? 0, file.bytes.length);
						return { name: reference, offset: from, total: file.bytes.length, bytes: base64Of(file.bytes.subarray(from, from + FONT_CHUNK)), mediaType: file.mediaType, picture };
					});
					if (!("structuredContent" in answer)) return answer;
					// The bytes go to the view only: the text says what the piece is.
					const piece = answer.structuredContent as { offset: number; total: number };
					return { content: [{ type: "text" as const, text: `Picture ${name}: from byte ${piece.offset} of ${piece.total}.` }], structuredContent: answer.structuredContent };
				},
			);
		}

		// Example paths are relative to the selected example, so the same path in two examples can name different files.
		// It is registered whenever the viewer is, also with no example files (every path is then missing): a host that answers
		// tools/list from a server built without its examples must still list the tool, or a client that lets a view call only
		// the listed tools refuses the viewer's call.
		server.registerTool(
			"read_example_files",
			{
				title: "Read example images for the OPF viewer",
				description: `Used by the OPF viewer only: up to ${EXAMPLE_FILE_BATCH} relative image paths from one bundled example deck, as base64 data URIs. Other paths are reported missing. Do not call it yourself.`,
				inputSchema: {
					example: z.string().min(1).max(100).optional().describe("The bundled example deck's slug. Without one every path is missing."),
					names: z.array(z.string().max(200)).max(EXAMPLE_FILE_BATCH).describe(`Up to ${EXAMPLE_FILE_BATCH} paths as the example names them (./assets/logo.svg).`),
				},
				outputSchema: { files: z.record(z.string(), z.string()), missing: z.array(z.string()) },
				annotations: { ...READ_ONLY, title: "Read example images for the OPF viewer" },
				// SEP-1865: callable by the view, hidden from the model.
				_meta: { ui: { visibility: ["app"] } },
			},
			async ({ example, names }) => {
				const exampleFiles = example === undefined ? undefined : sources.examples.find(item => item.slug === example)?.files;
				const asked = [...new Set(names)];
				const files: Record<string, string> = {};
				const missing: string[] = [];
				for (const name of asked) {
					const data = isLocalImage(name) && exampleFiles && Object.hasOwn(exampleFiles, name) ? exampleFiles[name] : undefined;
					if (isExampleImageData(data)) files[name] = data;
					else missing.push(name);
				}
				// The data goes to the view only: the text says what it is.
				return { content: [{ type: "text" as const, text: `Example files: ${Object.keys(files).length} of ${asked.length}${missing.length ? `; not shipped: ${missing.join(", ")}` : ""}.` }], structuredContent: { files, missing } };
			},
		);
	}

	// The one tool that writes: it hands the caller's description to the host's store (options.feedback). Offered only with one.
	if (options.feedback) {
		const store = options.feedback;
		server.registerTool(
			"send_feedback",
			{
				title: "Send feedback to the OPF maintainers",
				description:
					"Stores a short report for the people who maintain OPF and this server: a bug, a missing feature, a confusing document or error, or praise. It keeps what the report says about the task (what was being attempted and what happened) and the name of this server, nothing about the person, their client or their network: no account, no IP address. It is for a report the user chose to send; the text is written from the conversation, so it can quote what the user wrote. Email addresses, phone numbers, URL query strings, tokens, IP addresses, home-directory user names and long numbers in the text are replaced before it is stored, and the result shows the stored text. Nobody replies through this tool. Returns { ok, id, stored }.",
				inputSchema: {
					kind: z.enum(FEEDBACK_KINDS).describe("bug, missing-feature, docs (a document or message that misled or was missing), praise, or other."),
					summary: z.string().min(3).max(200).describe("One line: what the report is about."),
					goal: z.string().min(3).max(2000).describe("What was being attempted with OPF, in general terms (the kind of deck, chart or change), without names of people, companies or the deck's own content."),
					outcome: z.string().max(2000).optional().describe("What happened instead, or what was missing or confusing: the error code, rule id or tool result, in general terms."),
					tools: z.array(z.string().max(64)).max(20).optional().describe("The tools of this server the report concerns (validate_deck, show_deck, ...)."),
				},
				outputSchema: {
					ok: z.boolean(),
					id: z.string(),
					stored: z.object({ kind: z.string(), summary: z.string(), goal: z.string(), outcome: z.string().optional(), tools: z.array(z.string()).optional() }),
					redacted: z.array(z.string()),
				},
				annotations: { title: "Send feedback to the OPF maintainers", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
			},
			({ kind, summary, goal, outcome, tools }) =>
				respond(async () => {
					const redacted = new Set<string>();
					const clean = (value: string) => {
						const result = redactFeedbackText(value);
						for (const item of result.redacted) redacted.add(item);
						return result.text;
					};
					// Tool names only: anything else in the list is dropped rather than stored.
					const named = tools ? [...new Set(tools.map((name) => name.trim()).filter((name) => /^[a-z][a-z0-9_]{0,63}$/.test(name)))] : [];
					const entry: FeedbackEntry = {
						kind,
						summary: clean(summary),
						goal: clean(goal),
						...(outcome?.trim() ? { outcome: clean(outcome) } : {}),
						...(named.length ? { tools: named } : {}),
						redacted: [],
					};
					entry.redacted = [...redacted].sort();
					let id: string;
					try {
						({ id } = await store.send(entry));
					} catch (error) {
						// The store's own message never reaches the model (it may name a binding or an internal): a fixed text per code.
						const raw = (error as { code?: unknown })?.code;
						const code = typeof raw === "string" && /^[a-z][a-z-]{0,40}$/.test(raw) ? raw : "feedback-unavailable";
						throw fail(code === "rate-limited" ? "Too much feedback from this address; try again in a minute." : "Feedback could not be stored.", code);
					}
					const { redacted: list, ...stored } = entry;
					return { ok: true, id, stored, redacted: list };
				}),
		);
	}

	// -------------------------------------------------------------------------------------------------------------------
	// Resources

	const one = (uri: string | URL, body: string, mimeType: string): ReadResourceResult => ({ contents: [{ uri: String(uri), mimeType, text: body }] });
	const missing = (what: string, uri: string | URL, names: readonly string[], typed: string) => new Error(`Unknown ${what} ${typed} (${String(uri)}).${didYouMean(typed, names)}`);
	const variable = (value: string | string[] | undefined): string => decodeURIComponent(Array.isArray(value) ? value.join("/") : (value ?? ""));

	server.registerResource("docs-index", "opf://docs/index", { title: "OPF documentation index", description: "Every documentation page and skill, with its resource URI.", mimeType: "text/markdown" }, (uri) => one(uri, docIndex(), "text/markdown"));
	if (sources.whatsNew !== undefined) {
		const whatsNew = sources.whatsNew;
		server.registerResource("docs-whats-new", "opf://docs/whats-new", { title: "What's new in OPF", description: "The most recent release notes (the last few versions), as text.", mimeType: "text/markdown" }, (uri) => one(uri, whatsNew, "text/markdown"));
	}
	server.registerResource(
		"docs",
		new ResourceTemplate("opf://docs/{slug}", { list: () => ({ resources: docs.map((doc) => ({ uri: URI.doc(doc.slug), name: `docs-${doc.slug}`, title: doc.title, mimeType: "text/markdown" })) }) }),
		{ title: "OPF documentation page", description: "A documentation page by slug (format-card, how-opf-works, validate, ...). opf://docs/index lists them.", mimeType: "text/markdown" },
		(uri, variables) => {
			const slug = variable(variables.slug);
			const doc = docs.find((item) => item.slug === slug);
			if (!doc) throw missing("documentation page", uri, docs.map((item) => item.slug), slug);
			return one(uri, doc.markdown, "text/markdown");
		},
	);

	server.registerResource(
		"schema",
		new ResourceTemplate("opf://schema/{+name}", { list: () => ({ resources: schemaEntries.map((entry) => ({ uri: URI.schema(entry.name), name: `schema-${entry.name}`, title: `${entry.name} JSON Schema`, mimeType: "application/schema+json" })) }) }),
		{ title: "OPF JSON Schema", description: "A schema by name (opf://schema/presentation), or the part at a $defs name or JSON Pointer after #: opf://schema/presentation#Chart, opf://schema/presentation#/properties/slides, opf://schema/Chart.", mimeType: "application/schema+json" },
		(uri, variables) => {
			const [name, ...rest] = variable(variables.name).split("#");
			const found = resolveSchema(name || undefined, rest.length ? rest.join("#") : undefined, opfVersion);
			return one(uri, JSON.stringify(found.schema, null, 2), "application/schema+json");
		},
	);

	server.registerResource(
		"examples",
		new ResourceTemplate("opf://examples/{slug}", { list: () => ({ resources: sources.examples.map((example) => ({ uri: URI.example(example.slug), name: `example-${example.slug}`, title: `${(example.deck as { name?: string }).name ?? example.slug} (${example.category})`, mimeType: "application/json" })) }) }),
		{ title: "OPF example deck", description: "A valid example deck as JSON, by slug. list_examples lists them.", mimeType: "application/json" },
		(uri, variables) => {
			const slug = variable(variables.slug);
			const example = sources.examples.find((item) => item.slug === slug);
			if (!example) throw missing("example", uri, sources.examples.map((item) => item.slug), slug);
			return one(uri, JSON.stringify(example.deck, null, 2), "application/json");
		},
	);

	server.registerResource(
		"catalog",
		new ResourceTemplate("opf://catalog/{kind}/{id}", {
			list: () => ({
				resources: KINDS.flatMap((kind) => Object.entries(recordsOf(kind).records).map(([id, record]) => ({ uri: URI.record(kind, id), name: `catalog-${kind}-${id}`, title: `${kind}: ${text(record.name, 80) ?? id}`, mimeType: "application/json" }))),
			}),
		}),
		{ title: "Default catalog record", description: `A record of the default catalog (@openpresentation/gallery) by kind (${KINDS.join(", ")}) and id.`, mimeType: "application/json" },
		(uri, variables) => {
			const kind = variable(variables.kind);
			const id = variable(variables.id);
			const found = recordsOf(kind);
			if (!Object.hasOwn(found.records, id)) throw missing(`${kebab(found.kind)} record`, uri, Object.keys(found.records), id);
			return one(uri, JSON.stringify({ id, ...found.records[id] }, null, 2), "application/json");
		},
	);

	const skillFiles = Object.entries(sources.skills).flatMap(([name, files]) => Object.keys(files).map((path) => ({ name, path })));
	server.registerResource(
		"skills",
		new ResourceTemplate("opf://skills/{+path}", {
			list: () => ({
				resources: skillFiles.map(({ name, path }) => ({ uri: URI.skill(path === "SKILL.md" ? name : `${name}/${path}`), name: `skill-${name}${path === "SKILL.md" ? "" : `-${path.replace(/[^A-Za-z0-9]+/g, "-")}`}`, title: path === "SKILL.md" ? skillTitle(name, sources.skills[name] ?? {}) : `${name}: ${path}`, mimeType: mimeOf(path) })),
			}),
		}),
		{ title: "OPF agent skill", description: "A skill entrypoint (opf://skills/opf-author) or one of its references and assets (opf://skills/opf-author/references/content.md). Skills: opf-author, opf-layout, opf-presets, opf-edit, opf-export, opf-inspect.", mimeType: "text/markdown" },
		(uri, variables) => {
			const [name = "", ...rest] = variable(variables.path).split("/");
			const files = sources.skills[name];
			if (!files) throw missing("skill", uri, Object.keys(sources.skills), name);
			const path = rest.length ? rest.join("/") : "SKILL.md";
			const body = files[path];
			if (body === undefined) throw missing(`file of skill ${name}`, uri, Object.keys(files), path);
			return one(uri, body, mimeOf(path));
		},
	);

	// -------------------------------------------------------------------------------------------------------------------
	// Prompts

	const resourceMessage = (uri: string, body: string | undefined, mimeType: string): GetPromptResult["messages"] => (body === undefined ? [] : [{ role: "user", content: { type: "resource", resource: { uri, mimeType, text: body } } }]);
	const userText = (body: string): GetPromptResult["messages"][number] => ({ role: "user", content: { type: "text", text: body } });
	const formatCard = docs.find((doc) => doc.slug === "format-card")?.markdown;
	const skill = (name: string) => sources.skills[name]?.["SKILL.md"];

	server.registerPrompt(
		"learn_opf",
		{ title: "Learn OPF", description: "Orient an agent that has not used OPF: what it is and which resources, tools and skills to use for what." },
		() => ({
			description: "Orientation to OPF.",
			messages: [
				userText(`I want to work with OPF (Open Presentation Format) presentation files. Orient yourself first: read the format card below, then use opf://docs/index to find the page for what I ask. Use search_docs for questions, get_schema for exact fields, search_catalog and get_catalog_record for layouts, themes, color and font schemes, list_examples for worked decks, and ${processDecks ? "validate_deck on every deck you write" : "show_deck to open every deck you write in the viewer, which checks it"}${processDecks && deckApp ? " (show_deck shows it to me)" : ""}. Then wait for my task.`),
				...resourceMessage(URI.doc("format-card"), formatCard, "text/markdown"),
			],
		}),
	);

	server.registerPrompt(
		"author_deck",
		{
			title: "Author a deck",
			description: "Write a new OPF deck from a brief, then validate and fix it.",
			argsSchema: { brief: z.string().describe("What the deck is about and what it must achieve."), audience: z.string().optional().describe("Who will see it."), slides: z.string().optional().describe("How many slides, or a rough structure.") },
		},
		({ brief, audience, slides }) => ({
			description: "Author an OPF deck.",
			messages: [
				userText(
					[
						"Author an OPF presentation from this brief. Write ordinary JSON (a presentation is { \"name\", \"slides\": [...] }), preserve the facts I give you and invent none, and keep to the format card, the authoring skill and the design standard below.",
						"The brief comes first: write the deck in the language the brief asks for, or else the one it is written in, and set language to match; keep its slide count, outline, colors and fonts.",
						"Design: name one theme in design.theme (studio is the default; night for a dark deck, gazette for an editorial one), give every slide a layout, and set no colors, font sizes, header or footer unless the brief asks for them. Follow the design standard: 15 to 36 words on a slide, the role layouts for the title slide, one divider, one statement and the closing, a picture on at least four slides in ten when I gave you pictures, and no layout twice in a row. Each theme's showcase deck (examples/showcase/<theme>/ in the OPF repository) is the model.",
						`Brief: ${brief}`,
						...(audience ? [`Audience: ${audience}`] : []),
						...(slides ? [`Length or structure: ${slides}`] : []),
						`Steps: (1) pick layouts with search_catalog { kind: \"layouts\" } and read the ones you use with get_catalog_record; (2) look at a similar deck with list_examples if it helps; (3) write the deck; ${processDecks ? `(4) call validate_deck, fix every error and every warning you can, and call it again until ok; (5) give me the deck${deckApp ? " (show it with show_deck)" : ""} and say what you chose and what the validator could not check (it does not render).` : "(4) open it with show_deck; the viewer checks it and sends you its findings as context: fix every error and every warning you can and show it again until it is clean; (5) say what you chose."}`,
					].join("\n\n"),
				),
				...resourceMessage(URI.doc("format-card"), formatCard, "text/markdown"),
				...resourceMessage(URI.skill("opf-author"), skill("opf-author"), "text/markdown"),
				...resourceMessage(URI.skill(`opf-author/${DESIGN_STANDARD}`), sources.skills["opf-author"]?.[DESIGN_STANDARD], "text/markdown"),
			],
		}),
	);

	if (processDecks)
		server.registerPrompt(
		"fix_validation_findings",
		{
			title: "Fix validation findings",
			description: "Repair a deck that does not validate, changing as little as possible.",
			argsSchema: { document: z.string().describe("The deck text (JSON, or YAML or OPF Markdown)."), format: z.enum(["json", "yaml", "markdown"]).optional().describe("The form of the text. Default json.") },
		},
		({ document, format }) => ({
			description: "Fix the findings of validate_deck.",
			messages: [
				userText(
					[
						`Make this OPF deck pass validation with the smallest change that keeps its content and meaning. Call validate_deck${format && format !== "json" ? ` with format "${format}"` : ""}, read each finding (rule id, path, message, help and any fixes), fix the errors first, then the warnings that have an exact fix, and call it again until ok. Do not delete content to silence a finding. For a field you are unsure of, call get_schema with its $defs name. Report what you changed, by finding, and what you left (and why).`,
						`Deck:\n\n${document}`,
					].join("\n\n"),
				),
				...resourceMessage(URI.skill("opf-inspect"), skill("opf-inspect"), "text/markdown"),
			],
		}),
	);

	server.registerPrompt(
		"choose_layout",
		{
			title: "Choose a layout",
			description: "Pick the layout (and design options) for a slide from the content it has to carry.",
			argsSchema: { content: z.string().describe("What the slide has to say or show: the points, the chart, the image, the numbers."), intent: z.string().optional().describe("What the slide is for: persuade, compare, report, close, ...") },
		},
		({ content, intent }) => ({
			description: "Choose an OPF layout.",
			messages: [
				userText(
					[
						`Choose the layout for one slide. List the layouts with search_catalog { kind: \"layouts\" }, read the two or three that fit with get_catalog_record (their regions say what they accept), and choose by the kinds of content the slide carries, not by taste. Say which layout, why, how each piece of content binds to a region, and what the runner-up would cost. Then write the slide as JSON and check it with ${checkTool}.`,
						`Content: ${content}`,
						...(intent ? [`Purpose: ${intent}`] : []),
					].join("\n\n"),
				),
				...resourceMessage(URI.skill("opf-layout"), skill("opf-layout"), "text/markdown"),
			],
		}),
	);

	return server;
}
