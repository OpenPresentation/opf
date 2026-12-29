// Locks (opf#1434, docs/locks.md): `locked` on the deck, a slide or a block. `checkLocks` compares a deck before and after an edit and
// says what the first refused change is. It works on what an operation changes and not on where it is written, so one that replaces
// the whole `slides` array is judged by the slides it changes. A lock is a rule for tools that edit; the file itself stays open.
import { matchArrays } from "./diff-match.js";
import { applyPatch, formatPointer, jsonEqual, normalizePatch, parsePointer, resolveIdPatch } from "./patch.js";

/** `true`: nothing changes but the variables. `"design"`: the words can change, the look and the arrangement cannot. */
export type LockLevel = true | "design";

/** What a refused change tried: to change, delete, move or add something, or to change the lock itself. */
export type LockedChange = "change" | "remove" | "move" | "add" | "unlock";

export interface LockRefusal {
	/** JSON Pointer of the refused change: in the deck as it is now, or in the edited deck when the edit adds something. */
	path: string;
	/** JSON Pointer of the deck (`""`), slide or block that has the lock. */
	lockedBy: string;
	lock: LockLevel;
	change: LockedChange;
	/** One sentence for the person who edits. */
	message: string;
}

/** Thrown by `edit` when the patch changes a locked part. */
export class OPFLockError extends Error {
	readonly code = "locked";
	readonly refusal: LockRefusal;
	constructor(refusal: LockRefusal) {
		super(refusal.message);
		this.name = "OPFLockError";
		this.refusal = refusal;
	}
}

type Rec = Record<string, unknown>;
const isRec = (value: unknown): value is Rec => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Root keys no lock covers: filling a template, reviewing it and recording where it came from are not edits of the deck. */
const OPEN_ROOT_KEYS = new Set(["variables", "comments", "madeFrom"]);

/** The keys of a slide or block that hold its words and numbers. */
const WORD_ROOTS = new Set(["title", "subtitle", "tag", "text", "list", "bullets", "caption", "quote", "metric", "table", "chart", "timeline", "code", "diagram", "math", "notes"]);
/** The keys below them that a change of the words may touch. Any other key is part of the look. */
const WORD_KEYS = new Set([
	...WORD_ROOTS, "id", "extensions", "label", "description", "value", "unit", "delta", "trend", "sentiment", "attribution", "role", "source", "alt", "cells", "rows", "columns", "name", "data",
	"events", "when", "what", "duration", "status", "cite", "footnote", "link", "language", "filename", "labels", "values", "series", "categories", "assistant", "syntax", "axisTitles", "axes",
]);

function lockValue(value: unknown): LockLevel | false | undefined {
	return value === true || value === "design" || value === false ? value : undefined;
}

/** True when any part of the deck has a lock. */
export function hasLocks(document: unknown): boolean {
	const locked = (part: unknown): boolean => isRec(part) && (lockValue(part.locked) === true || part.locked === "design" || list(part.blocks).some(locked));
	return isRec(document) && (locked({ locked: document.locked }) || list(document.slides).some(locked));
}

export interface EffectiveLock {
	lock: LockLevel;
	/** JSON Pointer of the deck (`""`), slide or block that has the lock. */
	lockedBy: string;
}

/** The lock of one part inside a part whose lock is `outer`. */
function lockOf(part: unknown, path: string, outer: EffectiveLock | undefined): EffectiveLock | undefined {
	const lock = isRec(part) ? lockValue(part.locked) : undefined;
	return lock === undefined ? outer : lock === false ? undefined : { lock, lockedBy: path };
}

/** The lock that holds at a JSON Pointer: the nearest `locked` of the block, the groups around it, the slide and the deck. `false` opens. */
export function lockAt(document: unknown, pointer: string): EffectiveLock | undefined {
	const tokens = parsePointer(pointer);
	if (!isRec(document) || OPEN_ROOT_KEYS.has(tokens[0] ?? "")) return undefined;
	let found = lockOf(document, "", undefined);
	let part: unknown = document;
	for (let at = 0; at + 1 < tokens.length && tokens[at] === (at === 0 ? "slides" : "blocks"); at += 2) {
		part = list((part as Rec)[tokens[at]!])[Number(tokens[at + 1])];
		if (!isRec(part)) break;
		found = lockOf(part, formatPointer(tokens.slice(0, at + 2)), found);
	}
	return found;
}

/** Every setting of the look inside a value, as `key:value`. */
function lookOf(value: unknown, found = new Set<string>()): Set<string> {
	if (Array.isArray(value)) for (const entry of value) lookOf(entry, found);
	else if (isRec(value)) for (const [key, entry] of Object.entries(value)) WORD_KEYS.has(key) ? lookOf(entry, found) : found.add(`${key}:${JSON.stringify(entry)}`);
	return found;
}

/** The look settings that `after` has and `before` does not. A list item's level belongs to its words. */
const addsLook = (before: unknown, after: unknown): boolean => {
	const had = lookOf(before);
	return [...lookOf(after)].some((setting) => !had.has(setting) && !setting.startsWith("level:"));
};

/** True when a slide's or block's content changes only in its words: the same settings at every place that is in both. */
function wordsOnly(before: unknown, after: unknown): boolean {
	if (jsonEqual(before, after)) return true;
	if (isRec(before) && isRec(after)) {
		return [...new Set([...Object.keys(before), ...Object.keys(after)])].every((key) => (WORD_KEYS.has(key) ? wordsOnly(before[key], after[key]) : jsonEqual(before[key], after[key])));
	}
	if (Array.isArray(before) && Array.isArray(after) && before.length === after.length) return before.every((entry, index) => wordsOnly(entry, after[index])) || !addsLook(before, after);
	return !addsLook(before, after);
}

const NOUNS = { deck: "The deck", slide: "Slide", block: "A block on slide" };

function refusalOf(change: LockedChange, path: string, by: EffectiveLock): LockRefusal {
	const [kind, slide] = [by.lockedBy === "" ? "deck" : by.lockedBy.includes("/blocks/") ? "block" : "slide", Number(parsePointer(by.lockedBy)[1]) + 1] as const;
	const subject = kind === "deck" ? NOUNS.deck : `${NOUNS[kind]} ${slide}`;
	const what: Record<LockedChange, string> = {
		change: by.lock === "design" ? "its words can change, but not its look" : "only its variables can be filled in",
		remove: "it cannot be deleted",
		move: "it cannot be moved",
		add: kind === "deck" ? "slides cannot be added" : "nothing can be added to it",
		unlock: "unlock it first",
	};
	const removesInside = change === "remove" && path !== by.lockedBy, movesInside = change === "move" && path !== by.lockedBy;
	const rule = removesInside ? "nothing in it can be deleted" : movesInside ? "nothing in it can be moved" : what[change];
	return { path, lockedBy: by.lockedBy, lock: by.lock, change, message: `${subject} is locked${by.lock === "design" ? " in its design" : ""}: ${rule}.` };
}

/** The first lock inside a slide or block that is being deleted. */
function lockInside(part: unknown, path: string, listKey = "blocks"): EffectiveLock | undefined {
	if (!isRec(part)) return undefined;
	const lock = lockValue(part.locked);
	if (lock) return { lock, lockedBy: path };
	for (const [index, block] of list(part.blocks).entries()) {
		const found = lockInside(block, `${path}/${listKey}/${index}`);
		if (found) return found;
	}
	return undefined;
}

/** The first change between two states of a slide or block that a lock refuses. `path` is its place in the deck as it is now. */
function changedPart(before: Rec, after: Rec, path: string, outer: EffectiveLock | undefined): LockRefusal | undefined {
	const by = lockOf(before, path, outer);
	const deck = path === "";
	for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
		if (jsonEqual(before[key], after[key]) || (deck && OPEN_ROOT_KEYS.has(key))) continue;
		const at = `${path}${formatPointer([key])}`;
		if (key === (deck ? "slides" : "blocks") && Array.isArray(before[key]) && Array.isArray(after[key])) {
			const refusal = changedParts(before[key], after[key], at, by);
			if (refusal) return refusal;
			continue;
		}
		if (!by) {
			// An open slide may lose its blocks, but not the locked ones among them.
			const lost = key === "slides" || key === "blocks" ? lockInside({ blocks: before[key] }, path, key) : undefined;
			if (lost) return refusalOf("remove", lost.lockedBy, lost);
			continue;
		}
		if (key === "locked") return refusalOf("unlock", at, by);
		if (key === "id" && before.id === undefined) continue;
		if (by.lock === "design" && !deck && WORD_ROOTS.has(key) && (key === "notes" || (before[key] !== undefined && after[key] !== undefined)) && wordsOnly(before[key], after[key])) continue;
		return refusalOf("change", at, by);
	}
	return undefined;
}

/**
 * The locked entries that a new order moves. `order` is each kept entry's old index, in the new order. The fewest entries that explain
 * the order are the moved ones, and where two answers are equally short the open entry moved past the locked one.
 */
function movedLocked(order: readonly number[], locked: (index: number) => boolean): number[] {
	const weight = order.map((index) => (locked(index) ? 1 + 1 / (order.length + 1) : 1)), best: number[] = [], previous: number[] = [];
	order.forEach((index, at) => {
		best[at] = weight[at]!;
		previous[at] = -1;
		for (let before = 0; before < at; before++) if (order[before]! < index && best[before]! + weight[at]! > best[at]!) [best[at], previous[at]] = [best[before]! + weight[at]!, before];
	});
	const kept = new Set<number>();
	for (let at = best.indexOf(Math.max(...best)); at >= 0; at = previous[at]!) kept.add(order[at]!);
	return order.filter((index) => !kept.has(index) && locked(index));
}

/** The first refused change between two states of `slides` or `blocks`. `by` is the lock of what holds the list. */
function changedParts(before: unknown[], after: unknown[], path: string, by: EffectiveLock | undefined): LockRefusal | undefined {
	const match = matchArrays(before, after);
	// The same place with other content is an edit, not a deletion.
	const edited = new Set(before.length === after.length ? match.removed.filter((index) => match.added.includes(index)) : []);
	const pairs = [...match.pairs.map((pair) => [pair.a, pair.b] as const), ...[...edited].map((index) => [index, index] as const)].sort((one, other) => one[0] - other[0]);
	for (const index of match.removed) {
		if (edited.has(index)) continue;
		const at = `${path}/${index}`, lost = by ?? lockInside(before[index], at);
		if (lost) return refusalOf("remove", by ? at : lost.lockedBy, lost);
	}
	const added = match.added.find((index) => !edited.has(index));
	if (by && added !== undefined) return refusalOf("add", `${path}/${added}`, by);
	const lockFor = (index: number): EffectiveLock | undefined => by ?? lockOf(before[index], `${path}/${index}`, undefined);
	if (match.moved.size) {
		const order = [...pairs].sort((one, other) => one[1] - other[1]).map(([index]) => index);
		const [moved] = movedLocked(order, (index) => lockFor(index) !== undefined);
		if (moved !== undefined) return refusalOf("move", `${path}/${moved}`, lockFor(moved)!);
	}
	for (const [index, to] of pairs) {
		const was = before[index], now = after[to], at = `${path}/${index}`;
		if (isRec(was) && isRec(now)) {
			const refusal = changedPart(was, now, at, by);
			if (refusal) return refusal;
		} else if (by && !jsonEqual(was, now)) return refusalOf("change", at, by);
	}
	return undefined;
}

/**
 * Whether a lock refuses a change at a JSON Pointer, for a control that switches itself off before anybody uses it. `change` is what the
 * control does: `"change"` the value there (default), `"remove"` or `"move"` the slide or block, or `"add"` to the list. `checkLocks` has the last
 * word on the edit itself: under a `"design"` lock this allows a text or a chart as a whole, where only its words may change.
 */
export function lockRefusal(document: unknown, pointer: string, change: Exclude<LockedChange, "unlock"> = "change"): LockRefusal | undefined {
	if (!isRec(document) || !hasLocks(document)) return undefined;
	const tokens = parsePointer(pointer);
	if (change === "remove" || change === "move") {
		const by = lockAt(document, formatPointer(tokens.slice(0, -2))) ?? lockAt(document, pointer) ?? (change === "remove" ? lockInside(readPart(document, pointer), pointer) : undefined);
		return by && refusalOf(change, by.lockedBy === "" ? pointer : by.lockedBy, by);
	}
	const by = lockAt(document, pointer);
	if (!by) return undefined;
	if (change === "add") return refusalOf("add", pointer, by);
	if (tokens.at(-1) === "locked") return refusalOf("unlock", pointer, by);
	let at = 0;
	while (tokens[at] === (at === 0 ? "slides" : "blocks") && at + 1 < tokens.length) at += 2;
	const inside = tokens.slice(at);
	const words = at > 0 && inside.length > 0 && WORD_ROOTS.has(inside[0]!) && inside.every((token) => /^\d+$/.test(token) || WORD_KEYS.has(token));
	return by.lock === "design" && words ? undefined : refusalOf("change", pointer, by);
}

/** A slide or block that an operation takes from one place and puts in another. */
function movedPart(state: unknown, from: string, to: string): LockRefusal | undefined {
	const [source, target] = [from, to].map((pointer) => formatPointer(parsePointer(pointer).slice(0, -2))) as [string, string];
	const by = lockAt(state, source) ?? (source === target ? lockAt(state, from) : lockInside(readPart(state, from), from));
	if (by) return refusalOf("move", from, by);
	const into = lockAt(state, target);
	return into && refusalOf("add", to, into);
}

const isPart = (pointer: string): boolean => /^\/slides\/\d+(?:\/blocks\/\d+)*$/.test(pointer.replace(/\/-$/, "/0"));
const readPart = (state: unknown, pointer: string): unknown => parsePointer(pointer).reduce<unknown>((part, token) => (part as Rec | undefined)?.[token], state);

/**
 * Check an edit against the deck's locks. `edited` is a JSON Patch or the edited deck. Returns the first change a lock refuses, or
 * undefined when the edit may go ahead. In a patch, paths are read as each operation finds the deck, as `applyPatch` reads them. A patch
 * that does not apply throws `OPFPatchError`.
 */
export function checkLocks(document: unknown, edited: unknown): LockRefusal | undefined {
	if (!isRec(document) || !hasLocks(document)) return undefined;
	if (!Array.isArray(edited)) return isRec(edited) ? changedPart(document, edited, "", undefined) : undefined;
	let state: Rec = document;
	for (const operation of resolveIdPatch(document, normalizePatch(edited))) {
		const next = applyPatch(state, [operation]) as Rec;
		// A deck does not say who moved past whom; the operation does.
		const moves = operation.op === "move" && operation.from !== undefined && isPart(operation.from) && isPart(operation.path);
		const refusal = moves ? (operation.from === operation.path ? undefined : movedPart(state, operation.from!, operation.path)) : changedPart(state, next, "", undefined);
		if (refusal) return refusal;
		state = next;
	}
	return undefined;
}
