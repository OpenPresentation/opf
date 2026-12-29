// `fix` (OPF 0.35): apply the safe fixes of a deck's findings, the verb behind `opf fix`. A finding's `fixes` may include a JSON
// Patch marked `safe` (FindingFix: it loses no content, what it writes is valid, and it changes nothing beyond the repair but what
// `changesDrawing` says), such as `use-max-1`, `remove:listColumns`, `rename-layout`, `rename-region` or `use-current-record` on a
// stale copy of a built-in layout. By default `fix` applies the fixes of the checks that repair the document (FIX_REPAIR_CATEGORIES: format,
// references, policy and layout); the audits' fixes (accessibility, content and any other producer's category) only with `audits`.
// It validates, applies one safe fix per finding, and validates again, round after round, until no safe fix is left: an error in the
// deck's own keys stops the accessibility, layout and content checks, so later findings (and their fixes) appear only once it is
// fixed. A fix that is not marked safe, and a `focus` fix, is never applied; its finding stays in `findings`. Each applied fix says
// whether it can change how a slide draws (`changesDrawing`): `fix` brings a deck to the 0.35 form, and the 0.35 engine draws it. The input
// is never changed.
import { designPrecedence, keepOperations, keepsLegacyOrder, LEGACY_PRECEDENCE_KEYS, precedenceJson, writtenForMinor, type UnresolvedDesign } from "./design-precedence.js";
import { pixelTextSizes, pointsOf } from "./format-moves.js";
import type { Finding, FindingFix, JsonPatchOperation } from "./generated/types/finding.js";
import { assetsAreLast } from "./format.js";
import { OPFPatchError, applyPatch, documentHash, parsePointer } from "./patch.js";
import type { Presentation } from "./types.js";
import type { ValidateOptions, ValidationCategory, ValidationReport } from "./validation-types.js";
import { createValidator } from "./validator.js";

/** How many validate-and-fix rounds `fix` runs at most when `maxRounds` is not given. */
export const DEFAULT_FIX_ROUNDS = 10;

/**
 * The checks whose safe fixes `fix` applies by default: those that repair the document (is it well-formed OPF, does every reference
 * resolve, does it keep the host's policy, does every pin name a region). The others are audits (accessibility, content, and the
 * categories of other producers such as `narrative`): advice on how the deck reads or looks, applied only with `audits: true`.
 */
export const FIX_REPAIR_CATEGORIES: readonly ValidationCategory[] = Object.freeze(["format", "references", "policy", "layout"]);

export interface FixOptions extends ValidateOptions {
	/** The most rounds of fixes (each followed by a validation). Default `DEFAULT_FIX_ROUNDS`. */
	maxRounds?: number;
	/**
	 * Apply the safe fixes of the audits too (findings outside FIX_REPAIR_CATEGORIES: accessibility, content, ...). Default false: a
	 * migration repairs the document and never restyles its content. The findings are reported either way.
	 */
	audits?: boolean;
	/**
	 * OPF 0.38: the OPF version the deck was written for, such as "0.37". For a version up to 0.37, `fix` keeps the deck's and theme's
	 * shared design values on the slides whose layout record now sets the key itself (design-precedence.ts: until 0.37 the deck and the
	 * theme beat the layout record; from 0.38 the record wins). Without it `fix` does so only when the deck carries a key only 0.37 could
	 * write; a document carries no version, so a deck written for 0.37 without such a key cannot be told from a 0.38 one otherwise.
	 * For a version up to 0.36, `fix` also converts a composition's `minFontSize` and `maxFontSize` from reference pixels to points.
	 */
	writtenFor?: string;
}

/** Whether `fix` applies a finding's safe fixes: a repair check's always, any other with `audits`. */
const fixesInScope = (finding: Pick<Finding, "category">, audits = false): boolean => audits || (FIX_REPAIR_CATEGORIES as readonly string[]).includes(finding.category);

/** The rule of the decisions `fix` lists in `manual`: a slide the 0.37 keep step could not decide offline. */
export const MANUAL_RULES: readonly string[] = Object.freeze(["opf/design-precedence"]);

/** One decision `fix` left for a person (FixResult.manual). */
export interface ManualStep {
	ruleId: string;
	/** JSON Pointer of the finding (a slide's layout, or the design.theme it draws with). */
	path: string;
	/** The slide, from 0. */
	slide?: number;
	/** The layout or theme reference that does not resolve, and the design keys at stake (dotted for a title field: `title.position`). */
	layout?: string;
	theme?: string;
	keys: Record<string, unknown>;
	message: string;
	help: string;
	/** The patch that keeps the 0.37 drawing, when the person decides it applies (none for a theme: its values are unknown). */
	patch: JsonPatchOperation[];
}

const manualSteps = (document: unknown, unresolved: readonly UnresolvedDesign[]): ManualStep[] => unresolved.map((entry) => {
	const names = Object.keys(entry.keys).map((key) => `design.${key}`).join(", "), add = precedenceJson(entry.keys);
	return entry.kind === "layout"
		? { ruleId: "opf/design-precedence", path: `/slides/${entry.slide}/layout`, slide: entry.slide, layout: entry.reference, keys: entry.keys, message: `Slide ${entry.slide + 1}'s layout "${entry.reference}" does not resolve, so whether ${names} of the deck or theme still reach it is unknown.`, help: `If "${entry.reference}" sets them itself and the slide should keep the deck's values (as OPF 0.37 drew it), add ${add} to this slide; otherwise nothing is needed.`, patch: keepOperations(document, entry.slide, entry.keys) }
		: { ruleId: "opf/design-precedence", path: "/design/theme", slide: entry.slide, theme: entry.reference, keys: entry.keys, message: `Slide ${entry.slide + 1}'s theme "${entry.reference}" does not resolve, so whether it set ${names} is unknown: until OPF 0.37 a theme's value beat the layout record's.`, help: `If theme "${entry.reference}" sets ${names} and the slide should keep the theme's values, write them in this slide's design; otherwise nothing is needed.`, patch: [] };
});

/** One safe fix `fix` applied. */
export interface AppliedFix {
	/** The round it was applied in, from 1. */
	round: number;
	/** The finding it repaired: its rule and JSON Pointer, as validate reported them in that round. */
	ruleId: string;
	path: string;
	/** The fix's `id` (its title when it has none) and title. */
	fix: string;
	title: string;
	/**
	 * True when the fix can change how a slide draws (FindingFix `changesDrawing`): the fixed deck keeps every word and is valid, and the
	 * engine draws it in the new form, such as `rename-layout` from `agenda-split`, `use-current-record` or `remove:contentDirection`.
	 */
	changesDrawing: boolean;
	/** The JSON Patch that was applied (with the removal of a `design` object the fixes of its round emptied). */
	patch: JsonPatchOperation[];
}

export interface FixResult {
	/** The fixed deck (a copy). */
	document: Presentation;
	/** The safe fixes applied, in order. */
	applied: AppliedFix[];
	/** The findings of the fixed deck: the last validation's. */
	findings: Finding[];
	/** The last validation's report (the fixed deck's). */
	report: ValidationReport;
	/** How many rounds applied fixes. */
	rounds: number;
	/**
	 * OPF 0.38: what the 0.37 keep step (writtenFor, or a 0.37 key) could not decide and left for a person, one item per slide: a slide
	 * whose layout or theme does not resolve while a deck or theme value may no longer reach it (opf/design-precedence). Each names the
	 * pointer, the keys, what it is about and the JSON Patch that would keep the 0.37 drawing. Empty when nothing is left or the step did not run.
	 */
	manual: ManualStep[];
	/**
	 * Why it stopped: `stable` when no safe fix is left; `max-rounds` when the findings still carried safe fixes after `maxRounds`
	 * rounds; `no-progress` when the safe fixes left no longer apply, or return the deck to a state it had.
	 */
	stopped: "stable" | "max-rounds" | "no-progress";
}

type Patch = FindingFix & { patch: JsonPatchOperation[] };
/**
 * A fix `fix` can apply: marked safe and a JSON Patch. A `focus` fix (`focus-language`, `focus-alt`: a field a person writes) is never
 * applied nor counted, whatever its `safe`; neither is a fix with no operations.
 */
export const isSafePatch = (fix: FindingFix): fix is Patch => fix.safe === true && (fix.kind ?? "patch") === "patch" && Array.isArray(fix.patch) && fix.patch.length > 0;

/** The pointers an operation writes. Adding or removing an array element shifts its siblings, so it writes the whole array. */
function written(operation: JsonPatchOperation): string[] {
	const at = (pointer: string, structural: boolean) => {
		const tokens = parsePointer(pointer);
		const last = tokens.at(-1);
		return structural && last !== undefined && /^(\d+|-)$/.test(last) ? pointer.slice(0, pointer.lastIndexOf("/")) : pointer;
	};
	if (operation.op === "test") return [];
	const structural = operation.op === "add" || operation.op === "remove" || operation.op === "move" || operation.op === "copy";
	return [at(operation.path, structural), ...(operation.op === "move" ? [at(operation.from, true)] : [])];
}

/** Two pointers overlap when one is the other or lies inside it. */
const overlaps = (a: string, b: string) => a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
const depth = (paths: readonly string[]) => Math.min(...paths.map((pointer) => parsePointer(pointer).length));

interface Candidate {
	finding: Finding;
	fix: Patch;
	paths: string[];
	depth: number;
}

/**
 * The fixes of one round: for each finding, its safe patch fix that writes the shallowest part of the deck (a record-wide fix such
 * as `use-current-record` repairs every key the per-key fixes would), shallowest first.
 */
function candidates(findings: readonly Finding[], audits: boolean): Candidate[] {
	const chosen: Candidate[] = [];
	for (const finding of findings) {
		if (!fixesInScope(finding, audits)) continue;
		let best: Candidate | undefined;
		for (const fix of finding.fixes ?? []) {
			if (!isSafePatch(fix)) continue;
			const paths = fix.patch.flatMap(written);
			if (!paths.length) continue;
			const candidate = { finding, fix, paths, depth: depth(paths) };
			if (!best || candidate.depth < best.depth) best = candidate;
		}
		if (best) chosen.push(best);
	}
	return chosen.sort((a, b) => a.depth - b.depth);
}

/** The `design` objects a patch's `remove` operations may empty: the parent of each removed key whose parent is a `design`. */
const designParents = (patch: readonly JsonPatchOperation[]): string[] =>
	patch.flatMap((operation) => (operation.op === "remove" && parsePointer(operation.path).at(-2) === "design" ? [operation.path.slice(0, operation.path.lastIndexOf("/"))] : []));

const readPointer = (root: unknown, pointer: string): unknown =>
	parsePointer(pointer).reduce<unknown>((value, key) => (value !== null && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined), root);
const isEmptyObject = (value: unknown) => value !== null && typeof value === "object" && !Array.isArray(value) && !Object.keys(value).length;

/**
 * Apply the safe fixes of a deck's findings until none is left: validate, apply one safe fix per finding (fixes whose patches
 * write overlapping parts of the deck wait for the next round, which validates again), and repeat, at most `maxRounds` times.
 * Only the fixes of the repair checks (FIX_REPAIR_CATEGORIES) are applied unless `audits` is true. Fixes not marked `safe`, and
 * `focus` fixes, are never applied. A `design` object that a round's fixes emptied (two removed keys of one slide) is removed with
 * them. Each applied fix says whether it can change how a slide draws (`changesDrawing`). Takes a parsed deck (not text); the input
 * is never changed.
 * Validation takes `options` as `validate` does (in Node the default catalog is registered when `catalogs` is omitted). Load the
 * icon sets the deck names first (`ensureIcons`), so a renamed icon is reported with its fix.
 */
export function fix(document: unknown, options: FixOptions = {}): FixResult {
	const { maxRounds = DEFAULT_FIX_ROUNDS, audits = false, writtenFor, ...validateOptions } = options;
	if (!Number.isInteger(maxRounds) || maxRounds < 1) throw new TypeError("fix: maxRounds must be a positive integer.");
	const validator = createValidator();
	let working = structuredClone(document);
	const applied: AppliedFix[] = [];
	// The hash ignores the order of keys, which is what `assets-last` repairs, so the state says where `assets` stands too.
	const state = (value: unknown): string => `${documentHash(value)} ${assetsAreLast(value)}`;
	const seen = new Set([state(working)]);
	let rounds = 0;
	let manual: ManualStep[] = [];
	// OPF 0.38: a deck written for 0.37 keeps its deck and theme design values where a layout record now sets the key (design-precedence.ts),
	// once, on the deck as written, before any key moves: one applied fix per kept value (round 1, opf/design-precedence).
	if (keepsLegacyOrder(working, writtenFor)) {
		const found = designPrecedence(working, validateOptions.catalogs !== undefined ? { catalogs: validateOptions.catalogs } : {});
		manual = manualSteps(working, found.unresolved);
		// Only the keys whose winner 0.38 changed against 0.37 (LEGACY_PRECEDENCE_KEYS); validation reports the others.
		const overrides = found.overrides.filter((item) => LEGACY_PRECEDENCE_KEYS.includes(item.key));
		for (const entry of overrides) {
			const patch = keepOperations(working, entry.slide, entry.keep);
			working = applyPatch(working, patch);
			const from = entry.from === "deck" ? "the deck's" : `theme "${entry.theme}"'s`;
			applied.push({ round: 1, ruleId: "opf/design-precedence", path: `/slides/${entry.slide}/design/${entry.key.replaceAll(".", "/")}`, fix: "keep-design-keys", title: `Keep ${from} design.${entry.key} ${JSON.stringify(entry.value)} on slide ${entry.slide + 1} (its layout "${entry.layout}" sets ${JSON.stringify(entry.record)})`, changesDrawing: true, patch });
		}
		if (overrides.length) {
			rounds = 1;
			seen.add(state(working));
		}
	}
	// OPF 0.40: up to 0.36 a composition's minFontSize and maxFontSize were reference pixels, and the same names now hold points. Only the
	// caller can say that a deck is that old, so this runs with writtenFor alone.
	if (writtenFor !== undefined && writtenForMinor(writtenFor) <= 36) {
		for (const { path, value } of pixelTextSizes(working)) {
			const patch: JsonPatchOperation[] = [{ op: "replace", path, value: pointsOf(value) }];
			working = applyPatch(working, patch);
			applied.push({ round: 1, ruleId: "opf/schema", path, fix: "use-points", title: `Write ${path.slice(path.lastIndexOf("/") + 1)} in points (OPF 0.36 wrote reference pixels)`, changesDrawing: false, patch });
			rounds = 1;
		}
		seen.add(state(working));
	}
	for (;;) {
		const report = validator.validate(working, validateOptions);
		const pending = candidates(report.findings, audits);
		const result = (stopped: FixResult["stopped"]): FixResult => ({ document: working as Presentation, applied, findings: report.findings, report, rounds, stopped, manual });
		if (!pending.length) return result("stable");
		if (rounds === maxRounds) return result("max-rounds");
		const touched: string[] = [];
		let changed = false;
		for (const { finding, fix: chosen, paths } of pending) {
			if (paths.some((path) => touched.some((done) => overlaps(path, done)))) continue;
			// A design object this patch empties, which held keys before it, goes with them (the fixes of one round may delete two of its keys).
			const parents = [...new Set(designParents(chosen.patch))].filter((pointer) => !isEmptyObject(readPointer(working, pointer)));
			const patch: JsonPatchOperation[] = structuredClone(chosen.patch);
			try {
				working = applyPatch(working, chosen.patch);
				const removals = parents.filter((pointer) => isEmptyObject(readPointer(working, pointer))).map((pointer) => ({ op: "remove" as const, path: pointer }));
				if (removals.length) {
					working = applyPatch(working, removals);
					patch.push(...removals);
				}
			} catch (error) {
				// The patch no longer fits the deck (an earlier fix of this round changed what it addressed): the next round decides.
				if (error instanceof OPFPatchError) continue;
				throw error;
			}
			touched.push(...paths, ...patch.slice(chosen.patch.length).map((operation) => operation.path));
			changed = true;
			applied.push({ round: rounds + 1, ruleId: finding.ruleId, path: finding.path, fix: chosen.id ?? chosen.title, title: chosen.title, changesDrawing: chosen.changesDrawing === true, patch });
		}
		if (!changed) return result("no-progress");
		rounds += 1;
		const hash = state(working);
		if (seen.has(hash)) {
			const last = validator.validate(working, validateOptions);
			return { document: working as Presentation, applied, findings: last.findings, report: last, rounds, stopped: "no-progress", manual };
		}
		seen.add(hash);
	}
}
