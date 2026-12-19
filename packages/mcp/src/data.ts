// The data the OPF MCP server serves, bundled at build time and never read from disk: the user-facing documentation pages and the
// example decks come from core's generated modules (`@openpresentation/opf/docs`, `/examples`, built from docs/ and examples/),
// the skill entrypoints and their references from the `OPF_MCP_SKILLS` constant, and the recent release notes from `OPF_MCP_WHATS_NEW`,
// both inlined by tsup from skills/ and CHANGELOG.md, and the image files the examples name from `OPF_MCP_EXAMPLE_FILES`, inlined
// from core's dist/example-files (see tsup.config.ts).
import { docs } from "@openpresentation/opf/docs";
import { examples } from "@openpresentation/opf/examples";
import { installedIconSets } from "@openpresentation/gallery/icon-sets";
import type { DocPage, ExamplePage, OpfMcpSources } from "./server.js";

declare const OPF_MCP_SKILLS: Record<string, Record<string, string>>;
declare const OPF_MCP_WHATS_NEW: string;
declare const OPF_MCP_EXAMPLE_FILES: Record<string, string>;

/** The image files core ships for the example decks (dist/example-files), by their path under examples/, as data URIs. */
const EXAMPLE_FILES: Readonly<Record<string, string>> = OPF_MCP_EXAMPLE_FILES;

/**
 * The image files an example deck names by a relative path (`./assets/logo.svg`) that core ships, keyed by that path as the deck
 * writes it. The path is resolved against the deck's folder under examples/ and only looked up in EXAMPLE_FILES: nothing is read.
 */
function exampleFilesOf(file: string, deck: unknown): Record<string, string> | undefined {
	const folder = file.replace(/^examples\//, "").split("/").slice(0, -1);
	const found: Record<string, string> = {};
	const visit = (value: unknown): void => {
		if (typeof value === "string") {
			if (!value.startsWith("./") || Object.hasOwn(found, value)) return;
			const parts = [...folder];
			for (const part of value.slice(2).split("/")) {
				if (part === "..") parts.pop();
				else if (part !== "." && part !== "") parts.push(part);
			}
			const key = parts.join("/");
			if (Object.hasOwn(EXAMPLE_FILES, key)) found[value] = EXAMPLE_FILES[key] as string;
		} else if (Array.isArray(value)) value.forEach(visit);
		else if (value && typeof value === "object") Object.values(value).forEach(visit);
	};
	visit(deck);
	return Object.keys(found).length ? found : undefined;
}

/**
 * The documentation pages for people and agents who use OPF, by slug. Core bundles every top-level page of docs/; this list leaves
 * out what is for the maintainers: handoffs, evidence, status and backlog notes, security and release runbooks, the compatibility
 * matrix. A new page is listed here on purpose (the test checks every slug exists and that no dated or handoff page is listed).
 */
export const DOC_SLUGS: readonly string[] = [
	"format-card",
	"how-opf-works",
	"quickstart",
	"llm-authoring",
	"agent-skills",
	"mcp",
	"schema-reference",
	"validate",
	"finding-schema-reference",
	"content-payloads",
	"diagrams",
	"content-item-design-overrides",
	"design-resolution",
	"dynamic-composition",
	"placement",
	"layout-templates",
	"slide-sizes",
	"slide-design-principles",
	"rich-text",
	"numbered-lists",
	"table-text-colors",
	"image-treatments",
	"shapes",
	"shape-effects",
	"smartart",
	"icons",
	"chart-options",
	"chart-table-data",
	"data-sources",
	"footnotes-citations-captions",
	"templates-and-variables",
	"data-import",
	"catalog-schema-reference",
	"default-catalog",
	"examples",
	"stats",
	"markdown",
	"yaml",
	"conversions",
	"patch-diff-merge-format",
	"node",
	"cli",
	"live-editor",
	"open-ecosystem",
];

// RR-63: the gallery icon sets over the installed package's files where this runtime reads them (Node: the stdio server, a Node host),
// else none (a Worker or a browser: there are no files to read, so there a set icon is unregistered, as in the lean server, instead of
// failing on every load). A Worker host that serves the files passes sources.iconSets: galleryIconSets(fetchIcons(url, env.ASSETS)).
const ICON_SETS = installedIconSets();

/** The bundled sources. Pass `{ ...defaultSources(), examples: [] }` to a host that must stay small. */
export function defaultSources(): OpfMcpSources {
	const bySlug = new Map(docs.map((doc) => [doc.slug, doc]));
	return {
		docs: DOC_SLUGS.flatMap((slug): DocPage[] => {
			const doc = bySlug.get(slug);
			return doc ? [{ slug: doc.slug, title: doc.title, markdown: doc.markdown }] : [];
		}),
		examples: examples.map((example): ExamplePage => {
			const files = exampleFilesOf(example.file, example.deck);
			return { slug: example.slug, category: example.category, gallery: example.gallery, file: example.file, deck: example.deck, ...(files ? { files } : {}) };
		}),
		skills: OPF_MCP_SKILLS,
		whatsNew: OPF_MCP_WHATS_NEW,
		// LH-14, RR-63: the gallery icon sets, read one icon at a time from the installed package (ICON_SETS, above).
		...(ICON_SETS ? { iconSets: ICON_SETS } : {}),
	};
}
