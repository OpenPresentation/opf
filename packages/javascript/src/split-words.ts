import type { ComposedItem, ListFit, RichTextFit, SourceTextFit, TextFit } from './composition.js';

/** OPF 0.38.2: a word or a figure of a composed slide that a line break cuts ("Bottleneck" over "s", "27" over "%"). Internal module. */
export interface SplitWord {
	/** The dotted path of the text it is in. */
	path: string;
	word: string;
	/** The parts, as the two lines draw them. */
	parts: [string, string];
}

const WORD = /^[\p{L}\p{N}\p{M}]$/u;
/** Scripts written without spaces: a line breaks between any two of their characters. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}]/u;
const DIGIT = /^\p{Nd}$/u;

/** Whether a soft break between `before` and `after` (two neighbor characters of the source) cuts a word or a figure. */
function cuts(before: string, after: string): boolean {
	if (UNSPACED.test(before) || UNSPACED.test(after)) return false;
	if (WORD.test(before) && WORD.test(after)) return true;
	return (DIGIT.test(before) && /^[%\u2030\u066a.,]$/u.test(after)) || (/^[.,\p{Sc}]$/u.test(before) && DIGIT.test(after));
}

/** The first word a soft line break of the fit cuts, if any. */
function firstCut(fit: TextFit): [string, string] | undefined {
	const at = (line: string, next: string): [string, string] | undefined => {
		const before = [...line].at(-1), after = [...next][0];
		return before !== undefined && after !== undefined && cuts(before, after) ? [/\S*$/u.exec(line)![0], /^\S*/u.exec(next)![0]] : undefined;
	};
	if ('richLines' in fit) {
		const lines = (fit as RichTextFit).richLines.map((line) => line.fragments.filter((fragment) => fragment.kind === undefined));
		for (let index = 1; index < lines.length; index++) {
			const last = lines[index - 1]!.at(-1), first = lines[index]![0];
			// A line that ends where the next one starts, in one run: nothing (a space, a line break) stood between them.
			if (!last || !first || last.runIndex !== first.runIndex || last.end !== first.start) continue;
			const text = (fragments: typeof lines[number]) => fragments.map((fragment) => fragment.text).join('');
			const found = at(text(lines[index - 1]!), text(lines[index]!));
			if (found) return found;
		}
		return undefined;
	}
	const source = (fit as Partial<SourceTextFit>).sourceLines;
	for (let index = 0; source && index + 1 < source.length; index++) {
		const line = source[index]!;
		if (line.boundary !== 'soft' || line.end !== line.nextStart || fit.lines[index]!.length !== line.end - line.start) continue;
		const found = at(fit.lines[index]!, fit.lines[index + 1]!);
		if (found) return found;
	}
	return undefined;
}

/** The first cut word of each text a composed item draws: its text, its list's entries, or the parts of a metric, quote or timeline. */
export function splitWords(item: ComposedItem): SplitWord[] {
	const result: SplitWord[] = [];
	const add = (path: string, fit: TextFit | undefined) => {
		const parts = fit && firstCut(fit);
		if (parts) result.push({ path, word: parts.join(''), parts });
	};
	const parts = (item.metricLayout ?? item.quoteLayout ?? item.timelineLayout)?.parts as readonly { path?: string; fit?: TextFit; visible?: boolean }[] | undefined;
	if (parts) for (const part of parts) { if (part.visible !== false) add(part.path ?? item.path, part.fit); }
	else if (item.text && 'listEntries' in item.text) {
		for (const entry of (item.text as ListFit).listEntries) {
			add(entry.textPath ?? item.path, entry.text);
			add(entry.descriptionPath ?? item.path, entry.description);
		}
	} else if (item.field !== 'code') add(item.path, item.text);
	return result;
}
