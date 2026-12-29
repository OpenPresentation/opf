import type { JsonSchema } from './json.js';
import { formatPointer as pointer, parsePointer } from './patch.js';
import { schemaEntries, schemas } from './schemas.js';

/** The walk of a document along the presentation schema: which definition describes each value. Internal module of the checks. */

const own = (value: object, key: string) => Object.hasOwn(value, key);
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const at = (value: unknown, path: string): unknown =>
	parsePointer(path).reduce<unknown>((current, key) => ((object(current) || Array.isArray(current)) && own(current, key) ? (current as Record<string, unknown>)[key] : undefined), value);

export interface Cursor {
	schema: JsonSchema;
	root: JsonSchema;
	path: string;
	baseSchemas?: Cursor[];
}
function resolve(cursor: Cursor, seen = new Set<string>()): Cursor {
	const ref = cursor.schema.$ref;
	if (typeof ref !== 'string') return cursor;
	const id = String(cursor.root.$id ?? '') + ref;
	if (seen.has(id)) return { ...cursor, schema: {} };
	seen.add(id);
	const [base, fragment = ''] = ref.split('#'),
		root = base
			? schemaEntries.find((entry) => entry.schema.$id === base)?.schema
			: cursor.root;
	if (!root) return { ...cursor, schema: {} };
	const target = at(root, fragment);
	if (!object(target)) return { ...cursor, schema: {} };
	const resolved = resolve(
		{ schema: target as JsonSchema, root, path: fragment },
		seen,
	);
	const { $ref, ...rest } = cursor.schema;
	return { ...resolved, schema: { ...resolved.schema, ...rest } };
}
function score(schema: JsonSchema, value: unknown): number {
	const type = schema.type;
	if (
		typeof type === 'string' &&
		(type === 'array'
			? !Array.isArray(value)
			: type === 'object'
				? !object(value)
				: type === 'null'
					? value !== null
					: type === 'integer'
						? !Number.isInteger(value)
						: typeof value !== type)
	)
		return -10000;
	if (own(schema, 'const')) return schema.const === value ? 100 : -10000;
	let result = 1;
	if (object(value) && object(schema.properties))
		for (const [key, child] of Object.entries(schema.properties))
			if (own(value, key) && object(child))
				result += own(child, 'const')
					? child.const === value[key]
						? 100
						: -1000
					: 1;
	if (Array.isArray(schema.required))
		for (const key of schema.required)
			if (typeof key === 'string' && (!object(value) || !own(value, key)))
				result -= 2;
	return result;
}
function active(cursor: Cursor, value: unknown): Cursor {
	const resolved = resolve(cursor),
		alternatives = resolved.schema.oneOf ?? resolved.schema.anyOf;
	if (!Array.isArray(alternatives)) return resolved;
	const keyword = resolved.schema.oneOf ? 'oneOf' : 'anyOf';
	const candidates = alternatives.filter(object).map((schema, index) =>
		active(
			{
				schema: schema as JsonSchema,
				root: resolved.root,
				path: `${resolved.path}/${keyword}/${index}`,
			},
			value,
		),
	);
	const selected = candidates.sort((a, b) => score(b.schema, value) - score(a.schema, value))[0];
	return selected ? { ...selected, baseSchemas: [...(selected.baseSchemas ?? []), resolved] } : resolved;
}
function childCursor(cursors: Cursor[], key: string): Cursor | undefined {
	for (const keyword of [
		'properties',
		'patternProperties',
		'additionalProperties',
	] as const) {
		for (const cursor of cursors) {
			const declarations = cursor.schema[keyword];
			if (!object(declarations)) continue;
			const name =
				keyword === 'properties'
					? key
					: keyword === 'patternProperties'
						? Object.keys(declarations).find((pattern) =>
								new RegExp(pattern).test(key),
							)
						: undefined;
			const schema =
				keyword === 'additionalProperties'
					? declarations
					: name === undefined
						? undefined
						: declarations[name];
			if (object(schema))
				return {
					schema: schema as JsonSchema,
					root: cursor.root,
					path: `${cursor.path}/${keyword}${name === undefined ? '' : pointer([name])}`,
				};
		}
	}
	return undefined;
}
export interface SchemaField {
	path: string;
	value: unknown;
	cursor: Cursor;
	/** Whether an `asset:<id>` reference may stand here. */
	assetReference: boolean;
}
/** A cursor and the definitions its `allOf` adds (a slide's design is the deck's design under `allOf`). */
function withAllOf(cursor: Cursor, value: unknown): Cursor[] {
	const branches = cursor.schema.allOf;
	if (!Array.isArray(branches)) return [cursor];
	return [
		cursor,
		...branches
			.map((schema, index) => ({ schema: schema as JsonSchema, root: cursor.root, path: `${cursor.path}/allOf/${index}` }))
			.filter((branch) => object(branch.schema) && ('$ref' in branch.schema || 'properties' in branch.schema || 'items' in branch.schema))
			.flatMap((branch) => withAllOf(active(branch, value), value)),
	];
}
/** The objects and arrays of `document` that hold a string `accepts` takes, at any depth. A plain walk: the schema is not read. */
function holders(document: unknown, accepts: (text: string) => boolean): Set<unknown> {
	const holding = new Set<unknown>(), open = new Set<unknown>(), without = new Set<unknown>();
	const visit = (value: unknown, depth: number): boolean => {
		if (typeof value === 'string') return accepts(value);
		if (value === null || typeof value !== 'object' || open.has(value) || without.has(value)) return false;
		if (holding.has(value)) return true;
		// Deeper than any deck goes: left to the schema walk, which does not recurse.
		let found = depth > 500;
		if (!found) {
			open.add(value);
			for (const child of Object.values(value)) if (visit(child, depth + 1)) found = true;
			open.delete(value);
		}
		(found ? holding : without).add(value);
		return found;
	};
	visit(document, 0);
	return holding;
}
/**
 * Every value of the document that the presentation schema declares, with its schema and JSON Pointer (`catalogs` is left out).
 * With `accepts`, only the strings it takes and what they stand in: the schema is read on the way to them and nowhere else, so a
 * long deck with a few such strings costs little.
 */
export function schemaFields(document: unknown, accepts?: (text: string) => boolean): SchemaField[] {
	const holding = accepts && holders(document, accepts);
	const wanted = (value: unknown): boolean => !accepts || !holding || (typeof value === 'string' ? accepts(value) : holding.has(value));
	const result: SchemaField[] = [],
		stack = [
			{
				value: document,
				path: [] as (string | number)[],
				cursor: {
					schema: schemas.presentation,
					root: schemas.presentation,
					path: '',
				} as Cursor,
				ancestors: [] as unknown[],
			},
		];
	while (stack.length) {
		const entry = stack.pop();
		if (!entry) break;
		if (entry.ancestors.includes(entry.value)) continue;
		const resolved = resolve(entry.cursor),
			selected = active(entry.cursor, entry.value);
		// A sibling description can override Asset's description without changing
		// its resource semantics. Follow the resolved schema, including union forms.
		// The unions above the selected branch count too: a background's string names an image source in the union's own words.
		// So do the definitions an allOf adds (a slide's `image`).
		const assetReference = [resolved, selected, ...(selected.baseSchemas ?? [])].flatMap((cursor) => withAllOf(cursor, entry.value)).some(
			(cursor) =>
				(cursor.root.$id === schemas.presentation.$id &&
					(cursor.path === '/$defs/Asset' ||
						cursor.path === '/$defs/Asset/oneOf/0' ||
						cursor.path === '/$defs/Watermark/properties/src')) ||
				String(cursor.schema.description ?? '').includes('asset:') ||
				(Array.isArray(cursor.schema.examples) &&
					cursor.schema.examples.some(
						(example) =>
							typeof example === 'string' && example.startsWith('asset:'),
					)),
		);
		result.push({
			path: pointer(entry.path),
			value: entry.value,
			cursor: resolved,
			assetReference,
		});
		const ancestors = [...entry.ancestors, entry.value];
		const cursors = [selected, ...(selected.baseSchemas ?? []), resolved].flatMap((cursor) => withAllOf(cursor, entry.value));
		const arrayCursor = cursors.find(cursor => object(cursor.schema.items));
		if (Array.isArray(entry.value) && arrayCursor)
			entry.value.forEach((value, index) => {
				if (!wanted(value)) return;
				stack.push({
					value,
					path: [...entry.path, index],
					cursor: {
						schema: arrayCursor.schema.items as JsonSchema,
						root: arrayCursor.root,
						path: `${arrayCursor.path}/items`,
					},
					ancestors,
				});
			});
		else if (object(entry.value))
			for (const [key, value] of Object.entries(entry.value)) {
				if (entry.path.length === 0 && key === 'catalogs') continue;
				if (!wanted(value)) continue;
				// Union branches can add only required fields while the properties
				// remain on the common schema. Retain their actual definition paths.
				const cursor = childCursor(cursors, key);
				if (!cursor) continue;
				stack.push({
					value,
					path: [...entry.path, key],
					cursor,
					ancestors,
				});
			}
	}
	return result;
}
