import { visitContentPayloads } from './content-walk.js';
import { viewsOf } from './playback.js';
import { cellContent, cellReading, isCellObject, tableRows } from './table.js';
import { type Rec, rec } from './rule-design.js';
import { LOGO_SHAPES } from './logos.js';

/**
 * Typed walks over a slide's content for the validation rules. Everything returns JSON Pointer paths so a finding
 * can be located in the source and patched without translation. Internal module.
 */

export const pointer = (...parts: (string | number)[]): string =>
	parts.length ? '/' + parts.map((part) => String(part).replaceAll('~', '~0').replaceAll('/', '~1')).join('/') : '';

/** Composition paths (`slides.0.blocks.1.text`) as JSON Pointers. */
export const pointerOfDotted = (path: string): string =>
	'/' + path.split('.').map((part) => part.replaceAll('~', '~0').replaceAll('/', '~1')).join('/');

export interface Payload {
	/** JSON Pointer of the payload object (the slide itself for the root payload). */
	path: string;
	node: Rec;
	root: boolean;
}

const BODY_FIELDS = ['text', 'list', 'bullets', 'image', 'video', 'views', 'embed', 'model', 'chart', 'table', 'code', 'metric', 'quote', 'timeline', 'diagram', 'math', 'shape', 'path'] as const;
export const bodyFields = BODY_FIELDS;

/** Root payload, then every block of a slide (recursively). */
export function slidePayloads(slide: Rec, slidePath: string): Payload[] {
	const out: Payload[] = [{ path: slidePath, node: slide, root: true }];
	visitContentPayloads(slide, slidePath, (node, path) => out.push({ path, node, root: false }));
	return out;
}

export type TextRole =
	| 'title'
	| 'subtitle'
	| 'tag'
	| 'body'
	| 'list'
	| 'list-description'
	| 'table-header'
	| 'table'
	| 'quote'
	| 'quote-footer'
	| 'metric'
	| 'timeline'
	| 'callout';

/** One authored text value: a string or a TextRun array, at a path. */
export interface TextValue {
	path: string;
	value: string | readonly unknown[];
	role: TextRole;
	/** Pointer of the owning payload. */
	payload: string;
	field: string;
}

/** The key that holds a table cell's text: none for a plain cell. */
const cellKey = (cell: unknown): string[] => (isCellObject(cell) ? [Array.isArray(cell.paragraphs) ? 'paragraphs' : cell.value === undefined && cell.alt !== undefined ? 'alt' : 'value'] : []);
const isText = (value: unknown): value is string | readonly unknown[] => typeof value === 'string' || Array.isArray(value);

export function textValues(slide: Rec, slidePath: string): TextValue[] {
	const out: TextValue[] = [];
	for (const field of ['title', 'subtitle', 'tag'] as const)
		if (isText(slide[field])) out.push({ path: pointer(...splitPointer(slidePath), field), value: slide[field], role: field, payload: slidePath, field });
	for (const payload of slidePayloads(slide, slidePath)) {
		const node = payload.node,
			at = (...tail: (string | number)[]) => pointer(...splitPointer(payload.path), ...tail);
		const push = (path: string, value: unknown, role: TextRole, field: string) => {
			if (isText(value)) out.push({ path, value, role, payload: payload.path, field });
		};
		push(at('text'), node.text, 'body', 'text');
		for (const field of ['list', 'bullets'] as const)
			if (Array.isArray(node[field]))
				node[field].forEach((entry: unknown, index: number) => {
					if (isText(entry)) push(at(field, index), entry, 'list', field);
					else if (entry && typeof entry === 'object') {
						push(at(field, index, 'text'), (entry as Rec).text, 'list', field);
						push(at(field, index, 'description'), (entry as Rec).description, 'list-description', field);
					}
				});
		const table = rec(node.table);
		if (Array.isArray(table.columns))
			table.columns.forEach((cell: unknown, c: number) => {
				const styled = rec(cell);
				// RR-54: a DataColumn header ({ name, format }) shows its name.
				if (!isCellObject(cell) && typeof styled.name === 'string') push(at('table', 'columns', c, 'name'), styled.name, 'table-header', 'table');
				else {
					push(at('table', 'columns', c, ...cellKey(cell)), cellContent(cell, true), 'table-header', 'table');
				}
			});
		tableRows(table).forEach((row, r) => {
			row.cells.forEach((cell: unknown, c: number) => {
				push(at('table', 'rows', r, ...(row.object ? ['cells'] : []), c, ...cellKey(cell)), cellReading(cell), 'table', 'table');
			});
		});
		// An image callout's text is plain; the rules that read text (placeholders, language) see it too.
		const callouts = rec(node.image).callouts;
		if (Array.isArray(callouts)) callouts.forEach((callout: unknown, index: number) => {
				push(at('image', 'callouts', index, 'text'), rec(callout).text, 'callout', 'image');
			});
		const quote = node.quote;
		if (typeof quote === 'string') push(at('quote'), quote, 'quote', 'quote');
		else if (quote && typeof quote === 'object') {
			push(at('quote', 'text'), quote.text, 'quote', 'quote');
			push(at('quote', 'attribution'), quote.attribution, 'quote-footer', 'quote');
			push(at('quote', 'role'), quote.role, 'quote-footer', 'quote');
			push(at('quote', 'source'), quote.source, 'quote-footer', 'quote');
		}
		const metric = node.metric;
		if (typeof metric === 'string') push(at('metric'), metric, 'metric', 'metric');
		else if (metric && typeof metric === 'object')
			for (const key of ['value', 'label', 'unit', 'delta']) {
				const value = metric[key];
				if (isText(value)) push(at('metric', key), value, 'metric', 'metric');
			}
		// Runs of a description carry colors, sizes and links of their own, which the rules that read runs check.
		if (Array.isArray(rec(metric).description)) push(at('metric', 'description'), rec(metric).description, 'metric', 'metric');
		const timeline = node.timeline,
			events = Array.isArray(timeline) ? timeline : Array.isArray(rec(timeline).events) ? rec(timeline).events : [];
		if (typeof rec(timeline).name === 'string') push(at('timeline', 'name'), rec(timeline).name, 'timeline', 'timeline');
		if (Array.isArray(rec(timeline).columns)) (rec(timeline).columns as unknown[]).forEach((column, index) => { push(at('timeline', 'columns', index), column, 'timeline', 'timeline'); });
		if (Array.isArray(rec(timeline).description)) push(at('timeline', 'description'), rec(timeline).description, 'timeline', 'timeline');
		events.forEach((event: Rec, index: number) => {
			const base = Array.isArray(timeline) ? ['timeline', index] : ['timeline', 'events', index];
			push(at(...base, 'when'), event?.when, 'timeline', 'timeline');
			push(at(...base, 'what'), event?.what, 'timeline', 'timeline');
			// A phase is drawn once over the events that follow each other with its name.
			if (event?.phase !== undefined && event.phase !== events[index - 1]?.phase) push(at(...base, 'phase'), event.phase, 'timeline', 'timeline');
			if (Array.isArray(event?.description)) push(at(...base, 'description'), event.description, 'timeline', 'timeline');
		});
	}
	return out;
}

export function splitPointer(path: string): string[] {
	return path === '' ? [] : path.slice(1).split('/').map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'));
}

export const plainText = (value: string | readonly unknown[]): string =>
	typeof value === 'string'
		? value
		: value.map((run) => (typeof run === 'string' ? run : typeof rec(run).text === 'string' ? rec(run).text : '')).join('');

export interface Run {
	path: string;
	text: string;
	style: Rec;
	/** Index within the owning runs array; -1 for a plain string value. */
	index: number;
	valuePath: string;
}

/** The runs of a text value; a plain string is one unstyled run. */
export function runsOf(tv: TextValue): Run[] {
	if (typeof tv.value === 'string') return [{ path: tv.path, text: tv.value, style: {}, index: -1, valuePath: tv.path }];
	return tv.value.map((run, index) => ({
		path: pointer(...splitPointer(tv.path), index),
		text: typeof run === 'string' ? run : typeof rec(run).text === 'string' ? rec(run).text : '',
		style: typeof run === 'string' ? {} : rec(run),
		index,
		valuePath: tv.path,
	}));
}

export interface AssetRef {
	path: string;
	value: unknown;
	kind: 'image' | 'video' | 'model' | 'furniture' | 'speaker' | 'organization' | 'quote-photo' | 'quote-logo';
}

/** Alt text of an asset value: its own `alt`, else the registry entry an `asset:<id>` source points to. */
export function altOf(value: unknown, assets: unknown, variables?: unknown, template?: boolean): string | undefined {
	// RR-105: an image variable (`"image": "var:logo"`) is described by its value, as the engines draw and export it (a template's
	// unfilled variable by its example, which its previews use).
	if (typeof value === 'string' && value.startsWith('var:')) {
		const variable = rec(rec(variables)[value.slice(4)]);
		const resolved = variable.type === 'image' ? (variable.value ?? (template === true ? variable.example : undefined)) : undefined;
		return resolved === undefined || (typeof resolved === 'string' && resolved.startsWith('var:')) ? undefined : altOf(resolved, assets);
	}
	const own = typeof value === 'object' && value !== null ? (value as Rec).alt : undefined;
	if (typeof own === 'string') return own;
	let source = typeof value === 'string' ? value : rec(value).src;
	for (let hop = 0; typeof source === 'string' && source.startsWith('asset:') && hop < 8; hop++) {
		const entry = rec(assets)[source.slice(6)];
		if (typeof rec(entry).alt === 'string') return rec(entry).alt;
		source = typeof entry === 'string' ? entry : rec(entry).src;
	}
	return undefined;
}
export const sourceOfAsset = (value: unknown): string | undefined => {
	const source = typeof value === 'string' ? value : rec(value).src;
	return typeof source === 'string' ? source : undefined;
};

/** A slide-scoped organization logo reference (`var:organization.logo.icon`): its assets are checked on the organization. */
const isLogoReference = (value: unknown): boolean => typeof value === 'string' && value.startsWith('var:organization.');

/** Every picture a viewer meets as content or branding that should carry (possibly empty, decorative) alt text. */
export function assetRefs(document: Rec, slide: Rec, slidePath: string, includeDeck: boolean): AssetRef[] {
	const out: AssetRef[] = [];
	for (const payload of slidePayloads(slide, slidePath)) {
		const at = (...tail: string[]) => pointer(...splitPointer(payload.path), ...tail);
		if (payload.node.image !== undefined && !isLogoReference(payload.node.image)) out.push({ path: at('image'), value: payload.node.image, kind: 'image' });
		if (payload.node.video !== undefined) out.push({ path: at('video'), value: payload.node.video, kind: 'video' });
		if (payload.node.model !== undefined) out.push({ path: at('model'), value: payload.node.model, kind: 'model' });
		for (const view of viewsOf(payload.node)) if (view.kind !== 'diagram' && !isLogoReference(view.value)) out.push({ path: at('views', String(view.index), view.kind), value: view.value, kind: view.kind });
		if (rec(payload.node.quote).photo !== undefined) out.push({ path: at('quote', 'photo'), value: rec(payload.node.quote).photo, kind: 'quote-photo' });
		if (rec(payload.node.quote).logo !== undefined) out.push({ path: at('quote', 'logo'), value: rec(payload.node.quote).logo, kind: 'quote-logo' });
	}
	// FR-24: a picture placed on the slide.
	if (Array.isArray(slide.shapes)) slide.shapes.forEach((entry: unknown, index: number) => {
		const { image } = rec(entry);
		if (image !== undefined && !isLogoReference(image)) out.push({ path: `${slidePath}/shapes/${index}/image`, value: image, kind: 'image' });
	});
	const designRefs = (design: Rec, base: string) => {
		for (const kind of ['header', 'footer'])
			for (const zone of ['start', 'center', 'end']) {
				const item = rec(rec(design[kind])[zone]);
				if (item.image !== undefined && !isLogoReference(item.image)) out.push({ path: `${base}/${kind}/${zone}/image`, value: item.image, kind: 'furniture' });
			}
	};
	designRefs(rec(slide.design), `${slidePath}/design`);
	if (includeDeck) {
		designRefs(rec(document.design), '/design');
		const organizations = Array.isArray(document.organization) ? document.organization : document.organization ? [document.organization] : [];
		organizations.forEach((organization: Rec, index: number) => {
			const logo = organization?.logo;
			if (logo === undefined) return;
			const base = Array.isArray(document.organization) ? `/organization/${index}/logo` : '/organization/logo';
			// One asset for every shape, or one per shape and background (RR-71).
			if (typeof logo === 'string' || (logo && typeof logo === 'object' && 'src' in logo)) {
				out.push({ path: base, value: logo, kind: 'organization' });
				return;
			}
			for (const shape of LOGO_SHAPES) {
				const entry = rec(logo)[shape];
				if (entry === undefined) continue;
				if (typeof entry === 'string' || (entry && typeof entry === 'object' && 'src' in entry)) out.push({ path: `${base}/${shape}`, value: entry, kind: 'organization' });
				else for (const tone of ['onLight', 'onDark']) if (rec(entry)[tone] !== undefined) out.push({ path: `${base}/${shape}/${tone}`, value: rec(entry)[tone], kind: 'organization' });
			}
		});
		const speakers = Array.isArray(document.speaker) ? document.speaker : document.speaker ? [document.speaker] : [];
		speakers.forEach((speaker: Rec, index: number) => {
			if (speaker?.photo !== undefined)
				out.push({ path: Array.isArray(document.speaker) ? `/speaker/${index}/photo` : '/speaker/photo', value: speaker.photo, kind: 'speaker' });
		});
	}
	return out;
}
