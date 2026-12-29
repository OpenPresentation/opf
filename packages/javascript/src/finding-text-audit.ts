/**
 * The plain-words text of the accessibility, layout and content rules (VALIDATOR-HINTS section 8, "Accessibility, layout and content"). Internal
 * module; `finding-text-rules.ts` assembles it with the format, references and policy rules.
 *
 * These rules carry their numbers in `measured`, their quick fixes in `fixes`, the slide in `slide`, and the rest in core's own sentence. A handler
 * prefers the structured data and reads the sentence with an anchored expression only for what has no other home; when the sentence is not the
 * expected shape it returns core's message kept (American spelling), never a guess.
 */
import { LEGACY_PRECEDENCE_KEYS } from "./design-precedence.js";
import type { Finding } from "./generated/types/finding.js";
import { type RuleText, cap, code, isRecord, } from "./finding-text-util.js";
import {
  blockKind,
  brief,
  chooseNext,
  isText,
  keep,
  lastName,
  match,
  onSlide,
  andList,
  sentence,
  slideNumber,
  slideRef,
  unquote,
} from "./finding-text-helpers.js";

const measuredNumber = (finding: Finding, key: string): number | undefined => {
  const value = finding.measured?.[key];
  return typeof value === "number" ? value : undefined;
};
const measuredText = (finding: Finding, key: string): string | undefined => {
  const value = finding.measured?.[key];
  return typeof value === "string" ? value : undefined;
};
/** A number without a trailing `.0` and at most two decimals. */
const num = (value: number, digits = 2): string => String(Math.round(value * 10 ** digits) / 10 ** digits);

// ------------------------------------------------------------------------------------------------ accessibility

const textContrast: RuleText = (finding) => {
  const ratio = measuredNumber(finding, "ratio");
  const needed = measuredNumber(finding, "needed");
  const foreground = measuredText(finding, "textColor");
  const background = measuredText(finding, "backgroundColor");
  if (ratio === undefined || needed === undefined) return undefined;
  const label = match(finding.message, /^(.+?) color /)?.[1];
  const subject = label && !/^(Text|Colored text)$/.test(label) ? label : "Text";
  const colors = foreground && background ? ` ${code(foreground)} on ${code(background)}` : "";
  const large = finding.measured?.large === true ? " for large text" : finding.measured?.large === false ? " for normal-size text" : "";
  const also = measuredNumber(finding, "alsoAffected");
  const fix = finding.fixes?.find((entry) => entry.id === "use-readable-color");
  const replacement = fix?.kind === "patch" && fix.patch?.[0] && "value" in fix.patch[0] ? fix.patch[0].value : undefined;
  const overrides = finding.path.endsWith("/color");
  return {
    message: `${subject}${colors} has contrast ${num(ratio)}:1; WCAG needs ${num(needed)}:1${large}.${also ? ` ${also} more text element${also === 1 ? "" : "s"} on this slide ${also === 1 ? "has" : "have"} the same problem.` : ""}`,
    next:
      typeof replacement === "string"
        ? replacement === "text"
          ? `use ${code("text")}, the slide's text color, which is readable here.`
          : `use ${code(replacement)}, which is readable here.`
        : overrides
          ? "pick a color with more contrast against the background, or remove the override so the theme chooses a readable one."
          : "change the slide background or the color scheme, or give the text an explicit readable color.",
  };
};

const textOnImage: RuleText = (finding) => {
  const ratio = measuredNumber(finding, "ratio");
  const needed = measuredNumber(finding, "needed");
  const scrim = measuredNumber(finding, "scrimOpacity");
  const best = measuredNumber(finding, "best");
  // RR-105: text that stays below the threshold over every color the picture can show.
  if (best !== undefined)
    return {
      message: `This text is too faint on the picture: at most ${num(best, 1)}:1 over any part of it here${needed !== undefined ? `, and ${num(needed)}:1 is needed` : ""}.`,
      next: `set the background's ${code("appearance")} so the text color follows the picture, or give the text a readable color.`,
    };
  // LH-02: the note that core drew its automatic scrim behind the text.
  if (scrim !== undefined)
    return {
      message: `Text sits on this picture, so a scrim at ${num(scrim * 100)}% is drawn behind it to keep it readable${needed !== undefined ? ` at ${num(needed)}:1` : ""}.`,
      next: `nothing is needed; to choose your own scrim, set the background's ${code("overlay")}, or ${code('overlay: "none"')} to show the picture without one.`,
    };
  if (/^The chart's text/.test(finding.message))
    return { message: "The chart's text sits on a picture, so its contrast can't be measured.", next: `add a full-frame ${code("overlay")} to the picture, or put the chart on a card or a solid surface.` };
  if (/^The text on this picture surface/.test(finding.message))
    return { message: "The text on this surface sits on its picture, so its contrast can't be measured.", next: `add a full-frame ${code("overlay")} to the surface, or check the text on the picture yourself.` };
  if (/^The chip's color/.test(finding.message))
    return { message: "This chip's color was chosen for the slide's background color, not for the picture behind it.", next: `set the chip's ${code("fill")}, or add a full-frame ${code("overlay")} to the background image.` };
  return {
    message: `Contrast over this picture can't be measured${ratio !== undefined && needed !== undefined ? `: against the lightest or darkest possible pixels it is as low as ${num(ratio, 1)}:1, and ${num(needed)}:1 is needed` : ""}.`,
    next: `add a full-frame ${code("overlay")} to the background image, so the text stays readable on any picture.`,
  };
};

const ALT_SUBJECT: Record<string, string> = {
  Image: "This image",
  Video: "This video",
  "Header/footer image": "This header or footer image",
  "Speaker photo": "This speaker photo",
  "Quote photo": "This quote photo",
  "Quote logo": "This quote logo",
  "Organization logo": "This organization logo",
  Picture: "This picture",
};

const missingAltText: RuleText = (finding) => {
  const found = match(finding.message, /^(.+?) has (no|blank) alt text\.$/);
  if (!found) return undefined;
  const subject = ALT_SUBJECT[found[1] as string] ?? `This ${(found[1] as string).toLowerCase()}`;
  return {
    message: `${subject} has ${found[2] === "blank" ? "blank" : "no"} alt text.`,
    next: `describe it in ${code("alt")}, or write ${code('alt: ""')} if it is only decoration.`,
  };
};

const poorAltText: RuleText = (finding) => {
  const found = match(finding.message, /^(?:(Chart) |(.+?) )?alt text ("(?:[^"\\]|\\.)*") (.+)\.$/);
  if (!found) return undefined;
  const alt = unquote(found[3]);
  const chart = found[1] === "Chart";
  const problem = (found[4] as string).replace(/^is a generic word, not what the data shows$/, "is a generic word");
  return {
    message: `Alt text ${code(brief(alt, 50))} ${problem}, so it doesn't describe the ${chart ? "chart" : "picture"}.`,
    next: chart
      ? "state what the chart shows: its point and the key numbers, in a sentence or two."
      : `describe what the picture shows, in plain words and without a leading "image of".`,
  };
};

const missingSlideTitle: RuleText = (finding, _context, helpers) => ({
  message: `${slideRef(finding, helpers)} has no title, and screen reader users find slides by title.`,
  next: `write a ${code("title")} for it.`,
});

const duplicateSlideTitle: RuleText = (finding) => {
  const found = match(finding.message, /^Slide (\d+) has the same title as slide (\d+): ("(?:[^"\\]|\\.)*")\.$/);
  if (!found) return undefined;
  return {
    message: `Slides ${found[2]} and ${found[1]} share the title ${code(unquote(found[3]))}.`,
    next: "give one of them a title that tells it apart, so people can find each slide by title.",
  };
};

const readingOrder: RuleText = (finding) => {
  const above = match(finding.message, /^Content ("(?:[^"\\]|\\.)*") is drawn above the title but is read after it\.$/);
  if (above) {
    return {
      message: `${code(unquote(above[1]))} is drawn above the title but is read after it${onSlide(finding)}.`,
      next: "move the title above the content, or choose a layout that puts the title first.",
    };
  }
  const found = match(finding.message, /^Reading order differs from visual order: ("(?:[^"\\]|\\.)*") is read at (position \d+) but appears at (position \d+)\./);
  if (!found) return undefined;
  return {
    message: `${code(unquote(found[1]))} is read at ${found[2]} but appears at ${found[3]}${onSlide(finding)}, so a screen reader reads the slide out of order.`,
    next: "reorder the blocks so the reading order follows what people see, or pin them to layout regions.",
  };
};

const linkText: RuleText = (finding) => {
  const found = match(finding.message, /^Link text ("(?:[^"\\]|\\.)*") (is blank|is generic|is a long raw URL); the destination is (.+)\.$/);
  if (!found) return undefined;
  const text = unquote(found[1]);
  const destination = found[3] as string;
  const message =
    found[2] === "is blank"
      ? "The link text is blank, so a screen reader announces only that there is a link."
      : found[2] === "is generic"
        ? `The link text ${code(brief(text, 40))} doesn't say where it goes.`
        : "The link text is a long raw web address, which a screen reader reads out character by character.";
  return { message, next: `say what is at ${destination}, for example the page or file name.` };
};

const chartColorOnly: RuleText = (finding) => {
  const parts = match(finding.message, /^(Series|Slices) may be hard to tell apart without color/);
  const noun = parts?.[1] === "Slices" ? "slices" : "series";
  const pairs = measuredNumber(finding, "confusablePairs");
  const repeat = match(finding.message, /(\d+) (?:series|slices) exceed the (\d+)-color palette/);
  const count = measuredNumber(finding, "series");
  const message =
    pairs !== undefined
      ? `Some ${noun} differ by color only: ${pairs === 1 ? "one pair looks" : `${pairs} pairs look`} alike to color-blind viewers or in grayscale.${repeat ? ` ${repeat[1]} ${noun} exceed the ${repeat[2]}-color palette, so colors repeat.` : ""}`
      : `${cap(noun)} differ by color only${count !== undefined ? ` (${count} ${noun})` : ""}.`;
  return { message, next: `add data labels or a direct legend, choose more distinct ${code("colors")}, or show fewer ${noun}.` };
};

const chartColorLabel = (finding: Finding, helpers: Parameters<RuleText>[2]) => {
  const index = match(finding.message, /^Chart color (\d+) /)?.[1] ?? (isText(helpers.segments.at(-1)) ? String(Number(helpers.segments.at(-1)) + 1) : undefined);
  const value = helpers.valueAt(helpers.segments);
  const shown = typeof value === "string" ? value : unquote(match(finding.message, /^(?:Chart color \d+|The highlight color|The muted color) \((.+?)\) /)?.[1]);
  const muted = /^The muted color /.test(finding.message) || helpers.segments.at(-1) === "mutedColor";
  const highlight = !muted && (/^The highlight color /.test(finding.message) || helpers.segments.at(-1) === "color");
  const label = muted ? "The muted color" : highlight ? "The highlight color" : index ? `Chart color ${index}` : "A chart color";
  return { shown, muted, highlight, label };
};

const chartColorUnresolved: RuleText = (finding, _context, helpers) => {
  const stroke = match(finding.message, /^(The stroke color of (?:error bars|reference line) \d+) \(/)?.[1];
  if (stroke) {
    const value = helpers.valueAt(helpers.segments);
    return {
      message: `${stroke}${isText(value) ? ` (${code(value)})` : ""} can't be resolved, so the default line color is used.`,
      next: `write a hex color like ${code("#1F4E79")}, a scheme color such as ${code("accent1")}, or a ${code("var:")} reference to a declared variable.`,
    };
  }
  const { shown, muted, highlight, label } = chartColorLabel(finding, helpers);
  return {
    message: `${label} (${code(shown)}) can't be resolved, so ${muted ? "the default muted color" : highlight ? "the primary color" : "the palette color of that position"} is used.`,
    next: `write a hex color like ${code("#1F4E79")}, a scheme color such as ${code("accent1")}, or a ${code("var:")} reference to a declared variable.`,
  };
};

const chartColorContrast: RuleText = (finding, _context, helpers) => {
  const { shown, muted, label } = chartColorLabel(finding, helpers);
  const contrast = measuredNumber(finding, "contrast");
  const panel = measuredText(finding, "panel");
  // FR-20 (owner, 2026-12-19): a chart on a picture without a whole-frame overlay cannot be measured; it is reported once.
  if (/cannot be checked/.test(finding.message))
    return {
      message: `The chart's colors can't be checked for contrast: it sits on a picture${/draws them as written/.test(finding.message) ? `, so ${code("colorContrast")}: ${code("adjust")} draws them as written` : ""}.`,
      next: "give the picture a whole-frame overlay, or put the chart on a solid or gradient surface, and check the chart on the picture yourself until then.",
    };
  if (contrast === undefined) return undefined;
  const against = /against the card/.test(finding.message) ? "the card" : /under the chart/.test(finding.message) ? "the background under the chart" : "the slide background";
  const where = `${against}${panel ? ` (${code(panel)})` : ""}`;
  if (muted)
    return {
      message: `${label} (${code(shown)}) has ${num(contrast, 1)}:1 contrast against ${where}, so the marks that are not highlighted may not be seen.`,
      next: `pick a muted color with at least 1.6:1 contrast against ${panel ? code(panel) : against}, or leave ${code("mutedColor")} out.`,
    };
  // FR-20: an authored color is drawn as written unless the chart asks for `colorContrast: adjust`.
  if (/; it is drawn as written/.test(finding.message))
    return {
      message: `${label} (${code(shown)}) has ${num(contrast, 1)}:1 contrast against ${where}; it is drawn as written, under the 3:1 a chart mark needs.`,
      next: `pick a color with at least 3:1 contrast against ${panel ? code(panel) : against}, or set ${code("colorContrast")} to ${code("adjust")}.`,
    };
  // FR-20 (owner, 2026-12-19): under adjust the drawn color is measured, and reported only where it is still under 3:1 somewhere.
  const drawn = measuredText(finding, "drawn") ?? match(finding.message, /is drawn as (#[0-9A-Fa-f]{6,8})/)?.[1];
  const shadedAgainst = match(finding.message, /shaded against (#[0-9A-Fa-f]{6,8}) alone/)?.[1];
  return {
    message: `${label} (${code(shown)}) is drawn as ${drawn ? code(drawn) : "a shade of it"} (${code("colorContrast")}: ${code("adjust")}) and has ${num(contrast, 1)}:1 contrast against ${where}; ${shadedAgainst ? `it is shaded against ${code(shadedAgainst)} alone, and the background varies` : `no one shade reaches 3:1 on every part of it${/so it is drawn as written/.test(finding.message) ? " and keeps the series apart, so it is drawn as written" : ""}`}.`,
    next: `pick a color with at least 3:1 contrast against every part of ${against}, or remove ${code("colors")} to use the palette.`,
  };
};

const chartTextAlternative: RuleText = (finding) => {
  const where = match(finding.message, /^The (.+?) (?:has no alt text|is marked decorative)/)?.[1] ?? "chart";
  if (/is marked decorative/.test(finding.message)) {
    return {
      message: `The ${where} is marked decorative (empty ${code("alt")}), so assistive technology skips it.`,
      next: `write a sentence in ${code("alt")} if the chart carries information that people need.`,
    };
  }
  return {
    message: `The ${where} has no text alternative.`,
    next: `write the message it carries in ${code("alt")}, or add text beside it that states what it shows.`,
  };
};

const missingLanguage: RuleText = (_finding, context, helpers) => ({
  message: "The deck doesn't declare its language.",
  next:
    (context.format ?? helpers.format) === "json"
      ? `add ${code('"language": "en-US"')} (or the language the text is written in) to the deck.`
      : `add ${code("language: en-US")} (or the language the text is written in) to the deck.`,
});

// ------------------------------------------------------------------------------------------------ layout

const chartOptionAdapted: RuleText = (finding, _context, helpers) => {
  const at = helpers.segments.indexOf("chart");
  const option = at >= 0 ? helpers.segments.slice(at + 1).join(".") : (lastName(helpers.segments) ?? "");
  if (!option) return undefined;
  const type = at >= 0 ? helpers.valueAt([...helpers.segments.slice(0, at + 1), "type"]) : undefined;
  const typeName = typeof type === "string" ? type : match(finding.message, /^A '(.+?)' chart/)?.[1];
  const adaptation = finding.message.includes(";") ? cap(finding.message.slice(finding.message.indexOf(";") + 1).trim()) : "";
  return {
    message: `${code(option)} isn't supported by ${typeName ? `a ${typeName}` : "this"} chart and is adapted.${adaptation ? ` ${sentence(adaptation)}` : ""}`,
    next: `remove ${code(option)}, or choose a chart type that can show it.`,
  };
};

const textOverflow: RuleText = (finding) => {
  const message = finding.message;
  let subject = `Text${onSlide(finding)} doesn't fit at the smallest allowed size.`;
  const footnote = match(message, /^Footnote (\d+) does not fit/);
  if (/^The caption does not fit/.test(message)) subject = `The caption${onSlide(finding)} doesn't fit its band at the smallest allowed size.`;
  else if (footnote) subject = `Footnote ${footnote[1]}${onSlide(finding)} doesn't fit the footnote area.`;
  return { message: subject, next: "shorten it, split the slide, or choose a roomier layout." };
};

const unresolvedContent: RuleText = (finding) => ({
  message: keep(finding.message),
  next: "supply what the message asks for, or remove the setting that can't be honored.",
});

const layoutFailed: RuleText = (finding, _context, helpers) => {
  const reason = match(finding.message, /^Layout failed: (.+)$/)?.[1];
  return {
    message: `${slideRef(finding, helpers)} couldn't be laid out${reason ? `: ${sentence(reason).replace(/\.$/, "")}` : ""}, so the geometry checks were skipped.`,
    next: "fix the composition setting or content named above.",
  };
};

const minFontSize: RuleText = (finding) => {
  const size = measuredNumber(finding, "sizePt");
  const minimum = measuredNumber(finding, "minimumPt");
  if (size === undefined || minimum === undefined) return undefined;
  const run = /^Text run is set to/.test(finding.message);
  const label = run ? "A text run" : (match(finding.message, /^(.+?) is drawn at/)?.[1] ?? "Text");
  return {
    message: `${cap(label)}${onSlide(finding)} ${run ? "is set to" : "is drawn at"} ${num(size, 1)} pt, below the ${num(minimum, 1)} pt readable minimum.`,
    next: run ? `raise ${code("fontSize")} to at least ${num(minimum, 1)}.` : "shorten the text, give it more room or split the slide, so it can be drawn larger.",
  };
};

/** The body region names of the layout record a slide uses, when the deck embeds it. */
function regionNamesOf(slideLayout: unknown, helpers: { valueAt(path: readonly string[]): unknown }): { id: string; names: string[] } | undefined {
  if (typeof slideLayout !== "string" || !slideLayout) return undefined;
  const colon = slideLayout.indexOf(":");
  const group = colon > 0 ? slideLayout.slice(0, colon) : undefined;
  const id = colon > 0 ? slideLayout.slice(colon + 1) : slideLayout;
  const record = (group ? [group] : ["custom", "default"]).map((name) => helpers.valueAt(["catalogs", name, "layouts", id])).find(isRecord);
  if (!record) return undefined;
  const names: string[] = [];
  const walk = (list: unknown): void => {
    if (!Array.isArray(list)) return;
    for (const entry of list) {
      if (!isRecord(entry)) continue;
      if (typeof entry.name === "string" && !["title", "subtitle", "tag"].includes(entry.name)) names.push(entry.name);
      walk(entry.regions);
    }
  };
  walk(record.regions);
  return { id: slideLayout, names };
}

const regionUnknown: RuleText = (finding, _context, helpers) => {
  const region = match(finding.message, /^The layout has no region '(.+?)'/)?.[1];
  if (!region) return undefined;
  const slide = slideNumber(finding);
  const layout = slide ? regionNamesOf(helpers.valueAt(["slides", String(slide - 1), "layout"]), helpers) : undefined;
  const known = layout?.names ?? [];
  // OPF 0.35: a 0.34 region name of a built-in layout; the fix renames the pin.
  const renamed = (finding.fixes ?? []).find((fix) => fix.id === "rename-region" && fix.kind === "patch");
  const next = renamed?.kind === "patch" ? (renamed.patch?.[0] as { value?: unknown } | undefined)?.value : undefined;
  if (typeof next === "string") {
    const reference = slide ? helpers.valueAt(["slides", String(slide - 1), "layout"]) : undefined;
    const id = layout?.id ?? (typeof reference === "string" ? reference : undefined);
    return {
      message: `Block pinned to region ${code(region)}, which OPF 0.35 renamed ${code(next)}${id ? ` in layout ${code(id)}` : ""}.`,
      next: `pin it to ${code(next)} (the fix does).`,
    };
  }
  return {
    message: layout
      ? `Block pinned to region ${code(region)}; layout ${code(layout.id)} has ${andList(known)}.`
      : `A block is pinned to region ${code(region)}, which the slide's layout doesn't have.`,
    next: known.length ? chooseNext(region, known, `remove ${code("region")}`) : `pin it to a region the layout has, or remove ${code("region")}.`,
  };
};

const regionKind: RuleText = (finding) => {
  const found = match(finding.message, /^Region '(.+?)' does not accept (\S+) content \(it accepts (.+?)\)/);
  if (!found) return undefined;
  return {
    message: `Region ${code(found[1])} doesn't take ${found[2]} content (it takes ${found[3]}).`,
    next: `remove ${code("region")} so OPF places the block by its kind, or pin it to a region that takes ${found[2]}.`,
  };
};

// LH-14: an icon the slide does not draw.
const iconDropped: RuleText = (finding) => {
  const room = /no room for its chip/.test(finding.message);
  return {
    message: room ? "An icon is not drawn: even its smallest chip would set the slide's text more than one step smaller." : "An icon is not drawn: icons mark first-level entries of an unnumbered list, metrics and groups.",
    next: room ? "shorten the text or give the slide more room, or remove the icon." : "move the icon to an entry, metric or group it can mark, or remove it.",
  };
};

// FR-18: a rule the slide asks for that draws nothing.
const ruleNotDrawn: RuleText = (finding) => {
  if (/no title/.test(finding.message)) return { message: "The slide's title rule is not drawn: the slide has no title.", next: `give the slide a title, or remove its ${code("design.title.rule")}.` };
  if (/tag/.test(finding.message)) return { message: "The slide's title rule is not drawn: its tag stands where a rule above the title would.", next: `put the rule below the title (${code("rule: below")}), or remove the tag or the rule.` };
  return { message: "A block's rule is not drawn: the block is not drawn on this slide.", next: `remove the block's ${code("rule")}, or keep the block on the slide.` };
};

const iconChipAdapted: RuleText = (finding) => {
  const size = match(finding.message, /drawn (\d+(?:\.\d+)?) px, not (\d+(?:\.\d+)?) px/);
  if (size) return { message: `An icon chip is drawn ${size[1]} px, not the ${size[2]} px it asks for: the slide has no room for it at that size.`, next: "give the block more room, or remove the chip's size to let it follow the text." };
  if (/multicolor/.test(finding.message)) return { message: "A multicolor icon is drawn in its own colors without a chip, so its chip's shape, fill and color are not drawn.", next: "use a one-color icon to draw it on a chip, or remove the chip's shape and colors." };
  return { message: "An icon's color is not a color of this deck, so the default color is drawn.", next: "use a scheme color (accent1 to accent6, dark1, light1) or a hex color, or remove it." };
};
// FR-16: a heading gap that moves nothing.
const headingGapIgnored: RuleText = (finding) => ({
  message: /group/.test(finding.message) ? "A group's heading gap is ignored: only a slide sets its body under a heading group."
    : /start/.test(finding.message) ? "The heading gap is ignored: the title stands beside the body, not over it."
    : "The heading gap is ignored: nothing on this slide stands under a heading group.",
  next: `remove ${code("headingGap")}, or give the slide a heading over its body.`,
});

const shapeOffSlide: RuleText = (finding) => ({
  message: /callout/.test(finding.message) ? "An image callout lies wholly outside the slide, so it is not drawn." : "A shape lies wholly outside the slide, so it is not drawn.",
  next: "write its position as fractions (0.2 for 20%), or move it so part of it is on the slide.",
});

const chartLabelCollision: RuleText = () => ({
  message: "A reference label meets another label, a data line or a mark at both ends of its line.",
  next: "shorten the label, give the chart more room, or set the line where a bar or the area leaves room beside it.",
});

// FR-21: a size in pixels larger than the block's cell.
const blockSizeClamped: RuleText = (finding) => ({
  message: `The block's size does not fit its cell, so its ${/\bheight\b/.test(finding.message) ? "height" : "width"} is drawn at the largest size that fits.`,
  next: "lower the size or write it as a fraction of the cell, or give the block a larger cell.",
});

// RR-105: a timeline period too short to draw.
const timelinePeriodShort: RuleText = () => ({
  message: "A timeline period is too short to read: its duration gives it less room than its marker.",
  next: "give the timeline more room, or make its shortest period longer.",
});

// OPF 0.38: a diagram highlight drawn other than written: a family that takes none, or a link on a family without links.
const diagramHighlightAdapted: RuleText = (finding) => {
  const family = /takes no highlight/.test(finding.message);
  return {
    message: family ? "This kind of diagram takes no highlight, so it is drawn without one." : "The highlight names a link, and this diagram has no links, so that entry highlights nothing.",
    next: family ? "remove the highlight, or draw the diagram as a flowchart, graph, sankey, venn, chord, circle packing, arc or tile map diagram." : "name its parts in highlight.nodes, or remove the entry.",
  };
};

// SH-09: a pyramid or matrix drawn as cards or as a list (SH-18: a cycle as a list).
const arrangementAdapted: RuleText = (finding) => {
  const cards = /needs four entries/.test(finding.message);
  return {
    message: cards ? "A matrix needs four entries, so this one is drawn as a grid of cards." : "This arrangement (a pyramid, matrix, cycle, row of chevrons or flow) is drawn as a list.",
    next: cards ? "write four entries for the quadrants, or choose another layout." : "shorten the entries, keep one level without descriptions, or choose another layout.",
  };
};

const regionFull: RuleText = (finding) => {
  const found = match(finding.message, /^Region '(.+?)' already holds its (\d+) block/);
  if (!found) return undefined;
  return {
    message: `Region ${code(found[1])} already holds ${found[2]} block${found[2] === "1" ? "" : "s"}, which is all it takes.`,
    next: `pin the block to another region with room, or remove ${code("region")}.`,
  };
};

const layoutUnplaced: RuleText = (finding, _context, helpers) => {
  const kind = blockKind(helpers.valueAt(helpers.segments));
  const what = kind ? `this ${kind} block` : "this block";
  const overflow = match(finding.message, /drawn in '(.+?)' beyond its (\d+) block/);
  return {
    message: overflow
      ? `No region has room for ${what}; it is drawn in ${code(overflow[1])}, beyond its ${overflow[2]} block${overflow[2] === "1" ? "" : "s"}.`
      : `No region has room for ${what}; it is drawn in the overflow area.`,
    next: "paginate the slide, choose a layout with more room, or remove a block.",
  };
};

const furnitureWraps: RuleText = (finding) => {
  const found = match(finding.message, /^The (.+?) text wraps onto (\d+) lines? \(at most (\d+)\)/);
  const lines = measuredNumber(finding, "lines") ?? (found ? Number(found[2]) : undefined);
  const most = measuredNumber(finding, "maximumLines") ?? (found ? Number(found[3]) : undefined);
  const zone = found?.[1] ?? "header or footer";
  if (lines === undefined) return undefined;
  return {
    message: `The ${zone} text wraps onto ${lines} lines${most !== undefined ? ` (${most} at most)` : ""}; headers and footers should be short.`,
    next: "shorten it, or move part of it to another zone.",
  };
};

const fontOutsideScheme: RuleText = (finding) => {
  const found = match(finding.message, /^Text uses ("(?:[^"\\]|\\.)*"), which is not in the font scheme \((.+)\)\.$/);
  if (!found) return undefined;
  return {
    message: `${code(unquote(found[1]))} isn't in this deck's font scheme (${found[2]}), so it won't follow a scheme change.`,
    next: `remove ${code("fontFamily")} to use the scheme font, or add the font to the font scheme.`,
  };
};

const imageResolution: RuleText = (finding) => {
  const width = measuredNumber(finding, "widthPx");
  const height = measuredNumber(finding, "heightPx");
  const ppi = measuredNumber(finding, "ppi");
  const minimum = measuredNumber(finding, "minimumPpi");
  if (width === undefined || height === undefined || ppi === undefined) return undefined;
  const shown = match(finding.message, /shown ([\d.]+) x ([\d.]+) in/);
  const needed = shown && minimum !== undefined ? ` about ${Math.ceil(Number(shown[1]) * minimum)}×${Math.ceil(Number(shown[2]) * minimum)} px` : "";
  return {
    message: `This image is ${width}×${height} px, shown at about ${ppi} ppi${minimum !== undefined ? `; ${minimum} are needed to look sharp` : ""}.`,
    next: needed ? `use a file of${needed} or larger, or show it smaller.` : "use a larger file, or show the image smaller.",
  };
};

const textShrunk: RuleText = (finding) => {
  // FR-19: a heading drawn under the size it requested.
  const requested = measuredNumber(finding, "requestedPt"), drawn = measuredNumber(finding, "drawnPt");
  if (requested !== undefined && drawn !== undefined) {
    const what = match(finding.message, /^The (.+?) requests/)?.[1] ?? "heading";
    return {
      message: `The ${what}${onSlide(finding)} requests ${num(requested, 2)} pt and is drawn at ${num(drawn, 2)} pt, because the slide cannot hold it at that size.`,
      next: "shorten the heading, request a smaller size, or give it more of the slide.",
    };
  }
  const size = measuredNumber(finding, "sizePx");
  const role = measuredNumber(finding, "rolePx");
  const ratio = measuredNumber(finding, "ratio");
  if (size === undefined || role === undefined || ratio === undefined) return undefined;
  const blocks = measuredNumber(finding, "blocks") ?? 1;
  const what = match(finding.message, /^The (.+?) is fitted at/)?.[1] ?? "text";
  const more = blocks > 1 ? ` (and ${blocks - 1} more block${blocks === 2 ? "" : "s"})` : "";
  return {
    message: `The ${what}${onSlide(finding)}${more} is shrunk to ${num(size, 1)} px, ${Math.round(ratio * 100)}% of its ${num(role)} px starting size, so the slide is likely too dense.`,
    next: `split it with ${code("opf paginate")}, move detail to the speaker notes, or shorten the text.`,
  };
};

const wordSplit: RuleText = (finding) => {
  const parts = match(finding.message, /^'(.+?)' does not fit on a line and is split as '(.+?)' and '(.+?)'\./);
  if (!parts) return undefined;
  const more = (measuredNumber(finding, "splits") ?? 1) - 1;
  return {
    message: `"${parts[1]}"${onSlide(finding)} does not fit on a line and is split as "${parts[2]}" and "${parts[3]}"${more > 0 ? ` (and ${more} more text${more === 1 ? "" : "s"})` : ""}.`,
    next: "give the block more width (fewer blocks side by side), set a smaller size, or use a shorter word.",
  };
};

const variableOverflow: RuleText = (finding) => {
  const id = match(finding.message, /^'([a-z][a-z0-9-]*)'/)?.[1];
  if (!id) return undefined;
  const lines = measuredNumber(finding, "lines");
  const maxLines = measuredNumber(finding, "maxLines");
  if (lines !== undefined && maxLines !== undefined) {
    return {
      message: `Variable ${code(id)} takes ${lines} lines${onSlide(finding)}, over its ${code("maxLines")} of ${maxLines}.`,
      next: `shorten the value, draw it in a wider place, or raise ${code("maxLines")} if the slide has the room.`,
    };
  }
  const characters = measuredNumber(finding, "characters");
  const maxLength = measuredNumber(finding, "maxLength");
  if (characters !== undefined && maxLength !== undefined) {
    return { message: `Variable ${code(id)} has ${characters} characters, over its ${code("maxLength")} of ${maxLength}.`, next: `shorten the value to ${maxLength} characters or fewer, or raise ${code("maxLength")}.` };
  }
  const items = measuredNumber(finding, "items");
  const maxItems = measuredNumber(finding, "maxItems");
  if (items === undefined || maxItems === undefined) return undefined;
  return { message: `Variable ${code(id)} has ${items} items, over its ${code("maxItems")} of ${maxItems}.`, next: `give it ${maxItems} items or fewer, or raise ${code("maxItems")}.` };
};

// OPF 0.38: a slide's own design.titleSlide on a slide that is no title slide.
const titleSlideStyleIgnored: RuleText = (finding) => ({
  message: `The title${onSlide(finding)} takes ${code("design.title")}: ${code("design.titleSlide")} styles only a title slide (a slide whose layout record says ${code('"type": "title"')} or ${code('"type": "section"')}, such as a cover, a section or a closing).`,
  next: `move its keys into ${code("design.title")} and ${code("design.subtitle")} to style this slide, or remove it.`,
});

// OPF 0.38: a deck's or theme's design value that layout records now override, or a slide the 0.37 keep step cannot decide.
const designPrecedence: RuleText = (finding) => {
  const key = measuredText(finding, "key"), slides = measuredText(finding, "slides"), layout = measuredText(finding, "layouts");
  if (key === undefined || slides === undefined || layout === undefined) return undefined;
  const and = (items: readonly string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
  const owner = measuredText(finding, "from") === "theme" ? "the theme's" : "the deck's", many = slides.includes(",");
  // One finding per key and record (rules-layout-findings.ts); a 0.37 deck keeps the keys whose winner 0.38 changed with --written-for 0.37.
  const legacy = LEGACY_PRECEDENCE_KEYS.includes(key) ? `; for a deck written for OPF 0.37, run ${code("opf fix --written-for 0.37")}` : "";
  return {
    message: `Layout ${code(layout)} sets its own ${code(`design.${key}`)}, so ${owner} does not reach slide${many ? "s" : ""} ${and(slides.split(", "))}.`,
    next: `write it on ${many ? "a slide" : "the slide"} to change it there, or leave it to take the layout's value${legacy}.`,
  };
};

const centeredBody: RuleText = (finding) => {
  const lines = measuredNumber(finding, "lines");
  const characters = measuredNumber(finding, "characters");
  if (lines === undefined || characters === undefined) return undefined;
  const what = match(finding.message, /^A centered (\w+) of/)?.[1] ?? "block";
  const blocks = measuredNumber(finding, "blocks") ?? 1;
  return {
    message: `A centered ${what}${onSlide(finding)} runs ${lines} line${lines === 1 ? "" : "s"} (${characters} characters)${blocks > 1 ? `, with ${blocks - 1} more like it` : ""}; each line starts at a different place, which is harder to read.`,
    next: `set ${code('align: "start"')} in the slide's design, or cut it to a line or two.`,
  };
};

const tightSpacing: RuleText = (finding) => {
  const gap = measuredNumber(finding, "gapInches");
  const margin = measuredNumber(finding, "marginInches");
  if (gap !== undefined) {
    const minimum = measuredNumber(finding, "minimumGapInches");
    return {
      message: `Two blocks${onSlide(finding)} are ${num(gap)} in apart${minimum !== undefined ? `, closer than ${num(minimum)} in` : ""}, so they read as one crowded block.`,
      next: `raise ${code("composition.gap")}, use fewer blocks or nested groups, or split the slide.`,
    };
  }
  if (margin !== undefined) {
    const minimum = measuredNumber(finding, "minimumMarginInches");
    return {
      message: `A block${onSlide(finding)} is ${num(margin)} in from the slide edge${minimum !== undefined ? `, closer than ${num(minimum)} in` : ""}.`,
      next: `raise ${code("composition.padding")}, or place a picture meant to reach the edge with ${code("placement")}.`,
    };
  }
  return undefined;
};

const layoutMonotony: RuleText = (finding) => {
  const layout = measuredText(finding, "layout");
  const slides = measuredNumber(finding, "slides");
  const first = measuredNumber(finding, "first");
  const last = measuredNumber(finding, "last");
  if (!layout || slides === undefined || first === undefined || last === undefined) return undefined;
  return {
    message: `Slides ${first} to ${last} (${slides} in a row) all use layout ${code(layout)}, so they look alike.`,
    next: "give some of them the layout their content asks for (a comparison, a chart, a statement, a picture), or merge or split slides.",
  };
};

const backgroundMonotony: RuleText = (finding) => {
  const slides = measuredNumber(finding, "slides");
  const first = measuredNumber(finding, "first");
  const last = measuredNumber(finding, "last");
  if (slides === undefined || first === undefined || last === undefined) return undefined;
  return {
    message: `Slides ${first} to ${last} (${slides} in a row) are drawn on one background tone, so the deck reads as one long page.`,
    next: `give one of them another ground: a section, statement or quote slide, a picture that fills the slide, or a dark or tint ${code("design.variant")}.`,
  };
};

const manyWords: RuleText = (finding) => {
  const words = measuredNumber(finding, "words");
  const maximum = measuredNumber(finding, "maximumWords");
  if (words === undefined) return undefined;
  const slide = slideNumber(finding);
  return {
    message: `${slide === undefined ? "This slide" : `Slide ${slide}`} carries ${words} words${maximum === undefined ? "" : `, more than ${maximum}`}; the audience reads it instead of listening.`,
    next: "keep the point on the slide and move the detail to the speaker notes, split it, or show it as a statement or numbers slide.",
  };
};

const chartDualAxis: RuleText = (finding) => {
  const names = match(finding.message, /^The combo chart plots (.+) on a second value axis/)?.[1];
  return {
    message: `${names ? `${names} ${/, /.test(names) ? "are" : "is"}` : "A series is"} on a second value axis, so two scales share one plot and its crossings mean nothing.`,
    next: `show the secondary series in a chart of its own beside this one, or drop ${code('"axis": "secondary"')} when the series share a unit.`,
  };
};

const chartPieManySlices: RuleText = (finding) => {
  const slices = measuredNumber(finding, "slices");
  const limit = measuredNumber(finding, "limit");
  if (slices === undefined) return undefined;
  return {
    message: `This chart has ${slices} slices${limit === undefined ? "" : `, more than ${limit}`}; the small ones are hard to compare and to label.`,
    next: `compare the parts with bars (${code('type: "bar"')}), or group the smallest into one "Other" slice.`,
  };
};

// ------------------------------------------------------------------------------------------------ content

const chartValueNotNumeric: RuleText = (finding) => {
  const value = unquote(match(finding.message, /^chart value ("(?:[^"\\]|\\.)*") is not a number/)?.[1]);
  const fix = finding.fixes?.find((entry) => entry.id === "store-chart-numbers");
  if (!value) return undefined;
  return {
    message: `${code(value)} is text, so it is plotted as a gap.`,
    next: fix ? `${sentence((fix.title.charAt(0).toLowerCase() + fix.title.slice(1)).replace(/\.$/, ""))}` : `write a number (12, -3.5, 1e6) and put units, currency or percent in the column ${code("format")}.`,
  };
};

const dataCellType: RuleText = (finding) => {
  const fix = finding.fixes?.find((entry) => entry.id === "store-cell-type");
  return {
    message: keep(cap(finding.message)),
    next: fix ? `${sentence((fix.title.charAt(0).toLowerCase() + fix.title.slice(1)).replace(/\.$/, ""))}, or change the column's ${code("type")} to what it holds.` : `write the cell as the column declares, or change the column's ${code("type")} to what it holds.`,
  };
};

const datasourceCredentials: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: "remove the credential from the data source and keep the secret in your own store; name the connection in `connector` or `extensions`.",
});

const datasetStale: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: "take the data from its data source again and update `retrieved`, or change the data source's `refreshEvery`.",
});

const metricDataStale: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: "apply the fix, which writes the computed number; or change the data link to compute what the slide says.",
});

const metricDataAggregate: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: "use first, last or count, which fit any column, or link a column typed number.",
});

const metricDataEmpty: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: "check the filter and the field: a row has to meet the filter and give a usable cell.",
});

const metricDataDelta: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: "give the change something to compare with, or write the change in a column and use `field`.",
});

const metricUnitRepeated: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: "drop the unit, or take its text out of the number format.",
});

const metricFormatUnscaled: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: "write that format, or write the value in the unit the format prints.",
});

const numberFormatScale: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: `write the value in the unit to show, such as 1.3 with ${code('0.0"M"')}, or use a metric with the format ${code("short")}. Quote a comma that is text.`,
});

const chartMappingAdapted: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: "remove that mapping entry, or name a different column.",
});

const chartMapUnknownPlace: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: "name a region of the map, or remove the row.",
});
const chartSeriesDropped: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: "use a chart type that plots every series, or one chart per series.",
});

const runWeightBold: RuleText = (finding) => {
  const parts = match(finding.message, /^This run sets fontWeight (\d+) and bold (true|false)/);
  if (!parts) return undefined;
  const weight = Number(parts[1]);
  return {
    message: `This run sets ${code(`fontWeight: ${weight}`)} and ${code(`bold: ${parts[2]}`)}, which say two weights; the fontWeight wins.`,
    next: `remove ${code("bold")}, or set the ${code("fontWeight")} you want (${code("bold: true")} is weight 700).`,
  };
};

const textOptionIgnored: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: /design.tag/.test(finding.message) ? "add a tag to the slide, or remove its `design.tag`." : /no text/.test(finding.message) ? "give the shape text, or remove those keys." : "remove `letterSpacing` from this text.",
});

const headerFooterSizeRaised: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: "raise the `fontSize` of `design.header` or `design.footer` to the floor or more, or lower `composition.minFontSize` on the slide.",
});

const tagSizeRaised: RuleText = (finding) => ({
  message: keep(cap(finding.message)),
  next: "raise `design.tag.fontSize` to the floor or more, or lower `composition.minFontSize` on the slide.",
});

const embedCredentials: RuleText = (finding) => {
  const part = match(finding.message, /carries what looks like a credential \((.+?)\)\./)?.[1];
  return {
    message: `This embed's address carries what looks like a credential${part ? ` (${part})` : ""}, and anyone with the deck can read it.`,
    next: "take the credential out of `src`: the host that shows the page holds it.",
  };
};

const viewLabelDuplicate: RuleText = (finding) => ({ message: finding.message, next: "give each view a label of its own." });
const videoTrimOrder: RuleText = (finding) => ({ message: finding.message, next: "set `trim.to` after `trim.from`, or remove `trim`." });
const videoDataUri: RuleText = (finding) => ({ message: finding.message, next: "save the clip as a file beside the document, or give its https address." });
const modelFileType: RuleText = (finding) => ({ message: finding.message, next: "export the model as binary glTF (`.glb`) and name that file." });
const slideTiming: RuleText = (finding) => ({
  message: finding.message,
  next: /loops/.test(finding.message) ? "remove `loop` from the clip, or set `design.advance.after` to a number of seconds." : "set `design.advance.after` to a number of seconds, or to `\"video\"` on a slide with a clip.",
});

const revealEmpty: RuleText = (finding) => ({
  message: finding.message,
  next: /kind of chart/.test(finding.message) ? "remove the reveal, or use `\"blocks\"` to show the chart as a whole." : "put the reveal where the parts are, or remove it.",
});

const mathInvalid: RuleText = (finding) => ({ message: finding.message, next: "correct the LaTeX there; in JSON each backslash is written twice." });

const chartHighlightAdapted: RuleText = (finding) => {
  const name = unquote(match(finding.message, /^highlight names \w+ ("(?:[^"\\]|\\.)*"), which is not plotted as a series/)?.[1]);
  if (!name) return undefined;
  return {
    message: `${code(name)} is not plotted as a series, so highlighting it changes nothing. It is the category or X column, or the mapping leaves it out.`,
    next: "name a series the chart plots, or remove the entry.",
  };
};

const chartBandsOrder: RuleText = (finding) => finding.message.startsWith("The bands are not in increasing order") ? {
  message: "The bands are not in increasing order of their `to` values, so they are drawn sorted.",
  next: "write each band's `to` above the previous one.",
} : undefined;

const chartBandsUnsupported: RuleText = (finding) => finding.message.startsWith("This chart type does not draw bands") ? {
  message: "This chart type does not draw bands, so they are ignored.",
  next: "use a bar, column, line, area or bullet chart, or remove the bands.",
} : undefined;

const metricGaugeRange: RuleText = (finding) => finding.message.startsWith("The gauge's") ? {
  message: finding.message,
  next: "write the gauge's max above its min, and keep the value, the target and the bands between them.",
} : undefined;

const metricGaugeValue: RuleText = (finding) => finding.message.startsWith("A gauge needs a number") ? {
  message: "A gauge needs a number, and this metric's value is text, so it is drawn without its gauge.",
  next: "give the metric a number value, or remove the gauge.",
} : undefined;

const tableColorScaleNoData: RuleText = (finding) => finding.message.startsWith("The color scale's columns hold no numbers") ? {
  message: "None of the color scale's columns holds a number, so no cell is shaded.",
  next: "name columns that hold numbers, or remove the color scale.",
} : undefined;

const tableColorScaleRange: RuleText = (finding) => finding.message.startsWith("The color scale's range is empty") ? {
  message: "The color scale's range is empty or its center is outside it, so part of the scale is unused.",
  next: "pin min below max and keep center between them, or leave the range to the data.",
} : undefined;

const codeHighlightOutOfRange: RuleText = (finding) => {
  const found = match(finding.message, /line (\d+) is past the last line \(the code has (\d+) lines?\)/);
  if (!found) return undefined;
  return {
    message: `Highlight line ${found[1]} is past the last line (${found[2]}), so it marks nothing.`,
    next: `change it to a line from 1 to ${found[2]}, or remove the entry.`,
  };
};

const codeHighlightRangeReversed: RuleText = (finding) => {
  const found = match(finding.message, /^The highlight range \[(\d+), (\d+)\] ends before it starts.*write \[(\d+), (\d+)\]/);
  if (!found) return undefined;
  return {
    message: `Highlight ${found[1]}–${found[2]} ends before it starts, so it marks no line.`,
    next: `write [${found[3]}, ${found[4]}].`,
  };
};

const variableGroupOmitted: RuleText = (finding) => {
  const ids = [...finding.message.matchAll(/'([a-z][a-z0-9-]*)'/g)].map((found) => found[1] as string);
  const idParam = isRecord(finding.validation?.params) ? finding.validation.params.id : undefined;
  const names = [...new Set(ids.length ? ids : typeof idParam === "string" ? [idParam] : [])];
  if (!names.length) return undefined;
  const list = names.length === 1 ? code(names[0] as string) : `${names.slice(0, -1).map((id) => code(id)).join(", ")} and ${code(names.at(-1) as string)}`;
  return {
    message: `A group${onSlide(finding)} is left out when ${list} ${names.length === 1 ? "has" : "have"} no value, with its pictures, cards and other text.`,
    next: `give ${names.length === 1 ? "it" : "one of them"} a value to draw the group, or move what should always show out of the group.`,
  };
};

const variableBuiltinMissing: RuleText = (finding, _context, helpers) => {
  const idParam = isRecord(finding.validation?.params) ? finding.validation.params.id : undefined;
  const id = (typeof idParam === "string" ? idParam : undefined) ?? match(finding.message, /^Built-in '(.+?)' has no value/)?.[1] ?? match(finding.message, /'\{\{(.+?)\}\}'/)?.[1];
  if (!id) return undefined;
  const root = id.split(".")[0];
  const field = id.split(".").at(-1) ?? id;
  const token = code(`{{${id}}}`);
  void helpers;
  if (id === "slide.section") return { message: `${token} has no value: ${slideRef(finding, helpers)} has no section.`, next: `give the slide a ${code("section")}, or remove the token.` };
  if (root === "deck") return { message: `${token} has no value in this document.`, next: `add ${code(field)} to the deck.` };
  if (id === "speakers") return { message: `${token} has no value in this document.`, next: `add a ${code("speaker")} with a ${code("name")}.` };
  if (root === "speaker" || root === "organization") return { message: `${token} has no value in this document.`, next: `add ${code(field)} to ${code(root)}.` };
  return { message: `${token} has no value in this document.`, next: "add the field it reads." };
};

const durationOutsideNarrative: RuleText = (finding) => {
  const found = match(finding.message, /^The target duration of (\d+(?:\.\d+)?) minutes is outside the (.+?) narrative ("(?:[^"\\]|\\.)*") suits\.$/);
  if (!found) return undefined;
  return {
    message: `A ${found[1]}-minute deck is outside the ${found[2]} minutes that narrative ${code(unquote(found[3]))} suits.`.replace("minutes minutes", "minutes"),
    next: `change ${code("duration")}, or choose a narrative that suits ${found[1]} minutes.`,
  };
};

const narrativeDurationRange: RuleText = (_finding, _context, helpers) => {
  const range = helpers.valueAt(helpers.segments);
  if (isRecord(range) && typeof range.min === "number" && typeof range.max === "number") {
    return {
      message: `The duration range has min ${range.min} greater than max ${range.max}.`,
      next: `swap them: ${code(`min: ${range.max}`)} and ${code(`max: ${range.min}`)}.`,
    };
  }
  return { message: "The duration range has min greater than max.", next: `swap ${code("min")} and ${code("max")}.` };
};

const placeholderText: RuleText = (finding) => {
  const found = match(finding.message, /^Text looks like (.+?): ("(?:[^"\\]|\\.)*")\.$/);
  if (!found) return undefined;
  return {
    message: `${code(brief(unquote(found[2]), 50))} looks like placeholder text (${found[1]}).`,
    next: "replace it with the real text.",
  };
};

const emptyText: RuleText = (finding) => {
  const what = match(finding.message, /^The (.+) is empty\.$/)?.[1];
  if (!what) return undefined;
  return {
    message: `The ${what}${onSlide(finding)} is empty.`,
    next: `write the text, or remove the empty ${what}.`,
  };
};

const unusedBeat: RuleText = (finding, _context, helpers) => {
  const beat = measuredText(finding, "beat");
  const position = measuredNumber(finding, "position");
  const beats = measuredNumber(finding, "beats");
  if (!beat) return undefined;
  const narrative = isText(helpers.valueAt(["narrative"])) ? String(helpers.valueAt(["narrative"])) : unquote(match(finding.message, /of narrative ("(?:[^"\\]|\\.)*")/)?.[1]);
  return {
    message: `Beat ${code(beat)}${position !== undefined && beats !== undefined ? ` (${position} of ${beats})` : ""} of narrative ${code(narrative)} has no slide.`,
    next: `give a slide ${code(`beat: "${beat}"`)}, or ignore this if the beat is optional.`,
  };
};

const emptySlide: RuleText = (finding, _context, helpers) => ({
  message: `${slideRef(finding, helpers)} has no content.`,
  next: `add content or a ${code("title")}, remove the slide, or give it the ${code("blank")} layout if it is meant to be empty.`,
});

const languageTag: RuleText = (finding, _context, helpers) => {
  const value = helpers.valueAt(helpers.segments);
  const tag = typeof value === "string" ? value : match(finding.message, /^'(.+?)'/)?.[1];
  if (!tag) return undefined;
  const fix = finding.fixes?.find((entry) => entry.id === "use-canonical-tag");
  const replacement = fix?.kind === "patch" && fix.patch?.[0] && "value" in fix.patch[0] && typeof fix.patch[0].value === "string" ? fix.patch[0].value : match(finding.help ?? "", /^Write '(.+?)'\.$/)?.[1];
  const region = match(finding.message, /names the region '(.+?)', which is not an assigned region/)?.[1];
  const reason = /not a well-formed/.test(finding.message)
    ? "is not a well-formed language tag"
    : region
      ? `is not a valid tag: ${code(region)} is not an assigned region`
      : /not in canonical case/.test(finding.message)
        ? "is not in canonical case"
        : /deprecated/.test(finding.message)
          ? "uses a deprecated region"
          : "is not a valid language tag";
  return {
    message: `${code(tag)} ${reason}.`,
    next: replacement ? `did you mean ${code(replacement)}?` : `write a tag like ${code("en-US")}, ${code("pt-BR")} or ${code("es-419")}.`,
  };
};

export const AUDIT_TEXT: Readonly<Record<string, RuleText>> = {
  "opf/text-contrast": textContrast,
  "opf/text-on-image": textOnImage,
  "opf/missing-alt-text": missingAltText,
  "opf/poor-alt-text": poorAltText,
  "opf/missing-slide-title": missingSlideTitle,
  "opf/duplicate-slide-title": duplicateSlideTitle,
  "opf/reading-order": readingOrder,
  "opf/link-text": linkText,
  "opf/chart-color-only": chartColorOnly,
  "opf/chart-color-contrast": chartColorContrast,
  "opf/chart-color-unresolved": chartColorUnresolved,
  "opf/chart-text-alternative": chartTextAlternative,
  "opf/missing-language": missingLanguage,
  "opf/chart-option-adapted": chartOptionAdapted,
  "opf/text-overflow": textOverflow,
  "opf/unresolved-content": unresolvedContent,
  "opf/layout-failed": layoutFailed,
  "opf/min-font-size": minFontSize,
  "opf/region-unknown": regionUnknown,
  "opf/region-kind": regionKind,
  "opf/region-full": regionFull,
  "opf/icon-dropped": iconDropped,
  "opf/rule-not-drawn": ruleNotDrawn,
  "opf/icon-chip-adapted": iconChipAdapted,
  "opf/heading-gap-ignored": headingGapIgnored,
  "opf/arrangement-adapted": arrangementAdapted,
  "opf/diagram-highlight-adapted": diagramHighlightAdapted,
  "opf/chart-label-collision": chartLabelCollision,
  "opf/shape-off-slide": shapeOffSlide,
  "opf/block-size-clamped": blockSizeClamped,
  "opf/timeline-period-short": timelinePeriodShort,
  "opf/layout-unplaced": layoutUnplaced,
  "opf/furniture-wraps": furnitureWraps,
  "opf/font-outside-scheme": fontOutsideScheme,
  "opf/image-resolution": imageResolution,
  "opf/chart-value-not-numeric": chartValueNotNumeric,
  "opf/chart-mapping-adapted": chartMappingAdapted,
  "opf/data-cell-type": dataCellType,
  "opf/datasource-credentials": datasourceCredentials,
  "opf/dataset-stale": datasetStale,
  "opf/metric-data-stale": metricDataStale,
  "opf/metric-data-aggregate": metricDataAggregate,
  "opf/metric-data-empty": metricDataEmpty,
  "opf/metric-data-delta": metricDataDelta,
  "opf/metric-unit-repeated": metricUnitRepeated,
  "opf/number-format-scale": numberFormatScale,
  "opf/metric-format-unscaled": metricFormatUnscaled,
  "opf/chart-highlight-adapted": chartHighlightAdapted,
  "opf/table-color-scale-no-data": tableColorScaleNoData,
  "opf/table-color-scale-range": tableColorScaleRange,
  "opf/chart-map-unknown-place": chartMapUnknownPlace,
  "opf/chart-series-dropped": chartSeriesDropped,
  "opf/embed-credentials": embedCredentials,
  "opf/view-label-duplicate": viewLabelDuplicate,
  "opf/video-trim-order": videoTrimOrder,
  "opf/video-data-uri": videoDataUri,
  "opf/model-file-type": modelFileType,
  "opf/slide-timing": slideTiming,
  "opf/reveal-empty": revealEmpty,
  "opf/math-invalid": mathInvalid,
  "opf/run-weight-bold": runWeightBold,
  "opf/text-option-ignored": textOptionIgnored,
  "opf/tag-size-raised": tagSizeRaised,
  "opf/header-footer-size-raised": headerFooterSizeRaised,
  "opf/chart-bands-order": chartBandsOrder,
  "opf/chart-bands-unsupported": chartBandsUnsupported,
  "opf/metric-gauge-range": metricGaugeRange,
  "opf/metric-gauge-value": metricGaugeValue,
  "opf/code-highlight-out-of-range": codeHighlightOutOfRange,
  "opf/code-highlight-range-reversed": codeHighlightRangeReversed,
  "opf/variable-builtin-missing": variableBuiltinMissing,
  "opf/variable-group-omitted": variableGroupOmitted,
  "opf/duration-outside-narrative": durationOutsideNarrative,
  "opf/narrative-duration-range": narrativeDurationRange,
  "opf/placeholder-text": placeholderText,
  "opf/empty-text": emptyText,
  "opf/unused-beat": unusedBeat,
  "opf/empty-slide": emptySlide,
  "opf/language-tag": languageTag,
  "opf/text-shrunk": textShrunk,
  "opf/word-split": wordSplit,
  "opf/title-slide-style-ignored": titleSlideStyleIgnored,
  "opf/design-precedence": designPrecedence,
  "opf/variable-overflow": variableOverflow,
  "opf/centered-body": centeredBody,
  "opf/tight-spacing": tightSpacing,
  "opf/layout-monotony": layoutMonotony,
  "opf/background-monotony": backgroundMonotony,
  "opf/many-words": manyWords,
  "opf/chart-dual-axis": chartDualAxis,
  "opf/chart-pie-many-slices": chartPieManySlices,
};
