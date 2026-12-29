// The few things about colors, fonts and columns that OPF takes from the style sheets of Marp, Slidev and reveal.js decks. Internal module.
import type { Obj } from "../convert/shared.js";

export interface CssRule {
  selectors: string[];
  declarations: Record<string, string>;
}

/** The plain rules of a style sheet: at-rules and nested rules are left out. */
export function readCss(text: string): CssRule[] {
  const rules: CssRule[] = [];
  const source = text.replace(/\/\*[\s\S]*?\*\//g, "");
  let at = 0, depth = 0, head = "";
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === "{") {
      if (depth === 0) {
        head = source.slice(at, i).trim();
        at = i + 1;
      }
      depth++;
    } else if (c === "}" && depth > 0) {
      depth--;
      if (depth === 0) {
        if (head && !head.startsWith("@")) rules.push({ selectors: head.split(",").map((selector) => selector.trim().replace(/\s+/g, " ")), declarations: declarationsOf(source.slice(at, i)) });
        at = i + 1;
      }
    } else if (c === ";" && depth === 0) at = i + 1; // @import and @charset
  }
  return rules;
}

/** The declarations of a `style` attribute or a rule's body. */
export function declarationsOf(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of body.split(/;(?![^(]*\))/)) {
    const colon = part.indexOf(":");
    if (colon < 1 || part.includes("{")) continue;
    out[part.slice(0, colon).trim().toLowerCase()] = part.slice(colon + 1).replace(/!important\s*$/i, "").trim();
  }
  return out;
}

const NAMED: Record<string, string> = { black: "#000000", white: "#FFFFFF", red: "#FF0000", green: "#008000", blue: "#0000FF", yellow: "#FFFF00", orange: "#FFA500", purple: "#800080", gray: "#808080", grey: "#808080", silver: "#C0C0C0", maroon: "#800000", navy: "#000080", teal: "#008080", olive: "#808000", lime: "#00FF00", aqua: "#00FFFF", cyan: "#00FFFF", fuchsia: "#FF00FF", magenta: "#FF00FF", pink: "#FFC0CB", brown: "#A52A2A", gold: "#FFD700", beige: "#F5F5DC", ivory: "#FFFFF0", lightgray: "#D3D3D3", lightgrey: "#D3D3D3", darkgray: "#A9A9A9", darkgrey: "#A9A9A9", dimgray: "#696969", slategray: "#708090", darkslategray: "#2F4F4F", whitesmoke: "#F5F5F5", aquamarine: "#7FFFD4", skyblue: "#87CEEB", lightblue: "#ADD8E6", steelblue: "#4682B4", royalblue: "#4169E1", dodgerblue: "#1E90FF", cornflowerblue: "#6495ED", darkblue: "#00008B", midnightblue: "#191970", indigo: "#4B0082", violet: "#EE82EE", crimson: "#DC143C", tomato: "#FF6347", coral: "#FF7F50", salmon: "#FA8072", firebrick: "#B22222", darkred: "#8B0000", darkgreen: "#006400", forestgreen: "#228B22", seagreen: "#2E8B57", lightgreen: "#90EE90", khaki: "#F0E68C", tan: "#D2B48C", chocolate: "#D2691E", burlywood: "#DEB887", linen: "#FAF0E6", snow: "#FFFAFA", azure: "#F0FFFF", lavender: "#E6E6FA", rebeccapurple: "#663399" };
const pair = (value: number) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0");

/** A CSS color as `#RRGGBB` or `#RRGGBBAA`, or undefined for anything else (`transparent`, a gradient, a function it does not know). */
export function cssColor(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim().toLowerCase();
  if (Object.hasOwn(NAMED, text)) return NAMED[text];
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text)?.[1];
  if (hex) return `#${hex.length < 6 ? [...hex].map((digit) => digit + digit).join("") : hex}`.toUpperCase();
  const call = /^(rgb|hsl)a?\(([^()]*)\)$/.exec(text);
  if (!call) return undefined;
  const parts = call[2]!.split(/[\s,/]+/).filter(Boolean), number = (part: string, whole: number) => (part.endsWith("%") ? (Number.parseFloat(part) / 100) * whole : Number.parseFloat(part));
  if (parts.length < 3) return undefined;
  const alpha = parts[3] === undefined ? 1 : number(parts[3], 1);
  let channels: number[];
  if (call[1] === "rgb") channels = parts.slice(0, 3).map((part) => number(part, 255));
  else {
    const h = ((Number.parseFloat(parts[0]!) % 360) + 360) % 360, s = number(parts[1]!, 1), l = number(parts[2]!, 1), a = s * Math.min(l, 1 - l);
    channels = [0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); });
  }
  if (![...channels, alpha].every(Number.isFinite)) return undefined;
  return `#${channels.map(pair).join("")}${alpha < 1 ? pair(alpha * 255) : ""}`.toUpperCase();
}

const GENERIC = /^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|-apple-system|blinkmacsystemfont|inherit|initial|unset|var\(.*|segoe ui|emoji|math)$/i;
/** The first real family of a CSS font list. */
export const cssFamily = (value: unknown): string | undefined =>
  typeof value === "string" || Array.isArray(value)
    ? String(value).split(",").map((name) => name.trim().replace(/^(['"])(.*)\1$/, "$2").trim()).find((name) => name && !GENERIC.test(name))
    : undefined;

/** The picture of a CSS `url(...)`. */
export const cssUrl = (value: unknown): string | undefined => (typeof value === "string" ? /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/.exec(value)?.slice(1).find(Boolean) : undefined);

/** A CSS `linear-gradient(...)` as an OPF gradient, when each of its stops is a color OPF knows. */
export function cssGradient(value: unknown): Obj | undefined {
  const text = typeof value === "string" ? /linear-gradient\((.*)\)\s*$/s.exec(value.trim())?.[1] : undefined;
  if (!text) return undefined;
  const parts = text.split(/,(?![^(]*\))/).map((part) => part.trim());
  const sides: Record<string, number> = { "to top": 270, "to right": 0, "to bottom": 90, "to left": 180, "to bottom right": 45, "to right bottom": 45, "to top right": 315, "to right top": 315, "to bottom left": 135, "to left bottom": 135, "to top left": 225, "to left top": 225 };
  const first = parts[0]!.toLowerCase(), degrees = /^(-?[\d.]+)deg$/.exec(first)?.[1];
  // CSS counts from the top, OPF from the start edge, both clockwise.
  const angle = degrees !== undefined ? (((Number(degrees) - 90) % 360) + 360) % 360 : sides[first];
  if (angle !== undefined) parts.shift();
  const stops = parts.map((part) => { const [, color, at] = /^(.*?)(?:\s+(-?[\d.]+)%)?$/.exec(part)!; return { color: cssColor(color), at: at === undefined ? undefined : Number(at) / 100 }; });
  if (stops.length < 2 || stops.some(({ color }) => !color)) return undefined;
  return { type: "gradient", gradient: { angle: angle ?? 90, stops: stops.map(({ color, at }, index) => ({ color, position: Math.min(1, Math.max(0, at ?? index / (stops.length - 1))) })) } };
}

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((at) => { const v = Number.parseInt(hex.slice(at, at + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
export const isDark = (hex: string): boolean => luminance(hex) < 0.18;
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

/** The look of a deck in the terms the three tools share. */
export interface Look {
  background?: string;
  text?: string;
  heading?: string;
  accent?: string;
  font?: string;
  headingFont?: string;
  codeFont?: string;
  caps?: boolean;
  centered?: boolean;
}

/** An OPF design for a look: its colors in a color scheme, its families in a font scheme. */
export function designOf(look: Look): Obj {
  const solid = (value?: string) => (value && value.length === 7 ? value : undefined);
  const background = solid(look.background), accent = solid(look.accent), heading = solid(look.heading);
  const dark = background ? isDark(background) : false;
  let text = solid(look.text);
  // Words that could not be read on this ground are not taken over.
  if (background && text && contrast(background, text) < 3) text = undefined;
  if (background && !text) text = dark ? "#FFFFFF" : "#222222";
  const colorScheme: Obj = {
    ...(background ? { [dark ? "dark1" : "light1"]: background } : {}),
    ...(text ? { [dark ? "light1" : "dark1"]: text } : {}),
    ...(accent ? { accent1: accent, hyperlink: accent } : {}),
  };
  const fontScheme: Obj = {
    ...(look.headingFont ?? look.font ? { heading: look.headingFont ?? look.font } : {}),
    ...(look.font ? { body: look.font } : {}),
    ...(look.codeFont ? { code: look.codeFont } : {}),
  };
  const title: Obj = {
    ...(heading && heading !== text && (!background || contrast(background, heading) >= 3) ? { color: heading } : {}),
    ...(look.caps ? { caps: "all" } : {}),
    ...(look.centered ? { align: "center" } : {}),
  };
  return {
    ...(Object.keys(colorScheme).length ? { colorScheme } : {}),
    ...(Object.keys(fontScheme).length ? { fontScheme } : {}),
    ...(dark ? { variant: "dark1" } : {}),
    ...(Object.keys(title).length ? { title } : {}),
    ...(look.centered ? { align: "center" } : {}),
  };
}

/** What a deck's own style sheet says about its look, over `base`. `roots` are the selectors that stand for a slide. */
export function lookOf(rules: readonly CssRule[], base: Look, roots: readonly string[]): Look {
  const look: Look = { ...base }, variables: Record<string, string> = {};
  for (const { declarations } of rules) for (const [key, value] of Object.entries(declarations)) if (key.startsWith("--")) variables[key] = value;
  const resolve = (value: string | undefined, depth = 0): string | undefined => value?.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g, (whole, name: string, fallback?: string) => (depth < 5 && variables[name] !== undefined ? resolve(variables[name], depth + 1)! : fallback?.trim() ?? whole));
  for (const [name, key] of [["--r-background-color", "background"], ["--r-main-color", "text"], ["--r-heading-color", "heading"], ["--r-link-color", "accent"], ["--color-background", "background"], ["--color-foreground", "text"], ["--color-highlight", "accent"], ["--h1-color", "heading"]] as const) {
    const color = cssColor(resolve(variables[name]));
    if (color) look[key] = color;
  }
  for (const [name, key] of [["--r-main-font", "font"], ["--r-heading-font", "headingFont"], ["--r-code-font", "codeFont"]] as const) {
    const family = cssFamily(resolve(variables[name]));
    if (family) look[key] = family;
  }
  const headings = (selector: string) => /^(?:(?:section|\.reveal|\.slidev-layout|\.slidev-page) )?h1$/.test(selector);
  for (const { selectors, declarations } of rules) {
    const color = cssColor(resolve(declarations.color)), family = cssFamily(resolve(declarations["font-family"]));
    if (selectors.some((selector) => roots.includes(selector))) {
      const ground = cssColor(resolve(declarations["background-color"] ?? declarations.background));
      if (ground) look.background = ground;
      if (color) look.text = color;
      if (family) look.font = family;
      if (declarations["text-align"] === "center") look.centered = true;
    }
    if (selectors.some(headings)) {
      if (color) look.heading = color;
      if (family) look.headingFont = family;
      if (declarations["text-transform"] === "uppercase") look.caps = true;
    }
    if (selectors.includes("a") && color) look.accent = color;
    if (selectors.some((selector) => /(?:^| )(?:code|pre)$/.test(selector)) && family) look.codeFont = family;
  }
  return look;
}
