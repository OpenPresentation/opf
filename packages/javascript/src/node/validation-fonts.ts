// Font planning can reach the renderer's strict format boundary before a CLI/MCP source-aware report is made.
// Recognize only the loaded renderer's actual exception, directly or through prepareFonts' one known API wrapper.
import { OPFApiError } from "../api-errors.js";
import type { RenderModule } from "./peers.js";

export function isRendererValidationFailure(error: unknown, RenderError: RenderModule["OPFRenderError"]): boolean {
	if (typeof RenderError !== "function") return false;
	const boundary = error instanceof OPFApiError && error.code === "invalid-opf" ? error.cause : error;
	if (!(boundary instanceof RenderError)) return false;
	const details = boundary.details;
	if (typeof details !== "object" || details === null) return false;
	// A text names a built-in variable that does not exist, or a required variable has no value: the validator reports both, with the path.
	if (boundary.code === "invalid-variables" || boundary.code === "unfilled-variables") return Array.isArray((details as { diagnostics?: unknown }).diagnostics);
	if (boundary.code !== "invalid-opf") return false;
	const report = details.report;
	if (typeof report !== "object" || report === null) return false;
	const value = report as { valid?: unknown; findings?: unknown };
	// The renderer's boundary refuses a format error, and a layout record the document embeds that composition cannot read.
	const layoutRecord = /^\/catalogs\/[^/]+\/layouts\//;
	return value.valid === false && Array.isArray(value.findings) && value.findings.some((finding: unknown) =>
		typeof finding === "object" && finding !== null && "severity" in finding && finding.severity === "error"
		&& (("category" in finding && finding.category === "format") || ("path" in finding && typeof finding.path === "string" && layoutRecord.test(finding.path))),
	);
}
