// `opf refresh <deck>` (opf#1435): new numbers, and with --template-was a newer template, in a deck that `opf fill` made, through core's
// `refresh`. The deck names its data, its row and its template in `madeFrom`; every edit of the slides stays.
import { existsSync } from "node:fs";
import path from "node:path";
import { type MadeFrom, type RefreshResult, OPFRefreshError, refresh } from "@openpresentation/opf";
import { type CommandSpec, oneOf, parseArgs, printHelp } from "./args.js";
import { DECK_MEDIA, deckFormatFlag, outputFormatOf, serialize } from "./deck.js";
import { CliError, usage } from "./errors.js";
import { dataFormatOf, nameFrom, readText } from "./io.js";
import { type Host, checked, destinationOf, envelope, failOnOf, inputFact, outputFact, printReport, readDeck, writeDeck } from "./runtime.js";

export const spec: CommandSpec = {
	name: "refresh",
	usage: ["opf refresh <deck|-> [output|-] [-i | --check] [--data <data|->] [--data-format <csv|tsv|json>] [--delimiter <c>] [--no-header]", "            [--template-was <file> [--template <file>] [--prefer <ours|theirs>]] [--partial] [--from <format>] [--to <format>] [--force] [--fail-on <level>]"],
	summary: "Bring new data, or a newer template, into a deck opf fill made.",
	operands: ["<deck> (a deck that opf fill made, or - for stdin)"],
	positional: [1, 2],
	values: ["data", "data-format", "delimiter", "template", "template-was", "prefer", "from", "to", "fail-on"],
	flags: ["in-place", "check", "no-header", "partial", "force"],
	help: `The deck's madeFrom names its data and its row, so opf refresh deck.opf.json -i reads the same file again and changes only the
values; every edit of the slides stays. --data names another file (and the deck remembers it). A variable with "keep": true is
left alone, and one the data has no value for keeps the value it had; both are listed. --check writes nothing and exits 1 when
a value would change.

A newer template comes in with --template-was: the version the deck was filled from (an earlier copy, or git show). What changed
between that version and the template (madeFrom.template, or --template) is applied to the deck. Where you and the template
changed the same thing, nothing is written (exit 1) and each place is listed; --prefer ours keeps the deck's side, theirs
takes the template's.

The deck goes to stdout, to the output, or back to the input with -i. The report { command, ok, input, outputs, findings, counts,
refresh: { changed, kept, notGiven, merge } } goes to stdout, or stderr when stdout carries the deck.

Examples:
  opf refresh globex.opf.json -i
  opf refresh globex.opf.json --data clients-q4.csv globex-q4.opf.json
  opf refresh globex.opf.json -i --template-was review-7.opf.json`,
};

/** A file the deck names. Only a name relative to the deck is followed: a deck from somebody else must not choose any file of this computer by its full path. */
function namedFile(deck: string, name: string | undefined, flag: string): string | undefined {
	if (name === undefined) return undefined;
	if (/^[a-z][a-z0-9+.-]*:/i.test(name) || path.isAbsolute(name) || path.win32.isAbsolute(name)) throw usage(`The deck names ${name}, which is not a file beside it. Give the file with ${flag}.`, "missing-value", { option: flag });
	return path.join(deck === "-" ? process.cwd() : path.dirname(path.resolve(deck)), name);
}

export async function run(args: string[], _host: Host): Promise<void> {
	const parsed = parseArgs(spec, args);
	if (parsed === "help") return printHelp(spec);
	const { positional, options } = parsed;
	const [input, output] = positional as [string, string | undefined];
	const failOn = failOnOf(options);
	const from = deckFormatFlag("--from", options.from);
	const to = deckFormatFlag("--to", options.to);
	const prefer = oneOf("--prefer", options.prefer, ["ours", "theirs"] as const);
	const dataFormat = oneOf("--data-format", options["data-format"], ["csv", "tsv", "json"] as const);
	const destination = destinationOf("refresh", input, output, options);
	const templateWas = options["template-was"] === undefined ? undefined : String(options["template-was"]);
	if (templateWas === undefined && (options.template !== undefined || prefer !== undefined)) throw usage("A newer template needs --template-was <file>, the version the deck was filled from: the difference between the two is what changes in the deck.", "missing-value", { option: "--template-was" });
	if ([input, options.data, options.template, templateWas].filter((file) => file === "-").length > 1) throw usage("stdin can supply only one input.");

	const source = await readDeck(input, { from, rewrite: destination.file !== "-" });
	const deck = source.value as { madeFrom?: MadeFrom } | null;
	const madeFrom: MadeFrom = deck && typeof deck === "object" && deck.madeFrom && typeof deck.madeFrom === "object" ? deck.madeFrom : {};
	const dataFile = options.data !== undefined ? String(options.data) : namedFile(input, madeFrom.data, "--data");
	if (dataFile === undefined && templateWas === undefined) throw usage("The deck does not name its data (madeFrom.data). Give the file with --data.", "missing-value", { option: "--data" });
	const raw = dataFile === undefined ? undefined : await readText(dataFile);
	const format = raw === undefined ? undefined : (dataFormat ?? dataFormatOf(dataFile as string) ?? (/^[\s\uFEFF]*[[{]/.test(raw) ? "json" : "csv"));
	const templateFile = options.template !== undefined ? String(options.template) : templateWas === undefined ? undefined : namedFile(input, madeFrom.template, "--template");
	if (templateWas !== undefined && templateFile === undefined) throw usage("The deck does not name its template (madeFrom.template). Give the file with --template.", "missing-value", { option: "--template" });
	const template = templateFile === undefined ? undefined : await readDeck(templateFile);
	const was = templateWas === undefined ? undefined : await readDeck(templateWas);
	const home = destination.file === "-" ? input : destination.file;
	const rename = (file: string | undefined, name: string | undefined) => (file === undefined || file === "-" ? name : nameFrom(home, file));

	let result: RefreshResult;
	try {
		result = refresh(source.value, raw, {
			...(format ? { format } : {}),
			...(options.delimiter !== undefined ? { delimiter: String(options.delimiter) } : {}),
			header: !options["no-header"],
			partial: options.partial === true,
			...(template && was ? { template: template.value, templateWas: was.value } : {}),
			...(prefer ? { prefer } : {}),
			dataName: rename(dataFile, madeFrom.data),
			templateName: templateFile === undefined && madeFrom.template !== undefined && home !== input ? moved(input, home, madeFrom.template) : rename(templateFile, madeFrom.template),
		});
	} catch (error) {
		if (error instanceof OPFRefreshError) throw new CliError(`${error.message} Nothing was written.`, error.code, 1);
		throw error;
	}
	const errors = result.diagnostics.filter((entry) => entry.severity === "error");
	if (errors.length) throw new CliError(`Refreshing failed: ${errors[0]?.message} Nothing was written.`, "fill-failed", 1, { errors });
	const summary = { changed: result.changed, kept: result.kept, notGiven: result.notGiven, ...(result.merge ? { merge: { ...result.merge, ...(result.merge.clean ? {} : { resolvedWith: prefer ?? null }) } } : {}) };
	if (result.merge && !result.merge.clean && prefer === undefined) {
		const count = result.merge.conflicts.length;
		throw new CliError(`You and the template changed the same thing in ${count} place${count === 1 ? "" : "s"}; nothing was written. Pass --prefer ours to keep the deck's side or --prefer theirs to take the template's.`, "merge-conflict", 1, { refresh: summary });
	}
	for (const { id, value, given } of result.kept) process.stderr.write(`note: '${id}' stays ${JSON.stringify(value)} ("keep": true); the data has ${JSON.stringify(given)}\n`);
	if (result.notGiven.length) process.stderr.write(`note: the data has no value for ${result.notGiven.map((id) => `'${id}'`).join(", ")}; the deck keeps what it had\n`);
	if (templateWas === undefined) await newerTemplate(input, madeFrom);
	const inputs = [inputFact(input, source.raw), ...(raw === undefined ? [] : [inputFact(dataFile as string, raw)]), ...(template ? [inputFact(templateFile as string, template.raw)] : []), ...(was ? [inputFact(templateWas as string, was.raw)] : [])];
	if (destination.check) {
		const check = checked("refresh", result.presentation, failOn);
		const kind = outputFormatOf(input, to, source);
		const stale = result.changed.length > 0 || (result.merge !== undefined && result.merge.applied.theirs > 0);
		printReport(envelope("refresh", { ok: !stale, input: inputs, outputs: [outputFact(input, serialize(result.presentation, kind), DECK_MEDIA[kind], { planned: true })], findings: check.findings, refresh: summary }));
		if (stale) process.exitCode = 1;
		return;
	}
	await writeDeck("refresh", result.presentation, destination, { source, inputFile: input, to, failOn, input: inputs, extra: { refresh: summary } });
}

/** The name of a file beside `deck`, as a deck written elsewhere names it. */
function moved(deck: string, home: string, name: string): string {
	if (/^[a-z][a-z0-9+.-]*:/i.test(name) || path.isAbsolute(name)) return name;
	return nameFrom(home, path.join(deck === "-" ? process.cwd() : path.dirname(path.resolve(deck)), name));
}

/** Say so when the template beside the deck has a higher version than the one it was filled from. A template that cannot be read says nothing: the refresh does not need it. */
async function newerTemplate(deck: string, madeFrom: MadeFrom): Promise<void> {
	if (madeFrom.templateVersion === undefined || madeFrom.template === undefined) return;
	try {
		const file = namedFile(deck, madeFrom.template, "--template") as string;
		if (!existsSync(file)) return;
		const version = ((await readDeck(file)).value as { version?: unknown } | null)?.version;
		if (typeof version === "number" && version > madeFrom.templateVersion) process.stderr.write(`note: ${madeFrom.template} is now at version ${version}; this deck was filled from version ${madeFrom.templateVersion}. --template-was <version ${madeFrom.templateVersion}> brings the changes in.\n`);
	} catch {
		// Not a template this command can read.
	}
}
