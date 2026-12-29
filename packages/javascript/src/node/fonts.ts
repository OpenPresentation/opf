// Fonts for render and export. Policy (owner, 2026-09-29): only the renderer's bundled open font pack and the files
// the caller names with --fonts (`fonts` of the API). System fonts are never loaded: rasterizing and PDF output get explicit font
// files, so the same deck gives the same bytes on every machine. The pack is loaded once per process for the decks it
// serves unchanged (leaseSharedFonts), so a library caller that converts many decks does not reload it every time.
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { OPFApiError } from "../api-errors.js";
import { fontPolicyFor } from "../font-policy.js";
import type { Reporter } from "../engine/reporter.js";
import { type Diagnostic, type FontsHandle, type Renderer, loadFontProfile, missingPeerFrom } from "./peers.js";

export { embeddedFor, reportSubstitutions, substitutionRows } from "../engine/fonts.js";

export interface PreparedFonts {
	/** The fonts handle of opf-render `loadFonts()`: passed as `{ fonts }` to every deck-level call. */
	handle: FontsHandle;
	/** Absolute paths of the --fonts files, in load order. */
	userFonts: string[];
	/** The aliases of the font profile among them. */
	aliases: Record<string, string>;
}

const FONT_FILE = /\.(ttf|otf)$/i;

/** opf#1971: a font profile among the `--fonts` entries: a file, where the others are folders. */
const PROFILE_FILE = /\.json$/i;

/** Font files directly inside each directory (no recursion), sorted by name so the load order is the same everywhere; a font profile file is kept as it is. */
export async function listFontDirectories(directories: string[], label = "--fonts"): Promise<string[]> {
	const files: string[] = [];
	for (const directory of directories) {
		const resolved = path.resolve(directory);
		if (PROFILE_FILE.test(directory)) {
			if (files.some((file) => PROFILE_FILE.test(file))) throw new OPFApiError(`${label} takes one font profile; ${directory} is a second one.`, "invalid-option");
			files.push(resolved);
			continue;
		}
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

/** The font profile of the `--fonts` entries, checked, with its faces as files below its folder. */
async function loadProfile(userFonts: string[]) {
	const file = userFonts.find((entry) => PROFILE_FILE.test(entry));
	if (file === undefined) return undefined;
	const { readFontProfile, fontProfileOptions } = await loadFontProfile();
	try {
		const profile = readFontProfile(await readFile(file, "utf8"));
		const inFolder = (name: string) => path.join(path.dirname(file), name);
		const read = (name: string) => readFile(inFolder(name)).catch((error: NodeJS.ErrnoException) => {
			if (error.code === "ENOENT") return null;
			throw error;
		});
		const { faces, ...options } = await fontProfileOptions(profile, { read });
		// By path rather than by bytes: PNG and PDF draw with font files.
		return { options, families: new Set(Object.keys(options.aliases).map((family) => family.toLowerCase())), faces: faces.map(({ data: _data, ...face }, index) => ({ ...face, path: inFolder(profile.faces[index]?.file ?? "") })) };
	} catch (error) {
		const failure = error as { code?: string; message?: string; details?: Record<string, unknown> };
		const reading = typeof failure.code === "string" && /^E[A-Z]+$/.test(failure.code);
		throw new OPFApiError(`${file}: ${reading ? `the font profile cannot be read (${failure.code}).` : (failure.message ?? String(error))}`, reading ? "invalid-option" : (failure.code ?? "invalid-font-profile"), { details: failure.details ?? {}, cause: error });
	}
}

/**
 * The office pack (Carlito, Intos, the open families font schemes select and the open replacements the font policy
 * routes to, with lazy faces loaded on demand), visual substitution, and Noto script packages for the scripts the
 * deck's text draws when they are installed. `faces` are the --fonts files, loaded first.
 */
export async function prepareFonts(renderer: Renderer, presentation: unknown, userFonts: string[], reporter: Reporter, embedScriptFonts = false, renderOptions?: Record<string, unknown>): Promise<PreparedFonts> {
	const profile = await loadProfile(userFonts);
	// A profile that says what a missing family is drawn with, or that nothing may stand in, is taken at its word.
	const unknown = profile && (profile.options.fallbackFamily || profile.options.substitutionPolicy === "none") ? [] : unknownFamilies(presentation);
	try {
		const handle = await renderer.fonts.loadFonts({
			pack: "office",
			substitutionPolicy: "visual",
			...profile?.options,
			aliases: { ...Object.fromEntries(unknown.filter((family) => !profile?.families.has(family.toLowerCase())).map((family) => [family, UNKNOWN_FAMILY_FACE])), ...profile?.options.aliases },
			scripts: "auto",
			embedScriptFonts,
			presentation,
			...(renderOptions ? { renderOptions } : {}),
			faces: [...(profile?.faces ?? []), ...userFonts.filter((file) => !PROFILE_FILE.test(file)).map((file) => ({ path: file }))],
			onDiagnostic: (diagnostic: Diagnostic) => reporter.add("fonts", diagnostic),
		});
		return { handle, userFonts, aliases: profile?.options.aliases ?? {} };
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
	if (typeof select !== "function" || unknownFamilies(presentation).length || userFonts.some((file) => PROFILE_FILE.test(file))) return undefined;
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
