// `fill` (RR-75): a template (a deck with variables) and data to decks, the verb behind `opf fill`. One deck per record: a CSV
// or TSV row, an object of a JSON array, or one JSON object; `combine` joins them into one deck. Pure: no files, no catalogs,
// no clock. The deck is not checked here: `validate` (or `opf fill`, which runs the format and references check) does that.
import { OPFDataImportError, parseTabularData } from "./data.js";
import { type ResolveVariablesOptions, type VariableDiagnostic, fillVariables, variableDeclarations } from "./variables.js";
import { visitContentPayloads, visitPayloadItems } from "./content-walk.js";
import { rewriteSlideLinks } from "./slide-links.js";
import { jsonEqual } from "./patch.js";
import { updateMetricLiterals } from "./metric-literals.js";

/**
 * The values of one deck, keyed by variable id. A variable's entry is its value; FR-10: for a text, list, url, image or date variable it may
 * also be `{ "value": ..., "translations": { "de": { "value": ... } } }` (a date's entries have a `format`), giving the translations the
 * deck keeps. A value given without translations removes the template's translations of that variable (a date's formats stay).
 */
export type FillRecord = Record<string, unknown>;

export interface FillOptions extends Pick<ResolveVariablesOptions, "partial" | "examples"> {
	/** The form of text data: `csv`, `tsv` or `json`. Omitted: `json` when the text starts with `{` or `[`, else `csv`. */
	format?: "csv" | "tsv" | "json";
	/** CSV: the field separator (default `,`; TSV uses a tab). */
	delimiter?: string;
	/** CSV and TSV: the first row names the columns (default true). */
	header?: boolean;
	/** Join the decks into one: the first deck's fields, then the slides of every deck in order (a repeated slide id gets the record number). */
	combine?: boolean;
	/**
	 * opf#1435: write each value into the slides and drop the variables, for a deck that goes to somebody who should not see the list of values.
	 * Default false: the deck keeps its variables, their values and its tokens, so `refresh` can bring in new numbers later. A combined deck is
	 * always flat, because its records give one variable several values.
	 */
	flatten?: boolean;
	/**
	 * opf#1435: the file names the deck writes in its `madeFrom`, which `refresh` reads: the template and the data, relative to the deck. Core
	 * reads no file, so a host names them. A template with a `version` is recorded without a name too.
	 */
	madeFrom?: { template?: string; data?: string };
	/** opf#1435: the column that says which row of the data is this deck's (`madeFrom.row`). Omitted: the first column whose values all differ, a text column before a number. */
	rowKey?: string;
}

/** opf#1435: the root `madeFrom` of a filled deck. */
export interface MadeFrom {
	template?: string;
	templateVersion?: number;
	data?: string;
	/** The record of the data: `{ column: value }`, or its position from 1 when no column tells the records apart. */
	row?: Record<string, string | number | boolean> | number;
}

export interface FilledDeck {
	/** The record's position, from 1. */
	index: number;
	record: FillRecord;
	presentation: Record<string, unknown>;
	diagnostics: VariableDiagnostic[];
	/** The variables that kept no value. */
	unfilled: string[];
	complete: boolean;
}

export interface FillResult {
	/** One deck per record, in order. */
	decks: FilledDeck[];
	/** With `combine`: the one deck. */
	presentation?: Record<string, unknown>;
	/** Every deck has a value for every variable. */
	complete: boolean;
	unfilled: string[];
	/** The warnings and errors of every deck, one entry per code, variable and path, with the records it hit. An `error` (a required variable with no value, unless `partial`) means the deck is not usable as it is. */
	diagnostics: (VariableDiagnostic & { records: number[] })[];
	/** FR-10: the variables whose translations were removed because a record gave a value without translations, with those records. Absent when none was. */
	translationsRemoved?: { id: string; records: number[] }[];
}

const isRecord = (value: unknown): value is FillRecord => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The records of text data. JSON keeps rich values (text runs, lists, image objects): an object is one record and an array of
 * objects one record each. CSV, TSV and tabular JSON (`{ columns, rows }` or a row matrix) give one record per row, keyed by the
 * header, with blank cells left unprovided. Throws `OPFDataImportError` for data that has no records.
 */
export function fillRecords(raw: string, options: Pick<FillOptions, "format" | "delimiter" | "header"> = {}): FillRecord[] {
	return readRecords(raw, options).records;
}

/** The records of text data, and whether the data is one JSON object, which has no rows to tell apart. */
export function readRecords(raw: string, options: Pick<FillOptions, "format" | "delimiter" | "header"> = {}): { records: FillRecord[]; single: boolean } {
	const format = options.format ?? (/^[\s\uFEFF]*[[{]/.test(raw) ? "json" : "csv");
	if (format === "json") {
		let value: unknown;
		try {
			value = JSON.parse(raw.replace(/^\uFEFF/, ""));
		} catch {
			throw new OPFDataImportError("Invalid JSON data.");
		}
		if (isRecord(value) && !("columns" in value && "rows" in value)) return { records: [value], single: true };
		if (Array.isArray(value) && value.length && value.every(isRecord)) return { records: value, single: false };
		if (Array.isArray(value) && !value.length) throw new OPFDataImportError("Data contains no records.");
	}
	const table = parseTabularData(raw, { format, header: options.header, delimiter: options.delimiter });
	if (!table.rows.length) throw new OPFDataImportError("Data contains no records.");
	return { records: table.rows.map((row) => Object.fromEntries(table.columns.map((column, index) => [column, row[index] === "" ? null : row[index]]))), single: false };
}

/** The records of `fill` and `refresh` data in any of its forms. */
export function recordsOf(data: string | FillRecord | readonly FillRecord[] | undefined, options: Pick<FillOptions, "format" | "delimiter" | "header">): { records: FillRecord[]; single: boolean } {
	if (typeof data === "string") return readRecords(data, options);
	return Array.isArray(data) ? { records: [...data], single: false } : { records: [(data as FillRecord | undefined) ?? {}], single: true };
}

const isKeyValue = (value: unknown): value is string | number | boolean => (typeof value === "string" && value.trim() !== "") || typeof value === "number" || typeof value === "boolean";

/** opf#1435: what tells each record apart, by record. One column is enough when all its values differ; a text column (a name) comes before a number, and a number that fills a variable is never used, because a refresh changes it. */
function rowsOf(template: FillRecord, records: readonly FillRecord[], rowKey: string | undefined): NonNullable<MadeFrom["row"]>[] {
	if (rowKey !== undefined) {
		const values = records.map((record) => record[rowKey]);
		if (!values.every(isKeyValue) || new Set(values.map(String)).size !== values.length) throw new OPFDataImportError(`The column '${rowKey}' cannot name the rows: it needs a different value in every row.`);
		return values.map((value) => ({ [rowKey]: value as string }));
	}
	const kinds = new Map(variableDeclarations(template).map((entry) => [entry.id, entry.kind]));
	const isNumber = (key: string) => kinds.get(key) === "number" || records.every((record) => typeof record[key] !== "string" || Number.isFinite(Number(record[key])));
	const columns = Object.keys(records[0] ?? {}).filter((key) => {
		const values = records.map((record) => record[key]);
		return values.every(isKeyValue) && new Set(values.map(String)).size === values.length;
	});
	const key = columns.find((column) => kinds.get(column) === "text" && !isNumber(column)) ?? columns.find((column) => !isNumber(column)) ?? columns.find((column) => !kinds.has(column));
	return records.map((record, index) => (key === undefined ? index + 1 : { [key]: record[key] as string }));
}

/**
 * opf#1435: the numbers that metrics linked to data show (FR-06), copied from the flat deck to the one that keeps its variables. The two have
 * the same places unless an optional group was left out, so a metric is only written where its data link is the same.
 */
export function copyMetricLiterals(kept: unknown, flat: unknown): unknown {
	if (Array.isArray(kept)) {
		if (!Array.isArray(flat)) return kept;
		const next = kept.map((entry, index) => copyMetricLiterals(entry, flat[index]));
		return next.some((entry, index) => entry !== kept[index]) ? next : kept;
	}
	if (!isRecord(kept) || !isRecord(flat)) return kept;
	let out = kept;
	for (const key of ["slides", "blocks"]) {
		const next = copyMetricLiterals(kept[key], flat[key]);
		if (next !== kept[key]) out = { ...out, [key]: next };
	}
	const [metric, shown] = [kept.metric, flat.metric];
	if (isRecord(metric) && isRecord(shown) && isRecord(metric.data) && jsonEqual(metric.data, shown.data)) {
		const next = { ...metric };
		for (const key of ["value", "delta"]) if (metric[key] !== undefined && shown[key] !== undefined && !(typeof metric[key] === "string" && /\{\{|^var:/.test(metric[key]))) next[key] = shown[key];
		if (!jsonEqual(next, metric)) out = { ...out, metric: next };
	}
	return out;
}

/** The deck with `madeFrom` in front of its variables, or without one when it is empty. */
export function withMadeFrom(deck: Record<string, unknown>, madeFrom: MadeFrom): Record<string, unknown> {
	const { madeFrom: _old, ...rest } = deck;
	if (!Object.values(madeFrom).some((value) => value !== undefined)) return rest;
	const clean = Object.fromEntries(Object.entries(madeFrom).filter(([, value]) => value !== undefined));
	const entries = Object.entries(rest);
	const at = entries.findIndex(([key]) => key === "variables" || key === "slides");
	entries.splice(at < 0 ? entries.length : at, 0, ["madeFrom", clean]);
	return Object.fromEntries(entries);
}

/**
 * Fill a template: `data` is text (CSV, TSV or JSON), one record or a list of records; omitted, one deck is filled from the
 * variables' own values (and their examples with `examples`). Each deck is the template with one record's values in its `variables`, and
 * `madeFrom` says where they came from; with `flatten` or `combine` the values are written into the slides instead (`resolveVariables`). It is no longer marked as a template and without the template's document `id` (a filled deck is a new deck; core never mints an id, so the host does). Throws `OPFDataImportError` for data without records and a `TypeError`
 * for a template that is not an object.
 */
export function fill(template: unknown, data?: string | FillRecord | readonly FillRecord[], options: FillOptions = {}): FillResult {
	if (!isRecord(template)) throw new TypeError("fill expects a template object.");
	const { records, single } = recordsOf(data, options);
	if (!records.length) throw new OPFDataImportError("Data contains no records.");
	if (!records.every(isRecord)) throw new OPFDataImportError("Each record must be an object keyed by variable id.");
	const flatten = options.flatten === true || options.combine === true;
	const earlier = isRecord(template.madeFrom) ? (template.madeFrom as MadeFrom) : undefined;
	const rows = flatten || options.madeFrom?.data === undefined || single ? [] : rowsOf(template, records, options.rowKey);
	const decks = records.map((record, offset) => {
		const resolved = fillVariables(template, record, { template: false, partial: options.partial === true, examples: options.examples === true });
		// A filled deck is a new deck, not the template: it must not claim the template's document id or version. Core never mints an id, so the host (`opf fill`) gives each deck its own.
		const own = (deck: Record<string, unknown>) => {
			const { id: _id, version: _version, madeFrom: _madeFrom, ...rest } = deck;
			return rest;
		};
		// FR-06: a metric linked to data written into a filled dataset shows the numbers of the filled data, also to readers that do not compute.
		const flat = updateMetricLiterals(own(resolved.presentation));
		const presentation = flatten
			? flat
			: withMadeFrom(copyMetricLiterals(own(resolved.filled), flat) as Record<string, unknown>, {
					// A partly filled deck filled again still comes from the first template.
					template: earlier?.template ?? options.madeFrom?.template,
					templateVersion: earlier ? earlier.templateVersion : typeof template.version === "number" ? template.version : undefined,
					data: options.madeFrom?.data,
					row: rows[offset],
				});
		return { index: offset + 1, record, ...resolved, presentation };
	});
	const removed = new Map<string, number[]>();
	for (const deck of decks) for (const entry of deck.diagnostics) if (entry.code === "variable-translations-removed") removed.set(entry.id, [...(removed.get(entry.id) ?? []), deck.index]);
	return {
		decks: decks.map(({ index, record, presentation, diagnostics, unfilled, complete }) => ({ index, record, presentation: presentation as Record<string, unknown>, diagnostics, unfilled, complete })),
		...(options.combine ? { presentation: combine(decks as unknown as FilledDeck[]) } : {}),
		complete: decks.every((deck) => deck.complete),
		unfilled: [...new Set(decks.flatMap((deck) => deck.unfilled))],
		diagnostics: summarize(decks as unknown as FilledDeck[]),
		...(removed.size ? { translationsRemoved: [...removed].map(([id, records]) => ({ id, records })) } : {}),
	};
}

/** A collision starts with the record suffix, then skips names already used. */
function nameForRecord(id: string, record: number, taken: (key: string) => boolean): string {
	if (!taken(id)) return id;
	const base = `${id}-${record}`;
	let next = base;
	for (let suffix = 2; taken(next); suffix++) next = `${base}-${suffix}`;
	return next;
}

/** The first deck supplies shared fields; later records bring distinct datasets and a self-consistent set of slides. */
function combine(decks: FilledDeck[]): Record<string, unknown> {
	const first = decks[0] as FilledDeck;
	const seen = new Set<string>();
	const slides: unknown[] = [];
	const assets: Record<string, unknown> = {};
	const datasets = new Map<string, unknown>();
	const variants = new Map<string, Map<string, string>>();
	for (const deck of decks) {
		const datasetIds = new Map<string, string>();
		if (isRecord(deck.presentation.datasets)) {
			for (const [id, dataset] of Object.entries(deck.presentation.datasets)) {
				const signature = JSON.stringify(dataset);
				const known = variants.get(id) ?? new Map<string, string>();
				const next = known.get(signature) ?? nameForRecord(id, deck.index, (key) => datasets.has(key));
				known.set(signature, next);
				variants.set(id, known);
				datasets.set(next, dataset);
				datasetIds.set(id, next);
			}
		}
		const recordSlides = Array.isArray(deck.presentation.slides) ? structuredClone(deck.presentation.slides) : [];
		const slideIds = new Map<string, string>();
		for (const slide of recordSlides) {
			if (!isRecord(slide)) continue;
			const local = new Map<string, string>();
			const claim = (node: unknown): void => {
				if (!isRecord(node) || typeof node.id !== "string") return;
				const old = node.id;
				const next = nameForRecord(old, deck.index, (key) => seen.has(key));
				seen.add(next);
				local.set(old, next);
				node.id = next;
			};
			const oldSlide = slide.id;
			claim(slide);
			if (typeof oldSlide === "string" && typeof slide.id === "string") slideIds.set(oldSlide, slide.id);
			const claimPayload = (payload: Record<string, unknown>, path: string): void => {
				claim(payload);
				visitPayloadItems(payload, path, (_kind, entry) => claim(entry));
			};
			visitPayloadItems(slide, "", (_kind, entry) => claim(entry));
			visitContentPayloads(slide, "", claimPayload);
			if (Array.isArray(slide.shapes)) {
				for (const shape of slide.shapes) claim(shape);
				const follow = (node: unknown, key: string): void => {
					if (isRecord(node) && typeof node[key] === "string") node[key] = local.get(node[key]) ?? node[key];
				};
				const followEnd = (connector: unknown, end: "from" | "to"): void => {
					if (!isRecord(connector)) return;
					const target = connector[end];
					if (isRecord(target)) follow(target, "id");
					else follow(connector, end);
				};
				for (const shape of slide.shapes) if (isRecord(shape)) {
					follow(shape.at, "block");
					followEnd(shape.connector, "from");
					followEnd(shape.connector, "to");
				}
			}
		}
		const rewriteDataset = (value: unknown): void => {
			if (!isRecord(value) || typeof value.dataset !== "string") return;
			const next = datasetIds.get(value.dataset);
			if (next !== undefined) value.dataset = next;
		};
		const rewritePayload = (payload: Record<string, unknown>): void => {
			if (isRecord(payload.chart)) rewriteDataset(payload.chart.data);
			if (isRecord(payload.metric)) rewriteDataset(payload.metric.data);
			rewriteDataset(payload.table);
		};
		for (const slide of recordSlides) {
			if (!isRecord(slide)) continue;
			rewriteSlideLinks(slide, (id) => slideIds.get(id) ?? id);
			rewritePayload(slide);
			visitContentPayloads(slide, "", rewritePayload);
		}
		for (const slide of recordSlides) slides.push(slide);
		if (isRecord(deck.presentation.assets)) for (const [key, value] of Object.entries(deck.presentation.assets)) if (!Object.hasOwn(assets, key)) assets[key] = value;
	}
	return { ...first.presentation, ...(Object.keys(assets).length ? { assets } : {}), ...(datasets.size ? { datasets: Object.fromEntries(datasets) } : {}), slides };
}

/** Warnings and errors across decks, one entry per code, variable and path, with the records it hit. */
function summarize(decks: FilledDeck[]): (VariableDiagnostic & { records: number[] })[] {
	const merged = new Map<string, VariableDiagnostic & { records: number[] }>();
	for (const deck of decks) {
		for (const diagnostic of deck.diagnostics) {
			if (diagnostic.severity === "info") continue;
			const key = `${diagnostic.code}\u0000${diagnostic.id}\u0000${diagnostic.path}`;
			const entry = merged.get(key);
			if (entry) entry.records.push(deck.index);
			else merged.set(key, { ...diagnostic, records: [deck.index] });
		}
	}
	return [...merged.values()];
}
