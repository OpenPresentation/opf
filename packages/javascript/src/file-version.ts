// The version a file names (`opf: "1.2"`), and what this version of OPF does with a file written for a later one: it draws what it knows
// and says what it left out, instead of refusing the whole file.
//
// A file for a later version is read through `deckForThisVersion`: a copy without the settings and values this version does not define. The
// file itself is never changed, so saving it again keeps everything. Validation reports each part the copy left out (opf/newer-version);
// every engine draws the copy. A file that names no version, this version or an earlier one is read as it is, so a typo stays an error.
import { catalogKinds } from './catalog-refs.js';
import { CONTENT_KEYS, isRecord } from './content-walk.js';
import { OPF_CORE_VERSION } from './generated/version.js';
import { recordIssues } from './record-validity.js';
import { splitPointer } from './rule-content.js';
import { validateAgainstSchema, type SchemaCheckResult, type ValidationIssue } from './schema-check.js';

type Obj = Record<string, unknown>;

const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
interface FormatVersion { major: number; minor: number }
const parseVersion = (value: unknown): FormatVersion | undefined => {
	const match = typeof value === 'string' ? VERSION.exec(value) : null;
	return match ? { major: Number(match[1]), minor: Number(match[2]) } : undefined;
};
const compare = (left: FormatVersion, right: FormatVersion) => left.major - right.major || left.minor - right.minor;

/** The version of the format this package reads and writes: the major and minor number of its release. */
export const FORMAT_VERSION: string = OPF_CORE_VERSION.split('.').slice(0, 2).join('.');
const OWN = parseVersion(FORMAT_VERSION)!;
/** The schema line of a version: every 0.x release leads up to version 1, so 0.x and 1.x files share the line `v1`. */
const line = ({ major }: FormatVersion) => Math.max(major, 1);

/** The version a document names: `opf`, else the line of a `$schema` address after `v1` ("2" for `.../schema/opf/v2`). */
export function namedVersion(document: unknown): string | undefined {
	if (!isRecord(document)) return undefined;
	if (typeof document.opf === 'string') return document.opf;
	return typeof document.$schema === 'string' ? /^https:\/\/openpresentation\.org\/schema\/opf\/v([2-9]|[1-9]\d+)$/.exec(document.$schema)?.[1] : undefined;
}

/** How a document's version compares with this package's: `later` is a later version of the same line, `unsupported` one of a later line. */
export function documentVersion(document: unknown): 'current' | 'later' | 'unsupported' {
	const named = namedVersion(document), version = parseVersion(isRecord(document) && document.opf === undefined ? `${named}.0` : named);
	if (!version || compare(version, OWN) <= 0) return 'current';
	return line(version) > line(OWN) ? 'unsupported' : 'later';
}

/**
 * The document as a tool saves it after a change: an `opf` that names an earlier version is raised to `FORMAT_VERSION`, and a later one is
 * kept. The key is optional, so it is never added to a document without it. Returns the same object when nothing changes.
 */
export function withFormatVersion<T>(document: T): T {
	const version = isRecord(document) ? parseVersion(document.opf) : undefined;
	return version && compare(version, OWN) < 0 ? { ...document, opf: FORMAT_VERSION } : document;
}

/** One part of a file for a later version that this version does not know. */
export interface NewerPart {
	/** JSON Pointer of the part in the file. */
	path: string;
	/** `setting`: left out. `value`: left out, so its default applies. `content`: a labeled box is drawn in its place. */
	kind: 'setting' | 'value' | 'content';
	/** What the part is called in the file: the key, or the kind of content ("spiral chart"). */
	name: string;
	/** The value, for a `value` that is one word or number. */
	value?: string | number;
}

export interface DeckForThisVersion<T = unknown> {
	/** The document as this version can draw it; the same object when the file needs no change. */
	presentation: T;
	/** What was left out or replaced, in the order found. */
	parts: NewerPart[];
}

const PAYLOAD_KINDS: ReadonlySet<string> = new Set(CONTENT_KEYS);
const pointerKey = (key: string | number) => String(key).replaceAll('~', '~0').replaceAll('/', '~1');
const join = (segments: readonly string[]) => segments.map((segment) => `/${pointerKey(segment)}`).join('');
const isIndex = (segment: string | undefined) => segment !== undefined && /^\d+$/.test(segment);
const readAt = (root: unknown, segments: readonly string[]): unknown => segments.reduce<unknown>((value, key) => (typeof value === 'object' && value !== null ? (value as Obj)[key] : undefined), root);

/** Where a slide, a block or an overlay shape starts in a path, innermost first. */
function owners(segments: readonly string[]): { at: string[]; is: 'slide' | 'block' | 'shape' }[] {
	const found: { at: string[]; is: 'slide' | 'block' | 'shape' }[] = [];
	if (segments[0] !== 'slides' || !isIndex(segments[1])) return found;
	found.unshift({ at: segments.slice(0, 2), is: 'slide' });
	let at = 2;
	while (segments[at] === 'blocks' && isIndex(segments[at + 1])) {
		at += 2;
		found.unshift({ at: segments.slice(0, at), is: 'block' });
	}
	if (at === 2 && segments[2] === 'shapes' && isIndex(segments[3])) found.unshift({ at: segments.slice(0, 4), is: 'shape' });
	return found;
}

const OVERLAY_PLACE = ['id', 'x', 'y', 'width', 'height', 'at'];
/** Fields that say what a chart or a diagram is: without them nothing can be drawn, so the whole content is replaced. */
const DEFINES_CONTENT = new Set(['chart/type', 'diagram/type', 'diagram/syntax']);

/** The labeled box drawn in the place of content this version does not know. */
function placeholder(name: string, version: string): Obj {
	return {
		text: `Not shown: ${name}. It needs a tool for OPF ${version}.`,
		shape: { name: 'rectangle', fill: 'none', stroke: { color: 'textSecondary', width: 1, dash: 'dash' } },
	};
}

class Reduction {
	readonly parts: NewerPart[] = [];
	/** Paths already replaced by a box or an empty cell: a fault that remains there takes the part out whole. */
	private readonly replaced = new Set<string>();

	constructor(readonly document: Obj) {}

	/** Handle one fault of the format check. Returns false when there is nothing left to take out. */
	take(issue: ValidationIssue): boolean {
		const at = splitPointer(issue.path === '/' ? '' : issue.path);
		if (issue.keyword === 'additionalProperties' && typeof issue.params.additionalProperty === 'string') return this.unknownKey(at, issue.params.additionalProperty);
		// An earlier fault of this round already took the part out.
		if (at.length && readAt(this.document, at) === undefined) return true;
		return this.unknownValue(at);
	}

	private unknownKey(at: string[], key: string): boolean {
		const owner = readAt(this.document, at);
		if (!isRecord(owner) || !Object.hasOwn(owner, key)) return true;
		const value = owner[key], place = owners(at)[0];
		// A block with nothing in it that this version draws holds a new kind of content; so does a slide whose unknown key holds an object.
		if (place && place.at.length === at.length && !this.drawsSomething(owner, place.is) && (place.is !== 'slide' || (typeof value === 'object' && value !== null)))
			return this.box(place.at, place.is, key, [...at, key]);
		delete owner[key];
		this.parts.push({ path: join([...at, key]), kind: 'setting', name: key });
		return true;
	}

	private unknownValue(at: string[]): boolean {
		const place = owners(at)[0];
		if (place) {
			const inside = at.slice(place.at.length);
			if (inside.length === 0 || (inside.length === 1 && PAYLOAD_KINDS.has(inside[0]!)) || DEFINES_CONTENT.has(inside.join('/'))) {
				const value = readAt(this.document, at);
				return this.box(place.at, place.is, inside.length > 1 && typeof value === 'string' ? `${value} ${inside[0]}` : (inside[0] ?? place.is), at);
			}
		}
		const written = readAt(this.document, at), key = at.at(-1), parent = readAt(this.document, at.slice(0, -1));
		if (key === undefined || at[0] === 'slides' && at.length === 1) return false;
		if (Array.isArray(parent)) {
			// A table cell of a new form keeps its place in the row, empty; any other entry goes.
			if (at.at(-3) === 'rows' && !this.replaced.has(join(at))) {
				this.replaced.add(join(at));
				parent[Number(key)] = '';
			} else parent.splice(Number(key), 1);
		} else if (isRecord(parent)) delete parent[key];
		this.parts.push({ path: join(at), kind: 'value', name: [...at].reverse().find((segment) => !isIndex(segment)) ?? key, ...(typeof written === 'string' || typeof written === 'number' ? { value: written } : {}) });
		return true;
	}

	private drawsSomething(owner: Obj, is: 'slide' | 'block' | 'shape'): boolean {
		if (is === 'shape') return ['shape', 'image', 'connector', 'text', 'icon'].some((key) => Object.hasOwn(owner, key));
		return Object.keys(owner).some((key) => PAYLOAD_KINDS.has(key) || key === 'shape' || key === 'blocks' || (is === 'block' && key === 'icon'));
	}

	private box(at: string[], is: 'slide' | 'block' | 'shape', name: string, path: string[]): boolean {
		const parent = readAt(this.document, at.slice(0, -1)), index = Number(at.at(-1)), own = join(at);
		if (!Array.isArray(parent)) return false;
		const current = parent[index] as unknown, drawn = placeholder(name, String(this.document.opf));
		const kept = (keys: readonly string[]) => (isRecord(current) ? Object.fromEntries(keys.filter((key) => Object.hasOwn(current, key)).map((key) => [key, current[key]])) : {});
		const again = this.replaced.has(own);
		this.replaced.add(own);
		if (is === 'slide') parent[index] = { ...(again ? {} : kept(['id', 'title', 'notes', 'section', 'hidden'])), blocks: [drawn] };
		else if (is === 'block') parent[index] = { ...(again ? {} : kept(['id', 'region'])), ...drawn };
		else if (again) parent.splice(index, 1);
		else parent[index] = { ...kept(OVERLAY_PLACE), ...drawn };
		this.parts.push({ path: join(path), kind: 'content', name });
		return true;
	}
}

/** Rounds of taking parts out before the document counts as unreadable: each round removes at least one part, and faults nest only so deep. */
const ROUNDS = 64;

function reduce(document: Obj): DeckForThisVersion<Obj> {
	const reduction = new Reduction(structuredClone(document));
	const copy = reduction.document;
	const check = (): SchemaCheckResult => validateAgainstSchema(copy, 'presentation');
	const semantic = (issue: ValidationIssue) => issue.keyword === 'opf';
	let result = check();
	// A fault in what the file says (a chart that names a missing dataset) is the file's own and stays an error; one that only appears once
	// a part is taken out is this version's to handle.
	const own = new Set(result.errors.filter(semantic).map((issue) => `${issue.path} ${String(issue.params.code)}`));
	for (let round = 0; round < ROUNDS; round += 1) {
		const faults = result.errors.filter((issue) => !semantic(issue) || (reduction.parts.length > 0 && !own.has(`${issue.path} ${String(issue.params.code)}`)));
		if (!faults.length || !faults.map((issue) => reduction.take(issue)).some(Boolean)) break;
		result = check();
	}
	reduceRecords(copy, reduction.parts);
	return { presentation: copy, parts: reduction.parts };
}

/** The same for the catalog records the file embeds: each is checked with its own schema. */
function reduceRecords(document: Obj, parts: NewerPart[]): void {
	if (!isRecord(document.catalogs)) return;
	for (const [group, value] of Object.entries(document.catalogs)) {
		if (!isRecord(value)) continue;
		for (const kind of catalogKinds) {
			const records = value[kind];
			if (!isRecord(records)) continue;
			for (const [id, record] of Object.entries(records)) {
				if (!isRecord(record) || Object.hasOwn(record, '$schema') || Object.hasOwn(record, 'id')) continue;
				const reduction = new Reduction(record), base = join(['catalogs', group, kind, id]);
				for (let round = 0; round < ROUNDS; round += 1) {
					const faults = recordIssues(kind, id, record).errors.filter((issue) => issue.keyword !== 'opf');
					if (!faults.length || !faults.map((issue) => reduction.take(issue)).some(Boolean)) break;
				}
				parts.push(...reduction.parts.map((part) => ({ ...part, path: `${base}${part.path}` })));
			}
		}
	}
}

/** The last answers, by document object. The text of the document is compared too, so a document changed in place is read again. */
const answers = new WeakMap<object, { text: string; result: DeckForThisVersion }>();

/**
 * A document as this version of OPF can draw it. A file that names no version, this version or an earlier one is returned as it is. For a
 * file of a later version of the same line it is a copy: a setting this version does not know is left out, a value it does not know falls
 * back to the default, and content it does not know becomes a labeled box; `parts` names each. The renderer and the PowerPoint export
 * call this themselves; edit and save the original, which still holds everything.
 */
export function deckForThisVersion<T>(document: T): DeckForThisVersion<T> {
	if (!isRecord(document) || documentVersion(document) !== 'later') return { presentation: document, parts: [] };
	const text = JSON.stringify(document), known = answers.get(document);
	if (known?.text === text) return known.result as DeckForThisVersion<T>;
	const reduced = reduce(document);
	const result = reduced.parts.length ? reduced : { presentation: document, parts: [] };
	answers.set(document, { text, result });
	return result as DeckForThisVersion<T>;
}
