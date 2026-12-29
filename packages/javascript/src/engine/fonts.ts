// What an export says about its fonts handle: the faces an SVG carries and the substitutions made, whoever prepared the handle.
import { fontPolicyFor } from "../font-policy.js";
import type { EmbeddedFace, FontsHandle } from "./peers.js";
import type { Reporter } from "./reporter.js";

/**
 * Faces an SVG should carry for `text`. `"fonts"` (the default) marks every face `embed: "used"`, so the renderer embeds a face only
 * when the slide's text names its family and a slide in one family ships kilobytes of font rather than the whole pack. `"system"`
 * embeds none, and `"paths"` draws the text as outlines from the fonts handle itself, so it has no faces to list.
 */
export function embeddedFor(handle: FontsHandle, text: "fonts" | "system" | "paths" = "fonts"): (EmbeddedFace & { embed?: "used" })[] {
	return text === "fonts" ? handle.embeddedFonts.map((face) => Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(face), embed: { value: "used", enumerable: true, configurable: true, writable: true } }) as EmbeddedFace & { embed: "used" }) : [];
}

/**
 * The substitutions of the faces the export drew. A handle that loads faces as decks need them answers for a role no text uses (a theme's
 * code font) with whatever face it holds; the family is served all the same, so that is not a substitution to report.
 */
function drawnSubstitutions(handle: FontsHandle) {
	const names = handle.registry?.fontNames;
	return (handle.substitutions ?? []).filter((item) => {
		if (!item.substitute) return false;
		if (!names) return true;
		// Text says where it is; a lookup without a path only named a role's face.
		if (item.compatibility === "generic" && item.path === undefined) return false;
		const served = names.resolveFont?.({ fontFamily: item.requestedFamily, fontWeight: item.requestedWeight ?? 400, italic: item.italic ?? false });
		return !(served?.resolvedWeight !== undefined && !served.substitute);
	});
}

/** The substitutions made while rendering, one row per requested family and the face that stood in for it. */
export function substitutionRows(handle: FontsHandle) {
	const rows = new Map<string, { requested: string; resolved: string; compatibility: string }>();
	for (const item of drawnSubstitutions(handle)) {
		rows.set(`${item.requestedFamily}\u0000${item.resolvedFamily}`, { requested: item.requestedFamily, resolved: item.resolvedFamily, compatibility: item.compatibility });
	}
	return [...rows.values()].sort((a, b) => (a.requested + a.resolved < b.requested + b.resolved ? -1 : 1));
}

const SUBSTITUTE_KIND: Record<string, string> = {
	metric: "a metric-compatible substitute, so lines break as they would with the requested font",
	visual: "a visual substitute, so lines can break differently than with the requested font",
	generic: "the fallback face",
};

/**
 * One `fonts/font-substituted` info finding per requested family that was drawn with another face (Aptos with Intos): which face
 * stood in, how close it is, and why when the font policy says (a proprietary font OPF does not bundle). Not one per slide or weight.
 */
export function reportSubstitutions(reporter: Reporter, handle: FontsHandle) {
	const byFamily = new Map<string, { resolved: Set<string>; compatibility: Set<string>; licenseClass?: string }>();
	for (const item of drawnSubstitutions(handle)) {
		if (item.requestedFamily === item.resolvedFamily) continue;
		const entry = byFamily.get(item.requestedFamily) ?? { resolved: new Set<string>(), compatibility: new Set<string>() };
		entry.resolved.add(item.resolvedFamily);
		entry.compatibility.add(item.compatibility);
		if (item.licenseClass) entry.licenseClass = item.licenseClass;
		byFamily.set(item.requestedFamily, entry);
	}
	for (const [requested, entry] of [...byFamily].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
		const resolved = [...entry.resolved].sort();
		// The weakest tier any weight was drawn with describes the family.
		const compatibility = ["generic", "visual", "metric"].find((tier) => entry.compatibility.has(tier)) ?? [...entry.compatibility][0] ?? "visual";
		const reason =
			entry.licenseClass === "proprietary-standard"
				? `${requested} is a proprietary font that OPF does not bundle`
				: entry.licenseClass === "open"
					? `${requested} is openly licensed, but no font package OPF bundles serves it`
					: compatibility === "generic"
						? `no bundled face or declared replacement serves ${requested}`
						: !fontPolicyFor(requested)
							? `OPF does not know the font ${requested}`
							: undefined;
		const kind = SUBSTITUTE_KIND[compatibility] ?? `a ${compatibility} substitute`;
		reporter.add("fonts", {
			code: "font-substituted",
			path: "",
			message: `${requested} is drawn with ${resolved.join(" and ")}, ${kind}${reason ? `: ${reason}` : ""}.`,
			requested,
			resolved,
			compatibility,
			...(entry.licenseClass ? { licenseClass: entry.licenseClass } : {}),
		});
	}
}
