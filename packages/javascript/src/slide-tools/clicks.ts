// What waits for a click in a deck of another tool, as the `reveal` of OPF. Internal module.
import { type Obj, isRecord, own } from "../convert/shared.js";
import type { RevealEffect } from "../reveals.js";
import type { HtmlElement } from "./html.js";

/** The clicks counted so far on a slide. */
export interface Clicks { last: number }
export interface Arrival { step: number; effect?: RevealEffect }

/** What a fragment of reveal.js does other than come: it stands out, or goes. */
const EMPHASIS = /^(?:fade-out|semi-fade-out|strike|grow|shrink|highlight-|current-visible|fade-in-then-)/;

/** The click an element of the tool waits for. */
export function arrivalOf(node: HtmlElement, tool: string, clicks: Clicks): Arrival | undefined {
  const { attrs, name } = node, classes = (attrs.class ?? "").split(/\s+/);
  let found: Arrival | undefined;
  if (tool === "reveal" && classes.includes("fragment") && !classes.some((entry) => EMPHASIS.test(entry))) {
    const index = attrs["data-fragment-index"], place = index === undefined || index.trim() === "" ? Number.NaN : Number(index);
    found = { step: Number.isInteger(place) && place >= 0 ? place + 1 : clicks.last + 1, ...(classes.includes("wipe") ? { effect: "wipe" } : classes.includes("at-once") ? { effect: "appear" } : {}) };
  } else if (tool === "marp" && attrs["data-marpit-fragment"] !== undefined) found = { step: clicks.last + 1 };
  else if (tool === "slidev") {
    const component = /^v-?(click|after)$/i.exec(name)?.[1]?.toLowerCase(), key = Object.keys(attrs).find((entry) => /^v-(?:click|after)(?:\.|$)/.test(entry)), after = component === "after" || key?.startsWith("v-after");
    if ((component || key) && !key?.includes(".hide") && !own(attrs, "hide")) found = { step: stepAt(component ? attrs.at : attrs[key!], clicks, after ? 0 : 1), ...(key?.includes(".none") ? { effect: "appear" } : classes.includes("wipe") ? { effect: "wipe" } : {}) };
  }
  if (found) clicks.last = Math.max(clicks.last, found.step);
  return found;
}
/** A place among the clicks as Slidev writes it: `3`, `+2`, `[2, 4]` (from, to), or nothing for the next one. */
export function stepAt(value: string | undefined, clicks: Clicks, next = 1): number {
  const text = (value ?? "").replace(/^[\s'"[]+/, ""), number = /^[+-]?\d+/.exec(text)?.[0];
  return Math.max(0, number === undefined ? clicks.last + next : /^[+-]/.test(number) ? clicks.last + Number(number) : Number(number));
}
/** The element without what says when it comes. */
export const withoutArrival = (node: HtmlElement): HtmlElement => ({ ...node, attrs: Object.fromEntries(Object.entries(node.attrs).filter(([key]) => !/^(?:v-(?:click|after)(?:\.|$)|data-marpit-fragment$|data-fragment-index$)/.test(key)).map(([key, value]) => [key, key === "class" ? value.replace(/(?:^|\s)fragment(?=\s|$)/, " ") : value])) });

/** The `reveal` of a list whose points come one at a time. `places` has the click of each top point, or nothing for one that is there already. */
export function pointsReveal(places: readonly (Arrival | undefined)[]): Obj | undefined {
  const at = places.findIndex(Boolean), first = places[at];
  if (!first) return undefined;
  return { by: "items", step: Math.max(0, first.step - at), ...(first.effect ? { effect: first.effect } : {}) };
}

/** Say on the slide what its blocks say alike, and leave out a click that follows by itself. */
export function settleReveals(slide: Obj): void {
  const written: { holder: Obj; reveal: Obj; list?: unknown[]; top: boolean }[] = [];
  const count = (list: unknown[]) => list.filter((entry) => !(isRecord(entry) && Number(entry.level) > 0)).length;
  let lists = 0;
  const visit = (value: Obj, top: boolean): void => {
    if (Array.isArray(value.list)) lists++;
    if (isRecord(value.reveal)) written.push({ holder: value, reveal: value.reveal, ...(Array.isArray(value.list) ? { list: value.list } : {}), top });
    if (Array.isArray(value.blocks)) for (const block of value.blocks as unknown[]) if (isRecord(block)) visit(block, value === slide);
  };
  visit(slide, false);
  if (!written.length) return;
  const [head] = written, effect = head!.reveal.effect as string | undefined, alike = written.every(({ reveal }) => reveal.effect === effect), blocks = Array.isArray(slide.blocks) ? (slide.blocks as Obj[]) : [];
  const whole = (by: string) => { for (const { holder } of written) delete holder.reveal; slide.reveal = effect ? { by, effect } : by; };
  if (own(slide, "reveal")) { whole(head!.reveal.by === "items" ? "items" : "blocks"); return; }
  let next = 1;
  const inTurn = written.every(({ reveal, list }) => { const due = reveal.step === next; next += reveal.by === "items" ? count(list ?? []) : 1; return due; });
  if (alike && inTurn && written.every(({ reveal }) => reveal.by === "items") && written.length === lists) { whole("items"); return; }
  if (alike && written.length === blocks.length && written.every(({ reveal, top }, index) => top && reveal.by === undefined && reveal.step === index + 1)) { whole("blocks"); return; }
  next = 1;
  for (const { holder, reveal, list } of written) {
    const step = Number(reveal.step), points = reveal.by === "items";
    if (points && step === next) holder.reveal = reveal.effect ? { by: "items", effect: reveal.effect } : "items";
    next = Math.max(next, step + (points ? count(list ?? []) : 1));
  }
}
