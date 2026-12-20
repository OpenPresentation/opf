// `fill` (RR-75): a template (a deck with variables) and data to decks, the verb behind `opf fill`. One deck per record: a CSV
// or TSV row, an object of a JSON array, or one JSON object; `combine` joins them into one deck. Pure: no files, no catalogs,
// no clock. The deck is not checked here: `validate` (or `opf fill`, which runs the format and references check) does that.
import { OPFDataImportError, parseTabularData } from "./data.js";
import { type ResolveVariablesOptions, type VariableDiagnostic, resolveVariables } from "./variables.js";
import { visitContentPayloads, visitPayloadItems } from "./content-walk.js";
import { rewriteSlideLinks } from "./slide-links.js";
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
	const format = options.format ?? (/^[\s\uFEFF]*[[{]/.test(raw) ? "json" : "csv");
	if (format === "json") {
		let value: unknown;
		try {
			value = JSON.parse(raw.replace(/^\uFEFF/, ""));
		} catch {
			throw new OPFDataImportError("Invalid JSON data.");
		}
		if (isRecord(value) && !("columns" in value && "rows" in value)) return [value];
		if (Array.isArray(value) && value.length && value.every(isRecord)) return value;
		if (Array.isArray(value) && !value.length) throw new OPFDataImportError("Data contains no records.");
	}
	const table = parseTabularData(raw, { format, header: options.header, delimiter: options.delimiter });
	if (!table.rows.length) throw new OPFDataImportError("Data contains no records.");
	return table.rows.map((row) => Object.fromEntries(table.columns.map((column, index) => [column, row[index] === "" ? null : row[index]])));
}

/**
 * Fill a template: `data` is text (CSV, TSV or JSON), one record or a list of records; omitted, one deck is filled from the
 * variables' own values (and their examples with `examples`). Each deck is the template resolved with one record
 * (`resolveVariables`), no longer marked as a template and without the template's document `id` (a filled deck is a new deck; core never mints an id, so the host does). Throws `OPFDataImportError` for data without records and a `TypeError`
 * for a template that is not an object.
 */
export function fill(template: unknown, data?: string | FillRecord | readonly FillRecord[], options: FillOptions = {}): FillResult {
	if (!isRecord(template)) throw new TypeError("fill expects a template object.");
	const records: FillRecord[] = data === undefined ? [{}] : typeof data === "string" ? fillRecords(data, options) : Array.isArray(data) ? [...data] : [data as FillRecord];
	if (!records.length) throw new OPFDataImportError("Data contains no records.");
	if (!records.every(isRecord)) throw new OPFDataImportError("Each record must be an object keyed by variable id.");
	const decks = records.map((record, offset) => {
		const resolved = resolveVariables(template, record, { template: false, partial: options.partial === true, examples: options.examples === true });
		// A filled deck is a new deck, not the template: it must not claim the template's document id. Core never mints one, so the host (`opf fill`) gives each deck its own.
		const { id: _template, ...filled } = resolved.presentation as Record<string, unknown>;
		// FR-06: a metric linked to data written into a filled dataset shows the numbers of the filled data, also to readers that do not compute.
		const presentation = updateMetricLiterals(filled);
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
