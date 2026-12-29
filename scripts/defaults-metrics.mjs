#!/usr/bin/env node
// DD-15: the design-defaults metric check. Measures decks against the targets T1-T13 of the design-defaults plan
// (scripts/defaults-targets.json: the gates, each theme's family ranges and the decks that are gated) and warns when a gated
// deck is outside an enforced gate. Design is judged with warnings only: no measure ever fails the run (an error is for a deck that is not valid OPF).
//
// What it measures. A Node port of the look-and-feel measures of the decks study (its `metrics.py`, run on 200 designed decks
// and on the theme proof's seven decks), restricted to the measures behind T1-T13. Each measure keeps the study's definition:
// the same thresholds, clusters, cells, medians and roundings, on a slide scaled to 540 pt high ("pt540").
// Where the inputs differ:
//   - The study read text runs, shapes and pictures from a PDF that `opf convert` wrote. This port reads them from OPF's own
//     drawing of each slide: core's conversion engine (`planConversion`, what `opf convert` runs) composes the slide and the
//     renderer draws the composed model as SVG (`text: "system"`, so text stays <text>). Every <text> or <tspan> is one placed
//     run of the composition (baseline, size, weight, color, letter spacing) and stands for one PDF text span; every <rect>,
//     <circle>, <line> and <path> is one drawn shape; every <image> one picture.
//   - Text boxes: the PDF gave each span's box. Here a run's box is the composed run: its width is the textLength the
//     renderer pinned, else the width the composition's own font measurement gives (the fonts handle `loadFonts()` returns),
//     and its height runs from the face's ascender to its descender (hhea of the embedded face), as the PDF reader's span box does.
//   - Lines and blocks: the PDF reader's lines and blocks are rebuilt from the runs with the study's rules (a line is cut where
//     the size changes by more than 10%; consecutive lines of one size, close under each other and overlapping, form a block).
//   - The raster (background color, ground luminance, the color behind each text run) is the renderer's PNG of the same SVG
//     at 1280 px wide, the width the study rastered its pages at.
//   - The PDF writer paints a white page under every slide, which the study counted as a shape color; the drawn model has no
//     such page, so "shape colors" counts only what the slide draws.
//   - Corner radius: the study classified PDF paths as rounded rectangles; here a <rect> with `rx` is one (a rounded corner drawn
//     as a <path> is not counted).
//
// Usage:
//   node scripts/defaults-metrics.mjs                          measure the decks of scripts/defaults-targets.json; warns when a
//                                                              gated deck is outside an enforced gate (exit 0)
//   node scripts/defaults-metrics.mjs <deck.opf.json> ...      measure these decks instead (gated as showcase decks)
//     --report <file.md>     also write a Markdown table per deck
//     --json <file.json>     also write every measure, per slide and per deck
//     --targets <file>       another targets file
//     --core <dir>           another @openpresentation/opf package directory (its engine and its renderer peer), for calibration
//
// Besides the targets, one rule warns for every measured deck whatever its gate: `pure-black-chart-text` (DD-01, P0.6: no pure black,
// soft text). A chart's text (axis, legend, data and band labels) drawn in #000000 where the slide's text or background color would
// have read at 4.5:1 is a miss (pureBlackChartMisses names the two exemptions). The chart text is read from a traced drawing of each slide (the
// renderer's `trace` option marks a chart's group with `data-opf-chart`), which the measures above do not use.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const TARGETS_FILE = path.join(root, "scripts", "defaults-targets.json");

/** Relative luminance where contrast with white equals contrast with black (the study's dark/light threshold). */
export const DARK_LUM = 0.179;

// ------------------------------------------------------------------ small helpers (the study's own)

export function median(values) {
  const v = values.filter((x) => x !== null && x !== undefined).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

function pstdev(values) {
  if (values.length === 0) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
}

/** Python's round(): an exact half rounds to the even neighbor (the study's type scale bins sizes with it). */
export function roundHalfEven(x) {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 ? 2 * Math.round(x / 2) : r;
}

/** Python's round(x, n), as the study rounds its results. */
export function rnd(x, n = 1) {
  if (x === null || x === undefined || Number.isNaN(x)) return null;
  const f = 10 ** n;
  return roundHalfEven(x * f) / f;
}

export function isNumeric(text) {
  const t = text.replace(/\s/gu, "");
  if (!t) return false;
  let digits = 0;
  let letters = 0;
  for (const c of t) {
    if (/\p{Nd}/u.test(c)) digits += 1;
    else if (/\p{L}/u.test(c)) letters += 1;
  }
  return digits >= 1 && digits >= 2 * letters && [...t].length <= 12;
}

export function relLum([r, g, b]) {
  const ch = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

export function contrast(a, b) {
  const la = relLum(a);
  const lb = relLum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export const hex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const fromHex = (h) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));

function rgbToLab([r8, g8, b8]) {
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [r8 / 255, g8 / 255, b8 / 255].map(lin);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 0.008856 ? t ** (1 / 3) : 7.787 * t + 16 / 116);
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** Greedy clustering of [rgb, weight] pairs by CIE76 distance, heaviest first: [[rgb, weight]] (the study's cluster_colors). */
export function clusterColors(weighted, threshold = 10) {
  const items = [...weighted].sort((a, b) => b[1] - a[1]);
  const clusters = [];
  for (const [rgb, w] of items) {
    const lab = rgbToLab(rgb);
    const hit = clusters.find((c) => Math.hypot(lab[0] - c[2][0], lab[1] - c[2][1], lab[2] - c[2][2]) < threshold);
    if (hit) hit[1] += w;
    else clusters.push([rgb, w, lab]);
  }
  return clusters.map(([rgb, w]) => [rgb, w]);
}

// ------------------------------------------------------------------ colors and transforms of the SVG

const NAMED = { black: [0, 0, 0], white: [255, 255, 255], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255], gray: [128, 128, 128], grey: [128, 128, 128] };

/** An SVG paint as [r, g, b], or null for none, a gradient or a pattern. */
export function parsePaint(value) {
  if (value === undefined || value === null) return null;
  const v = String(value).trim().toLowerCase();
  if (v === "" || v === "none" || v === "transparent" || v.startsWith("url(")) return null;
  let m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/u.exec(v);
  if (m) return fromHex(`#${m[1]}`);
  m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/u.exec(v);
  if (m) return [m[1], m[2], m[3]].map((c) => Number.parseInt(c + c, 16));
  m = /^rgba?\(\s*([\d.]+%?)\s*[, ]\s*([\d.]+%?)\s*[, ]\s*([\d.]+%?)/u.exec(v);
  if (m) return [m[1], m[2], m[3]].map((c) => (c.endsWith("%") ? (Number.parseFloat(c) * 255) / 100 : Number.parseFloat(c)));
  return NAMED[v] ?? null;
}

const IDENTITY = [1, 0, 0, 1, 0, 0];
const multiply = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

export function parseTransform(text) {
  let m = IDENTITY;
  for (const [, name, args] of String(text ?? "").matchAll(/(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/gu)) {
    const a = args.split(/[\s,]+/u).filter(Boolean).map(Number);
    let t = IDENTITY;
    if (name === "matrix" && a.length === 6) t = a;
    else if (name === "translate") t = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0];
    else if (name === "scale") t = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0];
    else if (name === "rotate") {
      const r = ((a[0] ?? 0) * Math.PI) / 180;
      const [cx, cy] = [a[1] ?? 0, a[2] ?? 0];
      t = multiply(multiply([1, 0, 0, 1, cx, cy], [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]), [1, 0, 0, 1, -cx, -cy]);
    } else if (name === "skewX") t = [1, 0, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
    else if (name === "skewY") t = [1, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
    m = multiply(m, t);
  }
  return m;
}

/** The axis-aligned box of a local box under a transform: { x0, y0, x1, y1 }. */
function boxUnder(m, x0, y0, x1, y1) {
  const pts = [apply(m, x0, y0), apply(m, x1, y0), apply(m, x0, y1), apply(m, x1, y1)];
  return { x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) };
}

/** The bounding box of a path's points (end and control points; arcs by their end points and radii), in local units. */
export function pathBox(d) {
  const tokens = String(d ?? "").match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gu) ?? [];
  const xs = [];
  const ys = [];
  let i = 0;
  let cmd = "";
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  const num = () => Number(tokens[i++]);
  const add = (px, py) => {
    xs.push(px);
    ys.push(py);
  };
  while (i < tokens.length) {
    if (/[a-zA-Z]/u.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case "M":
      case "L":
      case "T": {
        x = ox + num();
        y = oy + num();
        if (cmd.toUpperCase() === "M") [sx, sy] = [x, y];
        add(x, y);
        if (cmd === "M") cmd = "L";
        if (cmd === "m") cmd = "l";
        break;
      }
      case "H":
        x = ox + num();
        add(x, y);
        break;
      case "V":
        y = oy + num();
        add(x, y);
        break;
      case "C":
        for (let k = 0; k < 3; k += 1) add(ox + num(), oy + num());
        x = xs[xs.length - 1];
        y = ys[ys.length - 1];
        break;
      case "S":
      case "Q":
        for (let k = 0; k < 2; k += 1) add(ox + num(), oy + num());
        x = xs[xs.length - 1];
        y = ys[ys.length - 1];
        break;
      case "A": {
        const rx = Math.abs(num());
        const ry = Math.abs(num());
        i += 3;
        const nx = ox + num();
        const ny = oy + num();
        add(x, y);
        add(nx, ny);
        // A half circle or more bulges past its end points: keep its extent within the radii around the chord.
        const cx = (x + nx) / 2;
        const cy = (y + ny) / 2;
        add(Math.min(x, nx, cx - rx), Math.min(y, ny, cy - ry));
        add(Math.max(x, nx, cx + rx), Math.max(y, ny, cy + ry));
        [x, y] = [nx, ny];
        break;
      }
      case "Z":
        [x, y] = [sx, sy];
        break;
      default:
        i += 1;
    }
  }
  if (xs.length === 0) return null;
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

// ------------------------------------------------------------------ SVG reading

const NOT_DRAWN = new Set(["defs", "clipPath", "mask", "pattern", "symbol", "marker", "linearGradient", "radialGradient", "filter", "title", "desc", "style", "metadata", "script", "foreignObject"]);
const INHERITED = ["fill", "stroke", "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "text-anchor", "visibility", "fill-opacity", "stroke-opacity", "stroke-width"];

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/giu, (_, e) => {
    const k = e.toLowerCase();
    if (k[0] === "#") return String.fromCodePoint(k[1] === "x" ? Number.parseInt(k.slice(2), 16) : Number.parseInt(k.slice(1), 10));
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }[k];
  });
}

function attributesOf(text) {
  const attrs = {};
  for (const m of text.matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/gu)) attrs[m[1]] = decodeEntities(m[3] ?? m[4] ?? "");
  if (attrs.style) {
    for (const decl of attrs.style.split(";")) {
      const at = decl.indexOf(":");
      if (at > 0) {
        const key = decl.slice(0, at).trim();
        if (!(key in attrs)) attrs[key] = decl.slice(at + 1).trim();
      }
    }
  }
  return attrs;
}

/** Intrinsic size of a picture in a data URI (PNG, JPEG, GIF, SVG), or null. */
export function intrinsicSize(href) {
  const m = /^data:([^;,]+)(;base64)?,(.*)$/su.exec(href ?? "");
  if (!m) return null;
  const type = m[1].toLowerCase();
  if (type.includes("svg")) {
    const text = m[2] ? Buffer.from(m[3].slice(0, 4000), "base64").toString("utf8") : decodeURIComponent(m[3].slice(0, 4000));
    const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/u.exec(text);
    return vb ? { width: Number(vb[1]), height: Number(vb[2]) } : null;
  }
  if (!m[2]) return null;
  const bytes = Buffer.from(m[3].slice(0, 200_000), "base64");
  if (bytes.length > 24 && bytes.readUInt32BE(0) === 0x89504e47) return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  if (bytes.length > 10 && bytes[0] === 0x47 && bytes[1] === 0x49) return { width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let at = 2;
    while (at + 9 < bytes.length) {
      if (bytes[at] !== 0xff) return null;
      const marker = bytes[at + 1];
      const length = bytes.readUInt16BE(at + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) };
      at += 2 + length;
    }
  }
  return null;
}

/** The box an image draws in its viewport under preserveAspectRatio (slice and none fill it; meet fits the picture inside). */
function imageViewport(x, y, w, h, preserve, size) {
  const p = String(preserve ?? "xMidYMid meet").trim();
  if (!size || p.startsWith("none") || p.includes("slice") || !(size.width > 0 && size.height > 0)) return [x, y, x + w, y + h];
  const s = Math.min(w / size.width, h / size.height);
  const dw = size.width * s;
  const dh = size.height * s;
  const align = /x(Min|Mid|Max)Y(Min|Mid|Max)/u.exec(p) ?? [null, "Mid", "Mid"];
  const fx = { Min: 0, Mid: 0.5, Max: 1 }[align[1]];
  const fy = { Min: 0, Mid: 0.5, Max: 1 }[align[2]];
  const ox = x + (w - dw) * fx;
  const oy = y + (h - dh) * fy;
  return [ox, oy, ox + dw, oy + dh];
}

/**
 * The drawn elements of one slide's SVG, in drawing order: { width, height, runs, shapes, images }. Runs are text pieces with one
 * style ({ text, x, y (baseline), size, family, weight, italic, color, opacity, anchor, letterSpacing, textLength, element,
 * horizontal }); shapes { kind, box, radius, fill, stroke }; images { box, href }. Boxes are in SVG user units of the root.
 */
export function readSvg(svg) {
  const out = { width: 0, height: 0, runs: [], shapes: [], images: [] };
  const clips = new Map();
  const stack = [];
  let clipId = null;
  let textCtx = null;
  let element = 0;
  const top = () => stack[stack.length - 1] ?? { m: IDENTITY, props: {}, opacity: 1, skipping: false };
  const tagRe = /<(\/?)([a-zA-Z][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|([^<]+)/gu;
  const pushText = (raw) => {
    if (!textCtx || textCtx.parts.length === 0) return;
    textCtx.parts[textCtx.parts.length - 1].text += raw;
  };
  for (const m of svg.matchAll(tagRe)) {
    if (m[6] !== undefined || m[5] !== undefined) {
      if (!top().skipping) pushText(m[5] ?? decodeEntities(m[6]));
      continue;
    }
    if (!m[2]) continue;
    const [, closing, name, attrText, selfClosing] = m;
    if (closing) {
      stack.pop();
      if (name === "clipPath") clipId = null;
      // Characters after a tspan belong to its text again.
      if (name === "tspan" && textCtx) textCtx.parts.push({ text: "", props: textCtx.props, opacity: textCtx.opacity, attrs: {} });
      if (name === "text" && textCtx) {
        finishText(textCtx, out);
        textCtx = null;
      }
      continue;
    }
    const attrs = attributesOf(attrText);
    const parent = top();
    const props = { ...parent.props };
    for (const key of INHERITED) if (attrs[key] !== undefined && attrs[key] !== "inherit") props[key] = attrs[key];
    let m2 = attrs.transform ? multiply(parent.m, parseTransform(attrs.transform)) : parent.m;
    const opacity = parent.opacity * (attrs.opacity !== undefined ? Number(attrs.opacity) : 1);
    const hidden = attrs.display === "none" || props.visibility === "hidden" || props.visibility === "collapse";
    const skipping = parent.skipping || NOT_DRAWN.has(name) || hidden;
    if (name === "svg") {
      if (stack.length === 0) {
        const vb = (attrs.viewBox ?? "").split(/[\s,]+/u).map(Number);
        out.width = Number.parseFloat(attrs.width) || vb[2] || 1280;
        out.height = Number.parseFloat(attrs.height) || vb[3] || 720;
      } else {
        const [x, y, w, h] = ["x", "y", "width", "height"].map((k) => Number.parseFloat(attrs[k]) || 0);
        m2 = multiply(m2, [1, 0, 0, 1, x, y]);
        const vb = (attrs.viewBox ?? "").split(/[\s,]+/u).map(Number);
        if (vb.length === 4 && vb[2] > 0 && vb[3] > 0 && w > 0 && h > 0) {
          const s = Math.min(w / vb[2], h / vb[3]);
          m2 = multiply(m2, [s, 0, 0, s, (w - vb[2] * s) / 2 - vb[0] * s, (h - vb[3] * s) / 2 - vb[1] * s]);
        }
      }
    }
    const frame = { m: m2, props, opacity, skipping, name };
    if (name === "clipPath" && attrs.id) {
      clipId = attrs.id;
      clips.set(clipId, null);
    }
    const geometry = (local) => (local ? boxUnder(m2, local.x0, local.y0, local.x1, local.y1) : null);
    // Clip path children: remember their box (the union) by the clip's id.
    if (clipId && ["rect", "circle", "ellipse", "path", "polygon"].includes(name)) {
      const b = geometry(localBox(name, attrs));
      if (b) {
        const old = clips.get(clipId);
        clips.set(clipId, old ? { x0: Math.min(old.x0, b.x0), y0: Math.min(old.y0, b.y0), x1: Math.max(old.x1, b.x1), y1: Math.max(old.y1, b.y1) } : b);
      }
    }
    const drawn = !skipping;
    if (drawn) {
      element += 1;
      if (name === "text") {
        textCtx = { parts: [], props, opacity, element, m: m2, x: Number.parseFloat(attrs.x) || 0, y: Number.parseFloat(attrs.y) || 0, textLength: attrs.textLength !== undefined ? Number.parseFloat(attrs.textLength) : null };
        textCtx.parts.push({ text: "", props, opacity, attrs: {} });
      } else if (name === "tspan" && textCtx) {
        textCtx.parts.push({ text: "", props, opacity, attrs });
      } else if (["rect", "circle", "ellipse", "line", "path", "polygon", "polyline"].includes(name)) {
        const box = geometry(localBox(name, attrs));
        if (box) {
          const fill = name === "line" || name === "polyline" ? null : parsePaint(props.fill === undefined ? "black" : props.fill);
          const stroke = parsePaint(props.stroke);
          const strokeWidth = props["stroke-width"] === undefined ? 1 : Number.parseFloat(props["stroke-width"]);
          const kind = name === "rect" ? (Number.parseFloat(attrs.rx) > 0 || Number.parseFloat(attrs.ry) > 0 ? "roundrect" : "rect") : name === "circle" || name === "ellipse" ? "ellipse" : name === "line" ? "line" : "curve";
          const radius = kind === "roundrect" ? Math.min(Number.parseFloat(attrs.rx ?? attrs.ry) || 0, (box.x1 - box.x0) / 2, (box.y1 - box.y0) / 2) * Math.hypot(m2[0], m2[1]) : null;
          if (fill || (stroke && strokeWidth > 0)) out.shapes.push({ kind, box, radius, fill, stroke: strokeWidth > 0 ? stroke : null, element });
        }
      } else if (name === "image") {
        const [x, y, w, h] = ["x", "y", "width", "height"].map((k) => Number.parseFloat(attrs[k]) || 0);
        const href = attrs.href ?? attrs["xlink:href"] ?? "";
        const [vx0, vy0, vx1, vy1] = imageViewport(x, y, w, h, attrs.preserveAspectRatio, intrinsicSize(href));
        let box = boxUnder(m2, vx0, vy0, vx1, vy1);
        const clip = /url\(#([^)]+)\)/u.exec(attrs["clip-path"] ?? "")?.[1];
        if (clip && clips.get(clip)) {
          const c = clips.get(clip);
          box = { x0: Math.max(box.x0, c.x0), y0: Math.max(box.y0, c.y0), x1: Math.min(box.x1, c.x1), y1: Math.min(box.y1, c.y1) };
        }
        out.images.push({ box, element });
      }
    }
    if (selfClosing) {
      if (name === "clipPath") clipId = null;
      if (name === "text" && textCtx) {
        finishText(textCtx, out);
        textCtx = null;
      }
    } else stack.push(frame);
  }
  return out;
}

function localBox(name, a) {
  const n = (k) => Number.parseFloat(a[k]) || 0;
  if (name === "rect") return { x0: n("x"), y0: n("y"), x1: n("x") + n("width"), y1: n("y") + n("height") };
  if (name === "circle") return { x0: n("cx") - n("r"), y0: n("cy") - n("r"), x1: n("cx") + n("r"), y1: n("cy") + n("r") };
  if (name === "ellipse") return { x0: n("cx") - n("rx"), y0: n("cy") - n("ry"), x1: n("cx") + n("rx"), y1: n("cy") + n("ry") };
  if (name === "line") return { x0: Math.min(n("x1"), n("x2")), y0: Math.min(n("y1"), n("y2")), x1: Math.max(n("x1"), n("x2")), y1: Math.max(n("y1"), n("y2")) };
  if (name === "path") return pathBox(a.d);
  if (name === "polygon" || name === "polyline") {
    const v = (a.points ?? "").split(/[\s,]+/u).filter(Boolean).map(Number);
    const xs = v.filter((_, i) => i % 2 === 0);
    const ys = v.filter((_, i) => i % 2 === 1);
    return xs.length ? { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) } : null;
  }
  return null;
}

/** One <text>: each tspan (and the text's own leading characters) is a run; a tspan without x continues after the previous run. */
function finishText(ctx, out) {
  let x = ctx.x;
  let y = ctx.y;
  const runs = [];
  for (const part of ctx.parts) {
    if (part.attrs.x !== undefined) x = Number.parseFloat(String(part.attrs.x).split(/[\s,]+/u)[0]);
    if (part.attrs.y !== undefined) y = Number.parseFloat(String(part.attrs.y).split(/[\s,]+/u)[0]);
    if (part.attrs.dx !== undefined) x += Number.parseFloat(String(part.attrs.dx).split(/[\s,]+/u)[0]) || 0;
    if (part.attrs.dy !== undefined) y += Number.parseFloat(String(part.attrs.dy).split(/[\s,]+/u)[0]) || 0;
    const p = part.props;
    const size = Number.parseFloat(p["font-size"]) || 16;
    const run = {
      text: part.text,
      x,
      y,
      size,
      family: String(p["font-family"] ?? "sans-serif").split(",")[0].trim().replace(/^['"]|['"]$/gu, ""),
      weight: p["font-weight"] === "bold" ? 700 : p["font-weight"] === "normal" || p["font-weight"] === undefined ? 400 : Number.parseFloat(p["font-weight"]) || 400,
      italic: /italic|oblique/u.test(p["font-style"] ?? ""),
      color: parsePaint(p.fill === undefined ? "black" : p.fill),
      opacity: part.opacity * (p["fill-opacity"] !== undefined ? Number(p["fill-opacity"]) : 1),
      anchor: p["text-anchor"] ?? "start",
      letterSpacing: Number.parseFloat(p["letter-spacing"]) || 0,
      element: ctx.element,
      m: ctx.m,
      explicitX: part.attrs.x !== undefined || runs.length === 0,
    };
    runs.push(run);
    x += run.text.length * size * 0.5; // replaced by the measured advance in measureRuns
  }
  const kept = runs.filter((r) => r.text.length > 0);
  if (kept.length === 1 && ctx.textLength !== null) kept[0].textLength = ctx.textLength;
  for (const r of kept) out.runs.push(r);
}

/**
 * Every <text> inside a chart's group (`data-opf-chart`, written by the renderer's `trace` option) of an SVG: its path and fill (uppercase),
 * and the fill of the mark it stands on (the chart's <rect> or <path> with the same `data-opf-path`, a label inside its mark), if any.
 */
export function chartTextRuns(svg) {
  const runs = [];
  const marks = new Map();
  let depth = 0;
  for (const m of svg.matchAll(/<(\/?)(g|text|rect|path)\b([^>]*?)(\/?)>/gu)) {
    const [, closing, name, attrText, selfClosing] = m;
    if (name === "g") {
      if (closing) depth = Math.max(0, depth - 1);
      else if ((depth > 0 || /\sdata-opf-chart="/u.test(attrText)) && !selfClosing) depth += 1;
      continue;
    }
    if (closing || depth === 0) continue;
    const fill = /\sfill="(#[0-9A-Fa-f]{6})"/u.exec(attrText)?.[1]?.toUpperCase();
    const at = /\sdata-opf-path="([^"]*)"/u.exec(attrText)?.[1] ?? null;
    if (name === "text") { if (fill) runs.push({ path: at, fill }); }
    else if (fill && at && !marks.has(at)) marks.set(at, fill);
  }
  return runs.map((run) => ({ ...run, mark: (run.path && marks.get(run.path)) ?? null }));
}

/** DD-01: the color the rule pure-black-chart-text looks for. */
export const PURE_BLACK_CHART_TEXT = "#000000";

/**
 * The chart text runs drawn in pure black where a scheme color would have read: the slide's text color or its background color reaches
 * 4.5:1 on what the run stands on (its mark, else the slide's ground), and the engine still chose black. Two cases are the engine's correct
 * choice and are not counted: (a) a slide whose own text color is #000000 (the engine-default scheme, whose dark1 is pure black, until DD-07
 * replaces that default), and (b) a label inside a mark on which no scheme color reaches 4.5:1 (black keeps the 4.5:1 guarantee there).
 */
export function pureBlackChartMisses(runs, { text, background, ground }) {
  const hex = (value) => String(value ?? "").slice(0, 7).toUpperCase();
  if (hex(text) === PURE_BLACK_CHART_TEXT) return [];
  const candidates = [hex(text), hex(background)].filter((value) => /^#[0-9A-F]{6}$/u.test(value)).map((value) => parsePaint(value));
  return runs.filter((run) => {
    if (run.fill !== PURE_BLACK_CHART_TEXT) return false;
    const behind = parsePaint(run.mark ?? hex(ground));
    return behind !== null && candidates.some((color) => contrast(color, behind) >= 4.5);
  });
}

// ------------------------------------------------------------------ PNG reading

/** Decode a non-interlaced 8-bit PNG (gray, RGB, RGBA, gray-alpha, palette) to { width, height, rgb } composited on white. */
export function decodePng(bytes) {
  const buf = Buffer.from(bytes);
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  let at = 8;
  let width = 0;
  let height = 0;
  let depth = 8;
  let type = 6;
  let palette = null;
  let alphaTable = null;
  const idat = [];
  while (at < buf.length) {
    const length = buf.readUInt32BE(at);
    const kind = buf.toString("latin1", at + 4, at + 8);
    const data = buf.subarray(at + 8, at + 8 + length);
    if (kind === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      type = data[9];
      if (data[12] !== 0) throw new Error("interlaced PNG");
    } else if (kind === "PLTE") palette = data;
    else if (kind === "tRNS") alphaTable = data;
    else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    at += 12 + length;
  }
  if (depth !== 8) throw new Error(`PNG bit depth ${depth}`);
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  let prev = Buffer.alloc(stride);
  for (let row = 0; row < height; row += 1) {
    const filter = raw[row * (stride + 1)];
    const line = raw.subarray(row * (stride + 1) + 1, (row + 1) * (stride + 1));
    const cur = pixels.subarray(row * stride, (row + 1) * stride);
    for (let i = 0; i < stride; i += 1) {
      const a = i >= channels ? cur[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      let v = line[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[i] = v & 255;
    }
    prev = cur;
  }
  const rgb = new Uint8Array(width * height * 3);
  for (let p = 0; p < width * height; p += 1) {
    let r;
    let g;
    let b;
    let alpha = 255;
    const o = p * channels;
    if (type === 2 || type === 6) [r, g, b] = [pixels[o], pixels[o + 1], pixels[o + 2]];
    else if (type === 3) {
      const k = pixels[o];
      [r, g, b] = [palette[k * 3], palette[k * 3 + 1], palette[k * 3 + 2]];
      if (alphaTable && k < alphaTable.length) alpha = alphaTable[k];
    } else [r, g, b] = [pixels[o], pixels[o], pixels[o]];
    if (type === 6) alpha = pixels[o + 3];
    if (type === 4) alpha = pixels[o + 1];
    const f = alpha / 255;
    rgb[p * 3] = Math.round(r * f + 255 * (1 - f));
    rgb[p * 3 + 1] = Math.round(g * f + 255 * (1 - f));
    rgb[p * 3 + 2] = Math.round(b * f + 255 * (1 - f));
  }
  return { width, height, rgb };
}

const qkey = (r, g, b) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

/** The modal color of a set of pixels (quantized to 32 levels), as the mean of the modal bin, and its share (the study's mode_color). */
function modeColor(raster, indices) {
  const counts = new Uint32Array(32768);
  const sums = new Float64Array(32768 * 3);
  let n = 0;
  for (const p of indices) {
    const r = raster.rgb[p * 3];
    const g = raster.rgb[p * 3 + 1];
    const b = raster.rgb[p * 3 + 2];
    const k = qkey(r, g, b);
    counts[k] += 1;
    sums[k * 3] += r;
    sums[k * 3 + 1] += g;
    sums[k * 3 + 2] += b;
    n += 1;
  }
  if (n === 0) return [null, 0];
  let best = 0;
  for (let k = 1; k < 32768; k += 1) if (counts[k] > counts[best]) best = k;
  const c = counts[best];
  return [[Math.trunc(sums[best * 3] / c), Math.trunc(sums[best * 3 + 1] / c), Math.trunc(sums[best * 3 + 2] / c)], c / n];
}

function* allPixels(raster) {
  for (let p = 0; p < raster.width * raster.height; p += 1) yield p;
}

function* boxPixels(raster, x0, y0, x1, y1) {
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) yield y * raster.width + x;
}

/** The background behind a text box and the text's contrast against it (the study's text_contrast). */
function textContrast(raster, z, box, color, opacity) {
  const x0 = Math.max(0, Math.trunc(box.x0 * z) - 2);
  const y0 = Math.max(0, Math.trunc(box.y0 * z) - 2);
  const x1 = Math.min(raster.width, Math.ceil(box.x1 * z) + 2);
  const y1 = Math.min(raster.height, Math.ceil(box.y1 * z) + 2);
  if (x1 <= x0 || y1 <= y0) return [null, null];
  const crop = [...boxPixels(raster, x0, y0, x1, y1)];
  const far = crop.filter((p) => Math.hypot(raster.rgb[p * 3] - color[0], raster.rgb[p * 3 + 1] - color[1], raster.rgb[p * 3 + 2] - color[2]) > 40);
  const [bg] = modeColor(raster, far.length < 0.15 * crop.length ? crop : far);
  const op = opacity === null || opacity === undefined ? 1 : Math.max(0, Math.min(1, opacity));
  const eff = color.map((c, i) => op * c + (1 - op) * bg[i]);
  return [bg, contrast(eff, bg)];
}

// ------------------------------------------------------------------ fonts: widths and vertical extents

/** hhea ascender and descender of a face (em units), from its bytes. */
export function faceExtents(bytes) {
  const buf = Buffer.from(bytes);
  const tag = buf.toString("latin1", 0, 4);
  if (tag === "ttcf" || tag === "wOFF" || tag === "wOF2") return null;
  const tables = {};
  const count = buf.readUInt16BE(4);
  for (let i = 0; i < count; i += 1) {
    const at = 12 + 16 * i;
    tables[buf.toString("latin1", at, at + 4)] = buf.readUInt32BE(at + 8);
  }
  if (tables.head === undefined || tables.hhea === undefined) return null;
  const units = buf.readUInt16BE(tables.head + 18);
  return { ascender: buf.readInt16BE(tables.hhea + 4) / units, descender: buf.readInt16BE(tables.hhea + 6) / units };
}

/** Widths and extents of the faces a fonts handle draws with. */
export function fontMetrics(handle) {
  const faces = [];
  for (const face of handle?.embeddedFonts ?? []) {
    const m = /^data:[^,]*;base64,(.*)$/su.exec(face.dataUrl ?? "");
    let extents = null;
    try {
      extents = m ? faceExtents(Buffer.from(m[1], "base64")) : null;
    } catch {
      extents = null;
    }
    if (extents) faces.push({ family: String(face.family).toLowerCase(), weight: Number(face.weight) || 400, italic: Boolean(face.italic), ...extents });
  }
  const measurement = handle?.textMeasurement;
  const cache = new Map();
  const extentsOf = (family, weight, italic) => {
    const key = `${family}|${weight}|${italic}`;
    if (cache.has(key)) return cache.get(key);
    let name = family.toLowerCase();
    let same = faces.filter((f) => f.family === name);
    if (same.length === 0 && measurement?.resolveFont) {
      try {
        name = String(measurement.resolveFont({ fontFamily: family, fontWeight: weight, italic })?.resolvedFamily ?? name).toLowerCase();
        same = faces.filter((f) => f.family === name);
      } catch {
        same = [];
      }
    }
    const pick = same.sort((a, b) => Number(a.italic !== italic) - Number(b.italic !== italic) || Math.abs(a.weight - weight) - Math.abs(b.weight - weight))[0];
    const result = pick ? { ascender: pick.ascender, descender: pick.descender } : { ascender: 0.9, descender: -0.22 };
    cache.set(key, result);
    return result;
  };
  const width = (text, size, family, weight, italic) => {
    if (measurement?.measure) {
      try {
        const w = measurement.measure(text, size, { fontFamily: family, fontWeight: weight, italic });
        if (Number.isFinite(w)) return w;
      } catch {
        // fall through to the estimate
      }
    }
    return [...text].length * size * 0.5;
  };
  return { extentsOf, width };
}

/**
 * Each run's boxes in root units: x from its anchor and its measured (or pinned) width. `box` is the PDF reader's span box (the
 * face's ascender and descender scaled to one em together, as its text trace does); `lineBox` is its line box (the face's own
 * ascender and descender, as its text lines are).
 */
export function measureRuns(runs, metrics) {
  let prevEnd = null;
  let prevElement = null;
  for (const run of runs) {
    const natural = metrics.width(run.text, run.size, run.family, run.weight, run.italic);
    const chars = [...run.text].length;
    const width = run.textLength ?? natural + run.letterSpacing * Math.max(0, chars - 1);
    let x = run.x;
    if (!run.explicitX && prevElement === run.element && prevEnd !== null) x = prevEnd;
    if (run.anchor === "middle") x -= width / 2;
    else if (run.anchor === "end") x -= width;
    const { ascender, descender } = metrics.extentsOf(run.family, run.weight, run.italic);
    const em = ascender - descender > 0 ? ascender - descender : 1;
    run.box = boxUnder(run.m, x, run.y - (ascender / em) * run.size, x + width, run.y - (descender / em) * run.size);
    run.lineBox = boxUnder(run.m, x, run.y - ascender * run.size, x + width, run.y - descender * run.size);
    run.horizontal = Math.abs(run.m[1]) < 0.01 && Math.abs(run.m[2]) < 0.01;
    run.scale = Math.hypot(run.m[0], run.m[1]);
    // Tracking in em: the letter spacing plus what a pinned textLength adds or takes per gap (the study's glyph-gap median).
    const nonSpace = [...run.text].filter((c) => c.trim()).length;
    run.tracking = nonSpace >= 4 ? run.letterSpacing / run.size + (run.textLength !== undefined && chars > 1 ? (run.textLength - natural - run.letterSpacing * (chars - 1)) / (chars - 1) / run.size : 0) : null;
    prevEnd = x + width;
    prevElement = run.element;
  }
  return runs;
}

// ------------------------------------------------------------------ one slide

/** The study's slide_metrics, on the drawn model of one slide and its raster. */
export function slideMetrics(drawn, raster, index) {
  const W = drawn.width;
  const H = drawn.height;
  const s = 540 / H;
  const Wn = W * s;
  const z = raster.width / W;
  const page = { x0: 0, y0: 0, x1: W, y1: H };
  const out = { index: index + 1, width540: rnd(Wn) };
  const visible = drawn.runs.filter((r) => r.text.trim() && r.horizontal && r.color && r.opacity > 0);

  // ---- type
  out.runs = visible.map((r) => {
    const letters = [...r.text].filter((c) => /\p{L}/u.test(c));
    const upper = letters.length >= 3 && letters.every((c) => c === c.toUpperCase() && c !== c.toLowerCase());
    const [bg, cr] = textContrast(raster, z, r.box, r.color, r.opacity);
    const t = r.text.trim();
    return {
      n: [...t].length,
      size: rnd(r.size * r.scale * s, 2),
      family: r.family,
      weight: r.weight,
      italic: r.italic,
      numeric: isNumeric(r.text),
      upper,
      tracking: rnd(r.tracking, 3),
      color: hex(r.color),
      bg: bg ? hex(bg) : null,
      contrast: rnd(cr, 2),
      box: [rnd(r.box.x0 * s), rnd(r.box.y0 * s), rnd(r.box.x1 * s), rnd(r.box.y1 * s)],
      text: [...t].length <= 3 ? t : null,
    };
  });

  // ---- lines and blocks (the PDF reader's lines, re-split where the size changes by more than 10%; blocks of one size)
  const sublines = [];
  for (const r of visible) {
    const size = r.size * r.scale;
    const prev = sublines[sublines.length - 1];
    const b = r.lineBox;
    const sameLine = prev && (prev.element === r.element || (Math.abs(prev.baseline - r.y) < 0.5 && b.x0 - prev.box.x1 < 0.6 * size && b.x0 - prev.box.x1 > -2));
    if (sameLine && Math.abs(size - prev.size) <= 0.1 * prev.size && Math.abs(prev.baseline - r.y) < 0.5 * size) {
      prev.text += r.text;
      prev.box = { x0: Math.min(prev.box.x0, b.x0), y0: Math.min(prev.box.y0, b.y0), x1: Math.max(prev.box.x1, b.x1), y1: Math.max(prev.box.y1, b.y1) };
      prev.size = Math.max(prev.size, size);
    } else sublines.push({ text: r.text, box: { ...b }, size, baseline: r.y, element: r.element });
  }
  const blocks = [];
  for (const ln of sublines) {
    const last = blocks[blocks.length - 1];
    if (last) {
      const prev = last.lines[last.lines.length - 1];
      const same = Math.abs(ln.size - prev.size) <= 0.1 * prev.size;
      const gap = ln.box.y0 - prev.box.y1;
      const overlap = Math.min(ln.box.x1, last.box.x1) - Math.max(ln.box.x0, last.box.x0);
      if (same && gap >= -0.3 * ln.size && gap <= 1.0 * ln.size && overlap > 0) {
        last.lines.push(ln);
        last.box = { x0: Math.min(last.box.x0, ln.box.x0), y0: Math.min(last.box.y0, ln.box.y0), x1: Math.max(last.box.x1, ln.box.x1), y1: Math.max(last.box.y1, ln.box.y1) };
        continue;
      }
    }
    blocks.push({ box: { ...ln.box }, lines: [ln] });
  }
  const lines = [];
  out.blocks = blocks.map((b, bi) => {
    b.lines.forEach((ln, li) => {
      lines.push({ block: bi, last: li === b.lines.length - 1, n: [...ln.text.trim()].length, text: ln.text.trim(), words: ln.text.split(/\s+/u).filter(Boolean).length, size: rnd(ln.size * s, 2), numeric: isNumeric(ln.text), box: [ln.box.x0 * s, ln.box.y0 * s, ln.box.x1 * s, ln.box.y1 * s].map((v) => rnd(v)) });
    });
    return { box: [b.box.x0 * s, b.box.y0 * s, b.box.x1 * s, b.box.y1 * s].map((v) => rnd(v)), max_size: rnd(Math.max(...b.lines.map((ln) => ln.size)) * s, 2), chars: b.lines.reduce((a, ln) => a + [...ln.text.trim()].length, 0) };
  });
  out.lines = lines;
  out.words = lines.reduce((a, ln) => a + ln.words, 0);

  // title: the biggest non-numeric line; the topmost line among the big ones (at least 70% of the biggest) wins; its block's box
  const cand = lines.filter((ln) => !ln.numeric && [...ln.text].filter((c) => /\p{L}/u.test(c)).length >= 2);
  if (cand.length) {
    const big = Math.max(...cand.map((ln) => ln.size));
    const t = cand.filter((ln) => ln.size >= 0.7 * big).sort((a, b) => a.box[1] - b.box[1] || b.size - a.size)[0];
    const words = lines.filter((ln) => ln.block === t.block).reduce((a, ln) => a + ln.words, 0);
    const weights = out.runs.filter((r) => Math.abs(r.size - t.size) < 0.01 && r.box[1] >= out.blocks[t.block].box[1] - 1 && r.box[3] <= out.blocks[t.block].box[3] + 1).map((r) => r.weight);
    out.title = { size: t.size, box: out.blocks[t.block].box, words, weight: median(weights) };
  } else out.title = null;
  for (const ln of lines) delete ln.text; // the deck's words stay out of the results

  // ---- pictures (images placed at 1% of the page or more)
  const area = (b) => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
  const clipToPage = (b) => ({ x0: Math.max(b.x0, 0), y0: Math.max(b.y0, 0), x1: Math.min(b.x1, W), y1: Math.min(b.y1, H) });
  const pics = drawn.images
    .map((im) => ({ v: clipToPage(im.box) }))
    .filter(({ v }) => area(v) > 0)
    .map(({ v }) => ({ v, share: area(v) / (W * H), edges: [v.x0 <= 2 / s, v.y0 <= 2 / s, v.x1 >= W - 2 / s, v.y1 >= H - 2 / s].filter(Boolean).length }));
  out.pictures = pics.filter((p) => p.share >= 0.01).map((p) => ({ share: rnd(p.share, 4), edges: p.edges, box: [p.v.x0 * s, p.v.y0 * s, p.v.x1 * s, p.v.y1 * s].map((v) => rnd(v)) }));

  // ---- shapes
  const shapes = drawn.shapes.map((sh) => ({ ...sh, areaShare: area(clipToPage(sh.box)) / (W * H), pageCover: sh.box.x1 - sh.box.x0 >= W * 0.98 && sh.box.y1 - sh.box.y0 >= H * 0.98 }));
  const content = shapes.filter((sh) => !sh.pageCover);
  out.corner_radii = content.filter((sh) => sh.kind === "roundrect" && sh.radius).map((sh) => rnd(sh.radius * s));

  // ---- empty area from boxes (4 pt cells)
  const gw = Math.ceil(Wn / 4);
  const gh = 135;
  const grid = new Uint8Array(gw * gh);
  const picgrid = new Uint8Array(gw * gh);
  const mark = (g, b) => {
    const x0 = Math.trunc(Math.max(0, b.x0 * s) / 4);
    const y0 = Math.trunc(Math.max(0, b.y0 * s) / 4);
    const x1 = Math.min(gw, Math.ceil(Math.min(Wn, b.x1 * s) / 4));
    const y1 = Math.min(gh, Math.ceil(Math.min(540, b.y1 * s) / 4));
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) g[y * gw + x] = 1;
  };
  for (const b of blocks) for (const ln of b.lines) mark(grid, ln.box);
  for (const p of pics) if (p.share < 0.9) mark(grid, p.v);
  for (const sh of shapes) if (sh.areaShare < 0.9) mark(grid, sh.box);
  for (const p of pics) if (p.share >= 0.01) mark(picgrid, p.v);
  const mean = (g) => g.reduce((a, v) => a + v, 0) / g.length;
  out.empty_share_boxes = rnd(1 - mean(grid), 3);
  out.picture_area_share = rnd(mean(picgrid), 3);

  // ---- background from the raster
  const [bgc, bgshare] = modeColor(raster, allPixels(raster));
  out.bg = hex(bgc);
  out.bg_share = rnd(bgshare, 3);
  let tone;
  if (bgshare >= 0.25 || out.picture_area_share < 0.5) tone = relLum(bgc);
  else {
    const sum = [0, 0, 0];
    for (let p = 0; p < raster.width * raster.height; p += 1) for (let c = 0; c < 3; c += 1) sum[c] += raster.rgb[p * 3 + c];
    tone = relLum(sum.map((v) => v / (raster.width * raster.height)));
  }
  out.bg_lum = rnd(tone, 3);
  out.dark = tone < DARK_LUM;

  // ---- colors
  const tcol = new Map();
  for (const r of visible) {
    const k = hex(r.color);
    tcol.set(k, (tcol.get(k) ?? 0) + [...r.text.trim()].length);
  }
  out.text_colors = clusterColors([...tcol].map(([k, w]) => [fromHex(k), w])).map(([c, w]) => [hex(c), w]);
  const fcol = new Map();
  for (const sh of shapes) {
    if (sh.fill) fcol.set(hex(sh.fill), (fcol.get(hex(sh.fill)) ?? 0) + Math.max(sh.areaShare, 1e-4));
    if (sh.stroke) fcol.set(hex(sh.stroke), (fcol.get(hex(sh.stroke)) ?? 0) + 1e-4);
  }
  out.shape_colors = clusterColors([...fcol].map(([k, w]) => [fromHex(k), w])).map(([c, w]) => [hex(c), rnd(w, 4)]);
  out.families = [...new Set(visible.map((r) => r.family))].sort();
  return out;
}

// ------------------------------------------------------------------ the deck

function typeScale(runs) {
  const sizes = new Map();
  for (const r of runs) {
    const k = roundHalfEven(r.size * 2) / 2;
    sizes.set(k, (sizes.get(k) ?? 0) + r.n);
  }
  const total = [...sizes.values()].reduce((a, b) => a + b, 0) || 1;
  const clusters = [];
  for (const sz of [...sizes.keys()].sort((a, b) => a - b)) {
    const last = clusters[clusters.length - 1];
    if (last && sz <= last.min * 1.08) {
      last.sizes.push(sz);
      last.n += sizes.get(sz);
    } else clusters.push({ min: sz, sizes: [sz], n: sizes.get(sz) });
  }
  return clusters.map((c) => ({ size: [...c.sizes].sort((a, b) => sizes.get(b) - sizes.get(a))[0], share: rnd(c.sizes.reduce((a, x) => a + sizes.get(x), 0) / total, 4) }));
}

function wmedian(pairs) {
  const p = [...pairs].sort((a, b) => a[0] - b[0]);
  const tot = p.reduce((a, [, w]) => a + w, 0);
  let acc = 0;
  for (const [v, w] of p) {
    acc += w;
    if (acc >= tot / 2) return v;
  }
  return null;
}

/** The study's deck_metrics, restricted to what T1-T13 read (plus families and bold share). */
export function deckMetrics(slides) {
  const allruns = slides.flatMap((sl) => sl.runs);
  const chars = allruns.reduce((a, r) => a + r.n, 0) || 1;
  const scale = typeScale(allruns);
  const sig = scale.filter((st) => st.share >= 0.005);
  const body = scale.length ? scale.reduce((a, b) => (b.share > a.share ? b : a)).size : null;
  const titles = slides.filter((sl) => sl.title).map((sl) => sl.title.size);
  const title = median(titles);
  const content = slides.length > 3 ? slides.slice(1, -1) : slides;
  const contentTitles = content.filter((sl) => sl.title).map((sl) => sl.title.size);
  const numRuns = allruns.filter((r) => r.numeric && body && r.size >= 1.5 * body);
  const upperRuns = allruns.filter((r) => r.upper);
  const families = new Map();
  for (const r of allruns) families.set(r.family, (families.get(r.family) ?? 0) + r.n);

  const margins = (sl) => (sl.runs.length ? [Math.min(...sl.runs.map((r) => r.box[0])), sl.width540 - Math.max(...sl.runs.map((r) => r.box[2])), Math.min(...sl.runs.map((r) => r.box[1])), 540 - Math.max(...sl.runs.map((r) => r.box[3]))] : null);
  const mAll = slides.map(margins);
  const mcol = (i) => median(mAll.filter(Boolean).map((m) => m[i]));

  const tx = content.filter((sl) => sl.title).map((sl) => sl.title.box[0]);
  const ty = content.filter((sl) => sl.title).map((sl) => sl.title.box[1]);
  let rep = null;
  if (tx.length) {
    const counts = new Map();
    tx.forEach((x, i) => {
      const k = `${Math.round(x / 8)},${Math.round(ty[i] / 8)}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    });
    const [kx, ky] = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))[0].split(",").map(Number);
    rep = tx.filter((x, i) => Math.abs(x - kx * 8) <= 8 && Math.abs(ty[i] - ky * 8) <= 8).length / tx.length;
  }

  const clustered = (pairs, minW) => {
    const cl = clusterColors(pairs.map(([h, w]) => [fromHex(h), w]));
    const tot = cl.reduce((a, [, w]) => a + w, 0) || 1;
    return cl.filter(([, w]) => w / tot >= minW);
  };
  const deckText = clustered(slides.flatMap((sl) => sl.text_colors), 0.005);
  const deckShape = clustered(slides.flatMap((sl) => sl.shape_colors), 0);
  const contr = allruns.filter((r) => r.contrast !== null).map((r) => [r.contrast, r.n, r.size, r.weight]);
  const isLarge = (size, weight) => size >= 18 || (size >= 14 && weight >= 700);
  const below = contr.filter(([c, , sz, wt]) => c < (isLarge(sz, wt) ? 3 : 4.5)).reduce((a, [, n]) => a + n, 0);
  const bodyContr = contr.filter(([, , sz]) => body && Math.abs(sz - body) <= 0.12 * body).map(([c, n]) => [c, n]);

  const darks = slides.map((sl) => sl.dark);
  const switches = darks.slice(1).filter((d, i) => d !== darks[i]).length;

  // Recurring page number and fixed eyebrow labels. A page number counts up with the slides (its distance to the slide's index stays the
  // same), so a chart's value and a list's number that happen to sit at one spot on two slides are none.
  const pn = [];
  for (const sl of slides) {
    for (const r of sl.runs) {
      if (r.text && /^\d{1,3}$/u.test(r.text) && body && r.size <= body * 1.2) {
        const cx = (r.box[0] + r.box[2]) / 2;
        const cy = (r.box[1] + r.box[3]) / 2;
        if (cx < 140 || cx > sl.width540 - 140 || cy < 80 || cy > 460) pn.push([sl.index, Math.round(cx / 16), Math.round(cy / 16), Number(r.text) - sl.index]);
      }
    }
  }
  const recurrence = (marks) => {
    if (!marks.length) return 0;
    const counts = new Map();
    for (const [, x, y] of marks) counts.set(`${x},${y}`, (counts.get(`${x},${y}`) ?? 0) + 1);
    const [px, py] = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))[0].split(",").map(Number);
    return new Set(marks.filter(([, x, y]) => Math.abs(x - px) <= 1 && Math.abs(y - py) <= 1).map(([i]) => i)).size / slides.length;
  };
  const eyebrows = [];
  for (const sl of slides) {
    if (!sl.title) continue;
    const ty0 = sl.title.box[1];
    const r = sl.runs.find((run) => run.box[3] <= ty0 + 2 && ty0 - run.box[3] <= 90 && run.size <= 0.7 * sl.title.size && !run.numeric);
    if (r) eyebrows.push([sl.index, Math.round(r.box[0] / 12), Math.round(r.box[1] / 12)]);
  }

  const lums = slides.map((sl) => sl.bg_lum);
  const radii = slides.flatMap((sl) => sl.corner_radii);
  const distinctRadii = clusterValues(radii, 0.5).length;
  const cover = slides[0]?.title ?? null;
  return {
    slides: slides.length,
    type: {
      scale_steps: sig.length,
      title_size: rnd(title),
      title_size_content: rnd(median(contentTitles)),
      body_size: body,
      big_numeral_size: rnd(median(numRuns.map((r) => r.size))),
      title_body_ratio: title && body ? rnd(title / body, 2) : null,
      families: [...families].filter(([, n]) => n / chars >= 0.01).length,
      bold_share: rnd(allruns.filter((r) => r.weight >= 600).reduce((a, r) => a + r.n, 0) / chars, 3),
      tracking_upper_median_em: rnd(median(upperRuns.map((r) => r.tracking).filter((t) => t !== null)), 3),
      title_weight_median: median(slides.filter((sl) => sl.title?.weight).map((sl) => sl.title.weight)),
      cover_title_size: cover ? cover.size : null,
      cover_title_words: cover ? cover.words : null,
      cover_title_size_short: cover && cover.words <= 4 ? cover.size : null,
    },
    density: {
      words_per_slide_median: median(slides.map((sl) => sl.words)),
      text_blocks_per_slide_median: median(slides.map((sl) => sl.blocks.length)),
      empty_share_boxes_median: rnd(median(slides.map((sl) => sl.empty_share_boxes)), 3),
    },
    margins: {
      left: rnd(mcol(0)),
      right: rnd(mcol(1)),
      top: rnd(mcol(2)),
      bottom: rnd(mcol(3)),
      title_x_median: rnd(median(tx)),
      title_y_median: rnd(median(ty)),
      title_x_sd: tx.length >= 2 ? rnd(pstdev(tx)) : null,
      title_y_sd: ty.length >= 2 ? rnd(pstdev(ty)) : null,
      title_box_repeat_share: rnd(rep, 2),
    },
    color: {
      text_colors_deck: deckText.length,
      text_colors_per_slide_median: median(slides.map((sl) => sl.text_colors.length)),
      shape_colors_deck: deckShape.length,
      contrast_body_median: rnd(wmedian(bodyContr), 2),
      below_wcag_char_share: rnd(below / (contr.reduce((a, [, n]) => a + n, 0) || 1), 3),
      dark_share: rnd(darks.filter(Boolean).length / slides.length, 2),
      dark_light_switches: switches,
    },
    pictures: {
      slides_with_picture_share: rnd(slides.filter((sl) => sl.pictures.length).length / slides.length, 2),
      picture_area_share_mean: rnd(slides.reduce((a, sl) => a + sl.picture_area_share, 0) / slides.length, 3),
      full_bleed: slides.reduce((a, sl) => a + sl.pictures.filter((p) => p.edges >= 2).length, 0),
      rounded_shapes: radii.length,
      corner_radius_median: rnd(median(radii)),
      corner_radius_count: distinctRadii,
    },
    rhythm: {
      bg_lum_sd: lums.length > 1 ? rnd(pstdev(lums), 3) : null,
      distinct_bg_colors: clusterColors(slides.map((sl) => [fromHex(sl.bg), 1])).length,
      page_number_recurrence: rnd(Math.max(0, ...[...new Set(pn.map((mark) => mark[3]))].map((offset) => recurrence(pn.filter((mark) => mark[3] === offset)))), 2),
      eyebrow_fixed_recurrence: rnd(recurrence(eyebrows), 2),
    },
  };
}

function clusterValues(values, tolerance) {
  const out = [];
  for (const v of [...values].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && v - last[last.length - 1] <= tolerance) last.push(v);
    else out.push([v]);
  }
  return out;
}

/** A measure of a deck's metrics by its dotted key (`color.dark_share`). */
export const measureOf = (metrics, key) => key.split(".").reduce((x, k) => (x && typeof x === "object" ? x[k] : undefined), metrics) ?? null;

// ------------------------------------------------------------------ drawing a deck

/** Core's conversion engine of a package directory (default: the workspace core), and its renderer peer. */
export async function loadEngines(coreDir = path.join(root, "packages", "javascript")) {
  const manifest = JSON.parse(readFileSync(path.join(coreDir, "package.json"), "utf8"));
  const engine = await import(pathToFileURL(path.join(coreDir, manifest.exports["./internal/engine"].node)).href);
  const renderer = await engine.loadRenderer();
  return { engine, renderer, version: manifest.version };
}

/**
 * Draw a deck as `opf convert` does (SVG with text kept as text, then the renderer's PNG of each SVG) and measure it.
 * `input` is a deck file or a deck object (`assetDir` then names the folder its relative pictures resolve in).
 */
export async function measureDeck(input, { engines, assetDir } = {}) {
  const { engine, renderer } = engines ?? (await loadEngines());
  const deck = typeof input === "string" ? readDeckFile(engine, input) : input;
  const dir = assetDir ?? (typeof input === "string" ? path.dirname(path.resolve(input)) : undefined);
  const plan = await engine.planConversion(typeof input === "string" && /\.json$/u.test(input) ? path.resolve(input) : deck, undefined, { format: "svg", text: "system", ...(dir ? { assetDir: dir } : {}) }, false);
  const svgs = plan.files.map((file) => new TextDecoder().decode(file.bytes));
  // The catalogs go to the font loader too (as `opf convert` passes them): a deck that names a theme without embedding its records
  // selects that theme's faces (night's Red Hat Display, gazette's Lora), and without the catalog the loader prepares only the default
  // scheme's, so drawing the deck fails with "the selected face is not prepared".
  const catalogs = engine.defaultCatalogs?.();
  const handle = await renderer.fonts.loadFonts({ pack: "office", substitutionPolicy: "visual", scripts: "auto", presentation: deck, ...(catalogs ? { renderOptions: { catalogs } } : {}) });
  const metrics = fontMetrics(handle);
  const slides = [];
  let pureBlackChartText = 0;
  const resolved = renderer.render.module.resolvePresentation?.(deck, { fonts: { textMeasurement: handle.textMeasurement, embeddedFonts: [] }, ...(catalogs ? { catalogs } : {}) });
  for (const [index, svg] of svgs.entries()) {
    const png = await renderer.render.module.toPng(svg, { fonts: handle });
    const drawn = readSvg(svg);
    measureRuns(drawn.runs, metrics);
    slides.push(slideMetrics(drawn, decodePng(png), index));
    // The rule pure-black-chart-text reads the chart text of a traced drawing of the same slide.
    const traced = renderer.render.module.toSvg(deck, index + 1, { fonts: { textMeasurement: handle.textMeasurement, embeddedFonts: [] }, text: "system", trace: true, ...(catalogs ? { catalogs } : {}) });
    const design = resolved?.slides?.[index]?.design;
    const runs = chartTextRuns(traced);
    pureBlackChartText += design ? pureBlackChartMisses(runs, { text: design.colors?.text, background: design.colors?.background, ground: design.backgroundColor ?? design.colors?.background }).length : runs.filter((run) => run.fill === PURE_BLACK_CHART_TEXT).length;
  }
  return { slides, deck_metrics: deckMetrics(slides), theme: themeOf(deck), findings: plan.findings.filter((f) => f.severity === "error").length, pure_black_chart_text: pureBlackChartText };
}

function readDeckFile(engine, file) {
  const text = readFileSync(file, "utf8");
  if (/\.json$/u.test(file)) return JSON.parse(text);
  const report = engine.readDeckReport(text, { format: /\.ya?ml$/u.test(file) ? "yaml" : "markdown" }, "convert");
  return report.presentation;
}

/** The theme id a deck names (`design.theme`, without a catalog prefix), or null. */
export function themeOf(deck) {
  const theme = deck?.design?.theme;
  return typeof theme === "string" ? theme.replace(/^[\w-]+:/u, "") : null;
}

// ------------------------------------------------------------------ what is gated

/** Files under `root` matching a pattern with `*` in its segments (no `**`), sorted. */
export function expandPattern(pattern, base = root) {
  const parts = pattern.split("/");
  let found = [""];
  for (const part of parts) {
    const next = [];
    for (const prefix of found) {
      const dir = path.join(base, prefix);
      if (!part.includes("*")) {
        if (existsSync(path.join(dir, part))) next.push(prefix ? `${prefix}/${part}` : part);
        continue;
      }
      if (!existsSync(dir) || !statSync(dir).isDirectory()) continue;
      const re = new RegExp(`^${part.replace(/[.+?^${}()|[\]\\]/gu, "\\$&").replace(/\*/gu, "[^/]*")}$`, "u");
      for (const name of readdirSync(dir)) if (re.test(name)) next.push(prefix ? `${prefix}/${name}` : name);
    }
    found = next;
  }
  return found.sort();
}

/** The deck `opf create` writes (the starter), from the built workspace CLI. */
function starterDeck() {
  const cli = path.join(root, "packages", "cli", "dist", "index.js");
  const result = spawnSync(process.execPath, [cli, "create", "-"], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(`opf create - failed: ${(result.stderr || result.stdout).trim().split("\n")[0]}`);
  return JSON.parse(result.stdout);
}

/** One deck of every layout's sample slide, as the gallery's preview builder writes them (packages/gallery/scripts). */
async function layoutSamplesDeck() {
  const { readCatalog } = await import(pathToFileURL(path.join(root, "packages", "gallery", "scripts", "build.mjs")).href);
  const { editorialDeck } = await import(pathToFileURL(path.join(root, "packages", "gallery", "scripts", "editorial-previews.mjs")).href);
  const { gallery } = await readCatalog();
  const decks = Object.entries(gallery.layouts).map(([id, record]) => [id, editorialDeck(id, record)]);
  const [, first] = decks[0];
  return { ...first, name: "Layout samples", slides: decks.map(([id, deck]) => ({ ...deck.slides[0], id: `sample-${id}` })) };
}

/** The decks a targets file gates: [{ label, input, kind, gate, until, theme }]. */
export async function gatedDecks(targets) {
  const out = [];
  for (const entry of targets.decks ?? []) {
    if (entry.pattern) {
      for (const file of expandPattern(entry.pattern)) out.push({ label: file, input: path.join(root, file), kind: entry.kind, gate: entry.gate, until: entry.until ?? null, theme: entry.theme ?? null });
    } else if (entry.source === "starter") out.push({ label: "starter (opf create)", input: starterDeck(), kind: entry.kind, gate: entry.gate, until: entry.until ?? null, theme: entry.theme ?? null });
    else if (entry.source === "layout-samples") out.push({ label: "layout samples (gallery previews)", input: await layoutSamplesDeck(), kind: entry.kind, gate: entry.gate, until: entry.until ?? null, theme: entry.theme ?? null });
    else throw new Error(`scripts/defaults-targets.json: a deck entry needs pattern or source (starter, layout-samples): ${JSON.stringify(entry)}`);
  }
  return out;
}

// ------------------------------------------------------------------ gates

/** The range a measure is held to for a deck: [min, max] (null for an open side), after the theme's ranges. */
export function rangeFor(measure, metrics, theme) {
  const own = theme?.ranges?.[measure.key];
  if (own) return own;
  if (measure.byGround) return metrics.color.dark_share >= 0.5 ? measure.byGround.dark : measure.byGround.light;
  if (measure.min === undefined && measure.max === undefined) return null;
  return [measure.min ?? null, measure.max ?? null];
}

/**
 * Each measure of a deck against the targets: [{ measure, value, range, gate, status }]. status: pass, warn (outside an enforced gate
 * of a deck that is gated), outside (outside a gate that only reports, or any gate of a deck that only reports) or n/a.
 */
export function evaluate(metrics, targets, themeId, deckGate = "enforce") {
  const theme = themeId ? targets.themes?.[themeId] : undefined;
  return targets.measures.map((measure) => {
    const value = measureOf(metrics, measure.path);
    const range = rangeFor(measure, metrics, theme);
    const exempt = theme?.exempt?.includes(measure.key) ?? false;
    let gate = exempt ? "exempt" : (measure.gate ?? "enforce");
    if (theme?.ranges?.[measure.key] && measure.gate === "theme") gate = "enforce";
    if (measure.gate === "theme" && !theme?.ranges?.[measure.key]) gate = "report";
    const inside = range && value !== null ? (range[0] === null || value >= range[0]) && (range[1] === null || value <= range[1]) : null;
    const status = value === null || !range ? "n/a" : inside ? "pass" : gate === "enforce" && deckGate === "enforce" ? "warn" : "outside";
    return { measure, value, range, gate, status };
  });
}

const fmt = (v) => (v === null || v === undefined ? "n/a" : typeof v === "number" ? (Math.abs(v) < 10 ? String(rnd(v, 3)) : String(rnd(v, 1))) : String(v));
const fmtRange = (r) => (!r ? "" : r[0] === null ? `at most ${r[1]}` : r[1] === null ? `at least ${r[0]}` : `${r[0]}-${r[1]}`);

/** The Markdown table of one measured deck. */
export function deckTable(deck, rows) {
  const head = [`### ${deck.label}`, "", `${deck.kind}, ${deck.slides} slides, theme ${deck.theme ?? "none"}; deck gate: ${deck.gate}${deck.until ? ` (enforced from ${deck.until})` : ""}.`, "", "| id | measure | dataset median (p10-p90) | gate | value | status |", "| --- | --- | --- | --- | --- | --- |"];
  const body = rows.map(({ measure, value, range, gate, status }) => {
    const gateText = gate === "enforce" ? fmtRange(range) : `${fmtRange(range)}${range ? ", " : ""}${gate}${measure.blockedBy && gate === "report" ? ` (${measure.blockedBy})` : ""}`;
    return `| ${measure.id} | ${measure.label} | ${measure.dataset ?? ""} | ${gateText} | ${fmt(value)} | ${status === "warn" ? "**warn**" : status} |`;
  });
  return [...head, ...body, ""].join("\n");
}

// ------------------------------------------------------------------ command line

function parseArgs(argv) {
  const options = { decks: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const value = () => {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
      return argv[++i];
    };
    if (a === "--report") options.report = value();
    else if (a === "--json") options.json = value();
    else if (a === "--targets") options.targets = value();
    else if (a === "--core") options.core = value();
    else if (a.startsWith("--")) throw new Error(`unknown option ${a}`);
    else options.decks.push(a);
  }
  return options;
}

export async function main(argv = process.argv.slice(2)) {
  const started = Date.now();
  const options = parseArgs(argv);
  const targets = JSON.parse(readFileSync(options.targets ?? TARGETS_FILE, "utf8"));
  const decks = options.decks.length ? options.decks.map((file) => ({ label: file, input: path.resolve(file), kind: "deck", gate: "enforce", until: null, theme: null })) : await gatedDecks(targets);
  const engines = decks.length ? await loadEngines(options.core) : null;
  const results = [];
  const tables = [];
  let warnings = 0;
  for (const deck of decks) {
    const measured = await measureDeck(deck.input, { engines });
    const theme = deck.theme ?? measured.theme;
    const rows = evaluate(measured.deck_metrics, targets, theme, deck.gate);
    const warned = rows.filter((row) => row.status === "warn");
    const outside = rows.filter((row) => row.status === "outside" && row.gate === "enforce");
    warnings += warned.length;
    // pure-black-chart-text warns for a deck whatever its gate (DD-01, P0.6).
    if (measured.pure_black_chart_text > 0) {
      warnings += 1;
      console.log(`WARN ${deck.label}: pure-black-chart-text: ${measured.pure_black_chart_text} chart text run${measured.pure_black_chart_text === 1 ? "" : "s"} in ${PURE_BLACK_CHART_TEXT} where a scheme color reads at 4.5:1`);
    }
    const info = { label: deck.label, kind: deck.kind, gate: deck.gate, until: deck.until, theme, slides: measured.slides.length };
    tables.push(deckTable(info, rows));
    results.push({ ...info, deck_metrics: measured.deck_metrics, slides_metrics: measured.slides, pure_black_chart_text: measured.pure_black_chart_text, warned: [...warned.map((row) => row.measure.key), ...(measured.pure_black_chart_text > 0 ? ["pure-black-chart-text"] : [])] });
    const named = (list) => list.map((row) => `${row.measure.id} ${row.measure.label} ${fmt(row.value)} (gate ${fmtRange(row.range)})`).join("; ");
    console.log(`${warned.length ? "WARN" : "ok  "} ${deck.label} (${deck.kind}, ${measured.slides.length} slides, ${deck.gate}${deck.until ? ` until ${deck.until}` : ""}${theme ? `, theme ${theme}` : ""})${warned.length ? `: ${named(warned)}` : outside.length ? `: ${outside.length} gates outside, reported only` : ""}`);
  }
  if (decks.length === 0) console.log("defaults-metrics: no deck to gate (scripts/defaults-targets.json names none that exists yet)");
  const seconds = (Date.now() - started) / 1000;
  if (options.report) writeFileSync(options.report, [`# Design-defaults metrics`, "", `Measured by scripts/defaults-metrics.mjs against scripts/defaults-targets.json in ${seconds.toFixed(1)} s.`, "", ...tables].join("\n"));
  if (options.json) writeFileSync(options.json, JSON.stringify({ decks: results }, null, 1));
  console.log(`defaults-metrics: ${decks.length} deck${decks.length === 1 ? "" : "s"} in ${seconds.toFixed(1)} s, ${warnings} warning${warnings === 1 ? "" : "s"}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.error(`defaults-metrics: ${error?.stack ?? error}`);
      process.exit(2);
    },
  );
}
