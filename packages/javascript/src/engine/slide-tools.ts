// Marp, Slidev and reveal.js decks through the same renderer, fonts and pictures as every other export: the text of the deck and the
// files it names, and the reading of such a deck. No optional package but the renderer is needed.
import { OPFApiError } from "../api-errors.js";
import type { Catalog, Presentation } from "../core.js";
import { fromMarp } from "../slide-tools/marp-read.js";
import { toMarp } from "../slide-tools/marp-write.js";
import { fromReveal } from "../slide-tools/reveal-read.js";
import { toReveal } from "../slide-tools/reveal-write.js";
import { fromSlidev } from "../slide-tools/slidev-read.js";
import { toSlidev } from "../slide-tools/slidev-write.js";
import type { SlideRenderer } from "../slide-tools/write.js";
import type { ExportFile } from "./export.js";
import { toBase64 } from "./bytes.js";
import type { Drawing } from "./peers.js";
import type { ImportRun } from "./pptx-import.js";
import type { Reporter } from "./reporter.js";
import { type SlideToolFormat, slideToolMedia } from "./slide-tool-names.js";

const CLIP = /\.(?:mp4|m4v|webm|ogv|mov)$/i;
const CLIP_MEDIA: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", ogv: "video/ogg", mov: "video/quicktime" };

/** The clips in the deck's folder that the deck names. */
function clipsOf(value: unknown, found = new Set<string>()): Set<string> {
	if (typeof value === "string") {
		if (CLIP.test(value) && !/^[a-z][a-z0-9+.-]*:/i.test(value) && !value.includes("\n")) found.add(value);
	} else if (Array.isArray(value)) for (const item of value) clipsOf(item, found);
	else if (value && typeof value === "object") for (const item of Object.values(value)) clipsOf(item, found);
	return found;
}

export interface SlideToolEnvironment {
	format: SlideToolFormat;
	/** The base name of the deck: the files beside it are named after it. */
	stem: string;
	renderer: Drawing;
	reporter: Reporter;
	/** The renderer's options, `imageResolver` among them. */
	drawing: Record<string, unknown> & { imageResolver: (source: string, context: { path: string }) => unknown };
	clip: (source: string) => Promise<Uint8Array | null>;
	embedFonts: boolean;
	revealPath?: string;
}

/** Write a deck for a slide tool: the deck first, then the pictures, clips, fonts and style sheets it names, by their path from it. */
export async function writeSlideTool(presentation: unknown, environment: SlideToolEnvironment): Promise<ExportFile[]> {
	const { format, stem, renderer, reporter, drawing } = environment;
	const { module, name: packageName, version } = renderer.render;
	const lacking = ["drawSlide", "resolvePresentation"].filter((key) => typeof (module as unknown as Record<string, unknown>)[key] !== "function");
	if (lacking.length) throw new OPFApiError(`${packageName}@${version} does not provide ${lacking.join(", ")}, which a ${format} deck needs.`, "peer-too-old", { details: { package: packageName } });
	const clips = new Map<string, string>();
	const { slides, assets } = presentation as { slides?: unknown; assets?: unknown };
	for (const source of clipsOf([slides, assets])) {
		try {
			const bytes = await environment.clip(source);
			if (bytes) clips.set(source, `data:${CLIP_MEDIA[source.split(".").at(-1)?.toLowerCase() ?? ""]};base64,${toBase64(bytes)}`);
		} catch (error) {
			reporter.add("render", { code: "clip-not-embedded", path: "", message: (error as Error).message });
		}
	}
	// The files beside the deck are named in addresses and style sheets, so their folder has a plain name.
	// Each tool has a folder of its own, so one deck can be saved for all three in one place.
	const name = `${stem.replace(/[^\p{L}\p{N}_.-]+/gu, "-")}.${format}`;
	const options = {
		renderer: module as unknown as SlideRenderer,
		drawing: { ...drawing, imageResolver: (source: string, context?: { path: string }) => clips.get(source) ?? drawing.imageResolver(source, context ?? { path: "" }) },
		name,
		embedFonts: environment.embedFonts,
	};
	const deck = presentation as Presentation;
	const written = format === "marp" ? toMarp(deck, options) : format === "slidev" ? toSlidev(deck, options) : toReveal(deck, { ...options, ...(environment.revealPath === undefined ? {} : { revealPath: environment.revealPath }) });
	if (!written.lossless) reporter.add(format, { code: "not-kept", path: "", message: `Opening this deck again will not give back ${written.loss.slice(0, 5).join(", ")}${written.loss.length > 5 ? ` and ${written.loss.length - 5} more` : ""}.`, loss: written.loss });
	for (const path of written.atOnce) reporter.add(format, { code: "reveal-at-once", path, message: `This slide shows everything at once: ${format === "marp" ? "Marp shows one part for each click, in the order of the page, and this slide asks for another order or for several parts together" : `${format === "slidev" ? "Slidev" : "reveal.js"} cannot show its parts on the clicks the deck asks for`}.` });
	const theme = format === "marp" ? written.files.find((file) => file.type === "text/css") : undefined;
	if (theme) reporter.add(format, { code: "theme-file", path: "", message: `Marp takes a slide of this size only from a theme file. Show the deck with: marp <deck> --theme-set ${theme.name}`, file: theme.name });
	return [{ name: `${stem}.${format}.${format === "reveal" ? "html" : "md"}`, type: slideToolMedia(format), bytes: new TextEncoder().encode(written.text) }, ...written.files];
}

/** Read a deck of a slide tool. What has no OPF form is added to `reporter`, each at its place in the text. */
export function readSlideTool(bytes: Uint8Array, format: SlideToolFormat, catalogs: readonly Catalog[] | undefined, reporter: Reporter): ImportRun {
	const read = format === "marp" ? fromMarp : format === "slidev" ? fromSlidev : fromReveal;
	const result = read(new TextDecoder().decode(bytes), { validate: false, ...(catalogs ? { catalogs } : {}) });
	for (const finding of result.findings) reporter.addFinding(finding);
	const refused = result.findings.find((finding) => finding.severity === "error");
	if (refused) return { failure: { code: refused.ruleId.split("/").at(-1) as string, message: refused.message } };
	return { presentation: result.presentation as unknown as Record<string, unknown> };
}
