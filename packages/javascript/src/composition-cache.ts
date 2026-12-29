import { hasMath, mathEngine } from './math-layout.js';
import { iconReads, iconRegistryState } from './icons.js';
import { stillLoadingAnswers } from './still-loading.js';
import type { ComposeSlideOptions, SlideComposition, TextMeasurement, TextStyle } from './composition.js';

/**
 * The compositions of recent slides, kept across `composeSlide` calls. One export asks for the same slide's composition several times (the
 * font preparation, the message-surface check, the drawing), and each one tries many arrangements.
 *
 * A composition is a function of the slide, the options and what the host's callbacks answer (text widths, resolved styles, outlines,
 * colors, picture luminance). An entry holds a private copy of the first two and the log of the third: every distinct question, in the
 * order it was first asked, with its answer. It answers a call only when the slide and the options are equal to its copy by content and
 * the caller's own callbacks give the same answer to every question again. So
 * - a deck changed in place, a font that finished loading or another measurement is never answered with a stale composition;
 * - whatever a host records per question (the faces a deck draws, substitutions) is recorded on a hit as on a composition; when an answer
 *   differs, the questions asked until then are the ones the composition itself asks first.
 * The caller gets its own copy of the result, whose references into the slide and the options are the caller's own objects.
 *
 * Anything the copy cannot hold faithfully (class instances, functions, cycles, private option symbols), every composition that throws and
 * every one that drew something as still loading (a browser loads diagram types and shapes when a deck first has one) is composed as if
 * there were no cache.
 */
const MAX_ENTRIES = 512;
/** Retained nodes, logged questions and list slots of all entries together: a bound on memory, about 40 MB at most. */
const MAX_WEIGHT = 400_000;
const MAX_DEPTH = 200;
const MAX_CONTEXTS = 8;

type Graph = Map<object, object>;
class Uncacheable extends Error {}

const plainPrototype = (value: object): boolean => {
	const prototype = Object.getPrototypeOf(value) as unknown;
	return prototype === Object.prototype || prototype === null || (Array.isArray(value) && prototype === Array.prototype);
};

/** Equal by content: the same keys in the same order, the same values. An object with symbol keys equals only itself. */
function same(a: unknown, b: unknown, depth = 0): boolean {
	if (a === b) return a !== 0 || Object.is(a, b);
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return Number.isNaN(a) && Number.isNaN(b);
	if (depth > MAX_DEPTH || !plainPrototype(b)) return false;
	if (Array.isArray(a)) {
		if (!Array.isArray(b) || a.length !== b.length) return false;
		for (let index = 0; index < a.length; index++) if (!same(a[index], b[index], depth + 1)) return false;
		return true;
	}
	if (Array.isArray(b)) return false;
	const keys = Object.keys(a), others = Object.keys(b);
	if (keys.length !== others.length || Object.getOwnPropertySymbols(b).length) return false;
	for (let index = 0; index < keys.length; index++) {
		const key = keys[index]!;
		if (key !== others[index] || !same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], depth + 1)) return false;
	}
	return true;
}

/** The objects of `from` (first visit wins) to the objects at the same places of `to`, which is equal to it. */
function pair(from: unknown, to: unknown, into: Graph): void {
	if (from === null || typeof from !== 'object' || into.has(from)) return;
	into.set(from, to as object);
	if (Array.isArray(from)) for (let index = 0; index < from.length; index++) pair(from[index], (to as unknown[])[index], into);
	else for (const key of Object.keys(from)) pair((from as Record<string, unknown>)[key], (to as Record<string, unknown>)[key], into);
}

class Copier {
	nodes = 0;
	/** `graph` holds the copies made so far, so an object used twice stays one object; objects it already knows are taken from it. */
	constructor(readonly graph: Graph, readonly refused?: object) {}
	copy<T>(value: T, depth = 0): T {
		if (value === null || typeof value !== 'object') {
			if (typeof value === 'function' || typeof value === 'symbol') throw new Uncacheable();
			return value;
		}
		const known = this.graph.get(value);
		if (known !== undefined) return known as T;
		if (depth > MAX_DEPTH || value === this.refused || !plainPrototype(value)) throw new Uncacheable();
		this.nodes++;
		if (Array.isArray(value)) {
			const out: unknown[] = new Array(value.length);
			this.graph.set(value, out);
			for (let index = 0; index < value.length; index++) out[index] = this.copy(value[index], depth + 1);
			return out as T;
		}
		const out: Record<string | symbol, unknown> = Object.getPrototypeOf(value) === null ? Object.create(null) : {};
		this.graph.set(value, out);
		for (const key of Object.keys(value)) {
			const entry = this.copy((value as Record<string, unknown>)[key], depth + 1);
			// `__proto__` as a key of parsed JSON is an ordinary property; an assignment would set the prototype.
			if (key === '__proto__') Object.defineProperty(out, key, { value: entry, enumerable: true, writable: true, configurable: true });
			else out[key] = entry;
		}
		// The engine's own marks (composition-metadata.ts) are sets that nothing changes once the composition is made.
		for (const symbol of Object.getOwnPropertySymbols(value)) out[symbol] = (value as Record<symbol, unknown>)[symbol];
		return out as T;
	}
}

/** One question to the host and its answer. `text` and `size` belong to the measurement's; `subject` is the style, reference or source. */
interface Question { ask: Ask; subject: unknown; text: string; size: number; answer: unknown }
type Ask = 'measure' | 'resolveStyle' | 'outlineBounds' | 'resolveColor' | 'resolveRunColor' | 'pictureLuminance' | 'pictureSizes';
const OPTION_CALLS = ['resolveColor', 'resolveRunColor', 'pictureLuminance', 'pictureSizes'] as const;
const MEASUREMENT_CALLS = ['resolveStyle', 'outlineBounds'] as const;

function answer(question: Question, options: ComposeSlideOptions): unknown {
	const measurement = options.textMeasurement!;
	switch (question.ask) {
		case 'measure': return measurement.measure(question.text, question.size, { ...question.subject as TextStyle });
		case 'resolveStyle': return measurement.resolveStyle!({ ...question.subject as TextStyle });
		case 'outlineBounds': return measurement.outlineBounds!(question.text, question.size, { ...question.subject as TextStyle });
		default: return (options[question.ask] as (subject: unknown) => unknown)(question.subject);
	}
}

/** The host's callbacks with every distinct question logged; `failed` once an answer cannot be kept (a throw, a planner of its own). */
class Recorder {
	readonly log: Question[] = [];
	failed = false;
	private readonly styles = new Map<string, TextStyle>();

	private keep(ask: Ask, subject: unknown, text: string, size: number, value: unknown): void {
		if (this.failed) return;
		try { this.log.push({ ask, subject, text, size, answer: value !== null && typeof value === 'object' ? new Copier(new Map()).copy(value) : value }); }
		catch { this.failed = true; }
	}
	private call<T>(run: () => T): T {
		try { return run(); } catch (error) { this.failed = true; throw error; }
	}
	private style(key: string, style: TextStyle): TextStyle {
		let kept = this.styles.get(key);
		if (!kept) {
			try { kept = new Copier(new Map()).copy(style); } catch { this.failed = true; kept = style; }
			this.styles.set(key, kept);
		}
		return kept;
	}

	/** The measurement composition uses for this call: `memoize` keeps the widths, so `measure` here is asked each question once. */
	measurement(host: TextMeasurement): TextMeasurement {
		const recorded = Object.create(host) as TextMeasurement, seen = new Set<string>();
		const first = (key: string): boolean => !seen.has(key) && !!seen.add(key);
		recorded.measure = (text, size, style) => {
			const width = this.call(() => host.measure(text, size, style)), key = styleKey(style);
			if (first(`m${size}\u0000${key}\u0000${text}`)) this.keep('measure', this.style(key, style), text, size, width);
			return width;
		};
		if (typeof host.resolveStyle === 'function') recorded.resolveStyle = style => {
			const key = styleKey(style), resolved = this.call(() => host.resolveStyle!(style));
			if (first(`r${key}`)) this.keep('resolveStyle', this.style(key, style), '', 0, resolved);
			return resolved;
		};
		if (typeof host.outlineBounds === 'function') recorded.outlineBounds = (text, size, style) => {
			const key = styleKey(style), bounds = this.call(() => host.outlineBounds!(text, size, style));
			if (first(`o${size}\u0000${key}\u0000${text}`)) this.keep('outlineBounds', this.style(key, style), text, size, bounds);
			return bounds;
		};
		if (typeof host.forScripts === 'function') recorded.forScripts = profile => { this.failed = true; return host.forScripts!(profile); };
		return recorded;
	}
	option(name: typeof OPTION_CALLS[number], host: (subject: never) => unknown): (subject: unknown) => unknown {
		const seen = new Set<unknown>();
		return subject => {
			const value = this.call(() => (host as (subject: unknown) => unknown)(subject));
			const key = subject !== null && typeof subject === 'object' ? JSON.stringify(subject) : subject;
			if (!seen.has(key)) {
				seen.add(key);
				let kept = subject;
				if (subject !== null && typeof subject === 'object') try { kept = new Copier(new Map()).copy(subject); } catch { this.failed = true; }
				this.keep(name, kept, '', 0, value);
			}
			return value;
		};
	}
}
const styleKey = (style: TextStyle): string => !style || typeof style !== 'object' ? String(style) : JSON.stringify(style);

const sameList = (a: unknown[], b: unknown[]): boolean => a.length === b.length && a.every((value, index) => value === b[index]);

/** Which of the deck's slides a composition read (its language, citations of slides before it), so an entry compares only those. */
function watchedSlides(slides: unknown[]): { slides: unknown[]; read: Set<number>; counted: () => boolean } {
	const read = new Set<number>();
	let counted = false;
	const proxy = new Proxy(slides, {
		get(target, key) {
			if (typeof key === 'string') {
				const index = Number(key);
				if (Number.isInteger(index) && index >= 0) read.add(index);
				else if (key === 'length') counted = true;
			}
			return Reflect.get(target, key) as unknown;
		},
		has(target, key) { counted = true; return Reflect.has(target, key); },
		ownKeys(target) { counted = true; return Reflect.ownKeys(target); },
	});
	return { slides: proxy, read, counted: () => counted };
}

interface Entry {
	context: unknown;
	input: unknown;
	options: Record<string, unknown>;
	calls: string;
	slides: Map<number, unknown>;
	count: number | undefined;
	log: Question[];
	/** The icon registry's state when the composition drew an icon: the same icons draw, or fail, only while it is unchanged. */
	icons: unknown[] | undefined;
	/** opf#509: the engine that measured the slide's equations. */
	math?: object | 'none';
	result: SlideComposition;
	weight: number;
}

let entries: Entry[] = [], weight = 0;
let contexts: unknown[] = [];

/** Forget every kept composition (tests and benchmarks). */
export function clearCompositionCache(): void { entries = []; contexts = []; weight = 0; }

/** The host's callbacks a composition can use; an entry belongs to one set of them (a measurement without outlines composes differently). */
const callsOf = (options: ComposeSlideOptions): string => [
	...OPTION_CALLS.map(name => typeof options[name]),
	options.textMeasurement === undefined ? 'none' : MEASUREMENT_CALLS.map(name => typeof options.textMeasurement![name]).join(),
].join('|');

export function cachedComposition(input: unknown, options: ComposeSlideOptions, compose: (input: unknown, options: ComposeSlideOptions) => SlideComposition): SlideComposition {
	const { textMeasurement, presentation, resolveColor, resolveRunColor, pictureLuminance, pictureSizes, ...rest } = options;
	const deck = presentation as Record<string, unknown> | undefined;
	if (Object.getOwnPropertySymbols(options).length || input === null || typeof input !== 'object'
		|| textMeasurement !== undefined && (textMeasurement === null || typeof textMeasurement.measure !== 'function')
		|| deck !== undefined && (deck === null || typeof deck !== 'object' || !plainPrototype(deck))) return compose(input, options);
	const slides = Array.isArray(deck?.slides) ? deck.slides as unknown[] : undefined;
	const { slides: _slides, ...metadata } = deck ?? {};
	const context = deck === undefined ? undefined : contexts.find(known => same(known, metadata));
	if (context !== undefined && context !== contexts.at(-1)) contexts = [...contexts.filter(known => known !== context), context];
	const calls = callsOf(options);
	if (deck === undefined || context !== undefined) for (let index = entries.length - 1; index >= 0; index--) {
		const entry = entries[index]!;
		if (entry.context !== context || entry.calls !== calls || entry.options.slideIndex !== rest.slideIndex || !same(entry.options, rest) || !same(entry.input, input)) continue;
		if (entry.count !== undefined && entry.count !== slides?.length || ![...entry.slides].every(([at, slide]) => same(slide, slides?.[at]))) continue;
		if (entry.icons && !sameList(entry.icons, iconRegistryState())) continue;
		if (entry.math && entry.math !== (mathEngine() ?? 'none')) continue;
		if (!replays(entry.log, options)) continue;
		entries.splice(index, 1);
		entries.push(entry);
		const graph: Graph = new Map();
		pair(entry.input, input, graph);
		pair(entry.options, rest, graph);
		if (context !== undefined) pair(context, metadata, graph);
		for (const [at, slide] of entry.slides) pair(slide, slides![at], graph);
		return new Copier(graph).copy(entry.result);
	}

	const recorder = new Recorder(), watched = slides && watchedSlides(slides), loading = stillLoadingAnswers(), icons = iconReads();
	const result = compose(input, {
		...options,
		...(textMeasurement ? { textMeasurement: recorder.measurement(textMeasurement) } : {}),
		...(watched ? { presentation: { ...deck, slides: watched.slides } as ComposeSlideOptions['presentation'] } : {}),
		...Object.fromEntries(OPTION_CALLS.flatMap(name => typeof options[name] === 'function' ? [[name, recorder.option(name, options[name] as (subject: never) => unknown)]] : [])),
	});
	if (!recorder.failed && loading === stillLoadingAnswers()) try {
		const copier = new Copier(new Map(), watched?.slides);
		let kept = context;
		if (deck !== undefined) {
			if (kept === undefined) {
				kept = copier.copy(metadata);
				contexts.push(kept);
				if (contexts.length > MAX_CONTEXTS) {
					const dropped = contexts.shift();
					entries = entries.filter(entry => {
						if (entry.context !== dropped) return true;
						weight -= entry.weight;
						return false;
					});
				}
			} else pair(metadata, kept, copier.graph);
		}
		const entry: Entry = {
			context: kept, calls, input: copier.copy(input), options: copier.copy(rest) as Record<string, unknown>,
			slides: new Map([...watched?.read ?? []].map(at => [at, copier.copy(slides![at])])),
			count: watched?.counted() ? slides!.length : undefined,
			log: recorder.log, icons: icons === iconReads() ? undefined : iconRegistryState(), ...(hasMath(input) ? { math: mathEngine() ?? 'none' as const } : {}), result: copier.copy(result), weight: 0,
		};
		entry.weight = copier.nodes + entry.log.length;
		if (entry.weight <= MAX_WEIGHT / 4) {
			entries.push(entry);
			weight += entry.weight;
			while (weight > MAX_WEIGHT || entries.length > MAX_ENTRIES) weight -= entries.shift()!.weight;
		}
	} catch (error) { if (!(error instanceof Uncacheable)) throw error; }
	return result;
}

/** Whether the caller's callbacks answer every logged question as they were answered. A host that throws is left to the composition. */
function replays(log: Question[], options: ComposeSlideOptions): boolean {
	try {
		for (const question of log) if (!same(question.answer, answer(question, options))) return false;
		return true;
	} catch { return false; }
}
