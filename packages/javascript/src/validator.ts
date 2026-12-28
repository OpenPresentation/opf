import { catalogSchemaNames, type CatalogRecordKind } from './catalog-schemas.js';
import {
	checkDocumentOptions,
	contractFindings,
	engineFindings,
	fileVersionFindings,
	issueFinding,
	issueRuleId,
	referenceFindings,
	undeclaredCatalogFindings,
	variableFindings,
} from './check-document.js';
import { parseInstant } from './data-source-checks.js';
import { parseSource, type ParsedSource } from './check-source.js';
import type { Finding, FindingFix, FindingSeverity } from './generated/types/finding.js';
import type { Rec } from './rule-design.js';
import { splitPointer } from './rule-content.js';
import type { FindingInput, ValidationContext } from './rule-context.js';
import { deckForThisVersion, documentVersion } from './file-version.js';
import { validateAgainstSchema, type SchemaCheckResult } from './schema-check.js';
import { removedKeyRepair, schemaFixes } from './schema-fixes.js';
import { staleCopyCause, staleCopyFix, staleLayoutCopy, type StaleLayoutCopy } from './stale-records.js';
import { buildSlides } from './rule-slides.js';
import { isDeepFrozen } from './deep-frozen.js';
import { ValidationCompositionCache, type ValidationCacheInfo } from './validation-cache.js';
import type { Presentation } from './types.js';
import {
	DEFAULT_VALIDATION_THRESHOLDS,
	findValidationRule,
	ruleDocumentation,
	ruleImplementations,
	validationRules,
} from './validation-rules.js';
import {
	validationCategories,
	type ValidateOptions,
	type ValidationCategory,
	type ValidationChecks,
	type ValidationReport,
	type ValidationRuleInfo,
	type ValidationThresholds,
} from './validation-types.js';

export { DEFAULT_VALIDATION_THRESHOLDS, findValidationRule, validationRules } from './validation-rules.js';
export { validationCategories } from './validation-types.js';
export type {
	Contract,
	ValidateFonts,
	ValidateOptions,
	ValidationCategory,
	ValidationChecks,
	ValidationReport,
	ValidationRuleCost,
	ValidationRuleInfo,
	ValidationThresholds,
} from './validation-types.js';
export { gridCells } from './schema-check.js';

/**
 * `validate(input, options?)`: one checker for an OPF presentation. It reads a parsed presentation or strict JSON text and
 * returns one list of findings, each with a stable `opf/<rule>` id, a severity and one of six categories:
 *
 * - `format`: is it well-formed OPF (JSON syntax, duplicate keys, schema and semantic rules);
 * - `references`: does everything it points at resolve (content references, assets, citations, datasets);
 * - `policy`: does it follow the host's `contracts`;
 * - `accessibility`: WCAG 2.2 and PowerPoint accessibility checker rules;
 * - `layout`: will it present as authored (fit, minimum size, image resolution, fonts);
 * - `content`: is anything left unfinished (placeholder text, empty slides, non-numeric chart cells).
 *
 * Only `format`, `references` and `policy` produce errors by default, so `valid` keeps meaning "correct OPF". The check is read-only, local and deterministic: it fetches nothing,
 * reads no clock and calls no model. It is lazy: `only: ['format']` runs the schema check and builds no layout.
 */

const SEVERITIES: readonly string[] = ['error', 'warning', 'info'];
const OPTION_KEYS = ['only', 'ignore', 'severity', 'ignorePaths', 'catalogs', 'contracts', 'thresholds', 'fonts', 'chartPalette', 'template', 'values', 'asOf', 'slideLinks'];

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export class OPFValidationError extends Error {
	/** The full report that failed. */
	readonly report: ValidationReport;
	/** The error-severity findings of the report. */
	readonly findings: Finding[];

	constructor(report: ValidationReport) {
		const errors = report.findings.filter((entry) => entry.severity === 'error');
		const first = errors[0];
		super(first ? `OPF validation failed at ${first.path || '/'}: ${first.message}` : 'OPF validation failed');
		this.name = 'OPFValidationError';
		this.report = report;
		this.findings = errors;
	}
}

interface Names {
	rules: Set<string>;
	categories: Set<ValidationCategory>;
}

interface Resolved {
	options: ValidateOptions;
	enabled(info: ValidationRuleInfo): boolean;
	/** True when the rule was switched off by name (`ignore`, or severity `off`) rather than left out by `only`. */
	off(info: ValidationRuleInfo): boolean;
	severity(info: ValidationRuleInfo): FindingSeverity | undefined;
	ignored(info: ValidationRuleInfo, path: string[]): boolean;
	thresholds: ValidationThresholds;
	chartPalette: readonly string[] | undefined;
}

function ruleFor(name: string, what: string): ValidationRuleInfo | ValidationCategory {
	if ((validationCategories as readonly string[]).includes(name)) return name as ValidationCategory;
	const found = findValidationRule(name);
	if (!found) throw new TypeError(`Unknown validation rule or category ${JSON.stringify(name)} in ${what}. Categories: ${validationCategories.join(', ')}. Rules: ${validationRules.map((info) => info.id).join(', ')}.`);
	return found;
}

function names(list: unknown, what: string): Names | undefined {
	if (list === undefined) return undefined;
	if (!Array.isArray(list) || !list.every((entry) => typeof entry === 'string')) throw new TypeError(`Validate ${what} must be an array of rule ids or category names.`);
	const result: Names = { rules: new Set(), categories: new Set() };
	for (const name of list) {
		const found = ruleFor(name, what);
		if (typeof found === 'string') result.categories.add(found);
		else result.rules.add(found.id);
	}
	return result;
}

function resolveOptions(options: ValidateOptions): Resolved {
	if (!isObject(options)) throw new TypeError('Validate options must be an object.');
	for (const key of Object.keys(options)) if (!OPTION_KEYS.includes(key)) throw new TypeError(`Unknown validate option ${JSON.stringify(key)}. Options: ${OPTION_KEYS.join(', ')}.`);
	checkDocumentOptions(options);
	const only = names(options.only, 'only');
	const ignore = names(options.ignore, 'ignore');
	const severity = new Map<string, FindingSeverity | 'off'>();
	if (options.severity !== undefined) {
		if (!isObject(options.severity)) throw new TypeError('Validate severity must map rule ids or category names to a severity or "off".');
		for (const [name, value] of Object.entries(options.severity)) {
			if (typeof value !== 'string' || (value !== 'off' && !SEVERITIES.includes(value))) throw new TypeError(`Validate severity for ${JSON.stringify(name)} must be error, warning, info or off.`);
			const found = ruleFor(name, 'severity');
			severity.set(typeof found === 'string' ? found : found.id, value as FindingSeverity | 'off');
		}
	}
	const ignorePaths: { match: (info: ValidationRuleInfo) => boolean; path: string[] }[] = [];
	if (options.ignorePaths !== undefined) {
		if (!Array.isArray(options.ignorePaths)) throw new TypeError('Validate ignorePaths must be an array of {rule, path}.');
		for (const entry of options.ignorePaths) {
			if (!isObject(entry) || typeof entry.rule !== 'string' || typeof entry.path !== 'string' || (entry.path !== '' && !entry.path.startsWith('/')))
				throw new TypeError('Each validate ignorePaths entry needs a rule id, category name or "*", and a JSON Pointer path.');
			const found = entry.rule === '*' ? '*' : ruleFor(entry.rule, 'ignorePaths');
			ignorePaths.push({
				match: (info) => found === '*' || (typeof found === 'string' ? found === info.category : found.id === info.id),
				path: splitPointer(entry.path),
			});
		}
	}
	const thresholds = { ...DEFAULT_VALIDATION_THRESHOLDS } as ValidationThresholds;
	if (options.thresholds !== undefined) {
		if (!isObject(options.thresholds)) throw new TypeError('Validate thresholds must be an object.');
		for (const [key, value] of Object.entries(options.thresholds)) {
			if (!(key in DEFAULT_VALIDATION_THRESHOLDS)) throw new TypeError(`Unknown validate threshold ${JSON.stringify(key)}. Thresholds: ${Object.keys(DEFAULT_VALIDATION_THRESHOLDS).join(', ')}.`);
			if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) throw new TypeError(`Validate threshold ${key} must be a positive number.`);
			(thresholds as unknown as Record<string, number>)[key] = value;
		}
	}
	if (options.fonts !== undefined) {
		if (!isObject(options.fonts)) throw new TypeError('Validate fonts must be a fonts object with a textMeasurement.');
		const measurement = options.fonts.textMeasurement;
		if (measurement !== undefined && typeof measurement !== 'function' && !isObject(measurement)) throw new TypeError('Validate fonts.textMeasurement must be a text measurement, or a function of the slide index.');
	}
	if (options.chartPalette !== undefined && (!Array.isArray(options.chartPalette) || !options.chartPalette.every((color) => typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color))))
		throw new TypeError('Validate chartPalette must be an array of #RRGGBB colors.');
	if (options.template !== undefined && typeof options.template !== 'boolean') throw new TypeError('Validate template must be true or false.');
	if (options.values !== undefined && !isObject(options.values)) throw new TypeError('Validate values must be an object keyed by variable id.');
	if (options.asOf !== undefined && parseInstant(options.asOf) === undefined) throw new TypeError('Validate asOf must be an ISO 8601 date (2026-11-25) or date-time (2026-11-25T09:30:00Z).');
	const level = (info: ValidationRuleInfo) => severity.get(info.id) ?? severity.get(info.category);
	const off = (info: ValidationRuleInfo) => level(info) === 'off' || !!ignore?.rules.has(info.id) || !!ignore?.categories.has(info.category);
	return {
		options,
		off,
		enabled: (info) => !off(info) && (!only || only.rules.has(info.id) || only.categories.has(info.category)),
		severity: (info) => {
			const value = level(info);
			return value === 'off' ? undefined : value;
		},
		ignored: (info, path) => ignorePaths.some((entry) => entry.match(info) && entry.path.every((part, index) => path[index] === part)),
		thresholds,
		chartPalette: options.chartPalette,
	};
}

const order = new Map(validationRules.map((info, index) => [info.id, index]));
/** The rules that report an embedded record's own errors (check-document's recordRuleId). */
const STALE_RECORD_RULES = new Set(['opf/catalog-record', 'opf/layout-template', 'opf/layout-region']);
const categoryOrder = (category: string) => {
	const index = (validationCategories as readonly string[]).indexOf(category);
	return index < 0 ? validationCategories.length : index;
};

const auditInfos = ruleImplementations.flatMap((entry) => [entry.info, ...(entry.also ?? [])]);
const isLayoutRule = (info: ValidationRuleInfo) => info.category === 'layout' && info.cost === 'composition';

function slideOf(path: string): number | undefined {
	const match = /^\/slides\/(\d+)(?:\/|$)/.exec(path);
	return match ? Number(match[1]) : undefined;
}

function counts(findings: readonly Finding[]) {
	const result = { error: 0, warning: 0, info: 0 };
	for (const entry of findings) result[entry.severity]++;
	return result;
}

/** What each check did not do, in the report. Fixed facts of this checker; see docs/validate.md. */
const FIXED = { backgroundPixels: 'not-read', imageBytes: 'embedded-only', nativeExport: 'not-checked' } as const;

function syntaxReport(parsed: ParsedSource, run: Resolved): ValidationReport {
	const findings: Finding[] = [];
	for (const entry of parsed.syntax) {
		const info = findValidationRule(entry.ruleId);
		if (info && run.off(info)) continue;
		const severity = info ? run.severity(info) : undefined;
		findings.push(severity ? { ...entry, severity } : entry);
	}
	const checks: ValidationChecks = {
		syntax: 'checked',
		schema: 'not-run',
		references: 'not-run',
		policy: 'not-run',
		accessibility: 'not-run',
		content: 'not-run',
		layout: 'not-run',
		...FIXED,
	};
	const tally = counts(findings);
	return { valid: tally.error === 0, schemaValid: null, findings, counts: tally, checks };
}

function validateDocument(authored: unknown, run: Resolved, parsed?: ParsedSource, cache?: ValidationCompositionCache): ValidationReport {
	// A file written for a later version is checked as this version draws it; what that leaves out is reported below (file-version.ts).
	const { presentation: document, parts } = deckForThisVersion(authored);
	const engine = validateAgainstSchema(document, 'presentation', { template: run.options.template, values: run.options.values, ...(run.options.asOf !== undefined ? { asOf: run.options.asOf } : {}), ...(run.options.catalogs ? { catalogs: run.options.catalogs } : {}), ...(run.options.slideLinks !== undefined ? { slideLinks: run.options.slideLinks } : {}) });
	const unsupported = documentVersion(authored) === 'unsupported';
	const schemaValid = engine.errors.length === 0 && !unsupported;
	const slides = isObject(document) && Array.isArray(document.slides) ? document.slides : [];
	const auditWanted = auditInfos.some((info) => run.enabled(info));
	// A document the schema rejects is never audited. Say why instead of reporting nothing: its format errors are reported
	// whenever a rule that needed a valid document was asked for, unless the host switched them off.
	const explainFormat = !schemaValid && auditWanted;
	const enabledRule = (info: ValidationRuleInfo | undefined) => (info ? run.enabled(info) || (explainFormat && info.category === 'format' && !run.off(info)) : true);
	const findings: Finding[] = [];

	// format: the engine's errors and the coded warnings of every category (cheap; the schema check runs in any case).
	// Nothing else is worth saying about a file of a later line: its other faults are only that this version cannot read it.
	if (unsupported) findings.push(...fileVersionFindings(authored, []).filter((entry) => enabledRule(findValidationRule(entry.ruleId))));
	else findings.push(...engineFindings(document, engine, (ruleId) => enabledRule(findValidationRule(ruleId))));
	if (parts.length) findings.push(...fileVersionFindings(authored, parts).filter((entry) => enabledRule(findValidationRule(entry.ruleId))));
	if (enabledRule(findValidationRule('opf/variable-unfilled'))) findings.push(...variableFindings(document, engine, schemaValid));
	if (enabledRule(findValidationRule('opf/undeclared-catalog'))) findings.push(...undeclaredCatalogFindings(document));
	if (parsed) {
		findings.push(...parsed.duplicates.filter((entry) => enabledRule(findValidationRule(entry.ruleId))));
	}

	// references: a walk of the schema over the document; skipped unless a references rule is wanted.
	const referencesWanted = validationRules.some((info) => info.category === 'references' && run.enabled(info));
	if (referencesWanted) {
		findings.push(...referenceFindings(document, engine, run.options).filter((entry) => enabledRule(findValidationRule(entry.ruleId))));
	}

	// policy: the host's contracts.
	const contracts = run.options.contracts ?? [];
	const contractRule = findValidationRule('opf/contract');
	const policyRan = contracts.length > 0 && !!contractRule && enabledRule(contractRule);
	if (policyRan && contractRule) {
		findings.push(...contractFindings(document, contracts));
	}

	// accessibility, layout, content: only for a document that passes the format check; composition is built on first use.
	const auditRan = new Set<string>();
	if (schemaValid && auditWanted) {
		const doc = document as Rec;
		const context: ValidationContext = {
			document: doc,
			slides: buildSlides(doc, run.options, cache?.begin(doc, run.options)),
			thresholds: run.thresholds,
			options: run.options,
			chartPalette: run.chartPalette,
			report(info: ValidationRuleInfo, input: FindingInput): Finding {
				const severity = run.severity(info) ?? input.severity ?? info.severity;
				const entry: Finding = {
					ruleId: info.id,
					severity,
					category: info.category,
					scope: 'document',
					path: input.path,
					message: input.message,
					help: input.help,
					definition: ruleDocumentation(info.id),
					...(input.slide ? { slide: input.slide.index, ...(input.slide.id ? { slideId: input.slide.id } : {}) } : {}),
					...(input.measured ? { measured: input.measured } : {}),
					...(input.fixes?.length ? { fixes: input.fixes } : {}),
					...(input.suggestions ? { suggestions: input.suggestions } : {}),
				};
				if (run.enabled(info)) findings.push(entry);
				return entry;
			},
		};
		for (const entry of ruleImplementations) {
			const all = [entry.info, ...(entry.also ?? [])];
			if (!all.some((info) => run.enabled(info))) continue;
			for (const info of all) if (run.enabled(info)) auditRan.add(info.id);
			entry.run(context);
		}
	}

	// OPF 0.35: a record finding on an embedded copy of a built-in layout from before 0.35 names the cause and carries the fix that
	// takes the current record (stale-records.ts), once per copy: the one fix, since catalogs.default mirrors the built-in records.
	const staleCopies = new Map<string, { copy?: StaleLayoutCopy; fix?: FindingFix }>();
	const staleRepair = (entry: Finding) => {
		if (!STALE_RECORD_RULES.has(entry.ruleId) || entry.scope === 'context') return undefined;
		const match = /^\/catalogs\/([^/]+)\/layouts\/([^/]+)(?:\/|$)/.exec(entry.path);
		if (!match) return undefined;
		const [group, id] = [match[1]!, match[2]!].map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~')) as [string, string];
		let found = staleCopies.get(`${group}/${id}`);
		if (!found) {
			const copy = staleLayoutCopy(document, group, id, run.options);
			const fix = copy ? staleCopyFix(document, copy, run.options) : undefined;
			found = copy ? { copy, ...(fix ? { fix } : {}) } : {};
			staleCopies.set(`${group}/${id}`, found);
		}
		return found.copy ? { cause: staleCopyCause(found.copy), fix: found.fix } : undefined;
	};

	// Finish: severity overrides, exceptions by path, slide numbers, source ranges, order.
	const finished: Finding[] = [];
	for (const entry of findings) {
		// What the drawn deck holds in the place of a newer part (an empty cell, a default) is no fault of the file.
		if (entry.ruleId !== 'opf/newer-version' && parts.some((part) => part.kind !== 'setting' && `${entry.path}/`.startsWith(`${part.path}/`))) continue;
		const info = findValidationRule(entry.ruleId);
		const override = info ? run.severity(info) : undefined;
		let next: Finding = override && override !== entry.severity ? { ...entry, severity: override } : entry;
		if (info && run.ignored(info, splitPointer(next.path))) continue;
		const index = slideOf(next.path);
		if (next.slide === undefined && index !== undefined && next.scope !== 'context') {
			const id = isObject(slides[index]) ? (slides[index] as Rec).id : undefined;
			next.slide = index;
			if (typeof id === 'string') next.slideId = id;
		}
		if (parsed && next.location === undefined && next.scope !== 'context') {
			const location = parsed.locate(next.path);
			if (location) next.location = location;
		}
		// OPF 0.35: a removed design key or region flow says what replaced it and carries the safe fix.
		const removed = next.scope !== 'context' ? removedKeyRepair(next, document, run.options) : undefined;
		if (removed) next = withRepair(next, removed);
		if (next.ruleId === 'opf/schema' && next.fixes === undefined && next.scope !== 'context' && !removed?.exclusive) {
			const fixes = schemaFixes(next, document);
			if (fixes.length) next.fixes = fixes;
		}
		const stale = staleRepair(next);
		// The message starts with the cause's first clause (what the copy is), so a reader of messages alone learns it.
		if (stale) next = { ...next, message: `${stale.cause.split('; ')[0]}: ${next.message}`, help: next.help ? `${stale.cause} ${next.help}` : stale.cause, ...(stale.fix ? { fixes: [stale.fix] } : {}) };
		finished.push(next);
	}
	finished.sort(
		(a, b) =>
			(a.slide ?? -1) - (b.slide ?? -1) ||
			categoryOrder(a.category) - categoryOrder(b.category) ||
			(order.get(a.ruleId) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.ruleId) ?? Number.MAX_SAFE_INTEGER),
	);

	const tally = counts(finished);
	const ranCategory = (category: ValidationCategory) => auditInfos.some((info) => info.category === category && auditRan.has(info.id));
	const layoutRan = auditInfos.some((info) => isLayoutRule(info) && auditRan.has(info.id));
	const checks: ValidationChecks = {
		syntax: parsed ? 'checked' : 'not-applicable',
		schema: 'checked',
		references: referencesWanted ? 'checked' : 'not-run',
		policy: policyRan ? 'checked' : 'not-run',
		accessibility: ranCategory('accessibility') ? 'checked' : 'not-run',
		content: ranCategory('content') ? 'checked' : 'not-run',
		layout: layoutRan || ranCategory('layout') ? (run.options.fonts?.textMeasurement !== undefined ? 'measured' : 'estimated') : 'not-run',
		...FIXED,
	};
	return {
		valid: tally.error === 0,
		schemaValid,
		findings: finished,
		counts: tally,
		checks,
		...(engine.template !== undefined ? { template: engine.template, unfilledVariables: engine.unfilledVariables } : {}),
	};
}

/**
 * Check a presentation. `input` is a parsed presentation (an object) or the text of one, which is read as strict JSON and nothing
 * else: syntax errors and duplicate keys come back with line and column, and findings carry the range of the value they are
 * about. YAML and Markdown go through `fromYaml` and `fromMarkdown`, which call this for you.
 *
 * Never throws for a bad document, only for bad options (a `TypeError` naming the unknown rule, threshold or option, so a
 * typo cannot silently disable a check).
 */
export function validate(input: unknown, options: ValidateOptions = {}): ValidationReport {
	return validateInput(input, options);
}

function validateInput(input: unknown, options: ValidateOptions, cache?: ValidationCompositionCache): ValidationReport {
	const run = resolveOptions(options);
	if (typeof input === 'string') {
		const parsed = parseSource(input);
		return parsed.syntax.length ? syntaxReport(parsed, run) : validateDocument(parsed.value, run, parsed, cache);
	}
	return validateDocument(input, run, undefined, cache);
}

export type { ValidationCacheInfo } from './validation-cache.js';

export interface ValidationPreparation { step(stop?: () => boolean): boolean }

export interface Validator {
	/** Same complete report as validate; only equivalent derived slide compositions can be reused. */
	validate(input: unknown, options?: ValidateOptions): ValidationReport;
	/**
	 * Compose the slides of a parsed document ahead of `validate`, in steps, so a long deck does not block a page: `step(stop)` works until
	 * `stop()` answers true (asked after each slide) and returns whether nothing is left. A `validate` of the same document with equal
	 * options then reuses the work. Preparing never reports or throws: `validate` does. A later `validate`, `prepare` or `clear` ends it.
	 */
	prepare(document: unknown, options?: ValidateOptions): ValidationPreparation;
	/** Invalidate after a host changes resources/measurement behavior behind an unchanged function identity. */
	clear(): void;
	/** Bounded logical retention, not engine-specific heap usage. */
	readonly cache: ValidationCacheInfo;
}

/**
 * A validator owned by one editing/review session. Every call runs the full selected checks and reconstructs findings,
 * fixes and source locations. Only detached, equivalent composition data is retained (the deck's slides, up to 2,000, within a logical
 * budget of 8 MiB that grows with the deck to at most 96 MiB, shared exact keys included); oversized/opaque inputs and failed compositions stay cold.
 *
 * Measurement callbacks and lazy catalog loaders must be deterministic until clear() (or their identity changes).
 * Call clear() after fonts/icons/diagram engines load or a callback's backing resources change. Plain validate is always cold.
 */
export function createValidator(): Validator {
	const cache = new ValidationCompositionCache();
	return {
		validate(input, options = {}) {
			try {
				const report = validateInput(input, options, cache);
				if (!report.schemaValid) cache.clear();
				return report;
			} catch (error) { cache.clear(); throw error; }
		},
		prepare(document, options = {}) {
			let left: ReturnType<typeof buildSlides> = [];
			try {
				if (isObject(document) && Array.isArray(document.slides)) {
					const run = resolveOptions(options), memo = cache.begin(document as Rec, run.options);
					if (memo) left = buildSlides(document as Rec, run.options, memo);
				}
			} catch { left = []; }
			const current = cache.generation;
			let next = 0;
			return {
				step(stop = () => false) {
					while (next < left.length && cache.generation === current) {
						try { void left[next]!.composition; } catch { /* validate reports it */ }
						next += 1;
						if (stop()) break;
					}
					return next >= left.length || cache.generation !== current;
				},
			};
		},
		clear: () => cache.clear(),
		get cache() { return cache.info; },
	};
}
/**
 * Throw `OPFValidationError` (carrying the `report`) unless `validate(value, options)` is valid; afterwards TypeScript
 * knows `value` is a `Presentation`. It takes a parsed value, not text. Pass `{ only: ['format'] }` for the cheap check.
 */
export function assertValid(value: unknown, options: ValidateOptions = {}): asserts value is Presentation {
	if (typeof value === 'string') throw new TypeError('assertValid takes a parsed presentation. Use validate(text) for JSON text.');
	// A document frozen whole (an editor's snapshot) that passed the format check passes it again.
	const formatOnly = options.only?.length === 1 && options.only[0] === 'format' && Object.keys(options).length === 1;
	if (formatOnly && typeof value === 'object' && value !== null && passedFormat.has(value)) return;
	const report = validate(value, options);
	if (!report.valid) throw new OPFValidationError(report);
	if (formatOnly && typeof value === 'object' && value !== null && isDeepFrozen(value)) passedFormat.add(value);
}
const passedFormat = new WeakSet<object>();

/** A finding with what replaced its removed key (removedKeyRepair): the help, the fixes and, for a slide's cell key, no near-miss names. */
function withRepair(finding: Finding, removed: NonNullable<ReturnType<typeof removedKeyRepair>>): Finding {
	const { suggestions, ...rest } = finding;
	return { ...(removed.dropSuggestions ? rest : { ...rest, ...(suggestions ? { suggestions } : {}) }), ...(removed.message ? { message: removed.message } : {}), help: removed.help, ...(removed.fixes.length ? { fixes: removed.fixes } : {}) };
}

/**
 * Check one published catalog record file (an audience, theme, layout, font scheme, chart type and so on) against its
 * companion schema, `$schema` and `id` included. The report has the same shape as `validate`'s; every finding is `format`.
 * A record a document embeds is checked by `validate`, keyed by its id and without `$schema`.
 */
export function validateCatalogRecord(kind: CatalogRecordKind, value: unknown): ValidationReport {
	const kinds = Object.keys(catalogSchemaNames);
	if (!kinds.includes(kind)) throw new TypeError(`Unknown catalog kind ${JSON.stringify(kind)}. Kinds: ${kinds.join(', ')}.`);
	const engine: SchemaCheckResult = validateAgainstSchema(value, kind);
	const findings: Finding[] = engine.errors.map((issue) => {
		const found = issueFinding(issue, issueRuleId(issue), engine.schemaName), removed = removedKeyRepair(found, value);
		return removed ? withRepair(found, removed) : found;
	});
	const tally = counts(findings);
	const checks: ValidationChecks = {
		syntax: 'not-applicable',
		schema: 'checked',
		references: 'not-run',
		policy: 'not-run',
		accessibility: 'not-run',
		content: 'not-run',
		layout: 'not-run',
		...FIXED,
	};
	return { valid: tally.error === 0, schemaValid: engine.valid, findings, counts: tally, checks };
}

export function assertValidCatalogRecord(kind: CatalogRecordKind, value: unknown): void {
	const report = validateCatalogRecord(kind, value);
	if (!report.valid) throw new OPFValidationError(report);
}
