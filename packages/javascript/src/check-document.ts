import { resolveFurnitureContent } from './design-hints.js';
import {
	catalogGroupDeclared,
	catalogGroupSource,
	registeredCatalog,
	catalogKinds,
	catalogRecords,
	catalogReferenceSites,
	checkCatalogsOption,
	parseReference,
	pointerPath,
	relatedName,
	resolveReference,
	removedLayoutAuto,
	renamedLayout,
	renamedLayoutChangesDrawing,
	renamedLayoutTitlePosition,
	unresolvedReference,
	writtenRecord,
	type CatalogKind,
	type CatalogOptions,
	type ResolvedReference,
} from './catalog-refs.js';
import { drawingProblem } from './drawing.js';
import { schemaEntries, schemas, type SchemaName } from './schemas.js';
import { recordIssues } from './record-validity.js';
import { catalogSchemaNames } from './catalog-schemas.js';
import { validateAgainstSchema, type SchemaCheckResult, type ValidationIssue } from './schema-check.js';
import { respellings, type ForeignObjectParams } from './union-errors.js';
import type { JsonPrimitive, JsonSchema } from './json.js';
import { validationDefinition } from './validation-definitions.js';
import { unusedReferenceWarnings } from './annotation-validation.js';
import { describeDurationRange, durationOutsideNarrative, durationRangeInverted, resolveNarrative, unknownBeatReferences } from './narrative-plan.js';
import { chartNumberFixesByCell, repairNumberFormatQuotes, suggestCellTypeFix, unusedDatasets, type ChartNumberFix } from './chart-data.js';
import { unknownCommentTargets } from './comments.js';
import { isRecord, pathFor, visitContentPayloads } from './content-walk.js';
import { ruleInfo } from './validation-rules.js';
import { chartShapeHelp, chartShapePatch, FOREIGN_CHART_KEYS } from './chart-shape.js';
import { splitPointer } from './rule-content.js';
import { PICTURE_SETTINGS, SHAPE_SETTINGS } from './format-moves.js';
import { blockSettings } from './block-settings.js';
import { schemaFields } from './schema-fields.js';
import { designTitleFieldOperations, droppedCopyOperations, staleCopyCause, staleCopyFix, staleCopyUsers, staleLayoutCopy } from './stale-records.js';
import { assetsLastPatch, embeddedData, moveToAssetsPatch } from './embedded-assets.js';
import { assetsAreLast } from './format.js';
import { documentIcons, iconIssue, unusedChips } from './icons.js';
import type { Finding, FindingSeverity, FindingSuggestion } from './generated/types/finding.js';
import { OPF_CORE_VERSION } from './generated/version.js';
import { FORMAT_VERSION, namedVersion, type NewerPart } from './file-version.js';
import { renamedKeyAt } from './renamed-keys.js';
import { letterSpacingDropped } from './text-letter-spacing.js';
import type { Contract, ValidateOptions } from './validation-types.js';

/**
 * The format, references and policy checks of `validate`: the schema and semantic issues of the engine as findings,
 * and the checks that need the document's schema walked (content references, assets, datasets, citations) or a host's
 * contracts. Internal module; `validator.ts` decides which of them run.
 */

const own = (value: object, key: string) => Object.hasOwn(value, key);
const object = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const primitive = (value: unknown): value is JsonPrimitive =>
	value === null ||
	typeof value === 'string' ||
	typeof value === 'boolean' ||
	(typeof value === 'number' && Number.isFinite(value));
export const pointer = (parts: readonly (string | number)[]) =>
	parts.length
		? '/' +
			parts
				.map((part) => String(part).replaceAll('~', '~0').replaceAll('/', '~1'))
				.join('/')
		: '';
export function parts(path: string): string[] {
	if (path === '') return [];
	if (!path.startsWith('/') || /~(?![01])/.test(path))
		throw new TypeError(`Invalid contract JSON Pointer: ${path}`);
	return path
		.slice(1)
		.split('/')
		.map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'));
}
function at(value: unknown, path: string): unknown {
	return parts(path).reduce<unknown>(
		(current, key) =>
			object(current) || Array.isArray(current)
				? own(current, key)
					? (current as Record<string, unknown>)[key]
					: undefined
				: undefined,
		value,
	);
}
/** Check the shape of the options only this module reads. Unknown option keys are rejected by `validate` itself. */
export function checkDocumentOptions(options: ValidateOptions) {
	checkCatalogsOption(options.catalogs, 'validate');
	if (options.contracts !== undefined && !Array.isArray(options.contracts))
		throw new TypeError('Validate contracts must be an array.');
	for (const contract of options.contracts ?? []) {
		if (
			!object(contract) ||
			Object.keys(contract).some(
				(key) =>
					![
						'path',
						'allowedValues',
						'severity',
						'message',
						'documentation',
					].includes(key),
			) ||
			typeof contract.path !== 'string' ||
			!Array.isArray(contract.allowedValues) ||
			!contract.allowedValues.every(primitive) ||
			(contract.severity !== undefined &&
				(typeof contract.severity !== 'string' ||
					!['error', 'warning', 'info'].includes(contract.severity))) ||
			(contract.message !== undefined &&
				typeof contract.message !== 'string') ||
			(contract.documentation !== undefined &&
				typeof contract.documentation !== 'string')
		)
			throw new TypeError(
				'Invalid contract: provide a path and primitive allowedValues, with optional severity, message and documentation.',
			);
		parts(contract.path);
	}
}

type FindingData = Omit<Finding, 'ruleId' | 'category' | 'severity' | 'scope'> & {
	severity?: FindingSeverity;
	scope?: Finding['scope'];
};
/** A finding of a registered rule: category and default severity come from the registry. */
export function finding(ruleId: string, data: FindingData): Finding {
	const info = ruleInfo(ruleId);
	const { severity, scope, ...rest } = data;
	return { ruleId, severity: severity ?? info.severity, category: info.category, scope: scope ?? 'document', ...rest };
}

/** The rule an engine issue reports under: its semantic code when it names one, else the schema rule. */
export const issueRuleId = (issue: ValidationIssue): string =>
	typeof issue.params.code === 'string' && issue.keyword === 'opf' ? `opf/${issue.params.code}` : 'opf/schema';

/** An engine issue as a finding: the path (an additional property is named), the exact schema definition, and what the schema allows. */
export function issueFinding(
	issue: ValidationIssue,
	ruleId = issueRuleId(issue),
	schemaName: SchemaName = 'presentation',
	prefix = '',
	scope: Finding['scope'] = 'document',
	severity?: FindingSeverity,
): Finding {
	const path =
			prefix +
			(issue.path === '/' ? '' : issue.path) +
			(issue.keyword === 'additionalProperties' &&
			typeof issue.params.additionalProperty === 'string'
				? pointer([issue.params.additionalProperty])
				: ''),
		entry = schemaEntries.find((entry) => entry.name === schemaName);
	if (!entry) throw new TypeError(`Unknown schema ${schemaName}`);
	const precise = validationDefinition(issue);
	const definition =
		precise?.uri ??
		(issue.keyword === 'opf'
			? 'packages/javascript/src/schema-check.ts'
			: issue.schemaPath.startsWith('#')
				? entry.schema.$id + issue.schemaPath
				: issue.schemaPath);
	const lookup = [
		'opf',
		'schema',
		precise?.schemaName ?? schemaName,
		precise?.pointer ??
			(issue.keyword !== 'opf' && issue.schemaPath.startsWith('#')
				? issue.schemaPath.slice(1)
				: ''),
	];
	let help =
		'Inspect this schema constraint and preserve unrelated content. Errors inside oneOf/anyOf branches may describe alternatives; retain the intended form.';
	if (issue.keyword === 'required' && issue.params.missingProperty === 'id' && /^\/(organization|speaker)(\/\d+)?$/.test(issue.path))
		help = `Add an "id" next to "name": organizations and speakers are found by id (speaker.organization, {{organization.<id>.name}}, the editor and the PPTX round trip), for example "id": "acme" (letters, digits, "-" and "_", unique in the deck).`;
	else if (issue.keyword === 'required') {
		// A union of forms that each require one field ("series" or "categories") names them all.
		const either = /^must have required property ('[^']+'(?:, '[^']+')* or '[^']+')$/.exec(issue.message)?.[1];
		help = either
			? `Add one of the required fields ${either.replaceAll("'", '"')} in this object, using the intended schema form.`
			: `Add the required ${JSON.stringify(issue.params.missingProperty)} field in this object, using the intended schema form.`;
	}
	else if (issue.keyword === 'additionalProperties')
		help = `Review ${JSON.stringify(issue.params.additionalProperty)} against this object's schema. Preserve custom metadata in document.extensions where appropriate; do not delete authored content to clear this error.`;
	else if (issue.keyword === 'enum') {
		// A short list is the fix: name the values. A long one (chart types, shape presets) stays in `suggestions`.
		const values = Array.isArray(issue.params.allowedValues) ? issue.params.allowedValues.filter(primitive) : [];
		help = values.length > 0 && values.length <= 12
			? `Use one of: ${values.map((value) => JSON.stringify(value)).join(', ')}.`
			: 'Choose one of this schema branch’s allowed values; inspect the other alternatives if the field uses another form.';
	} else if (issue.keyword === 'dependentRequired')
		help = `${JSON.stringify(issue.params.property)} only applies together with ${JSON.stringify(issue.params.missingProperty)}: add ${JSON.stringify(issue.params.missingProperty)}, or remove ${JSON.stringify(issue.params.property)}.`;
	else if (issue.keyword === 'opf') help = semanticHelp(issue);
	else if ((issue.keyword === 'oneOf' || issue.keyword === 'anyOf') && Array.isArray(issue.params.properties)) help = foreignObjectHelp(issue);
	const allowed = Array.isArray(issue.params.allowedValues)
		? issue.params.allowedValues.filter(primitive)
		: [];
	const nearest = issue.keyword === 'additionalProperties' ? nearestProperties(issue, entry.schema, precise?.pointer, precise?.schemaName) : [];
	// A layout word written as a physical side (a `left` region, a `right` footer zone): the fix is the logical word.
	const typedName = issue.keyword === 'additionalProperties' && typeof issue.params.additionalProperty === 'string' ? issue.params.additionalProperty : undefined;
	if (typedName !== undefined && nearest[0]?.value === logicalName(typedName) && nearest[0].value !== typedName)
		help = `Write ${JSON.stringify(nearest[0].value)}: layout words follow the deck's direction, so the sides are "start" and "end", not "left" and "right".`;
	else if (typedName !== undefined && typeof nearest[0]?.value === 'string' && nearest[0].value.startsWith(typedName))
		help = `Write ${JSON.stringify(nearest[0].value)} instead; ${JSON.stringify(typedName)} is not a field of this object.`;
	else if (typedName !== undefined && typeof nearest[0]?.value === 'string')
		help = `Did you mean ${JSON.stringify(nearest[0].value)}? ${JSON.stringify(typedName)} is not a field of this object. To keep custom metadata, put it in extensions; do not delete authored content to clear this error.`;
	// No close known key means this is not a typo: a later release may define the key. A released validator cannot know what
	// a later release adds, so it says only its own version (also as data, validation.params.validatorVersion).
	const setting = typedName === undefined ? undefined : settingHelp(typedName, splitPointer(path));
	if (setting) help = setting;
	const unknownKey = typedName !== undefined && !setting && nearest.length === 0 && renamedKeyAt(splitPointer(path)) === undefined;
	if (unknownKey) help = `${help} This validator is OPF ${OPF_CORE_VERSION}; a later OPF release may define ${JSON.stringify(typedName)}.`;
	return finding(ruleId, {
		...(severity ? { severity } : {}),
		path,
		scope,
		message: issue.message,
		help,
		definition,
		lookup,
		validation: unknownKey ? { ...issue, params: { ...issue.params, validatorVersion: OPF_CORE_VERSION } } : issue,
		...(allowed.length
			? {
					suggestions: allowed.map((value) => ({
						value,
						label: String(value),
						origin: 'schema' as const,
						definition,
					})),
				}
			: nearest.length
				? { suggestions: nearest }
				: {}),
	});
}

/**
 * The help of an object written in a shape this place does not take (union-errors.ts, `ForeignObjectParams`): the forms it may take,
 * and, when its fields are those of another content kind, that kind's own field.
 */
function foreignObjectHelp(issue: ValidationIssue): string {
	const params = issue.params as unknown as ForeignObjectParams;
	// The forms themselves ride along as validation.alternatives (the CLI prints them as "other forms").
	const many = params.alsoAt?.length ? 'each entry' : 'it';
	if (params.belongsTo?.length) {
		const kinds = params.belongsTo.map((kind) => `"${kind}"`).join(' or ');
		return `To show these as ${kinds}, give each its own block whose ${kinds} holds these fields; to keep ${many} here, rewrite ${many} in one of the forms this place takes. Keep the authored content.`;
	}
	return `Rewrite ${many} in one of the forms this place takes, moving the authored content into the fields that form has; do not delete it to clear this error.`;
}

/** The help of a shape's or a picture's setting written on a slide, a block or an overlay entry; undefined for any other key. */
function settingHelp(key: string, segments: readonly string[]): string | undefined {
	const owner = segments.at(-2) ?? '', list = segments.at(-3);
	if (!/^\d+$/.test(owner) || (list !== 'blocks' && list !== 'shapes' && list !== 'slides')) return undefined;
	const shape = SHAPE_SETTINGS.includes(key), picture = PICTURE_SETTINGS.includes(key) && key !== 'decorative';
	if (!shape && !picture) return undefined;
	const name = JSON.stringify(key), inShape = `inside "shape", { "shape": { "name": "rectangle", ${name}: ... } }`, inImage = `inside "image", { "image": { "src": "...", ${name}: ... } }`;
	const [what, where] = shape && picture ? ['a shape or a picture', `${inShape}, or ${inImage}`] : shape ? ['a shape', inShape] : ['a picture', inImage];
	return `${name} is a setting of ${what}: write it ${where}. It has no meaning on another kind of content.`;
}

/** The most near-miss names a "did you mean" offers. */
const NEAREST_PROPERTIES = 3;
/** A key with `left` and `right` read as the logical sides: `left` is `start`, `top:center+right` is `top:center+end`. */
const logicalName = (name: string): string => name.split(':').map((part) => part.split('+').map((word) => (word === 'left' ? 'start' : word === 'right' ? 'end' : word)).join('+')).join(':');

/**
 * Did-you-mean for an unknown property (`additionalProperties`): the properties the same object's schema declares that the typed
 * name plausibly respells (`respellings`: within edit distance 2, 1 for a name of three characters or fewer, and related by the
 * `relatedName` rule unknown catalog ids use, so `label` does not suggest `level`), nearest first, at most three. Two exact readings come before those: the same key with `left` and `right` as the
 * logical `start` and `end` (a region or a header or footer zone), and the one declared name the typed name abbreviates (`lang` for
 * `language`; three characters or more). A suggestion is a name the schema has, never a rewrite of authored content.
 */
function nearestProperties(issue: ValidationIssue, fallbackRoot: JsonSchema, pointerToKeyword: string | undefined, schemaName: SchemaName | undefined): FindingSuggestion[] {
	const typed = issue.params.additionalProperty;
	if (typeof typed !== 'string' || pointerToKeyword === undefined) return [];
	const rootEntry = schemaEntries.find((entry) => entry.name === schemaName);
	let node: unknown = rootEntry?.schema ?? fallbackRoot;
	const base = pointerToKeyword.split('/').slice(0, -1);
	for (const token of base.slice(1)) {
		// A branch of a union is an array entry (`oneOf/1`): the object form of a text run, of a caption.
		if (Array.isArray(node)) node = /^\d+$/.test(token) ? node[Number(token)] : undefined;
		else if (isRecord(node)) node = node[token.replaceAll('~1', '/').replaceAll('~0', '~')];
		else return [];
	}
	if (!isRecord(node) || !isRecord(node.properties)) return [];
	const root = (rootEntry?.schema ?? fallbackRoot) as JsonSchema,
		lower = typed.toLowerCase();
	const declared = Object.keys(node.properties),
		logical = logicalName(typed),
		longer = typed.length >= 3 ? declared.filter((name) => name !== typed && name.toLowerCase().startsWith(lower)) : [],
		exact = logical !== typed && declared.includes(logical) ? [logical] : longer.length === 1 ? longer : [];
	const near = respellings(typed, declared).filter((name) => !exact.includes(name));
	return [...exact, ...near]
		.slice(0, NEAREST_PROPERTIES)
		.map((name) => ({
			value: name,
			label: name,
			origin: 'schema' as const,
			definition: `${String(root.$id)}#${base.join('/')}/properties/${name.replaceAll('~', '~0').replaceAll('/', '~1')}`,
		}));
}

/** A record's issue is opf/catalog-record, except the template rules of a layout (opf/layout-template, opf/layout-region). */
const recordRuleId = (issue: ValidationIssue): string => issue.keyword === 'opf' && (issue.params.code === 'layout-template' || issue.params.code === 'layout-region') ? `opf/${issue.params.code}` : 'opf/catalog-record';
/** `group/kind/id` of the embedded records that fail their companion schema. */
type InvalidRecords = Set<string>;
const recordKey = (group: string, kind: CatalogKind, id: string) => `${group}/${kind}/${id}`;
/** Every record the document embeds, checked against its companion schema (record-validity.ts: the test schema-fixes.ts shares, so a
 * layout "auto" that resolves only to an embedded record failing here is the removed layout in both). */
function embeddedRecordFindings(document: unknown, options: CatalogOptions, findings: Finding[]): InvalidRecords {
	const invalid: InvalidRecords = new Set();
	if (!object(document) || !object(document.catalogs)) return invalid;
	for (const [group, value] of Object.entries(document.catalogs)) {
		if (!object(value)) continue;
		// LH-14: an embedded icon set is checked against its companion schema, as a content record is.
		for (const [id, record] of Object.entries(object(value.iconSets) ? value.iconSets : {})) {
			if (object(record) && (Object.hasOwn(record, '$schema') || Object.hasOwn(record, 'id'))) continue;
			const validation = validateAgainstSchema(object(record) ? { $schema: schemas.iconSet.$id, id, ...record } : record, 'iconSets');
			for (const issue of validation.errors) findings.push(issueFinding(issue, 'opf/catalog-record', 'iconSet', pointer(['catalogs', group, 'iconSets', id]), 'document'));
		}
		for (const kind of catalogKinds)
			for (const [id, record] of Object.entries(object(value[kind]) ? value[kind] : {})) {
				const path = pointer(['catalogs', group, kind, id]);
				if (object(record) && (Object.hasOwn(record, '$schema') || Object.hasOwn(record, 'id'))) continue; // the schema reports it
				const validation = recordIssues(kind, id, record);
				for (const issue of validation.errors) findings.push(issueFinding(issue, recordRuleId(issue), catalogSchemaNames[kind], path, 'document'));
				// embeddedRecordInvalid's test (the record is not skipped above, so it is exactly `!validation.valid`).
				if (!validation.valid) invalid.add(recordKey(group, kind, id));
				// A catalog group claims its records come from its source; a registered copy of that source that lacks one says otherwise.
				if (group === 'custom') continue;
				const source = catalogGroupSource(document, group, options);
				const registered = registeredCatalog(source, options);
				if (!registered || Object.hasOwn(registered[kind] ?? {}, id)) continue;
				findings.push(
					finding('opf/catalog-record-not-in-source', {
						path,
						message: `Record ${JSON.stringify(id)} is embedded under catalogs.${group}.${kind}, but the catalog registered for ${source} has no ${kind} record ${JSON.stringify(id)}; move it to catalogs.custom.`,
						help: `Move the record to catalogs.custom (and drop the ${group === 'default' ? '' : `${group}:`}prefix from its references), or use the id the catalog publishes. The embedded record still renders.`,
						definition: `${schemas.presentation.$id}#/$defs/Catalogs`,
						lookup: ['opf', 'catalog', kind],
					}),
				);
			}
	}
	return invalid;
}
function distance(a: string, b: string): number {
	// Bound suggestion scoring, not document validation; IDs still remain exact.
	a = a.slice(0, 128);
	b = b.slice(0, 128);
	let row = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 0; i < a.length; i++) {
		const next = [i + 1];
		for (let j = 0; j < b.length; j++)
			next.push(
				Math.min(
					(next[j] ?? Infinity) + 1,
					(row[j + 1] ?? Infinity) + 1,
					(row[j] ?? Infinity) + (a[i] === b[j] ? 0 : 1),
				),
			);
		row = next;
	}
	return row[b.length] ?? Math.max(a.length, b.length);
}


function chartNumberFixPaths(document: unknown): Map<string, ChartNumberFix> {
	const byCell = new Map<string, ChartNumberFix>();
	if (!isRecord(document) || !Array.isArray(document.slides)) return byCell;
	const payload = (node: Record<string, unknown>, path: string): void => {
		if (isRecord(node.chart))
			for (const [cell, fix] of chartNumberFixesByCell(node.chart, document, { path: pathFor(path, 'chart') })) byCell.set(cell, fix);
	};
	document.slides.forEach((slide, index) => {
		if (!isRecord(slide)) return;
		payload(slide, `/slides/${index}`);
		visitContentPayloads(slide, `/slides/${index}`, payload);
	});
	return byCell;
}

const HELP: Record<string, string> = {
	'chart-value-not-numeric':
		'Write chart values as numbers (or strict decimal strings such as "12.5" or "1e6"); put currency, percent and units in the column format ({ "name": "Revenue", "format": "$#,##0" }). The value is plotted as a gap.',
	'data-cell-type': 'Write the cell as the column declares (a number as a number, text as text, a date as a time label, a boolean as true or false), or change the column\'s `type` to what it holds. A mismatched cell is still read as it was before; nothing is drawn differently.',
	'metric-data-stale': "Write the computed number as the metric's value or delta (apply the fix), or change the data link so it computes what the slide says. Readers that do not compute draw the written number.",
	'metric-data-aggregate': 'Use an aggregate that fits the column (first, last or count work on any column), or link a column typed number.',
	'metric-data-empty': 'Check the filter and the field: no row meets the filter, or none of the cells is usable for the aggregate. The written value is shown until the link computes a number.',
	'metric-data-delta': "Give the change something to compare with: two rows for \"previous\", a baseline filter that meets a row, a comparison value other than 0 for a percent, or write the change in a column and use `field`. Until then, the written change is shown if there is one.",
	'metric-unit-repeated': "Drop the unit, or take the unit's text out of the number format: the unit is printed after the value, and the format already prints it.",
	'number-format-scale': 'Write the value in the unit you want to show (1.3 with `0.0"M"`), or show the number in a metric with the format `short`. Quote a comma that is text.',
	'metric-format-unscaled': 'Use `short` in place of the digits ("$short" draws $1.25M), or write the value in the unit the format prints (1.25 with "$0.00M"). A letter in a number format is text and does not scale the number.',
	'datasource-credentials': 'Remove the user, password, key or token from the data source and keep the secret in your own store; name the connection in `kind` or `extensions`. A data source never holds credentials.',
	'dataset-stale': "Take the data from its data source again and update `retrieved`, or change the data source's `refreshEvery` to how often the data really needs taking.",
	'chart-mapping-adapted': 'Choose a compatible chart type or mapping for the selected data. The message explains how the mapping or drawing was adapted.',
	'chart-bands-order': 'Write the bands in increasing order of their to values. Every engine draws them sorted.',
	'chart-bands-unsupported': 'Use a bar, column, line, area or bullet chart for bands, or remove the bands.',
	'metric-gauge-range': "Write the gauge's max above its min, and keep the value, the target and each band's to between them. A value outside the range still prints its real number; its arc stops at the end.",
	'metric-gauge-value': 'Give the metric a number value (a number, or a data link that computes one), or remove the gauge.',
	'chart-stock-series': 'Give the stock chart four value columns, open, high, low and close, or three, high, low and close, in that order (or name them in mapping.series), or choose another chart type.',
	'chart-map-unknown-place': 'Name a region of the map the chart draws: a US state or its postal code, or a country or its ISO 3166-1 alpha-2 code. A row whose place is not on the map is not drawn.',
	'chart-series-dropped': 'The chart type plots one series. Use a chart type that plots every series (column, bar, line), or one chart per series.',
	'chart-highlight-adapted': 'The highlight is adapted by every engine. Name a series or category the chart type can emphasize, or remove the entry.',
	'table-color-scale-no-data': 'Name columns that hold numbers, or remove the color scale. A cell is shaded only when its value is a finite number.',
	'table-color-scale-range': 'Pin min below max, and keep center between them, or leave the range to the data.',
	'slide-theme-dimensions': 'A PPTX has one slide size. Set design.dimensions on the deck, or give every slide the same theme dimensions.',
	'code-highlight-out-of-range': 'Marked lines count from 1 by line break in code.source. The entry marks nothing past the last line; change it to a line the code has, or remove it.',
	'code-highlight-range-reversed': 'Write the range with the smaller line number first, or remove it. A reversed range marks nothing.',
	'chart-option-adapted': 'Remove the option, or choose a chart type that can show it; every engine draws the adapted result.',
	'variable-unknown': "Declare the variable in the top-level variables map, or write '\\{{' for literal braces.",
	'variable-unknown-value': 'Remove the supplied value, or declare the variable it belongs to.',
	'variable-unused': 'Reference the variable as {{id}} or var:id where it belongs, or remove its declaration.',
	'variable-translation-duplicate': 'Remove one of the two keys: the language tag compares without regard to case, and the first in the document is the one drawn.',
	'variable-translation-unused': "Declare the language ('language' on the deck or a slide) that selects the translation, fix its tag, or remove it.",
	'variable-group-omitted': 'Give one of the variables a value to draw the group, make one of them required, or move the content that should always show out of the group.',
	'variable-reference-unknown': 'Declare the variable in the top-level variables map, or use another color.',
	'run-color-unrecognized': 'Use a #RRGGBB hex color, a color-scheme name or a var: reference to a declared color variable.',
	'numbering-start-ignored': "Add a 'numbering' field to the payload, or remove 'start'.",
	'anchor-ignored': "Remove the key the message names. A container's distribute wins over an anchor in the same direction: remove the anchor, or remove distribute to place the blocks together. A picture with placement bleeds to a slide edge, outside the cells anchor places blocks in. A shape block's anchor places the shape in its cell like a picture; when its box fills the cell there is no room to move it: give it a size or an aspectRatio, or place its text up or down inside the shape with verticalAlign.",
	'distribute-ignored': "Use mode column (without weights) or a single row to distribute the blocks, or remove distribute. To center a column's blocks up and down, use composition.anchor: { y: middle }.",
	'tracks-ignored': 'Put the blocks of each card in a group (a block with blocks) side by side in one row, or remove tracks.',
	'heading-gap-ignored': "Remove 'headingGap', or set it on the slide's own composition with the title over the body.",
	'slide-size-out-of-range': 'Use a custom widthInches and heightInches between 1 and 56, or a preset. PowerPoint stores the slide size in 914400 to 51206400 EMU per side.',
};

/**
 * The Chart.js / ECharts mistake (`categories`/`series`/`labels`/`datasets` and no `data`): the missing-`data` finding says what the
 * author should write, with their own values converted, and the additional-property findings that only repeat the same mistake are dropped.
 * Other unknown keys of the same chart stay reported.
 */
/** The fix for a semantic format error, from what it reports; the generic sentence where the message already says it all. */
function semanticHelp(issue: ValidationIssue): string {
	const params = issue.params ?? {}, field = typeof params.field === 'string' ? params.field : undefined, quoted = JSON.stringify(field);
	if (params.code === 'image-option-unsupported-payload' && field === 'shape' && params.type === 'image') return 'Write the outline inside the picture: { "image": { "src": "...", "shape": "ellipse" } }. A block is a shape or a picture, not both.';
	if (params.code === 'image-option-unsupported-payload' && field) return `Remove ${quoted}, or put it on an image block ({ "image": ... }); it has no meaning on another kind of content.`;
	if (params.code === 'shape-option-unsupported-payload' && field) return `Remove ${quoted}, or draw this as a shape: a shape block ({ "shape": ... } with no "image") or an overlay shape in the slide's "shapes".`;
	if (params.code === 'number-format-invalid') return "Write a pattern with a numeric part, such as \"0%\", \"0.0\", \"#,##0\" or \"$#,##0.00\", optionally followed by a negative and a zero section after \";\" (\"+0%;-0%\", \"0;(0);0\"; at most three, each with a numeric part). A negative section prints no minus of its own. There is no text section, color or condition. Text in quotes is printed as it is (\"0\\\"m\\\"\" in JSON prints 12m); to print a quote mark itself, put a backslash before it (\"0.0\\\\\\\"\" in JSON prints 12.0\"). opf fix escapes a quote that is not closed.";
	if (params.code === 'text-option-unsupported-payload' && field) return `Remove ${quoted}, or put it on a block with ${field === 'lineHeight' || field === 'paragraphSpacing' ? 'text ({ "text": ... })' : 'text or a list ({ "text": ... }, { "list": [...] })'}, or on a run of that text.`;
	if (params.code === 'chip-unsupported-payload') return 'Name the icon, or put its look on the list, metric or group whose icons it styles; a shape\'s icon has no chip (its color is "icon.color").';
	if (params.code === 'align-unsupported-payload') return 'Remove "align", or put it on a text, quote, metric, shape or group block. A list and bullets keep their bullets at the start edge: to center a short list of lines, write them as one-line text blocks in a group with "align" (one text block of several lines draws its first line as a lead line).';
	if (params.code === 'run-align-ignored' && params.container === 'table cell') return 'Align a table cell with style.align on the cell (or on its column); a run\'s align does not apply in a table.';
	if (params.code === 'run-align-ignored') return 'Remove the run\'s "align", or move the text into the text of a text block, a shape block or an overlay shape; a quote takes "align" on the quote block itself.';
	if (params.code === 'run-align-conflict') return 'Set "align" on the first run of the paragraph, or put a line break (\\n) before the run so it starts a paragraph of its own.';
	if (params.code === 'caption-unsupported-payload') return 'Put the caption on the image, chart, table, video, views, embed, model or diagram it describes, or write it as a text block of its own.';
	if (Array.isArray(params.incompatible) && params.incompatible.includes('bullets') && params.type === 'list') return 'For a list, write the entries under "list". To keep "bullets" (talking points, which belong to a text payload), remove "type" or write "type": "text".';
	return 'Resolve the reported structural conflict while preserving every content field. Preview the result after editing.';
}

/** The color names a background takes, for a did-you-mean. */
const BACKGROUND_COLORS: string[] = ['SlotOrRoleName', 'NamedColorName'].flatMap((name) => (schemas.presentation.$defs as Record<string, { enum?: string[] }>)[name]?.enum ?? []);
const BACKGROUND_KEYS = ['color', 'gradient', 'pattern', 'image'];
const BACKGROUND_HELP = `A background is a string (a color such as "light1", "accent1" or "#1E40AF", or an image source such as "asset:hero" or "./photo.jpg") or an object with one of ${BACKGROUND_KEYS.map((key) => JSON.stringify(key)).join(', ')}, for example { "color": "accent1", "opacity": 0.2 } or { "image": { "src": "./photo.jpg", "overlay": "dark1" } }.`;

/**
 * Mistakes whose schema errors say nothing about the fix, reworded at the value the author wrote:
 *  - a shape `fill` written as an object (`{ "type": "solid", "color": ... }`, or `{ "color": ... }` with nothing else): one finding
 *    that says a solid fill is the color itself, with the fix, instead of an error for every branch of the fill union;
 *  - a `background` no form accepts: the forms, instead of the names of schema definitions;
 *  - `type: "list"` beside `bullets`: the raw "missing list" goes, the semantic finding says what to write;
 *  - the `if` half of a failed `if`/`then` ("must match \"then\" schema"), which repeats the `then` error beside it.
 */
function collapseAuthoringShapes(document: unknown, findings: Finding[]): void {
	const valueAt = (path: string): unknown => {
		let node: unknown = document;
		for (const segment of splitPointer(path)) node = Array.isArray(node) ? node[Number(segment)] : isRecord(node) ? node[segment] : undefined;
		return node;
	};
	const schema = (entry: Finding | undefined): entry is Finding => entry?.ruleId === 'opf/schema';
	// 1. The fill of a shape.
	const fills = new Map<string, Finding>();
	for (const entry of findings) {
		if (!schema(entry)) continue;
		const at = /^(.*\/fill)(?:\/[^/]+)?$/.exec(entry.path)?.[1];
		// A table cell's `style.fill` is a color reference, not a shape fill; its finding stays the schema's own.
		if (!at || fills.has(at) || at.endsWith('/style/fill')) continue;
		const fill = valueAt(at);
		if (!isRecord(fill) || Object.hasOwn(fill, 'lighten') || Object.hasOwn(fill, 'darken')) continue;
		const solid = (fill.type === 'solid' || fill.type === undefined) && fill.color !== undefined && !Object.hasOwn(fill, 'gradient') && !Object.hasOwn(fill, 'pattern');
		const typed = (fill.type === 'gradient' && isRecord(fill.gradient)) || (fill.type === 'pattern' && isRecord(fill.pattern));
		if (!solid && !typed) continue;
		const color = typeof fill.color === 'string' ? JSON.stringify(fill.color) : '"accent1"';
		fills.set(at, {
			...entry,
			path: at,
			message: solid ? `A shape's solid fill is the color itself, not an object: write "fill": ${color}.` : `A shape's fill has no "type": write "fill": { ${JSON.stringify(fill.type)}: { ... } }.`,
			help: solid
				? `Write "fill": ${color}. A fill is "none", a color ("accent1", "#1E40AF", or { "color": "accent1", "lighten": 0.4 }), { "gradient": { ... } } or { "pattern": { ... } }.`
				: `Remove "type": a fill is told apart by its key, { "gradient": { ... } } or { "pattern": { ... } }.`,
			fixes: [solid && typeof fill.color === 'string'
				? { id: 'fill-color', title: `Write the fill as ${color}`, kind: 'patch' as const, safe: false, patch: [{ op: 'replace' as const, path: at, value: fill.color }] }
				: { id: 'fill-remove-type', title: 'Remove "type"', kind: 'patch' as const, safe: false, patch: [{ op: 'remove' as const, path: `${at}/type` }] }],
		});
	}
	if (fills.size) {
		const seen = new Set<string>();
		for (let index = 0; index < findings.length; index++) {
			const entry = findings[index];
			if (!schema(entry)) continue;
			const at = [...fills.keys()].find((path) => entry.path === path || entry.path.startsWith(`${path}/`));
			if (!at) continue;
			if (seen.has(at)) { findings.splice(index--, 1); continue; }
			seen.add(at);
			findings[index] = fills.get(at)!;
		}
	}
	// 2. A background no form accepts: an object with none of its keys, or with a `type` of the author's own beside one, a string that is no
	// color and no image source, or another value. Every branch of the union would report its own errors; one finding names the forms.
	const backgrounds = new Set<string>(), typedBackground = (background: unknown): background is Record<string, unknown> => isRecord(background) && typeof background.type === 'string' && !['theme', 'solid', 'gradient', 'pattern', 'image'].includes(background.type) && BACKGROUND_KEYS.some((key) => Object.hasOwn(background, key));
	for (const entry of findings) {
		if (!schema(entry)) continue;
		const at = /^((?:.*\/)?design\/background)(?:\/.*)?$/.exec(entry.path)?.[1];
		if (!at || backgrounds.has(at)) continue;
		const background = valueAt(at);
		if (isRecord(background) && !typedBackground(background) && BACKGROUND_KEYS.some((key) => Object.hasOwn(background, key))) continue;
		backgrounds.add(at);
	}
	for (const at of backgrounds) {
		const background = valueAt(at);
		const first = findings.findIndex((entry) => schema(entry) && (entry.path === at || entry.path.startsWith(`${at}/`)));
		const { fixes: _fixes, suggestions: _suggestions, ...kept } = findings[first]!;
		const typed = typedBackground(background), near = typeof background === 'string' ? respellings(background, BACKGROUND_COLORS).slice(0, NEAREST_PROPERTIES) : [];
		const one: Finding = {
			...kept,
			path: typed ? `${at}/type` : at,
			// It answers for the whole union, so that a background an earlier release wrote gets its rewrite.
			...(kept.validation ? { validation: { ...kept.validation, path: typed ? `${at}/type` : at, ...(typed ? {} : { keyword: 'anyOf' }) } } : {}),
			message: typed ? 'A background has no "type": the key it holds (color, gradient, pattern or image) says what it is.' : isRecord(background) ? 'A background object needs a color, gradient, pattern or image.' : typeof background === 'string' ? `${JSON.stringify(background)} is not a color or an image source.` : 'This is not a background OPF can read.',
			help: near.length ? `Did you mean ${near.map((name) => JSON.stringify(name)).join(' or ')}? ${BACKGROUND_HELP}` : BACKGROUND_HELP,
			...(typed ? { fixes: [{ id: 'background-remove-type', title: 'Remove "type"', kind: 'patch' as const, safe: false, patch: [{ op: 'remove' as const, path: `${at}/type` }] }] } : {}),
			...(near.length ? { suggestions: near.map((name) => ({ value: name, label: name, origin: 'schema' as const })) } : {}),
		};
		for (let index = findings.length - 1; index >= 0; index--) { const entry = findings[index]; if (schema(entry) && (entry.path === at || entry.path.startsWith(`${at}/`))) findings.splice(index, 1); }
		findings.splice(first, 0, one);
	}
	// 3. The `if` half of a failed if/then.
	for (let index = findings.length - 1; index >= 0; index--) {
		const entry = findings[index];
		if (!schema(entry) || entry.validation?.keyword !== 'if') continue;
		const stem = entry.validation.schemaPath.replace(/if$/, '');
		if (findings.some((other) => other !== entry && schema(other) && other.path.startsWith(entry.path) && typeof other.validation?.schemaPath === 'string' && (other.validation.schemaPath.startsWith(`${stem}then`) || other.validation.schemaPath.startsWith(`${stem}else`)))) findings.splice(index, 1);
	}
	// A corner radius beside an outline that takes none (SurfaceRadiusRule): the union of the outline's two forms would report both.
	for (let index = findings.length - 1; index >= 0; index--) {
		const entry = findings[index];
		if (!schema(entry) || !/\/(?:card|surface)\/shape(?:\/name)?$/.test(entry.path) || !['const', 'not', 'anyOf'].includes(entry.validation?.keyword ?? '')) continue;
		const at = entry.path.replace(/\/name$/, ''), style = valueAt(at.slice(0, -'/shape'.length));
		if (!isRecord(style) || style.radius === undefined) continue;
		if (findings.some((other, place) => place < index && schema(other) && other.path.startsWith(at))) { findings.splice(index, 1); continue; }
		const adjusted = isRecord(style.shape) && style.shape.adjust !== undefined;
		findings[index] = {
			...entry,
			path: at,
			message: adjusted ? 'radius and adjust both set the corner.' : 'radius rounds the corners of a roundedRectangle, and this shape is another.',
			help: adjusted ? 'Keep radius (reference pixels, the same corner on every size) or the shape\'s adjust (a fraction of the shorter side), not both.' : 'Remove radius, or write "shape": "roundedRectangle" (or no shape).',
		};
	}
	// 4. A 0.33 anchored overlay size in pixels above the schema's maximum of 8 (and up to 1280, the `widthPx` maximum, so the rename stays
	// valid): the error says what the value most likely is and carries the rename opf/shape-anchor-size-unit offers below 8.
	for (const [index, entry] of findings.entries()) {
		if (!schema(entry) || entry.validation?.keyword !== 'maximum') continue;
		const match = /^(\/slides\/\d+\/shapes\/\d+\/at)\/(width|height)$/.exec(entry.path);
		const at = match?.[1] ? valueAt(match[1]) : undefined, key = match?.[2], size = key && isRecord(at) ? at[key] : undefined;
		if (!key || !isRecord(at) || typeof size !== 'number' || !(size > 8 && size <= 1280) || Object.hasOwn(at, `${key}Px`)) continue;
		const px = `${key}Px`;
		findings[index] = {
			...entry,
			message: `at.${key} is ${size}, but it is a fraction of the block, at most 8: did you mean "${px}"?`,
			help: `Did you mean "${px}"? "${key}" is a fraction of the block (1 is its own size, up to 8); a size in pixels is "${px}". A 0.33 deck wrote pixels under "${key}".`,
			fixes: [{ id: 'rename', title: `Rename ${key} to ${px}`, kind: 'patch' as const, safe: false, patch: [{ op: 'move' as const, from: entry.path, path: `${entry.path}Px` }] }],
		};
	}
	// The missing `list` of a `type: "list"` that carries `bullets`: the semantic finding beside it says what to write.
	for (let index = findings.length - 1; index >= 0; index--) {
		const entry = findings[index];
		if (!schema(entry) || entry.validation?.keyword !== 'required' || entry.validation.params.missingProperty !== 'list') continue;
		const payload = valueAt(entry.path);
		if (isRecord(payload) && payload.type === 'list' && Object.hasOwn(payload, 'bullets')) findings.splice(index, 1);
	}
	// An option on the wrong kind of block. The schema states the rule (ContentPayload dependentSchemas) so that any JSON Schema tool
	// knows it; here the format check has already reported it at the option itself, with what to do, so the raw copy goes.
	// FR-21: `size` beside `placement` or `portrait` is the `not` of the size's dependent schema, reported at the size.
	const OPTION_RULES = ['opf/image-option-unsupported-payload', 'opf/shape-option-unsupported-payload', 'opf/caption-unsupported-payload', 'opf/image-placement-invalid', 'opf/text-option-unsupported-payload', 'opf/chip-unsupported-payload', 'opf/align-unsupported-payload'];
	// The raw copy is a missing kind key at the block ('image', 'shape' or 'path', a captionable payload, FR-12's list, metric or group of a
	// `chip`, or a block that takes 'align'), or the `not` of "a shape with
	// no image". After the union errors are reduced nothing in a finding names the definition it came from, so the wording is the test.
	// OPF 0.38: an `icon` with no name on another block fails the `then` of its `if` (IconLookBlockOption), so the `if` half goes too.
	const optionDefinition = (entry: Finding): boolean => entry.validation?.keyword === 'if' || (entry.validation?.keyword === 'required' && /^must have required property '(?:image|shape|path|chart|table|video|embed|diagram|list|bullets|text|metric|quote|blocks)'/.test(entry.message)) || (entry.validation?.keyword === 'not' && entry.message === 'must NOT be valid') || ((entry.validation?.keyword === 'anyOf' || entry.validation?.keyword === 'oneOf') && /must match a schema in anyOf|must match exactly one schema/.test(entry.message));
	for (let index = findings.length - 1; index >= 0; index--) {
		const entry = findings[index];
		if (!schema(entry) || !optionDefinition(entry)) continue;
		const prefix = `${entry.path}/`;
		if (findings.some((other) => other !== entry && other.path.startsWith(prefix) && !other.path.slice(prefix.length).includes('/') && OPTION_RULES.includes(other.ruleId))) findings.splice(index, 1);
		// A shape beside another kind of content is reported at the block as two kinds of content.
		else if (entry.validation?.keyword === 'not' && findings.some((other) => other !== entry && other.path === entry.path && Array.isArray(other.validation?.params?.inferredTypes))) findings.splice(index, 1);
	}
	// A block of a slide's blocks written as a bare string, number or list: the schema reports "must be object" and the raw "must NOT be
	// valid" of the payload's own rules. One finding says a block holds a content payload, with the text form.
	const payloadSlots = new Map<string, unknown>();
	for (const entry of findings) {
		if (!schema(entry) || payloadSlots.has(entry.path)) continue;
		if (!/^\/slides\/\d+\/blocks\/\d+$/.test(entry.path)) continue;
		const value = valueAt(entry.path);
		if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || Array.isArray(value)) payloadSlots.set(entry.path, value);
	}
	for (const [at, value] of payloadSlots) {
		const first = findings.findIndex((entry) => schema(entry) && entry.path === at);
		const text = typeof value === 'string';
		const write = text ? `{ "text": ${JSON.stringify(value)} }` : Array.isArray(value) ? '{ "list": [ ... ] } for a list, or { "blocks": [ ... ] } for several blocks' : '{ "text": "..." }';
		const { fixes: _fixes, suggestions: _suggestions, ...kept } = findings[first]!;
		const one: Finding = {
			...kept,
			message: `A block holds a content payload (an object), not ${text ? 'a bare string' : Array.isArray(value) ? 'a list' : 'a ' + typeof value}.`,
			help: `Write ${write}. A payload names its kind by its key: "text", "list" (a list), "image", "chart", "table", or "blocks" to stack several; see docs/dynamic-composition.md.`,
			...(text ? { fixes: [{ id: 'wrap-text', title: 'Write the string as { "text": ... }', kind: 'patch' as const, safe: false, patch: [{ op: 'replace' as const, path: at, value: { text: value } }] }] } : {}),
		};
		for (let index = findings.length - 1; index >= 0; index--) { const entry = findings[index]; if (schema(entry) && entry.path === at) findings.splice(index, 1); }
		findings.splice(first, 0, one);
	}
}

function collapseChartShape(document: unknown, findings: Finding[]): void {
	const chartAt = (path: string): unknown => {
		let node: unknown = document;
		for (const segment of splitPointer(path)) node = Array.isArray(node) ? node[Number(segment)] : isRecord(node) ? node[segment] : undefined;
		return node;
	};
	const collapsed = new Set<string>();
	for (const [index, entry] of findings.entries()) {
		if (entry.ruleId !== 'opf/schema' || entry.validation?.keyword !== 'required' || entry.validation.params.missingProperty !== 'data') continue;
		const chart = chartAt(entry.path);
		const hint = chartShapeHelp(chart);
		if (!hint) continue;
		const patch = chartShapePatch(chart, entry.path);
		findings[index] = {
			...entry,
			message: hint.message,
			help: hint.help,
			...(patch ? { fixes: [{ id: 'convert-chart-data', title: 'Convert to data: { columns, rows }', kind: 'patch' as const, safe: false, patch }] } : {}),
		};
		collapsed.add(entry.path);
	}
	if (!collapsed.size) return;
	for (let index = findings.length - 1; index >= 0; index--) {
		const entry = findings[index];
		if (entry?.ruleId !== 'opf/schema') continue;
		// The key itself, or what stands inside it: a chart's `series` holds looks since 0.40, so the schema reads the entries and refuses their values.
		if ([...collapsed].some((chart) => FOREIGN_CHART_KEYS.some((key) => entry.path === `${chart}/${key}` || entry.path.startsWith(`${chart}/${key}/`)))) findings.splice(index, 1);
	}
}

/**
 * The engine's issues as findings. Errors are `format` findings (the schema rule, or the semantic rule that names its
 * code); warnings that name a code (data, chart options, variables, numbering, colors) are findings of that rule.
 * The catalog-id warnings are left to `referenceFindings`, which resolves them against the full local context.
 * `enabled` lets a caller skip work for a rule it will not report.
 */
export function engineFindings(document: unknown, engine: SchemaCheckResult, enabled: (ruleId: string) => boolean): Finding[] {
	const findings: Finding[] = [];
	for (const issue of engine.errors) {
		const ruleId = issueRuleId(issue);
		if (!enabled(ruleId)) continue;
		const found = issueFinding(issue, ruleId);
		// FR-20: a quote that is not closed (or a backslash at the end) is read as a quote mark again, written `\"` (`\\`); safe, it prints what it printed before.
		const repaired = ruleId === 'opf/number-format-invalid' ? repairNumberFormatQuotes(at(document, issue.path)) : undefined;
		if (repaired !== undefined) found.fixes = [{ id: 'escape-format-quote', title: `Write the format as ${JSON.stringify(repaired)}`, kind: 'patch', safe: true, changesDrawing: true, patch: [{ op: 'replace', path: issue.path, value: repaired }] }];
		findings.push(found);
	}
	collapseChartShape(document, findings);
	collapseAuthoringShapes(document, findings);
	// RR-54: the migration fix of each chart value column whose text cells share one display style, by cell path.
	let numberFixes: Map<string, ChartNumberFix> | undefined;
	for (const issue of engine.warnings) {
		const code = issue.params.code;
		if (typeof code !== 'string') continue;
		const ruleId = `opf/${code}`;
		if (!enabled(ruleId)) continue;
		if (code === 'chart-value-not-numeric') {
			numberFixes ??= chartNumberFixPaths(document);
			const fix = numberFixes.get(issue.path);
			if (fix) {
				findings.push({
					...issueFinding(issue, ruleId, 'presentation', '', 'document', 'warning'),
					help: `Every text value of column ${JSON.stringify(fix.name)} is written in one display style. Store the numbers and give the column the format ${JSON.stringify(fix.format)}, which shows the same text: apply fixes[0] (core suggestChartNumberFix). Until then the value is plotted as a gap.`,
					fixes: [{ id: 'store-chart-numbers', title: `Store ${JSON.stringify(fix.name)} as numbers with the format ${JSON.stringify(fix.format)}`, kind: 'patch', safe: false, patch: fix.patches }],
				});
				continue;
			}
		}
		const found = issueFinding(issue, ruleId, 'presentation', '', 'document', code === 'variable-group-omitted' ? 'info' : 'warning');
		const help = HELP[code];
		if (help) found.help = help;
		if (code === 'data-cell-type') {
			// FR-05: the safe fix stores a cell in the type its column declares (a strict decimal string as a number, a number as text); it never changes the type.
			const fix = suggestCellTypeFix(document, issue.path, issue.params.aggregate === true);
			if (fix) found.fixes = [{ id: 'store-cell-type', title: fix.title, kind: 'patch', safe: true, patch: fix.patches }];
		}
		// FR-06: the safe fix of a metric whose written value or change differs from the one its data link computes.
		const metricFix = issue.params.fix as { title: string; patch: { op: 'add' | 'replace'; path: string; value: string | number }[] } | undefined;
		if (code === 'metric-data-stale' && metricFix) found.fixes = [{ id: 'update-metric-data', title: metricFix.title, kind: 'patch', safe: true, patch: metricFix.patch }];
		if (code === 'shape-anchor-size-unit') {
			const key = String(issue.params.key), px = `${key}Px`;
			found.help = `Did you mean "${px}"? "${key}" is a fraction of the block.`;
			found.fixes = [{ id: 'rename', title: `Rename ${key} to ${px}`, kind: 'patch', safe: false, patch: [{ op: 'move', from: found.path, path: `${found.path}Px` }] }];
		}
		findings.push(found);
	}
	return findings;
}

const VARIABLE_TOKEN = /\\\{\{|\{\{\s*([a-z][a-z0-9-]*)\s*(?:\|[^{}]*)?\}\}/g;

/**
 * `opf/variable-unfilled`. A required variable with no value is an error in a normal deck (the deck cannot be used until it is
 * filled, so every write command rejects it) and a warning in a template. A document that declares no content variables
 * is scanned for `{{token}}` text that nothing will ever fill, a warning; that scan reads the whole document, so it runs
 * only for a document that passes the schema.
 */
export function variableFindings(document: unknown, engine: SchemaCheckResult, schemaValid: boolean): Finding[] {
	const findings: Finding[] = [];
	if (engine.template === true) {
		for (const id of engine.unfilledVariables ?? [])
			findings.push(
				finding('opf/variable-unfilled', {
					path: pointer(['variables', id]),
					message: `Template variable ${JSON.stringify(id)} has no value.`,
					help: 'This document is a template: fill it with its values (opf fill, or resolveVariables) before using it as a deck.',
					severity: 'warning',
				}),
			);
		return findings;
	}
	for (const issue of engine.unfilled)
		findings.push(
			finding('opf/variable-unfilled', {
				path: issue.path,
				message: issue.message,
				help: 'Give the variable a value, fill the deck before use (opf fill, or resolveVariables), or mark the document as a template ("template": true).',
			}),
		);
	if (engine.template !== undefined || !schemaValid) return findings;
	const walk = (value: unknown, path: string[], depth: number) => {
		if (depth > 64) return;
		if (typeof value === 'string') {
			if (value.startsWith('data:') || !value.includes('{{')) return;
			for (const match of value.matchAll(VARIABLE_TOKEN))
				if (match[1])
					findings.push(
						finding('opf/variable-unfilled', {
							path: pointer(path),
							message: `Template variable ${JSON.stringify(match[0])} is still in the text.`,
							help: 'Declare the variable and fill it, or replace the token with the real value.',
							severity: 'warning',
						}),
					);
			return;
		}
		if (Array.isArray(value)) {
			value.forEach((entry, index) => {
				walk(entry, [...path, String(index)], depth + 1);
			});
			return;
		}
		if (value && typeof value === 'object')
			for (const [key, entry] of Object.entries(value)) {
				if (path.length === 0 && ['variables', 'extensions', 'catalogs', 'assets'].includes(key)) continue;
				walk(entry, [...path, key], depth + 1);
			}
	};
	walk(document, [], 0);
	return findings;
}

/**
 * What this version of OPF does with a file written for a later one: with no `parts`, the file is of a later line and is refused; else
 * one warning for each part the drawn deck leaves out or replaces (file-version.ts).
 */
export function fileVersionFindings(document: unknown, parts: readonly NewerPart[]): Finding[] {
	const version = String(namedVersion(document)),
		definition = `${schemas.presentation.$id}#/properties/opf`, lookup = ['opf', 'schema', 'presentation', '/properties/opf'];
	if (!parts.length)
		return [
			finding('opf/unsupported-version', {
				path: object(document) && document.opf === undefined ? '/$schema' : '/opf',
				message: `This file is written for OPF ${version}, and this tool reads OPF ${FORMAT_VERSION}.`,
				help: `Open the file with a tool for OPF ${version}: update @openpresentation/opf and the tools that use it. Do not lower "opf" to open the file; its content may mean something else here.`,
				definition,
				lookup,
			}),
		];
	const done = { setting: 'It is left out', value: 'It is left out, so the default applies', content: 'A labeled box is drawn in its place' };
	return parts.map(({ path, kind, name, value }) =>
		finding('opf/newer-version', {
			path,
			message: `${value === undefined ? '' : `The value ${JSON.stringify(value)} of `}${JSON.stringify(name)} is not part of OPF ${FORMAT_VERSION}, and this file is written for OPF ${version}. ${done[kind]}.`,
			help: `Use a tool for OPF ${version} to draw it. The file still holds this part, and saving the file keeps it.`,
			definition,
			lookup,
		}),
	);
}

/**
 * A `name:id` reference whose prefix names no group of the document's `catalogs` (format, error): it can never
 * resolve, whatever the host registers, so engines reject the document at their format check instead of drawing a
 * fallback. Needs only the document.
 */
export function undeclaredCatalogFindings(document: unknown): Finding[] {
	const findings: Finding[] = [];
	// One finding per reference path, however many ways the reference is reached.
	const reported = new Set<string>();
	for (const site of catalogReferenceSites(document)) {
		const parsed = parseReference(site.reference);
		if (parsed?.group === undefined || catalogGroupDeclared(document, parsed.group)) continue;
		const path = pointerPath(site.path);
		if (reported.has(path)) continue;
		reported.add(path);
		findings.push(
			finding('opf/undeclared-catalog', {
				path,
				message: `Reference ${JSON.stringify(site.reference)} names catalog group ${JSON.stringify(parsed.group)}, which the document does not declare, so it can never resolve.`,
				help: `Declare catalogs.${parsed.group} with the catalog's source (and embed the record), or write the reference without the prefix.`,
				definition: `${schemas.presentation.$id}#/$defs/CatalogReference`,
				lookup: ['opf', 'schema', 'presentation', '/$defs/CatalogReference'],
			}),
		);
	}
	return findings;
}

const KIND_PLURAL: Record<CatalogKind, string> = { layouts: 'layouts', themes: 'themes', colorSchemes: 'color schemes', fontSchemes: 'font schemes', narratives: 'narratives', audiences: 'audiences', purposes: 'purposes', tones: 'tones' };

const KIND_SINGULAR: Record<CatalogKind, string> = { layouts: 'layout', themes: 'theme', colorSchemes: 'color scheme', fontSchemes: 'font scheme', narratives: 'narrative', audiences: 'audience', purposes: 'purpose', tones: 'tone' };

/**
 * The records an unresolved reference may have meant: within the edit distance the schema's did-you-mean uses and a plausible respelling
 * (relatedName), so `two-colum` names `two-column` but `title` does not name `table`. `title` is a word of the format, not a respelling of
 * `tiles`.
 */
function nearMisses(reference: string, candidates: string[]): string[] {
	if (reference === 'title') return [];
	return candidates.filter((value) => distance(reference, value) <= Math.max(2, Math.floor(reference.length / 4)) && relatedName(reference, value));
}

/**
 * The start of an unresolved reference's help: "Did you mean 'two-column'?" when a record is a near miss (nearMisses), else that no
 * record is named like it and where the ids are listed. Empty when no catalog is registered, so there is nothing to name.
 */
function nearestRecords(kind: CatalogKind, reference: string, candidates: string[], registered: boolean): string {
	if (!registered) return '';
	const close = nearMisses(reference, candidates).slice(0, 3);
	const quote = (values: string[]) => values.map((value) => `'${value}'`).join(', ');
	if (close.length) return `Did you mean ${quote(close)}? `;
	const listed = `search_catalog (the OPF MCP server), opf catalog ${kind} and pptx.gallery list the ${KIND_PLURAL[kind]} that exist.`;
	return kind === 'layouts'
		? `No layout is named like '${reference}'. Without the layout key the slide composes automatically from its content; ${listed} `
		: `No ${KIND_SINGULAR[kind]} is named like '${reference}'; ${listed} `;
}

/**
 * OPF 0.40: a record whose chain of `extends` goes nowhere (opf/extends-chain), at the record's `extends` in the document, else at the
 * reference that uses a catalog's record. A base that is missing is an unresolved reference: the document's own records report theirs
 * where they write it, so only a catalog's record is reported here.
 */
function extendsFinding(document: unknown, found: ResolvedReference, path: string, options: CatalogOptions): Finding | undefined {
	const { chain, problem } = found.extends!;
	if (!problem) return undefined;
	const last = chain.at(-1)!, where = found.origin === 'document' ? pointer(['catalogs', found.group, found.kind, found.id, 'extends']) : path;
	const definition = `${schemas[catalogSchemaNames[found.kind]].$id}#/properties/extends`, lookup = ['opf', 'catalog', found.kind];
	if (problem.code === 'missing')
		return last.origin === 'document' ? undefined : finding('opf/unresolved-reference', {
			path: where,
			message: `${unresolvedReference(document, found.kind, problem.reference, path, options).message.replace(/; [^;]*$/, '')}; '${last.id}' builds on it, so only what '${last.id}' writes applies.`,
			help: `Register a catalog that has ${JSON.stringify(problem.reference)}, or embed it in the document.`,
			definition,
			lookup,
		});
	const noun = KIND_SINGULAR[found.kind], base = String(chain[0]!.record.extends);
	return finding('opf/extends-chain', {
		path: where,
		message: `${noun[0]!.toUpperCase()}${noun.slice(1)} '${found.id}' builds on '${base}', ${problem.code === 'cycle' ? `which leads back to a record of the same chain (${[...chain.map((entry) => `${entry.group}:${entry.id}`), problem.reference].join(' -> ')})` : 'more than eight records in all'}.`,
		help: `Name a record that does not build on this one. A bare id is looked for in the record's own group first: write 'default:${last.id}' to build on the default record of that name.`,
		definition,
		lookup,
	});
}

/** The unresolved content references, one finding each, with the nearest records as suggestions. */
function contentReferenceFindings(document: unknown, options: CatalogOptions, findings: Finding[]): void {
	const invalid = embeddedRecordFindings(document, options, findings);
	const registeredChecked = new Set<string>(), extendsChecked = new Set<string>();
	for (const site of catalogReferenceSites(document)) {
		const path = pointerPath(site.path);
		const parsed = parseReference(site.reference);
		// An undeclared prefix is the format error opf/undeclared-catalog (undeclaredCatalogFindings), never also unresolved.
		if (parsed?.group !== undefined && !catalogGroupDeclared(document, parsed.group)) continue;
		const found = resolveReference(document, site.kind, site.reference, { ...options, ...(site.group !== undefined ? { group: site.group } : {}) });
		if (found?.origin === 'host' && !registeredChecked.has(recordKey(found.group, site.kind, found.id))) {
			// A registered record the document uses is checked like an embedded one, once.
			registeredChecked.add(recordKey(found.group, site.kind, found.id));
			for (const issue of recordIssues(site.kind, found.id, writtenRecord(found)).errors)
				findings.push(issueFinding(issue, recordRuleId(issue), catalogSchemaNames[site.kind], pointer(['catalogs', found.group, site.kind, found.id]), 'context'));
		}
		if (found?.extends?.problem && !extendsChecked.has(recordKey(found.group, site.kind, found.id))) {
			extendsChecked.add(recordKey(found.group, site.kind, found.id));
			const issue = extendsFinding(document, found, path, options);
			if (issue) findings.push(issue);
		}
		if (found && !(found.origin === 'document' && invalid.has(recordKey(found.group, site.kind, found.id)))) continue;
		// The record is embedded but fails its schema: say so, never that it is not embedded (OPF 0.35: a copy of a built-in record from before 0.35).
		const embeddedInvalid = found?.origin === 'document' ? found : undefined;
		const stale = embeddedInvalid && site.kind === 'layouts' ? staleLayoutCopy(document, embeddedInvalid.group, embeddedInvalid.id, options) : undefined;
		const diagnostic = unresolvedReference(document, site.kind, site.reference, path, options);
		if (removedLayoutAuto(site.kind, site.reference)) {
			// The embedded record "auto" that fails the layout schema goes with the last slide that names it, when every slide that names it
			// names it as "auto" (a leftover of the removed layout, which nothing uses after the fix); a valid record stays (no finding here).
			const dropRecord = embeddedInvalid !== undefined && embeddedInvalid.id === 'auto' && lastLayoutAutoSite(document, embeddedInvalid.group, options, site.path);
			findings.push(
				finding('opf/unresolved-reference', {
					path,
					message: diagnostic.message,
					help: `OPF 0.35 removed layout "auto". Delete the layout key: a slide without one is composed automatically, which is what "auto" did.${dropRecord ? ` The fix also removes the embedded layout "auto" in catalogs.${embeddedInvalid.group}, which fails the layout schema and which no slide names after it.` : ''}`,
					definition: `${schemas.presentation.$id}#/$defs/Slide`,
					lookup: ['opf', 'catalog', site.kind],
					fixes: [
						{
							id: 'remove-layout-auto',
							title: dropRecord ? 'Delete layout (automatic composition) and the embedded layout record "auto"' : 'Delete layout (automatic composition)',
							kind: 'patch' as const,
							safe: true,
							patch: [{ op: 'remove' as const, path }, ...(dropRecord ? [{ op: 'remove' as const, path: pointer(['catalogs', embeddedInvalid.group, 'layouts', 'auto']) }] : [])],
						},
					],
				}),
			);
			continue;
		}
		const renamed = renamedLayout(site.kind, site.reference);
		if (renamed !== undefined) {
			// agenda-split is agenda with the title beside it: the fix also sets the slide's design.title.position, unless the slide sets one.
			const position = renamedLayoutTitlePosition(site.kind, site.reference);
			const slideAt = site.path.slice(0, -1);
			const slide = slideAt.reduce<unknown>((value, key) => (isRecord(value) || Array.isArray(value) ? (value as Record<string | number, unknown>)[key] : undefined), document) as Record<string, unknown> | undefined;
			const design = slide && typeof slide.design === 'object' && slide.design !== null && !Array.isArray(slide.design) ? (slide.design as Record<string, unknown>) : undefined;
			const setPosition = position !== undefined && (design?.title as Record<string, unknown> | undefined)?.position === undefined;
			const positionOp = !setPosition ? [] : designTitleFieldOperations(slideAt as (string | number)[], design, 'position', position);
			// The last slide on a copy of the removed layout drops the copy too (and embeds the replacement where the group embeds records).
			const dropCopy = stale?.renamed && staleCopyUsers(document, stale, options).length <= 1 ? droppedCopyOperations(document, stale) : [];
			const what = renamed.endsWith('vertical-process') ? '' : renamed.endsWith('agenda') ? ' with its title beside the list (design.title.position "start")' : ' (a short list as boxes joined by arrows, longer steps as numbered steps)';
			findings.push(
				finding('opf/unresolved-reference', {
					path,
					message: diagnostic.message,
					help: `OPF 0.35 removed layout "${site.reference}"; use "${renamed}", which draws the same content${what}.${position ? ` The fix sets the layout and${setPosition ? '' : ' leaves'} the slide's design.title.position${setPosition ? ` to "${position}"` : ' as the slide sets it'}.` : ''}`,
					definition: `${schemas.presentation.$id}#/$defs/Slide`,
					lookup: ['opf', 'catalog', site.kind],
					fixes: [{ id: 'rename-layout', title: setPosition ? `Use layout ${renamed} with the title beside it` : `Use layout ${renamed}`, kind: 'patch' as const, safe: true, ...(stale || renamedLayoutChangesDrawing(site.kind, site.reference) ? { changesDrawing: true } : {}), patch: [{ op: 'replace' as const, path, value: renamed }, ...positionOp, ...dropCopy] }],
				}),
			);
			continue;
		}
		if (embeddedInvalid) {
			const at = pointer(['catalogs', embeddedInvalid.group, site.kind, embeddedInvalid.id]);
			const fix = stale ? staleCopyFix(document, stale, options) : undefined;
			const noun = KIND_SINGULAR[site.kind];
			findings.push(
				finding('opf/unresolved-reference', {
					path,
					message: `${noun[0]!.toUpperCase()}${noun.slice(1)} '${site.reference}' is embedded in catalogs.${embeddedInvalid.group}, but the record fails the ${noun} schema: see the opf/catalog-record findings at ${at}.`,
					help: stale ? staleCopyCause(stale) : `Fix the record with the fixes of its findings at ${at}, then validate again.`,
					definition: `${schemas.presentation.$id}#/$defs/Catalogs`,
					lookup: ['opf', 'catalog', site.kind],
					...(fix ? { fixes: [fix] } : {}),
				}),
			);
			continue;
		}
		const records = catalogRecords(document, site.kind, options);
		// Only near misses are suggested (nearMisses): a nearest spelling that names another kind of slide is no help.
		const near = new Set(nearMisses(site.reference, records.map((entry) => entry.reference)));
		const suggestions = records
			.filter((entry) => near.has(entry.reference))
			.map((entry) => ({ value: entry.reference, label: typeof entry.record.name === 'string' ? entry.record.name : entry.reference, origin: entry.origin === 'host' ? 'registered' : 'document', definition: entry.origin === 'document' ? `document#${pointer(['catalogs', entry.group, site.kind, entry.id])}` : `${entry.source ?? 'context'}#/${site.kind}/${entry.id}` }))
			.sort((a, b) => distance(site.reference, a.value) - distance(site.reference, b.value) || (a.value < b.value ? -1 : a.value > b.value ? 1 : 0))
			.slice(0, 5);
		const suggested = suggestions.length > 0;
		findings.push(
			finding('opf/unresolved-reference', {
				path,
				message: diagnostic.message,
				help: `${nearestRecords(site.kind, site.reference, suggestions.map((entry) => entry.value), records.length > 0)}${
					!suggested && records.length
						? `To keep this id, embed the ${site.kind === 'layouts' ? 'layout ' : ''}record (embed(), or opf embed) or register the catalog that defines it.`
						: site.kind === 'layouts'
							? 'Embed the layout record (embed(), or opf embed), register the catalog that defines it, choose one of the suggested layouts, or remove the reference to compose the slide automatically.'
							: 'Embed the record (embed(), or opf embed), register the catalog that defines it, or choose one of the suggested records.'
				}`,
				definition: `${schemas.presentation.$id}#/$defs/Catalogs`,
				lookup: ['opf', 'catalog', site.kind],
				suggestions,
			}),
		);
	}
}

/** OPF 0.39: where embedded files stand. One finding for the document, whatever their number, with one fix that moves them all. */
function assetPlacementFindings(document: unknown): Finding[] {
	const findings: Finding[] = [];
	const embedded = embeddedData(document);
	const first = embedded[0];
	const definition = schemas.presentation.$id + '#/$defs/Assets', lookup = ['opf', 'schema', 'presentation', '/$defs/Assets'];
	if (first) {
		const count = embedded.length, length = embedded.reduce((sum, entry) => sum + entry.length, 0);
		findings.push(
			finding('opf/embedded-data-inline', {
				path: first.path,
				message: `${count === 1 ? 'An embedded file' : `${count} embedded files`} (${length} characters) ${count === 1 ? 'is' : 'are'} written where ${count === 1 ? 'it is' : 'they are'} used, not in assets.`,
				help: "Put each file in document.assets once, as the last key of the document, and name it 'asset:<id>' where it is used, so the slides stay readable. A link or a relative path is shorter still. Nothing about the drawing changes.",
				definition,
				lookup,
				fixes: [{ id: 'move-to-assets', title: count === 1 ? 'Move the embedded file to assets' : `Move the ${count} embedded files to assets`, kind: 'patch', safe: true, patch: moveToAssetsPatch(document) }],
			}),
		);
	}
	if (!assetsAreLast(document))
		findings.push(
			finding('opf/assets-not-last', {
				path: '/assets',
				message: 'assets is not the last key of the document.',
				help: 'Write assets after every other key, so the slides are what a person or a tool reads first. The order of the keys changes nothing in the drawing.',
				definition,
				lookup,
				fixes: [{ id: 'assets-last', title: 'Move assets to the end of the document', kind: 'patch', safe: true, patch: assetsLastPatch(document) }],
			}),
		);
	return findings;
}

/** Content references, assets, citations and datasets: everything the document points at, resolved without fetching anything. */
export function referenceFindings(document: unknown, engine: SchemaCheckResult, options: ValidateOptions): Finding[] {
	void engine;
	const findings: Finding[] = [];
	const catalogs = { catalogs: options.catalogs ?? [] };
	contentReferenceFindings(document, catalogs, findings);
	const assetValues =
		object(document) && object(document.assets) ? document.assets : {};
	for (const field of schemaFields(document, (text) => text.startsWith('asset:'))) {
		if (
			typeof field.value === 'string' &&
			field.value.startsWith('asset:') &&
			field.assetReference
		) {
			const id = field.value.slice(6);
			if (!own(assetValues, id))
				findings.push(
					finding('opf/asset-reference', {
						path: field.path,
						message: `Asset ${JSON.stringify(id)} is missing from the document registry.`,
						help: 'Supply the intended asset in document.assets or choose the correct existing asset ID. External files and URLs are not fetched or verified.',
						definition: schemas.presentation.$id + '#/$defs/Assets',
						lookup: ['opf', 'schema', 'presentation', '/$defs/Assets'],
						suggestions: Object.keys(assetValues)
							.sort(
								(a, b) =>
									distance(id, a) - distance(id, b) ||
									(a < b ? -1 : a > b ? 1 : 0),
							)
							.slice(0, 5)
							.map((id) => ({
								value: `asset:${id}`,
								label: id,
								origin: 'document',
								definition: `document#${pointer(['assets', id])}`,
							})),
					}),
				);
		}
	}
	findings.push(...assetPlacementFindings(document));
	for (const [id, value] of Object.entries(assetValues))
		for (const [version, svg] of Object.entries(object(value) && object(value.drawing) ? value.drawing : {})) {
			const problem = drawingProblem(svg);
			if (problem)
				findings.push(
					finding('opf/asset-drawing', {
						path: pointer(['assets', id, 'drawing', version]),
						message: `The ${version} drawing of asset ${JSON.stringify(id)} is not drawn. ${problem}`,
						help: "Write it as plain SVG: an svg element with viewBox \"0 0 width height\" that holds paths and rectangles, filled and stroked in scheme colors such as var(--accent1), with linear gradients in defs. Until then the asset's src is drawn.",
						definition: schemas.presentation.$id + '#/$defs/Asset',
						lookup: ['opf', 'schema', 'presentation', '/$defs/Asset'],
					}),
				);
		}
	const reportedCycles = new Set<string>();
	for (const id of Object.keys(assetValues)) {
		const chain: string[] = [],
			seenIds = new Set<string>();
		let current: string | undefined = id;
		while (current !== undefined && own(assetValues, current)) {
			if (seenIds.has(current)) {
				const cycle = chain.slice(chain.indexOf(current));
				if (!cycle.some((id) => reportedCycles.has(id))) {
					for (const id of cycle) reportedCycles.add(id);
					findings.push(
						finding('opf/asset-cycle', {
							path: pointer(['assets', current]),
							message: `Asset references form a cycle: ${[...cycle, current].map((id) => JSON.stringify(id)).join(' → ')}.`,
							help: 'Replace one link with the intended concrete source. Preserve the original asset metadata; no files or URLs were fetched.',
						}),
					);
				}
				break;
			}
			seenIds.add(current);
			chain.push(current);
			const value: unknown = assetValues[current],
				source = object(value) ? value.src : value;
			current =
				typeof source === 'string' && source.startsWith('asset:')
					? source.slice(6)
					: undefined;
		}
	}
	findings.push(...narrativeFindings(document, catalogs));
	// RR-34: a reference no run cites is advisory; cite it or remove it.
	for (const issue of unusedReferenceWarnings(document))
		findings.push(
			finding('opf/unused-reference', {
				path: issue.path,
				message: issue.message,
				help: "Cite the reference from a text, bullet or list item run ({ text, cite: id }) so it is listed in that slide's footnote area, or remove the entry. Nothing is drawn for an uncited reference.",
				definition: schemas.presentation.$id + '#/$defs/Reference',
				lookup: ['opf', 'schema', 'presentation', '/$defs/Reference'],
				validation: issue,
			}),
		);
	// FR-13: a run whose bold and fontWeight say two weights (bold true under 600, false from 600); the weight wins.
	for (const issue of runWeightBoldIssues(document))
		findings.push(
			finding('opf/run-weight-bold', {
				path: issue.path,
				message: `This run sets fontWeight ${issue.weight} and bold ${issue.bold}; the fontWeight wins and draws it ${issue.weight >= 600 ? 'bold' : 'not bold'}. Remove "bold", or set the fontWeight you want.`,
				help: "A run's fontWeight decides its face (bold true is weight 700). Remove bold, or set fontWeight alone.",
				definition: schemas.presentation.$id + '#/$defs/TextRun',
				lookup: ['opf', 'schema', 'presentation', '/$defs/TextRun'],
			}),
		);
	// FR-13: a text option with nothing to act on, and author letterSpacing the engines drop.
	for (const issue of textOptionIgnoredIssues(document))
		findings.push(
			finding('opf/text-option-ignored', {
				path: issue.path,
				message: issue.message,
				help: issue.help,
				definition: schemas.presentation.$id + '#/$defs/LetterSpacing',
				lookup: ['opf', 'schema', 'presentation', '/$defs/LetterSpacing'],
			}),
		);
	// FR-13: a design.tag size under the readability floor is drawn at the floor.
	for (const issue of tagSizeRaisedIssues(document))
		findings.push(
			finding('opf/tag-size-raised', {
				path: issue.path,
				message: `The tag's fontSize of ${issue.size} pt is under the readability floor of ${issue.floor} px (${Math.round(issue.floor * 75) / 100} pt), so the tag is drawn at the floor.`,
				help: `Set design.tag.fontSize to ${Math.round(issue.floor * 75) / 100} or more, or lower composition.minFontSize on the slide.`,
				definition: schemas.presentation.$id + '#/$defs/TagStyle',
				lookup: ['opf', 'schema', 'presentation', '/$defs/TagStyle'],
			}),
		);
	// FR-18: a design.header or design.footer size under the readability floor is drawn at the floor.
	for (const issue of headerFooterSizeRaisedIssues(document, options))
		findings.push(
			finding('opf/header-footer-size-raised', {
				path: issue.path,
				message: `The ${issue.kind}'s fontSize of ${issue.size} pt is under the readability floor of ${issue.floor} px (${Math.round(issue.floor * 75) / 100} pt), so the ${issue.kind} is drawn at the floor.`,
				help: `Set design.${issue.kind}.fontSize to ${Math.round(issue.floor * 75) / 100} or more, or lower composition.minFontSize on the slide.`,
				definition: schemas.presentation.$id + '#/$defs/HeaderFooterStyle',
				lookup: ['opf', 'schema', 'presentation', '/$defs/HeaderFooterStyle'],
			}),
		);
	// RR-54: a dataset no chart or table references is advisory; reference it or remove it.
	for (const id of unusedDatasets(document))
		findings.push(
			finding('opf/unused-dataset', {
				path: `/datasets/${id.replaceAll('~', '~0').replaceAll('/', '~1')}`,
				message: `Dataset ${JSON.stringify(id)} is never referenced; reference it from a chart or a table ("data": { "dataset": ${JSON.stringify(id)} }), or remove it.`,
				help: 'Reference the dataset from chart.data or table.data so it is drawn, or remove the entry. Nothing is drawn for an unreferenced dataset.',
				definition: schemas.presentation.$id + '#/$defs/Dataset',
				lookup: ['opf', 'schema', 'presentation', '/$defs/Dataset'],
			}),
		);
	// opf#1297: a comment whose block or slide is gone.
	for (const { pointer: path, kind, id, ids } of unknownCommentTargets(document))
		findings.push(
			finding('opf/comment-target-unknown', {
				path,
				message: `This comment is about the ${kind} ${JSON.stringify(id)}, which the document does not have.`,
				help: `Name the id of a ${kind} of this document, or remove '${kind}' to make it a comment on the whole deck.`,
				definition: schemas.presentation.$id + '#/$defs/Comment',
				lookup: ['opf', 'schema', 'presentation', '/$defs/Comment'],
				...(ids.length
					? { suggestions: ids.slice().sort((a, b) => distance(id, a) - distance(id, b) || (a < b ? -1 : a > b ? 1 : 0)).slice(0, 5).map((value) => ({ value, label: value, origin: 'document' as const, definition: `${schemas.presentation.$id}#/$defs/Comment` })) }
					: {}),
			}),
		);
	// LH-14: an icon that resolves nowhere (a set or name not found, with the nearest names) and an SVG that cannot be an icon. A registered
	// set the host has not loaded yet (ensureIcons) is not checked: the CLI, the MCP and the Node file API load the sets first.
	for (const { path, value } of documentIcons(document)) {
		const issue = iconIssue(document, value, catalogs);
		if (!issue) continue;
		const unknown = issue.code === 'icon-unknown';
		findings.push(
			finding(unknown ? 'opf/icon-unknown' : 'opf/icon-invalid', {
				path: pointerPath(path.split('.')),
				message: issue.message,
				help: unknown
					? `${issue.suggestions?.length ? `Did you mean ${issue.suggestions.slice(0, 3).map((name) => `'${name}'`).join(', ')}? ` : ''}Use an icon the set has (the MCP's search_icons finds names by keyword), add the name to the deck's icons, or remove the icon. Nothing else changes: the text is drawn without the chip.`
					: 'Give the icon SVG text with only shapes (path, circle, rect, line, polyline, polygon and groups), no script, event handler, external reference or raster, or remove the icon.',
				definition: `${schemas.presentation.$id}#/$defs/IconReference`,
				lookup: ['opf', 'schema', 'presentation', '/$defs/IconReference'],
				...(issue.suggestions?.length ? { suggestions: issue.suggestions.map((value) => ({ value, label: value, origin: 'registered' as const, definition: `${schemas.presentation.$id}#/$defs/IconReference` })) } : {}),
				...(issue.renamed ? { fixes: [{ id: 'icon-renamed', title: 'Use the new name', kind: 'patch' as const, safe: true, patch: [{ op: 'replace' as const, path: pointerPath(path.split('.')), value: issue.renamed }] }] } : {}),
			}),
		);
	}
	// FR-12: a list's, metric block's or group's nameless icon (a look) with no icon under it styles nothing.
	for (const path of unusedChips(document))
		findings.push(
			finding('opf/chip-unused', {
				path: pointerPath(path.split('.')),
				message: 'This icon look styles no icon: nothing under it has an icon.',
				help: 'Add an icon to the entries, the metric or the group the look should style, or remove it.',
				definition: `${schemas.presentation.$id}#/$defs/Icon`,
				lookup: ['opf', 'schema', 'presentation', '/$defs/Icon'],
			}),
		);
	return findings;
}

/** FA-02: the narrative is a pointer; check the slides' beat links and the target duration against the plan. */
function narrativeFindings(document: unknown, options: CatalogOptions): Finding[] {
	const findings: Finding[] = [];
	if (!object(document)) return findings;
	const narrative = resolveNarrative(document, options);
	if (narrative) {
		const id = String(document.narrative);
		const beatSuggestions = (beat: string): FindingSuggestion[] =>
			narrative.beats
				.slice()
				.sort((a, b) => distance(beat, a) - distance(beat, b) || (a < b ? -1 : a > b ? 1 : 0))
				.slice(0, 5)
				.map((value) => ({ value, label: value, origin: narrative.origin, definition: `narratives/${id}#/beats` }));
		for (const reference of unknownBeatReferences(document, narrative))
			findings.push(
				finding('opf/unknown-beat', {
					path: reference.path,
					message: `Slide ${reference.slide + 1} names beat ${JSON.stringify(reference.beat)}, which narrative ${JSON.stringify(id)} does not define.`,
					help: `Use one of the narrative's beat ids (${narrative.beats.join(', ')}), add the beat to the narrative record (a record the document embeds or defines in catalogs.custom.narratives), or remove the beat link. Nothing is drawn from a beat.`,
					definition: schemas.presentation.$id + '#/$defs/Slide/properties/beat',
					lookup: ['opf', 'catalog', 'narratives'],
					suggestions: beatSuggestions(reference.beat),
				}),
			);
		const outside = durationOutsideNarrative(document, narrative);
		if (outside)
			findings.push(
				finding('opf/duration-outside-narrative', {
					path: '/duration',
					message: `The target duration of ${outside.duration} minutes is outside the ${describeDurationRange(outside.range)} narrative ${JSON.stringify(id)} suits.`,
					help: 'Change the target duration, choose a narrative that suits it, or widen the range of an inline narrative record. The range describes the narrative, so nothing is drawn or exported differently.',
					definition: schemas.presentation.$id + '#/properties/duration',
					lookup: ['opf', 'catalog', 'narratives'],
				}),
			);
	}
	for (const [group, value] of Object.entries(object(document.catalogs) ? document.catalogs : {}))
		for (const [id, record] of Object.entries(object(value) && object(value.narratives) ? value.narratives : {})) {
			if (durationRangeInverted(record))
				findings.push(
					finding('opf/narrative-duration-range', {
						path: pointer(['catalogs', group, 'narratives', id, 'duration']),
						message: 'The narrative duration range has min greater than max.',
						help: 'Swap the bounds so min is the shortest and max the longest talk length, in minutes.',
						definition: schemas.narrative.$id + '#/properties/duration',
						lookup: ['opf', 'schema', 'narrative', '/properties/duration'],
					}),
				);
		}
	return findings;
}

/** Host policy: every field a contract names must hold one of its allowed values. */
export function contractFindings(document: unknown, contracts: readonly Contract[]): Finding[] {
	const findings: Finding[] = [];
	for (const [index, contract] of contracts.entries()) {
		const pattern = parts(contract.path),
			stack = [{ value: document, path: [] as string[], depth: 0 }];
		while (stack.length) {
			const entry = stack.pop();
			if (!entry) break;
			if (entry.depth === pattern.length) {
				if (
					contract.allowedValues.some((value) => Object.is(value, entry.value))
				)
					continue;
				const path = pointer(entry.path),
					definition = contract.documentation ?? `context#/contracts/${index}`,
					values = {
						path,
						value: JSON.stringify(entry.value),
						allowed: contract.allowedValues
							.map((value) => JSON.stringify(value))
							.join(', '),
						file: definition,
					};
				const message = (
					contract.message ??
					'This value is outside the allowed values for {{path}}.'
				).replace(
					/\{\{(path|value|allowed|file)\}\}/g,
					(_, key: keyof typeof values) => values[key] ?? '',
				);
				findings.push(
					finding('opf/contract', {
						severity: contract.severity ?? 'warning',
						path,
						message,
						help: `Use one of the configured values: ${values.allowed}. This is an explicit host policy; no source was changed.`,
						definition,
						suggestions: contract.allowedValues.map((value) => ({
							value,
							label: String(value),
							origin: 'contract',
							definition,
						})),
					}),
				);
			} else if (object(entry.value) || Array.isArray(entry.value)) {
				const key = pattern[entry.depth];
				for (const [name, value] of Object.entries(entry.value))
					if (key === '*' || key === name)
						stack.push({
							value,
							path: [...entry.path, name],
							depth: entry.depth + 1,
						});
			}
		}
	}
	return findings;
}

/**
 * Whether the slide site `last` is the last site that names the embedded layout "auto" of `group`, and every site that names that record
 * names it as the bare reference "auto" (so the fix of each of them leaves no slide on the record once the last one is applied).
 */
function lastLayoutAutoSite(document: unknown, group: string, options: CatalogOptions, last: readonly (string | number)[]): boolean {
	let latest: readonly (string | number)[] | undefined;
	for (const site of catalogReferenceSites(document)) {
		if (site.kind !== 'layouts') continue;
		const found = resolveReference(document, site.kind, site.reference, { ...options, ...(site.group !== undefined ? { group: site.group } : {}) });
		if (found?.origin !== 'document' || found.group !== group || found.id !== 'auto') continue;
		if (!removedLayoutAuto(site.kind, site.reference)) return false;
		latest = site.path;
	}
	return latest !== undefined && latest.length === last.length && latest.every((key, at) => key === last[at]);
}

/** FR-13: the keys of an overlay shape that set its text; without `text` they do nothing. */
const OVERLAY_TEXT_KEYS = ['fontWeight', 'letterSpacing', 'caps', 'lineHeight', 'paragraphSpacing'] as const;
/** FR-13: the characters of a text value (a string, runs, list entries with their descriptions), for the script test of letterSpacing. */
function plainText(value: unknown, depth = 0): string {
	if (typeof value === 'string') return value;
	if (depth > 8 || value === null || typeof value !== 'object') return '';
	if (Array.isArray(value)) return value.map((entry) => plainText(entry, depth + 1)).join(' ');
	const record = value as Record<string, unknown>;
	return `${plainText(record.text, depth + 1)} ${plainText(record.description, depth + 1)}`;
}
/**
 * FR-13: a text option with nothing to act on (opf/text-option-ignored): an overlay shape's text keys without `text`; a slide's own
 * design.tag on a slide without a tag; and author letterSpacing the engines drop, on stacked text (one letter a line) or on text of a script the
 * engine's own letterSpacing leaves alone (a joined script, whose joining it would break). Paths are JSON pointers.
 */
function textOptionIgnoredIssues(document: unknown): { path: string; message: string; help: string }[] {
	const issues: { path: string; message: string; help: string }[] = [];
	if (!document || typeof document !== 'object' || Array.isArray(document)) return issues;
	const slides = (document as Record<string, unknown>).slides;
	if (!Array.isArray(slides)) return issues;
	const empty = (value: unknown) => value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
	const visit = (value: unknown, path: string, depth: number): void => {
		if (depth > 64 || value === null || typeof value !== 'object') return;
		if (Array.isArray(value)) {
			value.forEach((entry, index) => {
				visit(entry, `${path}/${index}`, depth + 1);
			});
			return;
		}
		const record = value as Record<string, unknown>;
		if (typeof record.letterSpacing === 'number' && record.letterSpacing !== 0) {
			const text = plainText(record.text ?? record.list ?? record.bullets);
			if (blockSettings(record).textDirection === 'stacked' && !empty(record.text))
				issues.push({ path: `${path}/letterSpacing`, message: 'Stacked text sets one letter a line, so its letter spacing has nothing to space and is dropped.', help: 'Remove letterSpacing from the stacked text, or set the text horizontal.' });
			else if (letterSpacingDropped(text))
				issues.push({ path: `${path}/letterSpacing`, message: 'This text holds a joining script (Arabic and the like), whose joined letters letter spacing would pull apart, so its letterSpacing is dropped.', help: 'Remove letterSpacing from this text; the engines draw it with its own spacing.' });
		}
		for (const [key, entry] of Object.entries(record)) if (key !== 'extensions') visit(entry, `${path}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`, depth + 1);
	};
	slides.forEach((slide, index) => {
		if (!slide || typeof slide !== 'object' || Array.isArray(slide)) return;
		const own = slide as Record<string, unknown>, at = `/slides/${index}`;
		const design = own.design && typeof own.design === 'object' && !Array.isArray(own.design) ? (own.design as Record<string, unknown>) : undefined;
		// design.tag.letterSpacing (the slide's, else the deck's) over a tag in a joining script is dropped, as a run's is.
		const tagLook = (level: unknown) => (level && typeof level === 'object' && !Array.isArray(level) ? ((level as Record<string, unknown>).tag as Record<string, unknown> | undefined) : undefined);
		const slideLetterSpacing = tagLook(design)?.letterSpacing, deckLetterSpacing = tagLook((document as Record<string, unknown>).design)?.letterSpacing;
		const tagLetterSpacing = typeof slideLetterSpacing === 'number' ? slideLetterSpacing : deckLetterSpacing;
		if (typeof tagLetterSpacing === 'number' && tagLetterSpacing !== 0 && !empty(own.tag) && letterSpacingDropped(plainText(own.tag)))
			issues.push({ path: typeof slideLetterSpacing === 'number' ? `${at}/design/tag/letterSpacing` : `${at}/tag`, message: "This slide's tag is in a joining script (Arabic and the like), whose joined letters letter spacing would pull apart, so design.tag's letterSpacing is dropped on it.", help: "Set design.tag's letterSpacing to 0 on this slide; the engines draw this tag without it." });
		if (design?.tag !== undefined && empty(own.tag))
			issues.push({ path: `${at}/design/tag`, message: "This slide sets design.tag but has no tag, so the tag's look has nothing to apply to.", help: 'Add a tag to the slide, or remove its design.tag (set the deck-wide look in the deck\'s design.tag).' });
		if (Array.isArray(own.shapes))
			own.shapes.forEach((shape, shapeIndex) => {
				if (!shape || typeof shape !== 'object' || Array.isArray(shape)) return;
				const host = shape as Record<string, unknown>;
				if (host.connector !== undefined || !empty(host.text)) return;
				const outline = isRecord(host.shape) ? host.shape : {};
				const found = [...OVERLAY_TEXT_KEYS.filter((key) => host[key] !== undefined), ...['padding', 'textDirection', 'textCurve'].filter((key) => outline[key] !== undefined).map((key) => `shape/${key}`)], keys = found.map((key) => key.replace('/', '.'));
				if (keys.length)
					issues.push({ path: `${at}/shapes/${shapeIndex}/${found[0]}`, message: `This overlay shape has no text, so ${keys.join(', ')} ${keys.length === 1 ? 'does' : 'do'} nothing.`, help: `Give the shape text, or remove ${keys.join(', ')}.` });
			});
		visit(own.blocks, `${at}/blocks`, 0);
		visit(own.shapes, `${at}/shapes`, 0);
		for (const field of ['title', 'subtitle', 'tag', 'text', 'list', 'bullets', 'quote']) visit(own[field], `${at}/${field}`, 0);
	});
	return issues;
}
/**
 * FR-18: header or footer text drawn larger than its design.header.fontSize or design.footer.fontSize (opf/header-footer-size-raised): the
 * slide's or the deck's size, in points, under the readability floor (the slide's composition.minFontSize, 12 points by
 * default) on a slide that draws that header or footer. Reported once per object that sets the size.
 */
function headerFooterSizeRaisedIssues(document: unknown, options: CatalogOptions): { path: string; kind: 'header' | 'footer'; size: number; floor: number }[] {
	const issues: { path: string; kind: 'header' | 'footer'; size: number; floor: number }[] = [];
	if (!document || typeof document !== 'object' || Array.isArray(document)) return issues;
	const root = document as Record<string, unknown>, reported = new Set<string>();
	const objectOf = (value: unknown): Record<string, unknown> | undefined => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined);
	const sizeOf = (design: unknown, kind: 'header' | 'footer'): number | undefined => {
		const size = objectOf(objectOf(design)?.[kind])?.fontSize;
		return typeof size === 'number' && Number.isFinite(size) ? size : undefined;
	};
	if (!Array.isArray(root.slides)) return issues;
	root.slides.forEach((slide, index) => {
		const own = objectOf(slide);
		if (!own) return;
		const composition = objectOf(own.composition) ?? {};
		const floor = typeof composition.minFontSize === 'number' && composition.minFontSize > 0 ? composition.minFontSize * 4 / 3 : 16;
		for (const kind of ['header', 'footer'] as const) {
			const slideSize = sizeOf(own.design, kind), size = slideSize ?? sizeOf(root.design, kind);
			if (size === undefined) continue;
			const layout = resolveReference(root, 'layouts', own.layout, options)?.record;
			const look = objectOf(objectOf(layout)?.design)?.[kind];
			const { value } = resolveFurnitureContent(objectOf(own.design)?.[kind], look, objectOf(root.design)?.[kind], undefined);
			if (!objectOf(value)) continue;
			const path = slideSize !== undefined ? `/slides/${index}/design/${kind}/fontSize` : `/design/${kind}/fontSize`;
			if ((size * 4) / 3 < floor - 1e-9 && !reported.has(path)) {
				reported.add(path);
				issues.push({ path, kind, size, floor });
			}
		}
	});
	return issues;
}
/**
 * FR-13: a tag drawn larger than its design.tag.fontSize (opf/tag-size-raised): the slide's or the deck's size, in points, under the
 * readability floor (the slide's composition.minFontSize, 12 points by default) is drawn at the floor. Reported once per
 * design.tag that sets the size.
 */
function tagSizeRaisedIssues(document: unknown): { path: string; size: number; floor: number }[] {
	const issues: { path: string; size: number; floor: number }[] = [];
	if (!document || typeof document !== 'object' || Array.isArray(document)) return issues;
	const root = document as Record<string, unknown>, reported = new Set<string>();
	const sizeOf = (design: unknown): number | undefined => {
		const tag = design && typeof design === 'object' && !Array.isArray(design) ? (design as Record<string, unknown>).tag : undefined;
		const size = tag && typeof tag === 'object' && !Array.isArray(tag) ? (tag as Record<string, unknown>).fontSize : undefined;
		return typeof size === 'number' && Number.isFinite(size) ? size : undefined;
	};
	if (!Array.isArray(root.slides)) return issues;
	root.slides.forEach((slide, index) => {
		if (!slide || typeof slide !== 'object' || Array.isArray(slide)) return;
		const own = slide as Record<string, unknown>;
		if (own.tag === undefined || own.tag === '' || (Array.isArray(own.tag) && !own.tag.length)) return;
		const slideSize = sizeOf(own.design), size = slideSize ?? sizeOf(root.design);
		if (size === undefined) return;
		const composition = own.composition && typeof own.composition === 'object' ? (own.composition as Record<string, unknown>) : {};
		const floor = typeof composition.minFontSize === 'number' && composition.minFontSize > 0 ? composition.minFontSize * 4 / 3 : 16;
		const path = slideSize !== undefined ? `/slides/${index}/design/tag/fontSize` : '/design/tag/fontSize';
		if ((size * 4) / 3 < floor - 1e-9 && !reported.has(path)) {
			reported.add(path);
			issues.push({ path, size, floor });
		}
	});
	return issues;
}

/** FR-13: every run under the slides, the deck's design, its references and its variables that sets both `bold` and `fontWeight` and says two
 * weights: bold true with a weight under 600, or bold false with a weight from 600. Path is a JSON pointer. */
function runWeightBoldIssues(document: unknown): { path: string; weight: number; bold: boolean }[] {
	const issues: { path: string; weight: number; bold: boolean }[] = [];
	const visit = (value: unknown, path: string, depth: number): void => {
		if (depth > 64 || value === null || typeof value !== 'object') return;
		if (Array.isArray(value)) {
			value.forEach((entry, index) => {
				visit(entry, `${path}/${index}`, depth + 1);
			});
			return;
		}
		const record = value as Record<string, unknown>;
		if (typeof record.text === 'string' && typeof record.bold === 'boolean' && typeof record.fontWeight === 'number' && Number.isInteger(record.fontWeight) && record.bold !== record.fontWeight >= 600)
			issues.push({ path, weight: record.fontWeight, bold: record.bold });
		for (const [key, entry] of Object.entries(record)) if (key !== 'catalogs' && key !== 'assets' && key !== 'datasets') visit(entry, `${path}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`, depth + 1);
	};
	if (document && typeof document === 'object' && !Array.isArray(document)) {
		const record = document as Record<string, unknown>;
		visit(record.slides, '/slides', 0);
		visit(record.design, '/design', 0);
		visit(record.references, '/references', 0);
		visit(record.variables, '/variables', 0);
	}
	return issues;
}
