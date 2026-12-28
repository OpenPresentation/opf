// The one import engine: a PowerPoint file to an OPF presentation through opf-pptx `fromPptx`, and an OpenDocument presentation
// (LibreOffice Impress) through opf-odp `fromOdp` (the optional peers, see peers.ts). `convert` and `open` of
// `@openpresentation/opf` and `opf convert` all run them.
// Import is a conversion, not a lossless round trip for arbitrary decks: what it cannot keep is reported as diagnostics.
// The same file gives the same presentation: nothing is fetched and no clock is read.
import type { Catalog } from "../core.js";
import type { Diagnostic, OdpModule, Peer, PptxModule } from "./peers.js";
import { loadPptx } from "./peers.js";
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

/** Read an OpenDocument presentation. What it could not keep is added to `reporter` at the slide it was on. */
export async function runOdpImport(bytes: Uint8Array, reporter: Reporter, odp: Peer<OdpModule>): Promise<ImportRun> {
	try {
		const onDiagnostic = ({ path: part, slide, ...diagnostic }: Diagnostic) => reporter.add("import", { ...diagnostic, ...(typeof slide === "number" ? { path: `slides.${slide - 1}` } : {}), ...(part === undefined ? {} : { part }) });
		return { presentation: await odp.module.fromOdp(bytes, { onDiagnostic }) };
	} catch (error) {
		return failed(reporter, error);
	}
}

/** Read a PowerPoint file. Diagnostics (and the error finding of a failure) are added to `reporter`. Throws an `OPFApiError` when opf-pptx is missing or too old. */
export async function runImport(bytes: Uint8Array, options: { catalogs?: readonly Catalog[]; signals?: boolean }, reporter: Reporter, loaded?: Peer<PptxModule>): Promise<ImportRun> {
	const pptx = loaded ?? (await loadPptx());
	try {
		const onDiagnostic = (diagnostic: Diagnostic) => reporter.add("import", diagnostic);
		const catalogOptions = options.catalogs === undefined ? {} : { catalogs: options.catalogs };
		if (options.signals) {
			const result = (await pptx.module.fromPptx(bytes, { ...catalogOptions, onDiagnostic, signals: true })) as unknown as { presentation: Record<string, unknown>; signals: { version?: number } };
			return { presentation: result.presentation, signals: result.signals };
		}
		return { presentation: await pptx.module.fromPptx(bytes, { ...catalogOptions, onDiagnostic }) };
	} catch (error) {
		return failed(reporter, error);
	}
}
