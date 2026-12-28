// Fonts for render and export. Policy (owner, 2026-09-29): only the renderer's bundled open font pack and the files
// the caller names with --fonts (`fonts` of the API). System fonts are never loaded: rasterizing and PDF output get explicit font
// files, so the same deck gives the same bytes on every machine. The pack is loaded once per process for the decks it
// serves unchanged (leaseSharedFonts), so a library caller that converts many decks does not reload it every time.
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { OPFApiError } from "../api-errors.js";
import { fontPolicyFor } from "../font-policy.js";
import { type Diagnostic, type EmbeddedFace, type FontsHandle, type Renderer, missingPeerFrom } from "./peers.js";
import type { Reporter } from "./reporter.js";

export interface PreparedFonts {
	/** The fonts handle of opf-render `loadFonts()`: passed as `{ fonts }` to every deck-level call. */
	handle: FontsHandle;
	/** Absolute paths of the --fonts files, in load order. */
	userFonts: string[];
}

const FONT_FILE = /\.(ttf|otf)$/i;

/** Font files directly inside each directory (no recursion), sorted by name so the load order is the same everywhere. */
export async function listFontDirectories(directories: string[], label = "--fonts"): Promise<string[]> {
	const files: string[] = [];
	for (const directory of directories) {
		const resolved = path.resolve(directory);
		let names: string[];
		try {
			if (!(await stat(resolved)).isDirectory()) throw new OPFApiError(`${label} ${directory} is not a directory.`, "invalid-option");
			names = await readdir(resolved);
		} catch (error) {
			if (error instanceof OPFApiError) throw error;
			throw new OPFApiError(`Cannot read ${label} ${directory}: ${(error as NodeJS.ErrnoException).code ?? (error as Error).message}.`, "invalid-option");
		}
		const found = names.filter((name) => FONT_FILE.test(name)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
		if (!found.length) throw new OPFApiError(`${label} ${directory} contains no .ttf or .otf files.`, "invalid-option");
		files.push(...found.map((name) => path.join(resolved, name)));
	}
	return files;
}

/** The face that stands in for a family the font policy has no row for: Arial's metrics, which PowerPoint falls back to as well. */
const UNKNOWN_FAMILY_FACE = "Arimo";
/** The keys of a font scheme (and of its script fonts) that name a family. Elsewhere `heading` and `body` are a slide's own text. */
const SCHEME_KEYS = new Set(["heading", "body", "accent", "code"]);

/**
 * The families a deck names that the font policy has no row for, such as the typeface of an imported PowerPoint file. A --fonts file of
 * that family is used first; without one the text is laid out with a stand-in and reported, and a PPTX keeps the name.
 */
function unknownFamilies(presentation: unknown): string[] {
	const found = new Set<string>();
	const walk = (value: unknown, scheme = false, records = false): void => {
		if (!value || typeof value !== "object") return;
		for (const [key, item] of Object.entries(value)) {
			if (typeof item === "string") {
				if ((key === "fontFamily" || (scheme && SCHEME_KEYS.has(key))) && item.trim() === item && item !== "" && !/^var:|[{},+]/.test(item) && !fontPolicyFor(item)) found.add(item);
			} else walk(item, scheme || records || key === "fontScheme", key === "fontSchemes");
		}
	};
	walk(presentation);
	return [...found].sort();
}

/**
 * The office pack (Carlito, Intos, the open families font schemes select and the open replacements the font policy
 * routes to, with lazy faces loaded on demand), visual substitution, and Noto script packages for the scripts the
 * deck's text draws when they are installed. `faces` are the --fonts files, loaded first.
 */
export async function prepareFonts(renderer: Renderer, presentation: unknown, userFonts: string[], reporter: Reporter, embedScriptFonts = false, renderOptions?: Record<string, unknown>): Promise<PreparedFonts> {
	const unknown = unknownFamilies(presentation);
	try {
		const handle = await renderer.fonts.loadFonts({
			pack: "office",
			substitutionPolicy: "visual",
			...(unknown.length ? { aliases: Object.fromEntries(unknown.map((family) => [family, UNKNOWN_FAMILY_FACE])) } : {}),
			scripts: "auto",
			embedScriptFonts,
			presentation,
			...(renderOptions ? { renderOptions } : {}),
			faces: userFonts.map((file) => ({ path: file })),
			onDiagnostic: (diagnostic: Diagnostic) => reporter.add("fonts", diagnostic),
		});
		return { handle, userFonts };
	} catch (error) {
		const missing = missingPeerFrom(error);
		if (missing) throw missing;
		const failure = error as { code?: string; message?: string; details?: Record<string, unknown> };
		throw new OPFApiError(failure.message ?? String(error), failure.code ?? "font-preparation-failed", {
			details: failure.details?.package ? { package: failure.details.package } : {},
			cause: error,
		});
	}
}

/** A fonts handle lent to one export. `release` returns it; until then no other export uses the shared handle. */
export interface FontsLease {
	handle: FontsHandle;
	release(): void;
}

interface SharedEntry {
	ready: Promise<{ handle: FontsHandle; diagnostics: Diagnostic[] }>;
	/** Settles when the export that holds the handle releases it: exports on one shared handle run one at a time. */
	queue: Promise<void>;
}

/** The deck the shared handle is prepared for: no text, so no script faces and no glyph fallback. */
const NEUTRAL_DECK = { slides: [] };
const shared = new Map<string, SharedEntry>();

/**
 * The default fonts handle of this process, prepared once (the office pack plus `userFonts`, keyed by that file list and
 * `embedScriptFonts`) and lent to one export at a time, so the substitutions it records are the export's own. It is lent
 * only for a deck that draws no script beyond Latin, Greek and Cyrillic and needs no glyph-fallback face: for such a deck
 * a handle prepared for it and the shared one hold the same faces, so the bytes are the same. Any other deck, or a
 * renderer without `autoScriptSelection`, gets undefined and the caller prepares a handle of its own (`prepareFonts`).
 */
export async function leaseSharedFonts(renderer: Renderer, presentation: unknown, userFonts: string[], reporter: Reporter, embedScriptFonts = false, renderOptions?: Record<string, unknown>): Promise<FontsLease | undefined> {
	const select = (renderer.fonts as { autoScriptSelection?: (presentation: unknown, options?: Record<string, unknown>) => { detected?: unknown[]; scripts?: unknown[]; unavailable?: unknown[] } }).autoScriptSelection;
	if (typeof select !== "function" || unknownFamilies(presentation).length) return undefined;
	const selection = select(presentation, renderOptions);
	if (selection.detected?.length || selection.scripts?.length || selection.unavailable?.length) return undefined;
	const key = JSON.stringify([userFonts, embedScriptFonts]);
	let entry = shared.get(key);
	if (!entry) {
		// The diagnostics of the one preparation (already worded by the renderer), repeated into each export's report.
		const diagnostics: Diagnostic[] = [];
		const sink = { add: (_source: string, diagnostic: Diagnostic) => void diagnostics.push(diagnostic) } as unknown as Reporter;
		const ready = prepareFonts(renderer, NEUTRAL_DECK, userFonts, sink, embedScriptFonts).then((prepared) => ({ handle: prepared.handle, diagnostics }));
		const created: SharedEntry = { ready, queue: Promise.resolve() };
		entry = created;
		shared.set(key, created);
		// A failed preparation (a missing font package) is not kept: the next call tries again and reports the same error.
		ready.catch(() => {
			if (shared.get(key) === created) shared.delete(key);
		});
	}
	const { handle, diagnostics } = await entry.ready;
	let release!: () => void;
	const previous = entry.queue;
	entry.queue = new Promise<void>((resolve) => {
		release = resolve;
	});
	await previous;
	try {
		const prepared = handle as FontsHandle & { pending?: (presentation: unknown, renderOptions?: Record<string, unknown>) => string[]; ensure?: (presentation: unknown, options?: Record<string, unknown>) => Promise<unknown> };
		if (typeof prepared.pending === "function" && prepared.pending(presentation, renderOptions).length) {
			if (typeof prepared.ensure !== "function") { release(); return undefined; }
			await prepared.ensure(presentation, { renderOptions, onDiagnostic: (diagnostic: Diagnostic) => reporter.add("fonts", diagnostic) });
		}
		(handle.registry as { clearSubstitutions?: () => void } | undefined)?.clearSubstitutions?.();
		for (const diagnostic of diagnostics) reporter.add("fonts", diagnostic);
		return { handle, release };
	} catch (error) { release(); throw error; }
}

/**
 * Faces an SVG should carry for `text`. `"fonts"` (the default) marks every face `embed: "used"`, so the renderer embeds a face only
 * when the slide's text names its family and a slide in one family ships kilobytes of font rather than the whole pack. `"system"`
 * embeds none, and `"paths"` draws the text as outlines from the fonts handle itself, so it has no faces to list.
 */
export function embeddedFor(handle: FontsHandle, text: "fonts" | "system" | "paths" = "fonts"): (EmbeddedFace & { embed?: "used" })[] {
	return text === "fonts" ? handle.embeddedFonts.map((face) => Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(face), embed: { value: "used", enumerable: true, configurable: true, writable: true } }) as EmbeddedFace & { embed: "used" }) : [];
}

/** The substitutions made while rendering, one row per requested family and the face that stood in for it. */
export function substitutionRows(handle: FontsHandle) {
	const rows = new Map<string, { requested: string; resolved: string; compatibility: string }>();
	for (const item of handle.substitutions) {
		if (!item.substitute) continue;
		rows.set(`${item.requestedFamily}\u0000${item.resolvedFamily}`, { requested: item.requestedFamily, resolved: item.resolvedFamily, compatibility: item.compatibility });
	}
	return [...rows.values()].sort((a, b) => (a.requested + a.resolved < b.requested + b.resolved ? -1 : 1));
}

const SUBSTITUTE_KIND: Record<string, string> = {
	metric: "a metric-compatible substitute, so lines break as they would with the requested font",
	visual: "a visual substitute, so lines can break differently than with the requested font",
	generic: "the fallback face",
};

/**
 * One `fonts/font-substituted` info finding per requested family that was drawn with another face (Aptos with Intos): which face
 * stood in, how close it is, and why when the font policy says (a proprietary font OPF does not bundle). Not one per slide or weight.
 */
export function reportSubstitutions(reporter: Reporter, handle: FontsHandle) {
	const byFamily = new Map<string, { resolved: Set<string>; compatibility: Set<string>; licenseClass?: string }>();
	for (const item of handle.substitutions ?? []) {
		if (!item.substitute || item.requestedFamily === item.resolvedFamily) continue;
		const entry = byFamily.get(item.requestedFamily) ?? { resolved: new Set<string>(), compatibility: new Set<string>() };
		entry.resolved.add(item.resolvedFamily);
		entry.compatibility.add(item.compatibility);
		if (item.licenseClass) entry.licenseClass = item.licenseClass;
		byFamily.set(item.requestedFamily, entry);
	}
	for (const [requested, entry] of [...byFamily].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
		const resolved = [...entry.resolved].sort();
		// The weakest tier any weight was drawn with describes the family.
		const compatibility = ["generic", "visual", "metric"].find((tier) => entry.compatibility.has(tier)) ?? [...entry.compatibility][0] ?? "visual";
		const reason =
			entry.licenseClass === "proprietary-standard"
				? `${requested} is a proprietary font that OPF does not bundle`
				: entry.licenseClass === "open"
					? `${requested} is openly licensed, but no font package OPF bundles serves it`
					: compatibility === "generic"
						? `no bundled face or declared replacement serves ${requested}`
						: !fontPolicyFor(requested)
							? `OPF does not know the font ${requested}`
							: undefined;
		const kind = SUBSTITUTE_KIND[compatibility] ?? `a ${compatibility} substitute`;
		reporter.add("fonts", {
			code: "font-substituted",
			path: "",
			message: `${requested} is drawn with ${resolved.join(" and ")}, ${kind}${reason ? `: ${reason}` : ""}.`,
			requested,
			resolved,
			compatibility,
			...(entry.licenseClass ? { licenseClass: entry.licenseClass } : {}),
		});
	}
}
