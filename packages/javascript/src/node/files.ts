// File helpers of the Node engine: output names and per-file atomic writes through a temporary sibling. The opf CLI uses the
// same functions through `@openpresentation/opf/internal/engine`. Slide selections are browser-safe, in ../slide-selection.ts.
import { randomUUID } from "node:crypto";
import { link, lstat, mkdir, open, readFile, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { OPFApiError } from "../api-errors.js";
import { deckStemOr } from "../engine/names.js";

export { checkOutputPattern, expandOutputPattern, outputKeys, padNumber, pointerOf } from "../engine/names.js";

/** `deck.opf.json` and `deck.pptx` both give `deck`; stdin gives `deck`. */
export function stemOf(input: string) {
	if (input === "-") return "deck";
	return path.basename(input).replace(/\.opf\.json$/i, "").replace(/\.(json|pptx|potx)$/i, "") || "deck";
}

/** The base name of the output files of `input` (`deckStemOr` with the input file's stem). */
export function deckStem(deck: unknown, input: string) {
	return deckStemOr(deck, stemOf(input));
}

export interface PlannedFile {
	file: string;
	bytes: Uint8Array;
}

function outputExists(file: string, flags: boolean, existing = 1, total = 1) {
	// Several files (one per slide): say how many are in the way and that none was written, so a script that shows only the end of the output
	// cannot read a refusal as a refresh.
	const many = total > 1 ? ` ${existing} of the ${total} files this would write already exist; nothing was written and they are unchanged.` : " Nothing was written.";
	return new OPFApiError(`Output already exists: ${file}.${many} ${flags ? `Use --force to replace ${total > 1 ? "them" : "it"}.` : `Pass overwrite: true (the default) to replace ${total > 1 ? "them" : "it"}.`}`, "output-exists", { details: total > 1 ? { path: file, existing, total } : { path: file } });
}

/**
 * Fail before writing anything when a destination exists (the commands without --force; `convert` with `overwrite: false`), is a symlink or is
 * not a regular file: `output-exists` and `output-not-file`, which the commands report at exit 1. `flags` false words the
 * message for the library API.
 */
export async function checkDestinations(files: string[], overwrite: boolean, flags = true) {
	const existing = overwrite ? [] : (await Promise.all(files.map((file) => lstat(file).then(() => file, () => undefined)))).filter((file): file is string => file !== undefined);
	for (const file of files) {
		try {
			const stat = await lstat(file);
			if (!overwrite) throw outputExists(existing[0] ?? file, flags, existing.length, files.length);
			if (!stat.isFile()) throw new OPFApiError(`Refusing to replace ${file}: it is a symlink, a directory or another non-regular file. Nothing was written.`, "output-not-file", { details: { path: file } });
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
		}
	}
}

/** Errors of `link` on a file system or sandbox that has no hard links (some containers, OneDrive and network shares on Windows, FAT) or a link across devices. */
const NO_HARD_LINKS = new Set(["EPERM", "ENOTSUP", "EOPNOTSUPP", "ENOSYS", "EXDEV"]);

/**
 * Publish a complete staged file at `output`, never replacing a file that is already there (the error is EEXIST, as `link`'s).
 * A hard link is atomic: the final name appears with every byte in place. Where the file system refuses links (RR-93), the
 * output is created exclusively (`wx`) and the staged bytes are copied in; a failed copy removes the partial output it created.
 * `link` is a parameter so a test can inject the refusal.
 */
export async function publishNew(temporary: string, output: string, publish: (from: string, to: string) => Promise<void> = link): Promise<void> {
	try {
		await publish(temporary, output);
		return;
	} catch (error) {
		if (!NO_HARD_LINKS.has((error as NodeJS.ErrnoException).code ?? "")) throw error;
	}
	const bytes = await readFile(temporary);
	const handle = await open(output, "wx");
	try {
		await handle.writeFile(bytes);
		await handle.close();
	} catch (error) {
		await handle.close().catch(() => undefined);
		await unlink(output).catch(() => undefined);
		throw error;
	}
}

/** Stage every file first, then publish each atomically. A later publication failure can leave earlier complete files. */
export async function writeFiles(files: PlannedFile[], overwrite: boolean, flags = true) {
	const unique = new Set(files.map((entry) => path.resolve(entry.file)));
	if (unique.size !== files.length) throw new OPFApiError("Two outputs would write the same file.", "invalid-option");
	await checkDestinations([...unique], overwrite, flags);
	const staged: { temporary: string; output: string }[] = [];
	try {
		for (const entry of files) {
			const output = path.resolve(entry.file);
			await mkdir(path.dirname(output), { recursive: true });
			const temporary = path.join(path.dirname(output), `.${path.basename(output)}.${randomUUID()}.tmp`);
			// Register ownership only after exclusive creation: a partial write must be cleaned up, but an EEXIST collision must not.
			const handle = await open(temporary, "wx");
			staged.push({ temporary, output });
			try {
				await handle.writeFile(entry.bytes);
			} finally {
				await handle.close();
			}
		}
		for (const item of staged) {
			if (overwrite) {
				await rename(item.temporary, item.output);
				item.temporary = "";
			} else {
				// A same-directory hardlink publishes complete bytes only if the final name is still absent; without hard links an exclusive create and copy does.
				try {
					await publishNew(item.temporary, item.output);
				} catch (error) {
					if ((error as NodeJS.ErrnoException).code === "EEXIST") throw outputExists(item.output, flags);
					throw error;
				}
			}
		}
	} finally {
		for (const item of staged) if (item.temporary) await unlink(item.temporary).catch(() => undefined);
	}
}
