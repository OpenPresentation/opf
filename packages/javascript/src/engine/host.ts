// What the engine asks of the place it runs in. `convert` and `open` are one engine (conversion.ts, pipeline.ts, export.ts,
// pptx-import.ts) over a host: Node's finds the installed packages, reads files and folders and downloads pictures (../node/host.ts);
// a browser's or a worker's is what the call's options give it (memory.ts).
import type { Catalog } from "../core.js";
import type { ExportFile } from "./export.js";
import type { ImageResolver, ResolvedImage } from "./images.js";
import type { Diagnostic, Drawing, FontsHandle, KeyxModule, OdpModule, Peer, PptxModule } from "./peers.js";
import type { Reporter } from "./reporter.js";

/** What the web page and the video take. */
export interface PresentRun {
	presentation: unknown;
	stem: string;
	fonts: unknown;
	renderOptions: Record<string, unknown>;
	catalogs: readonly Catalog[];
	date?: string;
	continuation: boolean;
	clip(source: string): Promise<Uint8Array | null>;
	report(diagnostic: Diagnostic): void;
}
export interface WebPageRun extends PresentRun {
	zip: boolean;
	/** The pictures the deck draws, by source, and how one is read. */
	pictures: readonly string[];
	picture(source: string): ResolvedImage | undefined;
}
export interface VideoRun extends PresentRun {
	clickSeconds: number;
	fps?: number;
	height?: number;
}
/** The writer of one of the two formats that play the deck. */
export interface Presenters {
	html: (run: WebPageRun) => Promise<ExportFile>;
	mp4: (run: VideoRun) => Promise<ExportFile>;
}

/** Fonts prepared for one export; `release` returns a handle other exports share. */
export interface HostFonts {
	handle: FontsHandle;
	release?(): void;
}

export interface EngineHost {
	/** The catalogs of a call that names none. */
	catalogs(): readonly Catalog[];
	loadRenderer(): Promise<Drawing>;
	loadPptx(): Promise<Peer<PptxModule>>;
	loadOdp(): Promise<Peer<OdpModule>>;
	loadKeyx(): Promise<Peer<KeyxModule>>;
	/** Loads the writer of a format that plays the deck. */
	presenters: { [Format in keyof Presenters]: () => Promise<Presenters[Format]> };
	/** The font files of the folders `fonts` names, for a call without a fonts handle. */
	listFonts(folders: string[], label: string): Promise<string[]>;
	/** A handle for a call without one. */
	prepareFonts(renderer: Drawing, presentation: unknown, userFonts: string[], reporter: Reporter, embedScriptFonts: boolean, renderOptions: Record<string, unknown>): Promise<HostFonts>;
	/** The deck's pictures and clips; `flags` names the option as the command's. */
	images(assetDir: string | undefined, reporter: Reporter, flags: boolean): ImageResolver;
	/** The file system, where there is one. */
	files?: HostFiles;
}

export interface HostFiles {
	read(file: string): Promise<Uint8Array>;
	path: { basename(file: string, extension?: string): string; dirname(file: string): string; extname(file: string): string; join(...parts: string[]): string; resolve(file: string): string };
}
