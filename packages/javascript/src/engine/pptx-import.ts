// The one import engine: a PowerPoint file to an OPF presentation through opf-pptx `fromPptx`, and an OpenDocument presentation
// (LibreOffice Impress) through opf-odp `fromOdp` (the optional peers, see peers.ts). `convert` and `open` of
// `@openpresentation/opf` and `opf convert` all run them.
// Import is a conversion, not a lossless round trip for arbitrary decks: what it cannot keep is reported as diagnostics.
// The same file gives the same presentation: nothing is fetched and no clock is read.
import type { Catalog } from "../core.js";
import { type Diagnostic, type KeyxModule, type OdpModule, type Peer, type PptxModule, templateFunction } from "./peers.js";
import { type Reporter, reportThrown } from "./reporter.js";

export interface ImportRun {
	/** The imported presentation, undefined when `fromPptx` threw (the reporter then holds the error finding). */
	presentation?: Record<string, unknown>;
	/** With `signals`: the raw per-shape layout and style signals of the file. */
	signals?: { version?: number };
	failure?: { code: string; message: string };
}

const failed = (reporter: Reporter, error: unknown): ImportRun => {
	reportThrown(reporter, "import", error);
	const failure = error as { code?: unknown; message?: string };
	return { failure: { code: typeof failure?.code === "string" ? failure.code : "failed", message: failure?.message ?? String(error) } };
};

/** Whether these bytes are an OpenDocument presentation or template: its package starts with an uncompressed `mimetype` entry that says so. */
export function isOdp(bytes: Uint8Array): boolean {
	const head = String.fromCharCode(...bytes.subarray(0, 160));
	return head.startsWith("PK") && head.slice(30).startsWith("mimetype") && head.includes("application/vnd.oasis.opendocument.presentation");
}

/** The members of a ZIP, as its directory lists them: each name, and where its local header, its size and its method are. */
function* membersOf(bytes: Uint8Array): Generator<{ name: string; offset: number; size: number; deflated: boolean }> {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	// The end record, behind a comment of at most 64 KiB, says where the directory starts.
	let end = bytes.length - 22;
	for (const stop = Math.max(0, end - 0xffff); end >= stop && view.getUint32(end, true) !== 0x06054b50; end--);
	if (end < 0 || view.getUint32(end, true) !== 0x06054b50) return;
	let at = view.getUint32(end + 16, true);
	for (let left = view.getUint16(end + 10, true); left > 0 && at + 46 <= end && view.getUint32(at, true) === 0x02014b50; left--) {
		const length = view.getUint16(at + 28, true);
		yield { name: String.fromCharCode(...bytes.subarray(at + 46, at + 46 + Math.min(length, 64))), offset: view.getUint32(at + 42, true), size: view.getUint32(at + 20, true), deflated: view.getUint16(at + 10, true) === 8 };
		at += 46 + length + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
	}
}

/** Whether these bytes are a Keynote Interchange Format file: a ZIP with a `main.json` at its root. */
export function isKeyx(bytes: Uint8Array): boolean {
	for (const { name } of membersOf(bytes)) if (name === "main.json") return true;
	return false;
}

/** The presentation file these bytes are; a PowerPoint file unless they say otherwise. */
export const importFormatOfBytes = (bytes: Uint8Array): "pptx" | "odp" | "keyx" => (isOdp(bytes) ? "odp" : isKeyx(bytes) ? "keyx" : "pptx");

const TYPES_LIMIT = 4 * 1024 * 1024;

/** The text of a ZIP member, undefined past `TYPES_LIMIT`. */
async function memberText(data: Uint8Array, deflated: boolean): Promise<string | undefined> {
	if (!deflated) return new TextDecoder().decode(data);
	const reader = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
	const decoder = new TextDecoder();
	let text = "";
	for (let size = 0; ; ) {
		const { done, value } = await reader.read();
		if (done) return text + decoder.decode();
		size += value.length;
		if (size > TYPES_LIMIT) {
			await reader.cancel();
			return undefined;
		}
		text += decoder.decode(value, { stream: true });
	}
}

/** Whether these bytes are a PowerPoint template (`.potx`, `.potm`): the content type of its main part says so, whatever the file is called. */
export async function isPowerPointTemplate(bytes: Uint8Array): Promise<boolean> {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	for (const { name, offset, size, deflated } of membersOf(bytes)) {
		if (name !== "[Content_Types].xml" || offset + 30 > bytes.length) continue;
		const start = offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
		try {
			// A file that cannot be read is the importer's to refuse, in its own words.
			const types = await memberText(bytes.subarray(start, start + size), deflated);
			return /application\/vnd\.(?:openxmlformats-officedocument\.presentationml\.template\.main|ms-powerpoint\.template\.macroEnabled\.main)\+xml/.test(types ?? "");
		} catch {
			return false;
		}
	}
	return false;
}

const slideNote = (reporter: Reporter) => ({ path: part, slide, ...diagnostic }: Diagnostic) => reporter.add("import", { ...diagnostic, ...(typeof slide === "number" ? { path: `slides.${slide - 1}` } : {}), ...(part === undefined ? {} : { part }) });

/** Read a Keynote Interchange Format file. What it could not keep is added to `reporter` at the slide it was on. */
export async function runKeyxImport(bytes: Uint8Array, reporter: Reporter, keyx: Peer<KeyxModule>): Promise<ImportRun> {
	try {
		return { presentation: await keyx.module.fromKeyx(bytes, { onDiagnostic: slideNote(reporter) }) };
	} catch (error) {
		return failed(reporter, error);
	}
}

/** Read an OpenDocument presentation. What it could not keep is added to `reporter` at the slide it was on. */
export async function runOdpImport(bytes: Uint8Array, reporter: Reporter, odp: Peer<OdpModule>): Promise<ImportRun> {
	try {
		return { presentation: await odp.module.fromOdp(bytes, { onDiagnostic: slideNote(reporter) }) };
	} catch (error) {
		return failed(reporter, error);
	}
}

/** Read a PowerPoint file, or a template as a deck that starts from it (`signals` reads the slides a file has, a template's too). Diagnostics (and the error finding of a failure) are added to `reporter`. */
export async function runImport(bytes: Uint8Array, options: { catalogs?: readonly Catalog[]; signals?: boolean; templateSlides?: "none" | "keep" }, reporter: Reporter, pptx: Peer<PptxModule>): Promise<ImportRun> {
	const fromPotx = !options.signals && (await isPowerPointTemplate(bytes)) ? templateFunction(pptx, "fromPotx") : undefined;
	try {
		const onDiagnostic = (diagnostic: Diagnostic) => reporter.add("import", diagnostic);
		const catalogOptions = options.catalogs === undefined ? {} : { catalogs: options.catalogs };
		if (options.signals) {
			const result = (await pptx.module.fromPptx(bytes, { ...catalogOptions, onDiagnostic, signals: true })) as unknown as { presentation: Record<string, unknown>; signals: { version?: number } };
			return { presentation: result.presentation, signals: result.signals };
		}
		if (fromPotx) return { presentation: await fromPotx(bytes, { ...catalogOptions, onDiagnostic, ...(options.templateSlides ? { slides: options.templateSlides } : {}) }) };
		return { presentation: await pptx.module.fromPptx(bytes, { ...catalogOptions, onDiagnostic }) };
	} catch (error) {
		return failed(reporter, error);
	}
}
