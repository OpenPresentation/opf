// `refresh` (opf#1435): new values, and a newer template, in a deck that `fill` made. The deck kept its variables and tokens, so a new
// value goes into `variables` and every edit of the slides stays. `madeFrom.row` finds the deck's own row in the data, a variable with
// `keep: true` is left alone, and a newer template is merged with the version the deck was filled from. Pure: no files, no clock.
import { OPFDataImportError } from "./data.js";
import { type MergeResult, merge } from "./merge.js";
import { type FillOptions, type FillRecord, type MadeFrom, copyMetricLiterals, recordsOf, withMadeFrom } from "./fill.js";
import { updateMetricLiterals } from "./metric-literals.js";
import { jsonEqual } from "./patch.js";
import { type VariableDiagnostic, fillVariables } from "./variables.js";

export interface RefreshOptions extends Pick<FillOptions, "format" | "delimiter" | "header" | "partial"> {
	/** The newer template. Needs `templateWas`. */
	template?: unknown;
	/** The version of the template the deck was filled from: what both the deck and the newer template started as. */
	templateWas?: unknown;
	/** Which side is taken where the deck and the newer template changed the same thing: `ours` is the deck, `theirs` the template. Every conflict is reported either way. Default `ours`. */
	prefer?: "ours" | "theirs";
	/** The name of a new data file, written in `madeFrom.data`. */
	dataName?: string;
	/** The name of a new template file, written in `madeFrom.template`. */
	templateName?: string;
}

export interface RefreshResult {
	presentation: Record<string, unknown>;
	/** The variables that have a new value, in declaration order. */
	changed: { id: string; from?: unknown; to?: unknown }[];
	/** The variables with `keep: true` for which the data has another value: `value` stayed, `given` was not used. */
	kept: { id: string; value?: unknown; given: unknown }[];
	/** The variables the data has no value for. They keep the value they had. */
	notGiven: string[];
	/** With `template`: how the deck and the newer template came together. */
	merge?: Pick<MergeResult, "clean" | "conflicts" | "applied">;
	diagnostics: VariableDiagnostic[];
	unfilled: string[];
	complete: boolean;
}

export type RefreshErrorCode = "not-filled" | "row-not-found" | "row-ambiguous" | "template-was-needed";

/** A deck that cannot be refreshed, with the reason. */
export class OPFRefreshError extends Error {
	constructor(readonly code: RefreshErrorCode, message: string) {
		super(message);
		this.name = "OPFRefreshError";
	}
}

type Doc = Record<string, unknown>;
const isRecord = (value: unknown): value is Doc => typeof value === "object" && value !== null && !Array.isArray(value);
const variablesOf = (deck: unknown): Doc => (isRecord(deck) && isRecord(deck.variables) ? deck.variables : {});
/** The parts of a variable that belong to the filled deck and not to the template. */
const OWN = ["value", "translations", "keep"] as const;
const writtenValue = (entry: unknown): unknown => (isRecord(entry) ? entry.value : entry);
const nameOf = (row: NonNullable<MadeFrom["row"]>) => (typeof row === "number" ? `row ${row}` : Object.entries(row).map(([key, value]) => `${key} "${value}"`).join(" and "));

/** The deck's record in the data. */
function recordFor(row: MadeFrom["row"], records: readonly FillRecord[], single: boolean): FillRecord {
	if (row === undefined || single) {
		if (records.length === 1) return records[0] as FillRecord;
		throw new OPFRefreshError("row-ambiguous", `The data has ${records.length} rows and the deck does not say which one is its own. Name it in madeFrom.row, such as { "client": "Globex" }.`);
	}
	if (typeof row === "number") {
		const record = records[row - 1];
		if (record) return record;
		throw new OPFRefreshError("row-not-found", `The deck was filled from row ${row}, and the data has ${records.length}.`);
	}
	const found = records.filter((record) => Object.entries(row).every(([key, value]) => record[key] !== undefined && record[key] !== null && String(record[key]) === String(value)));
	if (found.length === 1) return found[0] as FillRecord;
	if (!found.length) throw new OPFRefreshError("row-not-found", `The data has no row with ${nameOf(row)}, which is the row this deck was filled from.`);
	throw new OPFRefreshError("row-ambiguous", `The data has ${found.length} rows with ${nameOf(row)}. Add a column to madeFrom.row that tells them apart.`);
}

/** Merge a newer template into the deck: the deck's values, id and origin stand aside, so only what a person edited meets what the template changed. */
function mergeTemplate(deck: Doc, was: Doc, template: Doc, prefer: "ours" | "theirs" | undefined): MergeResult & { merged: Doc } {
	const { madeFrom: _madeFrom, ...ours } = deck;
	for (const key of ["id", "version", "template"]) {
		if (was[key] === undefined) delete ours[key];
		else ours[key] = was[key];
	}
	const started = variablesOf(was);
	const own = variablesOf(deck);
	const aside = new Map<string, unknown>();
	const variables: Doc = {};
	for (const [id, entry] of Object.entries(own)) {
		const base = started[id];
		if (base === undefined) variables[id] = entry;
		else if (!isRecord(entry) || !isRecord(base)) {
			variables[id] = isRecord(entry) === isRecord(base) ? base : entry;
			if (!jsonEqual(writtenValue(entry), writtenValue(base))) aside.set(id, entry);
		} else {
			const next = { ...entry };
			for (const key of OWN) {
				if (base[key] === undefined) delete next[key];
				else next[key] = base[key];
			}
			variables[id] = next;
			// A value that is still the template's own follows the template; a value the data or a person gave stays with the deck.
			if (OWN.some((key) => !jsonEqual(entry[key], base[key]))) aside.set(id, entry);
		}
	}
	if (Object.keys(own).length) ours.variables = variables;
	const result = merge(was, ours, template, { prefer });
	const merged = result.merged as Doc;
	const mergedVariables = { ...variablesOf(merged) };
	for (const [id, entry] of aside) {
		const now = mergedVariables[id];
		if (now === undefined) continue;
		if (!isRecord(entry) || !isRecord(now)) mergedVariables[id] = isRecord(now) ? { ...now, value: writtenValue(entry) } : writtenValue(entry);
		else if (now.type === entry.type) {
			const next: Doc = { ...now };
			for (const key of OWN) {
				if (entry[key] === undefined) delete next[key];
				else next[key] = entry[key];
			}
			mergedVariables[id] = next;
		}
	}
	if (Object.keys(mergedVariables).length) merged.variables = mergedVariables;
	// A token a person used elsewhere outlives the template's variable.
	const unknown = fillVariables(merged, {}, { template: true }).diagnostics.filter((entry) => entry.code === "variable-unknown" && own[entry.id] !== undefined);
	if (unknown.length) merged.variables = { ...variablesOf(merged), ...Object.fromEntries(unknown.map(({ id }) => [id, own[id]])) };
	delete merged.version;
	delete merged.template;
	if (deck.id === undefined) delete merged.id;
	else merged.id = deck.id;
	if (deck.template !== undefined) merged.template = deck.template;
	return { ...result, merged };
}

/**
 * New values for a deck that `fill` made, and every edit of it kept. `data` is what `fill` takes (CSV, TSV or JSON text, or records): the
 * deck's own row is found through `madeFrom.row`. A variable with `keep: true` and one the data has no value for stay as they are. With
 * `template` and `templateWas` a newer version of the template is merged in too: where the deck and the template changed the same thing
 * the result is in `merge.conflicts` and `prefer` decides what the deck shows. Throws `OPFRefreshError` for a deck or data that do not fit.
 */
export function refresh(deck: unknown, data?: string | FillRecord | readonly FillRecord[], options: RefreshOptions = {}): RefreshResult {
	if (!isRecord(deck)) throw new TypeError("refresh expects a presentation object.");
	if (!isRecord(deck.variables)) throw new OPFRefreshError("not-filled", "The deck has no variables, so there is nothing to refresh. It was filled with --flatten, filled before OPF 0.40, or never made from a template.");
	const madeFrom: MadeFrom = isRecord(deck.madeFrom) ? (deck.madeFrom as MadeFrom) : {};
	let current: Doc = deck;
	let merged: RefreshResult["merge"];
	if (options.template !== undefined) {
		if (!isRecord(options.template)) throw new TypeError("refresh expects a template object.");
		if (!isRecord(options.templateWas)) throw new OPFRefreshError("template-was-needed", "To bring in a newer template, give the version the deck was filled from too: the difference between the two is what changes in the deck.");
		const { merged: next, clean, conflicts, applied } = mergeTemplate(deck, options.templateWas, options.template, options.prefer);
		current = next;
		merged = { clean, conflicts, applied };
	}
	let record: FillRecord = {};
	if (data !== undefined) {
		const { records, single } = recordsOf(data, options);
		if (!records.length) throw new OPFDataImportError("Data contains no records.");
		if (!records.every(isRecord)) throw new OPFDataImportError("Each record must be an object keyed by variable id.");
		record = recordFor(madeFrom.row, records, single);
	}
	const before = variablesOf(current);
	const isKept = (id: string) => isRecord(before[id]) && (before[id] as Doc).keep === true;
	const given = Object.fromEntries(Object.entries(record).filter(([id]) => !isKept(id)));
	const resolved = fillVariables(current, given, { partial: options.partial === true });
	const flat = updateMetricLiterals(resolved.presentation);
	const after = variablesOf(resolved.filled);
	// What a kept value would have become, in the variable's own kind.
	const would = variablesOf(fillVariables(current, Object.fromEntries(Object.entries(record).filter(([id]) => isKept(id))), { partial: true }).filled);
	const started = variablesOf(deck);
	const hasValue = (id: string) => record[id] !== undefined && record[id] !== null && record[id] !== "";
	const origin: MadeFrom = {
		template: options.templateName ?? madeFrom.template,
		templateVersion: isRecord(options.template) ? (typeof options.template.version === "number" ? options.template.version : undefined) : madeFrom.templateVersion,
		data: options.dataName ?? madeFrom.data,
		row: madeFrom.row,
	};
	return {
		presentation: withMadeFrom(copyMetricLiterals(resolved.filled, flat) as Doc, origin),
		changed: Object.keys(after).filter((id) => !jsonEqual(writtenValue(after[id]), writtenValue(started[id]))).map((id) => ({ id, from: writtenValue(started[id]), to: writtenValue(after[id]) })),
		kept: Object.keys(before).filter((id) => isKept(id) && hasValue(id) && !jsonEqual(writtenValue(would[id]), writtenValue(before[id]))).map((id) => ({ id, value: writtenValue(before[id]), given: writtenValue(would[id]) })),
		notGiven: data === undefined ? [] : Object.keys(before).filter((id) => !isKept(id) && !hasValue(id)),
		...(merged ? { merge: merged } : {}),
		diagnostics: resolved.diagnostics,
		unfilled: resolved.unfilled,
		complete: resolved.complete,
	};
}

