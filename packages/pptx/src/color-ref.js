// Export ColorRef through published core resolveColorRef(). Keep 8-digit hex
// alpha locally: normalizeHexColor() strips the AA byte, which the package writer needs.

import { resolveColorRef as resolveCoreColorRef, colorTransform, applyColorTransform, isNamedColor, NAMED_COLOR_MARK_CONTRAST, NAMED_COLOR_TEXT_CONTRAST } from "@openpresentation/opf/composition";

const UNRESOLVED = "";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function withHash(value) {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}

function expandShorthand(hex) {
  const raw = hex.replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(raw)) return raw.split("").map((char) => char + char).join("");
  return raw;
}

/** Literal #RGB / #RRGGBB / #RRGGBBAA, including pptx-internal hex without '#'. */
function literalExportHex(entry) {
  if (typeof entry !== "string") return undefined;
  const hashed = withHash(entry.trim());
  if (!hashed) return undefined;
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(hashed)) {
    return `#${expandShorthand(hashed).toUpperCase()}`;
  }
  return undefined;
}

/** Pass document variables through; core accepts hex shorthand or `{ type: "color", value }`. */
export function resolveVariableColors(variables) {
  return isPlainObject(variables) ? variables : {};
}

// The color roles a ColorRef names. An export context carries them resolved (core resolveColorRoles); a bare
// context with only `colors` maps those fields (the exporter's colors.accent is the primary color).
function coreRoles(ctx) {
  const colors = ctx.colors ?? {};
  const roles = ctx.roles;
  return {
    primary: withHash(roles?.primary),
    secondary: withHash(roles?.secondary),
    accent: withHash(roles ? roles.accent : colors.accent),
    background: withHash(roles?.background ?? colors.background),
    surface: withHash(roles?.surface ?? colors.surface),
    text: withHash(roles?.text ?? colors.text),
    textSecondary: withHash(roles?.textSecondary ?? colors.mutedText),
  };
}

function coreOptions(ctx, fallback = UNRESOLVED) {
  return {
    colorScheme: ctx.colorScheme ?? {},
    roles: coreRoles(ctx),
    variables: ctx.variables ?? {},
    // 4.5:1 for a named color text is drawn in (textColorContext), 3:1 for a chart's mark (markColorContext); as written otherwise.
    namedColorContrast: ctx.namedColorContrast,
    namedColorGround: withHash(ctx.namedColorGround),
    fallback,
  };
}

/**
 * Resolve a ColorRef or TextRun.color string to a #RRGGBB or #RRGGBBAA value.
 * Unrecognized values return undefined so callers can apply the theme fallback.
 */
export function resolveColorRefValue(entry, ctx) {
  if (entry === undefined || entry === null || entry === "") return undefined;
  // SH-02: the lighter or darker form resolves its base, then core's transform (an alpha byte is kept). The finished part writes it as
  // the base scheme color with a:lumMod and a:lumOff where the base is one (transformedColors in theme-colors.js).
  const transform = colorTransform(entry);
  if (transform) {
    const base = resolveColorRefValue(transform.color, ctx);
    return base === undefined ? undefined : applyColorTransform(base, transform);
  }
  if (typeof entry !== "string") return undefined;
  const trimmed = entry.trim();
  // A named color is a name before it is pptx-internal hex: no current name is all hex digits, and this order keeps a later one safe.
  const literal = isNamedColor(trimmed) ? undefined : literalExportHex(trimmed);
  if (literal) return literal;
  const resolved = resolveCoreColorRef(trimmed, coreOptions(ctx, UNRESOLVED));
  return resolved || undefined;
}

export function colorContext(context, fallback) {
  return {
    colorScheme: context.colorScheme,
    colors: context.colors,
    roles: context.roles,
    variables: context.variables ?? {},
    fallback: fallback ?? context.colors?.text ?? "000000",
  };
}

/** A color context for a chart's mark, band or line: a named color of the scheme keeps 3:1 against the slide or panel, as the preview draws it. */
export function markColorContext(context) {
  return {...context, namedColorContrast: NAMED_COLOR_MARK_CONTRAST};
}

/** {@link colorContext} for text: a named color of the scheme keeps 4.5:1 against the slide or panel, as the preview draws it, or
 * against `ground`, the fill the text stands on where it has one of its own (a table cell, a chip), or the context's `textGround` (a diagram's node). */
export function textColorContext(context, fallback, ground) {
  return {...colorContext(context, fallback), namedColorContrast: NAMED_COLOR_TEXT_CONTRAST, namedColorGround: ground ?? context.textGround};
}

/** The package writer's color: six or eight uppercase hex digits without '#'. */
export function resolveExportColor(entry, ctx) {
  const fallback = ctx.fallback ?? ctx.colors?.text ?? "000000";
  const resolved = resolveColorRefValue(entry, ctx);
  const hex = resolved ?? withHash(fallback) ?? "#000000";
  const raw = expandShorthand(hex.replace(/^#/, ""));
  if (/^[0-9A-F]{6}([0-9A-F]{2})?$/i.test(raw)) return raw.toUpperCase();
  return fallback.replace(/^#/, "").toUpperCase().slice(0, 6);
}

export function exportColorAlpha(entry, ctx) {
  const raw = resolveExportColor(entry, ctx);
  return raw.length === 8 ? (1 - parseInt(raw.slice(6), 16) / 255) * 100 : 0;
}
