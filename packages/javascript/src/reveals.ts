/**
 * Reveals (opf#250): the order in which a slide shows its points, blocks and chart parts while it is presented. Every engine asks here
 * which step a drawn part belongs to, so the slideshow, the web page, a recording and the PowerPoint export take the same clicks. The
 * finished slide is what every other output draws.
 */
import { chartDrawPlan } from "./chart-fallback.js";
import { chartOptionTarget } from "./chart-options.js";
import { resolveChartData } from "./chart-data.js";
import { selectChartPoint } from "./chart-point-anchors.js";
import { MAX_COMPOSITION_DEPTH } from "./composition.js";

type Rec = Record<string, unknown>;
const isRecord = (value: unknown): value is Rec => value !== null && typeof value === "object" && !Array.isArray(value);

export const REVEAL_PARTS = ["items", "blocks", "series", "categories"] as const;
export type RevealBy = (typeof REVEAL_PARTS)[number];
export const REVEAL_EFFECTS = ["fade", "appear", "wipe"] as const;
export type RevealEffect = (typeof REVEAL_EFFECTS)[number];
/** The length of a fade or a wipe, in seconds. */
export const REVEAL_DURATION = 0.5;

/** What a click shows: a block or a slide's own content, a point of a list or timeline, or the marks of a chart's series or category. */
export type RevealKind = "block" | "item" | "series" | "category";
/**
 * One thing a step shows. `path` is the dot path of the drawn part (`slides.0.list.2`, `slides.1.blocks.0`); a series or category names its
 * chart in `path` and its place in `index`. `frame` marks the part of a block that comes before its first point or series: its card, its axes.
 */
export interface RevealTarget { path: string; kind: RevealKind; index?: number; frame?: true; effect: RevealEffect }
export interface RevealStep { targets: RevealTarget[] }
export interface SlideReveal { steps: RevealStep[] }
/** The step (from 1) and effect of a drawn part. */
export interface RevealPlace { step: number; effect: RevealEffect }

interface Setting { by?: RevealBy; step?: number; effect?: RevealEffect }

function setting(value: unknown): Setting | undefined {
  const own = typeof value === "string" ? { by: value } : value;
  if (!isRecord(own)) return undefined;
  const by = REVEAL_PARTS.find((part) => part === own.by), effect = REVEAL_EFFECTS.find((name) => name === own.effect);
  const step = Number.isInteger(own.step) && (own.step as number) >= 0 ? (own.step as number) : undefined;
  if (by === undefined && step === undefined && effect === undefined) return undefined;
  return { ...(by ? { by } : {}), ...(step === undefined ? {} : { step }), ...(effect ? { effect } : {}) };
}

const CONTENT = ["text", "list", "bullets", "image", "shape", "video", "views", "embed", "chart", "table", "code", "metric", "quote", "timeline", "diagram", "math"] as const;

/** The points of a payload, one entry per click: a point with the points nested under it, or an event of a timeline. */
function pointsOf(payload: Rec, path: string): string[][] {
  const groups: string[][] = [];
  for (const key of ["list", "bullets"] as const) {
    const list = payload[key];
    if (!Array.isArray(list)) continue;
    const top = Math.min(...list.map((entry) => levelOf(entry)));
    list.forEach((entry, index) => {
      const at = `${path}.${key}.${index}`;
      if (index > 0 && levelOf(entry) > top) groups[groups.length - 1]!.push(at);
      else groups.push([at]);
    });
  }
  const timeline = payload.timeline, events = isRecord(timeline) ? timeline.events : timeline, at = `${path}.timeline${isRecord(timeline) ? ".events" : ""}`;
  if (Array.isArray(events)) events.forEach((_, index) => { groups.push([`${at}.${index}`]); });
  return groups;
}
const levelOf = (entry: unknown) => (isRecord(entry) && typeof entry.level === "number" ? entry.level : 0);

const BY_SERIES = new Set(["bar", "line", "area", "radar", "scatter", "combo"]);
const BY_CATEGORY = new Set(["bar", "pie", "doughnut"]);

/** How many series or categories a chart shows one at a time; 0 when it is drawn in a way that cannot be shown in parts. */
function chartParts(chart: unknown, by: "series" | "categories", document: unknown, path: string): number {
  const resolved = resolveChartData(chart, document, { path });
  if (!resolved.ok) return 0;
  const plan = chartDrawPlan(chart, resolved), target = chartOptionTarget(plan.type);
  if (!target || target.bullet || !(by === "series" ? BY_SERIES : BY_CATEGORY).has(target.kind)) return 0;
  return by === "categories" ? plan.rows.length : Math.max(0, plan.columns.length - (plan.hasX ? 2 : 1));
}

interface Unit { path: string; kind: "block" | "points" | "series" | "category"; own: Setting; framed: boolean; parts: string[][] | number }

/** The parts of a slide that wait for a click, in the order they are written. */
function unitsOf(slide: Rec, base: string, document: unknown): Unit[] {
  const units: Unit[] = [], whole = setting(slide.reveal) ?? {};
  const add = (payload: Rec, path: string, own: Setting, framed: boolean) => {
    if (own.by === "items") {
      const parts = pointsOf(payload, path);
      if (parts.length) { units.push({ path, kind: "points", own, framed, parts }); return true; }
    } else if ((own.by === "series" || own.by === "categories") && isRecord(payload.chart)) {
      const count = chartParts(payload.chart, own.by, document, `${path}.chart`);
      if (count) { units.push({ path, kind: own.by === "series" ? "series" : "category", own, framed, parts: count }); return true; }
    }
    return false;
  };
  const block = (payload: Rec, path: string, top: boolean, depth: number, inherited: Setting | undefined) => {
    const written = setting(payload.reveal), inTurn = inherited ?? (top && whole.by === "blocks" ? {} : undefined);
    const own = { ...(whole.effect ? { effect: whole.effect } : {}), ...inherited, ...written };
    const framed = inTurn !== undefined || written?.step !== undefined;
    const children = Array.isArray(payload.blocks) && depth < MAX_COMPOSITION_DEPTH ? payload.blocks : [];
    let turn: Setting | undefined;
    if (written?.by === "blocks" && children.length) {
      turn = { ...(own.effect ? { effect: own.effect } : {}) };
      // The group's card, and nothing else of it, comes with its first block.
      if (written.step !== undefined || inTurn) units.push({ path, kind: "block", own: { ...own, by: "blocks" }, framed: true, parts: [] });
    } else if (written) {
      if (!add(payload, path, own, framed)) units.push({ path, kind: "block", own, framed: true, parts: [[path]] });
    } else if (inTurn) units.push({ path, kind: "block", own, framed: true, parts: [[path]] });
    else if (whole.by && whole.by !== "blocks") add(payload, path, { ...own, by: whole.by }, false);
    children.forEach((child, index) => { if (isRecord(child)) block(child, `${path}.blocks.${index}`, false, depth + 1, turn); });
  };
  if (whole.by === "blocks") {
    // A slide that holds its content itself, without blocks, has one block.
    const content = CONTENT.filter((key) => slide[key] !== undefined).map((key) => `${base}.${key}`);
    if (content.length) units.push({ path: base, kind: "block", own: whole, framed: true, parts: [slide.caption === undefined ? content : [...content, `${base}.caption`]] });
  } else if (whole.by) add(slide, base, whole, false);
  if (Array.isArray(slide.blocks)) slide.blocks.forEach((child, index) => { if (isRecord(child)) block(child, `${base}.blocks.${index}`, true, 0, undefined); });
  return units;
}

type Placed = { step: number; target: RevealTarget };

/**
 * The overlay shapes of a slide that point at a part that waits: a shape comes with the block it is placed against, or with the series or
 * category of the chart value it points at, and a connector with the later of its two ends.
 */
function attachedShapes(slide: Rec, base: string, placed: readonly Placed[], document: unknown): Placed[] {
  const shapes = Array.isArray(slide.shapes) ? slide.shapes : [], out: Placed[] = [];
  if (!shapes.length || !placed.length) return out;
  const paths = new Map<string, string>(), nodes = new Map<string, Rec>();
  const walk = (blocks: unknown, path: string, depth: number) => {
    if (Array.isArray(blocks) && depth <= MAX_COMPOSITION_DEPTH) blocks.forEach((block, index) => {
      if (!isRecord(block)) return;
      if (typeof block.id === "string") { paths.set(block.id, `${path}.blocks.${index}`); nodes.set(block.id, block); }
      walk(block.blocks, `${path}.blocks.${index}`, depth + 1);
    });
  };
  walk(slide.blocks, base, 0);
  shapes.forEach((shape, index) => { if (isRecord(shape) && typeof shape.id === "string") paths.set(shape.id, `${base}.shapes.${index}`); });
  const place = (id: unknown): Placed | undefined => {
    const path = typeof id === "string" ? paths.get(id) : undefined;
    if (path === undefined) return undefined;
    let best: Placed | undefined;
    for (const entry of [...placed, ...out]) if (entry.target.kind === "block" && (path === entry.target.path || path.startsWith(`${entry.target.path}.`)) && entry.target.path.length > (best?.target.path.length ?? -1)) best = entry;
    return best;
  };
  // The series or category of a chart that the value a shape points at is drawn with.
  const mark = (at: Rec): Placed | undefined => {
    const path = typeof at.block === "string" ? paths.get(at.block) : undefined, parts = path === undefined ? [] : placed.filter((entry) => entry.target.path === `${path}.chart`);
    if (at.point === undefined || !parts.length) return undefined;
    const point = selectChartPoint(nodes.get(at.block as string)!.chart, at, document);
    return point.ok ? parts.find(({ target }) => target.index === (target.kind === "series" ? point.series : point.row)) : undefined;
  };
  const add = (index: number, ends: readonly (Placed | undefined)[]) => {
    const at = ends.filter((entry) => entry !== undefined).sort((a, b) => b.step - a.step)[0];
    if (at) out.push({ step: at.step, target: { path: `${base}.shapes.${index}`, kind: "block", effect: at.target.effect } });
  };
  const end = (value: unknown) => (isRecord(value) ? value.id : value);
  // The shapes first: a connector may join two of them.
  shapes.forEach((shape, index) => { if (isRecord(shape) && isRecord(shape.at)) add(index, [place(shape.at.block), mark(shape.at)]); });
  shapes.forEach((shape, index) => { if (isRecord(shape) && isRecord(shape.connector)) add(index, [place(end(shape.connector.from)), place(end(shape.connector.to))]); });
  return out;
}

/**
 * The clicks of a slide: what each one shows, in order. A part without a `step` takes the next click, `step` places it, and numbers nobody
 * uses are closed up, so no click shows nothing. A part inside another one never comes before it, and a shape placed against a block comes with it. Empty for a slide that shows everything at once.
 */
export function slideReveal(presentation: unknown, index: number): SlideReveal {
  const slides = isRecord(presentation) && Array.isArray(presentation.slides) ? presentation.slides : [], slide = slides[index];
  if (!isRecord(slide)) return { steps: [] };
  const placed: Placed[] = [], frames = new Map<string, number>();
  let next = 1;
  for (const unit of unitsOf(slide, `slides.${index}`, presentation)) {
    const outer = Math.max(0, ...[...frames].filter(([path]) => unit.path.startsWith(`${path}.`)).map(([, step]) => step));
    const first = Math.max(outer, unit.own.step ?? next), effect = unit.own.effect ?? "fade";
    const put = (step: number, target: Omit<RevealTarget, "effect">) => { if (step > 0) placed.push({ step, target: { ...target, effect } }); };
    if (unit.framed) frames.set(unit.path, first);
    const count = typeof unit.parts === "number" ? unit.parts : unit.parts.length;
    if (unit.framed && !(unit.kind === "block" && count)) put(first, { path: unit.path, kind: "block", frame: true });
    for (let part = 0; part < count; part++) {
      if (typeof unit.parts === "number") put(first + part, { path: `${unit.path}.chart`, kind: unit.kind as "series" | "category", index: part });
      else for (const path of unit.parts[part]!) put(first + part, { path, kind: unit.kind === "points" ? "item" : "block" });
    }
    next = Math.max(next, first + count);
  }
  for (const entry of attachedShapes(slide, `slides.${index}`, placed, presentation)) placed.push(entry);
  const steps: RevealStep[] = [];
  for (const step of [...new Set(placed.map((entry) => entry.step))].sort((a, b) => a - b)) steps.push({ targets: placed.filter((entry) => entry.step === step).map((entry) => entry.target) });
  return { steps };
}

/**
 * The step a drawn part belongs to: of the part itself, else of the nearest part around it. `mark` names a chart's mark by its series and
 * category (both from 0). Undefined for a part that is there from the start.
 */
export function revealPlace(reveal: SlideReveal, path: string, mark?: { series?: number; category?: number }): RevealPlace | undefined {
  let best: { length: number; place: RevealPlace } | undefined;
  reveal.steps.forEach(({ targets }, index) => {
    for (const target of targets) {
      if (target.kind === "series" || target.kind === "category") {
        if (mark && path === target.path && (target.kind === "series" ? mark.series : mark.category) === target.index) best = { length: Infinity, place: { step: index + 1, effect: target.effect } };
      } else if ((path === target.path || path.startsWith(`${target.path}.`)) && target.path.length > (best?.length ?? -1)) best = { length: target.path.length, place: { step: index + 1, effect: target.effect } };
    }
  });
  return best?.place;
}

export interface RevealIssue { keys: string[]; message: string; help: string }
/** A `reveal` that shows nothing one at a time, or a chart that can only appear as a whole. Read by validate. */
export function revealIssues(presentation: unknown, index: number): RevealIssue[] {
  const slides = isRecord(presentation) && Array.isArray(presentation.slides) ? presentation.slides : [], slide = slides[index], issues: RevealIssue[] = [];
  if (!isRecord(slide)) return issues;
  const inside: Record<RevealBy, (payload: Rec, path: string) => boolean> = {
    items: (payload, path) => pointsOf(payload, path).length > 0,
    blocks: (payload) => Array.isArray(payload.blocks) && payload.blocks.length > 0,
    series: (payload, path) => isRecord(payload.chart) && !(resolves(payload.chart, path) && !chartParts(payload.chart, "series", presentation, `${path}.chart`)),
    categories: (payload, path) => isRecord(payload.chart) && !(resolves(payload.chart, path) && !chartParts(payload.chart, "categories", presentation, `${path}.chart`)),
  };
  const resolves = (chart: unknown, path: string) => resolveChartData(chart, presentation, { path: `${path}.chart` }).ok;
  const HELP: Record<RevealBy, string> = {
    items: "Put reveal: \"items\" where a list, bullets or a timeline is, or remove it.",
    blocks: "Put reveal: \"blocks\" on a slide or group with blocks, or remove it.",
    series: "A column, bar, line, area, radar, scatter or combo chart can appear by series. Remove the reveal, or use \"blocks\" to show the chart as a whole.",
    categories: "A column, bar, pie or doughnut chart can appear by category. Remove the reveal, or use \"blocks\" to show the chart as a whole.",
  };
  const walk = (payload: Rec, path: string, keys: string[], depth: number): boolean => {
    const own = setting(payload.reveal), kids = Array.isArray(payload.blocks) && depth < MAX_COMPOSITION_DEPTH ? payload.blocks : [];
    const within = (by: RevealBy, at: Rec, where: string, level: number): boolean => inside[by](at, where) || (by !== "blocks" && level < MAX_COMPOSITION_DEPTH && Array.isArray(at.blocks) && at.blocks.some((child, i) => isRecord(child) && within(by, child, `${where}.blocks.${i}`, level + 1)));
    const by = own?.by, root = depth < 0;
    const works = !by || (root ? within(by, payload, path, 0) || (by === "blocks" && CONTENT.some((key) => payload[key] !== undefined)) : inside[by](payload, path));
    if (by && !works) {
      const chart = (by === "series" || by === "categories") && isRecord(payload.chart);
      issues.push({
        keys: [...keys, "reveal"], help: HELP[by],
        message: chart && !root ? `This kind of chart cannot appear by ${by}, so it appears as a whole.`
          : `Nothing here can appear by ${by}, so ${root ? "the slide shows everything at once" : "the block appears as a whole"}.`,
      });
    }
    kids.forEach((child, i) => { if (isRecord(child)) walk(child, `${path}.blocks.${i}`, [...keys, "blocks", String(i)], depth + 1); });
    return works;
  };
  walk(slide, `slides.${index}`, [], -1);
  return issues;
}
