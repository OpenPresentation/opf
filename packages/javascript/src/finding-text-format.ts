/**
 * The plain-words text of the `format`, `references` and `policy` rules (VALIDATOR-HINTS section 8, "Format and references"). Internal module;
 * `finding-text-rules.ts` assembles it with the accessibility, layout and content rules.
 *
 * Every handler writes `{ message, next }` from the structured data the finding carries (`path`, `validation.params`, `suggestions`, the document) and,
 * where a parameter exists only in core's own sentence, from an anchored expression over that sentence. When the sentence is not the expected
 * shape a handler returns core's message kept, with a `next` line, instead of guessing.
 */
import type { Finding } from "./generated/types/finding.js";
import { describeFinding } from "./finding-text.js";
import { BLOCK_SIZE_KEY } from "./block-size.js";
import {
  type RuleText,
  KIND_WORDS,
  cap,
  code,
  describeValue,
  fieldLabel,
  isRecord,
  nearest,
  placeWords,
} from "./finding-text-util.js";
import {
  chooseNext,
  codeList,
  dotted,
  freshName,
  helpAsNext,
  idsAt,
  isText,
  keep,
  keysAt,
  kindPhrase,
  lastName,
  match,
  plainList,
  sentence,
  unquote,
  unquoteList,
} from "./finding-text-helpers.js";

const params = (finding: Finding): Record<string, unknown> => (isRecord(finding.validation?.params) ? finding.validation.params : {});
const text = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

/** `opf/json-syntax`: the finding's own message (already plain words); `next` is its help. */
const jsonSyntax: RuleText = (finding) => ({
  message: keep(finding.message),
  next: helpAsNext(finding, "fix the syntax error at the marked position."),
});

/** `opf/duplicate-key`: VALIDATOR-HINTS section 6. The JSON Pointer's last segment is the key. */
const duplicateKey: RuleText = (finding, _context, helpers) => {
  const key = helpers.segments.at(-1) ?? unquote(match(finding.message, /^Duplicate JSON property (".*")\.$/)?.[1]);
  const owner = placeWords(helpers.segments.slice(0, -1));
  return {
    message: `${code(key)} appears twice ${owner}. JSON keeps only the last value, so the earlier one is ignored.`,
    next: "keep one of them, or merge their values into one.",
  };
};

/** `opf/schema` without a schema keyword: the finding's message kept, `next` from its help. */
const schemaPlain: RuleText = (finding) => ({
  message: keep(finding.message),
  next: helpAsNext(finding, "check the schema reference for this field."),
});

// ------------------------------------------------------------------------------------------------ references and citations

const referenceIdDuplicate: RuleText = (finding, _context, helpers) => {
  const id = text(params(finding).id) ?? unquote(match(finding.message, /^reference id '(.+?)' is used/)?.[1]);
  const ids = idsAt(helpers, ["references"]);
  const index = Number(helpers.segments[1]);
  const first = ids.indexOf(id);
  const where = first >= 0 && Number.isInteger(index) && first !== index ? ` (references ${first + 1} and ${index + 1})` : "";
  return {
    message: `Two references use the id ${code(id)}${where}.`,
    next: `give the later one another id (for example ${code(freshName(id, ids))}); runs cite references by id.`,
  };
};

const citeUnknownReference: RuleText = (finding, _context, helpers) => {
  const id = text(params(finding).id) ?? unquote(match(finding.message, /^unknown reference '(.+?)'/)?.[1]);
  const ids = idsAt(helpers, ["references"]);
  const add = `add a reference with the id ${code(id)} under ${code("references")}`;
  return {
    message: `${code(`cite: "${id}"`)} names a reference that does not exist.`,
    next: chooseNext(id, ids, add),
  };
};

const slideLinkUnknown: RuleText = (finding, _context, helpers) => {
  const id = text(params(finding).id) ?? unquote(match(finding.message, /^unknown slide '(.+?)'/)?.[1]);
  const ids = idsAt(helpers, ["slides"]);
  const add = `give a slide the id ${code(id)}`;
  return {
    message: `${code(`link: "slide:${id}"`)} names a slide the document does not have.`,
    next: ids.length ? chooseNext(id, ids, add) : `${add} (assignIds gives every slide one), or link to another target.`,
  };
};

const citeUnsupportedLocation: RuleText = (finding) => {
  const where = match(finding.message, /^cite and footnote are not supported in ([^;]+);/)?.[1];
  const inReferences = /^reference text cannot cite/.test(finding.message);
  if (inReferences)
    return { message: `${code("cite")} and ${code("footnote")} can't be used inside the text of a reference.`, next: `remove ${code("cite")} and ${code("footnote")} from that run.` };
  return {
    message: `${code("cite")} and ${code("footnote")} are drawn only in titles, text, bullets, list items and quotes${where ? `, not in ${where}` : ""}.`,
    next: "move the cited run into a text block, or remove the citation here.",
  };
};

const captionUnsupportedPayload: RuleText = (finding) => {
  const type = text(params(finding).type) ?? match(finding.message, /; this payload is '(.+?)'/)?.[1];
  const kind = type ?? (/a group cannot carry one/.test(finding.message) ? "group" : undefined);
  const is = kind ? kindPhrase(kind) : "not one of those";
  return {
    message: `A ${code("caption")} belongs to one image, chart, table, video, views, embed, model or diagram; this block is ${is}.`,
    next: `put the ${code("caption")} on the image, chart, table, video, views, embed, model or diagram it describes, or remove it.`,
  };
};

const chipUnsupportedPayload: RuleText = (finding) => {
  const type = text(params(finding).type) ?? match(finding.message, /; this payload is '(.+?)'/)?.[1];
  return {
    message: `An ${code("icon")} with no name styles the icons of a list, a metric or a group; this block is ${type ? kindPhrase(type) : "none of them"}.`,
    next: `name the icon, or put its look on the list, metric or group whose icons it styles (a shape's icon takes ${code("icon.color")}).`,
  };
};

const chipUnused: RuleText = () => ({
  message: `This icon look styles no icon: nothing under it has an ${code("icon")}.`,
  next: `add ${code("icon")} to the entries, the metric or the group it should style, or remove the look.`,
});

const imageOptionUnsupportedPayload: RuleText = (finding) => {
  const field = text(params(finding).field) ?? match(finding.message, /^(\w+) is only valid on (?:a|an image or) shape block/)?.[1];
  const type = text(params(finding).type) ?? match(finding.message, /; this payload is '(.+?)'/)?.[1];
  const kind = type ?? (/a group cannot carry them/.test(finding.message) ? "group" : undefined);
  if (!field) return undefined;
  if (field === "shape" && kind === "image") return {
    message: "A block is a picture or a shape, and this block has both `image` and `shape`.",
    next: "to cut the picture to the shape, write `shape` inside `image`; for a shape, remove `image`.",
  };
  // FR-21: `size` is an option of pictures and shapes.
  const both = field !== "shape";
  return {
    message: `${code(field)} only applies to ${both ? "pictures and shapes" : "shapes"}; this block is ${kind ? kindPhrase(kind) : both ? "neither" : "not a shape"}.`,
    next: `remove ${code(field)}, or ${both ? "move it onto an image or shape block" : "write the text of the block inside a shape block"}.`,
  };
};

const alignUnsupportedPayload: RuleText = (finding) => {
  const type = text(params(finding).type) ?? match(finding.message, /; this payload is '(.+?)'/)?.[1];
  const kind = type ?? (/a list and bullets keep their bullets/.test(finding.message) ? "list" : undefined);
  return {
    message: `${code("align")} only applies to a text, quote, metric, shape or group block; this block is ${kind ? kindPhrase(kind) : "not one of those"}.`,
    next: kind === "list" || kind === "text" ? `remove ${code("align")}: a list keeps its bullets at the start edge. To center a few short lines, write them as one-line text blocks in a group with ${code("align")}.` : `remove ${code("align")}, or put it on a text, quote, metric, shape or group block.`,
  };
};

const shapeOptionUnsupportedPayload: RuleText = (finding) => {
  const field = text(params(finding).field) ?? match(finding.message, /^(\w+) is only valid on a shape block/)?.[1];
  const type = text(params(finding).type) ?? match(finding.message, /; this payload is '(.+?)'/)?.[1];
  const kind = type ?? (/a group cannot carry them/.test(finding.message) ? "group" : undefined);
  if (!field) return undefined;
  return {
    message: `${code(field)} only applies to shapes; this block is ${kind ? kindPhrase(kind) : "not a shape"}.`,
    next: `remove ${code(field)}, or make the block a shape with \`shape\` (such as roundedRectangle).`,
  };
};

const textOptionUnsupportedPayload: RuleText = (finding) => {
  const field = text(params(finding).field) ?? match(finding.message, /^(\w+) is only valid on a block with text/)?.[1];
  const type = text(params(finding).type) ?? match(finding.message, /; this payload is '(.+?)'/)?.[1];
  if (!field) return undefined;
  const spacing = field === "lineHeight" || field === "paragraphSpacing";
  return {
    message: `${code(field)} only applies to ${spacing ? "text" : "text and lists"}; this block is ${type ? kindPhrase(type) : "not text"}.`,
    next: `remove ${code(field)}, or move it onto a block with ${spacing ? "`text`" : "`text` or `list`"}.`,
  };
};

const shapeAdjustUnknown: RuleText = (finding) => {
  const { name, shape, known } = params(finding);
  if (typeof name !== "string") return undefined;
  const names = Array.isArray(known) ? known.filter((entry): entry is string => typeof entry === "string") : [];
  if (shape === "path") return { message: `${code(`adjust.${name}`)} has no effect on a custom \`path\`: adjust values belong to presets.`, next: `remove ${code(`adjust.${name}`)}.` };
  return {
    message: `${text(shape) ?? "This preset"} has no adjust value ${code(name)}${names.length ? `; it has ${names.map(code).join(", ")}` : "; it has none"}.`,
    next: names.length ? `use ${names.map(code).join(" or ")}, or remove ${code(name)}.` : `remove ${code(`adjust.${name}`)}.`,
  };
};

const shapeAdjustRange: RuleText = (finding) => {
  const { name, shape, value, min, max, unit } = params(finding);
  if (typeof name !== "string" || typeof value !== "number") return undefined;
  const range = `${typeof min === "number" ? min : "no minimum"} to ${typeof max === "number" ? max : "no maximum"}`;
  return {
    message: `${code(`adjust.${name}`)} of ${text(shape) ?? "this preset"} is ${value}, outside ${range}${unit === "degrees" ? " degrees" : ""}, so the preset's default is drawn.`,
    next: `set it between ${range}.`,
  };
};

const surfaceIgnored: RuleText = (finding) => {
  const { reason, shape, source } = params(finding);
  if (reason === "radius") {
    const owner = { slide: "the slide's `design.card`", layout: "the slide's layout", deck: "the deck's `design.card`", theme: "the theme" }[text(source) ?? ""];
    return {
      message: `This ${code("radius")} changes nothing: the card's shape is ${text(shape) ?? "not roundedRectangle"}${owner ? `, set by ${owner}` : ""}, and a radius rounds only a roundedRectangle card.`,
      next: `remove ${code("radius")}, or add ${code('"shape": "roundedRectangle"')} next to it.`,
    };
  }
  if (reason === "emphasis") return { message: "This surface is inside a block or group on the emphasis surface, so it is not drawn.", next: "remove the surface, or move the block out of the group with `surface: emphasis`." };
  if (reason === "shape") return { message: "A shape block draws its own fill and outline, so its `surface` is not drawn.", next: "remove the surface and set the shape's `fill` and `stroke`." };
  if (reason === "placement") return { message: "A placed block is drawn at the slide's edge, so its `surface` is not drawn.", next: "remove the surface, or remove `placement`." };
  if (reason === "opacity") return { message: "This surface has no fill, so its `opacity` changes nothing.", next: "add a `fill`, a `variant` or a `preset`, or remove `opacity`." };
  return undefined;
};

const shapeLinkHidden: RuleText = () => ({
  message: "This shape is hidden, so its `link` can never be clicked.",
  next: "remove `hidden`, or remove the `link`.",
});

const shapePathUnits: RuleText = (finding) => {
  const { width, height } = params(finding);
  if (typeof width !== "number" || typeof height !== "number") return undefined;
  const round = (value: number) => Number(value.toPrecision(3));
  return {
    message: `The ${code("path")} spans ${round(width)} by ${round(height)} units, but a path without a ${code("viewBox")} is drawn in a 0 to 1 box, so the outline is far outside its frame.`,
    next: `add a ${code("viewBox")} for the grid the path is written on (for example ${code('{ "d": ..., "viewBox": "0 0 100 100" }')}), or write its coordinates from 0 to 1.`,
  };
};

const shapeAnchorSizeUnit: RuleText = (finding) => {
  const { key, size } = params(finding);
  return typeof key === "string" ? { message: `${code(`at.${key}: ${String(size)}`)} is a fraction, not pixels.`, next: `rename ${code(key)} to ${code(`${key}Px`)} if it is pixels.` } : undefined;
};

const shapeAnchorMissing: RuleText = (finding) => {
  const { id, known } = params(finding);
  if (typeof id !== "string") return undefined;
  const ids = Array.isArray(known) ? known.filter((entry): entry is string => typeof entry === "string") : [];
  return {
    message: `${code(`at.block: "${id}"`)} names no block on this slide, so the shape is not drawn.${ids.length ? ` Block ids on this slide: ${plainList(ids)}.` : " No block on this slide has an id."}`,
    next: chooseNext(id, ids, `give the block the shape belongs to ${code(`id: "${id}"`)}`),
  };
};

const connectorEndMissing: RuleText = (finding) => {
  const { id, side, known } = params(finding);
  if (typeof id !== "string" || (side !== "from" && side !== "to")) return undefined;
  const ids = Array.isArray(known) ? known.filter((entry): entry is string => typeof entry === "string") : [];
  if (/names a connector/.test(finding.message)) return { message: `The connector's ${code(side)} names the connector ${code(id)}; a connector joins blocks and overlay shapes.`, next: `name a block or an overlay shape in ${code(side)}.` };
  return {
    message: `The connector's ${code(`${side}: "${id}"`)} names no block or overlay shape on this slide, so the connector is not drawn.${ids.length ? ` Ids on this slide: ${plainList(ids)}.` : " Nothing on this slide has an id."}`,
    next: chooseNext(id, ids, `give the block or shape it should join ${code(`id: "${id}"`)}`),
  };
};

const imagePlacementInvalid: RuleText = (finding) => {
  const { edge, blocks, field } = params(finding);
  // FR-21: a size beside a placement.
  if (field === BLOCK_SIZE_KEY) return {
    message: `A placed picture takes no ${code(BLOCK_SIZE_KEY)}: its band along the slide edge is its frame.`,
    next: `remove ${code(BLOCK_SIZE_KEY)}, or remove ${code("placement")} to draw the picture at its size in its cell.`,
  };
  if (typeof edge === "string" && Array.isArray(blocks) && blocks.length === 2) {
    return {
      message: `Blocks ${Number(blocks[0]) + 1} and ${Number(blocks[1]) + 1} are both placed on the ${edge} edge, and a slide edge takes one placed image.`,
      next: `move one of them to another edge, or remove its ${code("placement")}.`,
    };
  }
  // E9: a placed picture in a cell of the slide's grid whose cell conflicts with its band.
  const { cell, reason } = params(finding);
  if (typeof edge === "string" && typeof cell === "string" && typeof reason === "string") {
    const why = reason === "off-edge" ? "which does not lie along that edge" : reason === "part" ? "which runs along only part of it, and the band takes the whole edge" : "which covers the whole grid and leaves no cell beside the band";
    return {
      message: `The picture is placed on the ${edge} edge but names the cell ${code(cell)}, ${why}.`,
      next: `name the cell ${code(edge)}, so the other cells compose beside the band, or remove ${code("placement")} to keep the picture in its cell.`,
    };
  }
  return {
    message: `${code("placement")} can't be used here: a block inside a group can't bleed to a slide edge.`,
    next: `use ${code("placement")} on a top-level block of the slide, one per slide edge, or remove it.`,
  };
};

const layoutPlaceholderGroup: RuleText = (finding) => {
  const detail = finding.message.trim();
  return {
    message: detail ? `${cap(keep(detail))} A group holds body regions only, not headings.` : "A placeholder group nests at most three levels and holds body regions only, not headings.",
    next: "flatten the group, and keep the title, subtitle and tag at the layout's top level.",
  };
};

// ------------------------------------------------------------------------------------------------ data

/** The dataset a table's `fields` or a chart's `data` names, read from the document next to the finding's path. */
function datasetOf(helpers: { valueAt(path: readonly string[]): unknown; segments: string[] }): string | undefined {
  // FR-06: a metric's link (`metric.data`) names its dataset beside the field, the filter and the change.
  const link = helpers.segments.lastIndexOf("data");
  if (link > 0 && helpers.segments[link - 1] === "metric") {
    const value = helpers.valueAt([...helpers.segments.slice(0, link + 1), "dataset"]);
    if (isText(value)) return value;
  }
  const at = helpers.segments.findIndex((segment) => segment === "fields" || segment === "columns" || segment === "mapping" || segment === "highlight");
  const parent = at > 0 ? helpers.segments.slice(0, at) : helpers.segments.slice(0, -1);
  for (const candidate of [parent, [...parent, "data"]]) {
    const value = helpers.valueAt([...candidate, "dataset"]);
    if (isText(value)) return value;
  }
  return undefined;
}

const datasetUnknown: RuleText = (finding, _context, helpers) => {
  const id = unquote(match(finding.message, /^unknown dataset '(.+?)'/)?.[1]) || String(helpers.valueAt(helpers.segments) ?? "");
  if (!id) return undefined;
  const ids = keysAt(helpers, ["datasets"]);
  const here = ids.length ? `Datasets in this deck: ${plainList(ids)}.` : "This deck has no datasets.";
  return {
    message: `${code(`dataset: "${id}"`)} does not exist. ${here}`,
    next: chooseNext(id, ids, `add ${code(`datasets.${id}`)}`),
  };
};

const datasourceUnknown: RuleText = (finding, _context, helpers) => {
  const id = unquote(match(finding.message, /^unknown data source '(.+?)'/)?.[1]) || String(helpers.valueAt(helpers.segments) ?? "");
  if (!id) return undefined;
  const ids = keysAt(helpers, ["datasources"]);
  const here = ids.length ? `Data sources in this deck: ${plainList(ids)}.` : "This deck has no data sources.";
  return {
    message: `${code(`datasource: "${id}"`)} does not exist. ${here}`,
    next: chooseNext(id, ids, `add ${code(`datasources.${id}`)}, or write the data source inline as an object such as ${code('{ "src": "./data.csv" }')}`),
  };
};

const datasetFieldUnknown: RuleText = (finding, _context, helpers) => {
  const found = match(finding.message, /^field ("(?:[^"\\]|\\.)*") is not a column of the dataset; use one of (.+)$/);
  if (!found) return undefined;
  const field = unquote(found[1]);
  const columns = unquoteList(found[2]);
  const dataset = datasetOf(helpers);
  return {
    message: `${code(field)} is not a column of ${dataset ? code(dataset) : "the dataset"}. Columns: ${plainList(columns)}.`,
    next: chooseNext(field, columns),
  };
};

const dataColumnDuplicate: RuleText = (finding, _context, helpers) => {
  const name = unquote(match(finding.message, /^column name ("(?:[^"\\]|\\.)*") is used by an earlier column/)?.[1]);
  if (!name) return undefined;
  const columns = helpers.valueAt(helpers.segments.slice(0, -1));
  const taken = Array.isArray(columns) ? columns.map((entry) => (isRecord(entry) ? String(entry.name) : String(entry))) : [];
  return {
    message: `Two columns are named ${code(name)}. Series and mappings address columns by name.`,
    next: `rename the second one (for example ${code(freshName(name, taken))}).`,
  };
};

const chartMappingUnknownColumn: RuleText = (finding) => {
  const found = match(finding.message, /^mapping names column ("(?:[^"\\]|\\.)*"), which the chart data does not have; use one of (.+)$/);
  if (!found) return undefined;
  const name = unquote(found[1]);
  const columns = unquoteList(found[2]);
  return {
    message: `The chart mapping names column ${code(name)}, which the data does not have. Columns: ${plainList(columns)}.`,
    next: chooseNext(name, columns),
  };
};

const chartStockSeries: RuleText = (finding) => finding.message.startsWith("a stock chart needs four value columns") ? {
  message: "A stock chart needs an open, high, low and close column, or a high, low and close column, in that order, so no price is drawn.",
  next: "add the missing columns, or name them in `mapping.series`.",
} : undefined;

const chartReferenceAxisUnavailable: RuleText = () => ({
  message: "This reference uses a secondary value axis that the chart does not have.",
  next: "use the value axis, or put a line series on a combo chart's secondary axis.",
});

const chartReferenceUnsupportedType: RuleText = (finding) => {
  const type = match(finding.message, /a '(.+?)' chart has none/)?.[1];
  return {
    message: type ? `A ${code(type)} chart cannot draw reference lines: it has no single value axis.` : "This chart type cannot draw reference lines: it has no single value axis.",
    next: "remove `referenceLines`, or use a column, bar, line, area or combo chart (stacked ones too).",
  };
};

const numberFormatInvalid: RuleText = (finding, _context, helpers) => {
  const value = helpers.valueAt(helpers.segments);
  const reason = match(finding.message, /^Number format '.*?' ((?:needs|scales|has|uses|asks|allows|is)\b.+)$/)?.[1];
  const subject = typeof value === "string" && value ? `${code(value)} is not a number format OPF can read` : "This is not a number format OPF can read";
  if (typeof value === "string" && /short/.test(value)) return { message: `${subject} here. ${code("short")} works only in the format of a metric.`, next: `write a format such as ${code("#,##0")}, or show the number in a metric.` };
  return {
    message: `${subject}.${reason ? ` It ${sentence(reason)}` : ""}`,
    next: `write a format such as ${code("0.0")}, ${code("#,##0")}, ${code("0%")} or ${code("$#,##0.00")}.`,
  };
};

// OPF 0.38: a diagram highlight naming a node, set or link the diagram does not have.
const diagramHighlightUnknownName: RuleText = (finding) => {
  const link = /^highlight names link /.test(finding.message);
  return {
    message: link ? "The highlight names a link the diagram does not draw, so that entry highlights nothing." : "The highlight names a part the diagram does not have as an id or label, so that entry highlights nothing.",
    next: "name a node or set by its id or label as the diagram draws it, and a link by its two ends, or remove the entry.",
  };
};

const chartHighlightUnknownName: RuleText = (finding) => {
  const series = match(finding.message, /^highlight names series ("(?:[^"\\]|\\.)*"), which the chart data does not have as a column; use one of (.+)$/);
  if (series) {
    const name = unquote(series[1]);
    const columns = unquoteList(series[2]);
    return { message: `${code(`highlight: "${name}"`)} matches no series. Available: ${plainList(columns)}.`, next: chooseNext(name, columns) };
  }
  const category = match(finding.message, /^highlight names category ("(?:[^"\\]|\\.)*"), which no row of the chart data has as its label(?:; the labels are (.+))?$/);
  if (category) {
    const name = unquote(category[1]);
    const labels = unquoteList(category[2]);
    return {
      message: `${code(`highlight: "${name}"`)} matches no category.${labels.length ? ` Available: ${plainList(labels)}${/\.\.\.$/.test(category[2] ?? "") ? ", …" : ""}.` : ""}`,
      next: labels.length ? chooseNext(name, labels) : "name a category that appears in the chart data, or remove the entry.",
    };
  }
  return undefined;
};

const tableHighlightUnknownName: RuleText = (finding) => {
  const column = match(finding.message, /^highlight names column ("(?:[^"\\]|\\.)*"), which no column has as its header(?:; the columns are (.+))?$/);
  if (column) {
    const name = unquote(column[1]);
    const headers = unquoteList(column[2]);
    return {
      message: `${code(`highlight: "${name}"`)} matches no column.${headers.length ? ` Available: ${plainList(headers)}${/\.\.\.$/.test(column[2] ?? "") ? ", …" : ""}.` : ""}`,
      next: headers.length ? chooseNext(name, headers) : "name a column by its header text, or remove the entry.",
    };
  }
  const row = match(finding.message, /^highlight names row ("(?:[^"\\]|\\.)*"), which no body row has as its first cell(?:; the rows are (.+))?$/);
  if (!row) return undefined;
  const name = unquote(row[1]);
  const keys = unquoteList(row[2]);
  return {
    message: `${code(`highlight: "${name}"`)} matches no row.${keys.length ? ` Available: ${plainList(keys)}${/\.\.\.$/.test(row[2] ?? "") ? ", …" : ""}.` : ""}`,
    next: keys.length ? chooseNext(name, keys) : "name a row by the text of its first cell, or remove the entry.",
  };
};

const tableColorScaleUnknownColumn: RuleText = (finding) => {
  const column = match(finding.message, /^The color scale names ("(?:[^"\\]|\\.)*"), which is no column of this table\. Columns: (.+)\.$/);
  if (!column) return undefined;
  const name = unquote(column[1]);
  const columns = column[2] === "none" ? [] : unquoteList(column[2]);
  return {
    message: `${code(`colorScale.columns: "${name}"`)} matches no column.${columns.length ? ` Available: ${plainList(columns)}.` : ""}`,
    next: columns.length ? chooseNext(name, columns) : "give the table a header row, or remove the color scale.",
  };
};

// ------------------------------------------------------------------------------------------------ variables

/** `{{id}}` for an inline token, `var:id` where the finding's own sentence says the whole-field form. */
const tokenOf = (finding: Finding, id: string): string => (finding.message.includes(`var:${id}`) ? code(`var:${id}`) : code(`{{${id}}}`));

const SAMPLE_BY_KIND: Record<string, string> = {
  number: "a plain number such as 42",
  date: "a date such as 2026-10-24",
  color: "a color such as #1F4E79",
  url: "a web address such as https://example.com",
  image: "an `asset:` reference or an https:// address",
  list: "a list of values",
  text: "some text",
};

const variableInvalidValue: RuleText = (finding) => {
  const found = match(finding.message, /^Value for '(.+?)' \((\w+)\): (.+?)\.?$/);
  const id = text(params(finding).id) ?? found?.[1];
  if (!id) return undefined;
  const kind = found?.[2] ?? "";
  return {
    message: `The value given for ${code(id)} does not fit its type${kind ? ` (${kind})` : ""}${found?.[3] ? `: ${found[3]}` : ""}.`,
    next: `give it ${SAMPLE_BY_KIND[kind] ?? "a value of the declared type"}.`,
  };
};

const BUILTINS = ["deck.name", "deck.description", "deck.author", "deck.slideCount", "slide.number", "slide.section", "speakers", "speaker.name", "speaker.role", "speaker.email", "speaker.phone", "speaker.bio", "speaker.photo", "organization.name", "organization.legalName", "organization.tagline", "organization.domain", "organization.email", "organization.phone"];

const variableUnknownBuiltin: RuleText = (finding) => {
  const id = text(params(finding).id) ?? match(finding.message, /^'(.+?)' is not a built-in variable/)?.[1];
  if (!id) return undefined;
  const mentioned = [...finding.message.matchAll(/'((?:deck|slide|speaker|organization)[A-Za-z0-9_.-]*|speakers)'/g)].map((entry) => entry[1] as string).filter((name) => name !== id);
  const candidates = [...new Set([...mentioned, ...BUILTINS])];
  const { close } = nearest(id, candidates);
  const whole = /^'var:/.test(finding.message) || finding.message.includes(`'var:${id}'`);
  const message = whole
    ? `${code(`var:${id}`)} is not supported: ${code(id)} is a slide-scoped built-in, written only as the inline token ${code(`{{${id}}}`)}.`
    : `${tokenOf(finding, id)} is not a built-in variable.`;
  if (whole) return { message, next: `write ${code(`{{${id}}}`)} inside the text instead.` };
  return { message, next: close.length ? `did you mean ${code(close[0])}?` : `use one of ${codeList(mentioned.length ? mentioned : BUILTINS.slice(0, 4), 4, "or")}, or declare ${code(id)} under ${code("variables")}.` };
};

/** The message names the variable and what is wrong with its formula; only the next step is added. */
const variableFormula: RuleText = (finding) => ({
  message: finding.message,
  next: `write it from ${code("{{variables}}")}, numbers, ${code("+ - * /")} and brackets, ${code("sum('table id', 'column')")} or ${code("if({{a}} < {{b}}, 'down', 'up')")}.`,
});
const variableFormulaResult: RuleText = (finding) => ({
  message: finding.message,
  next: / leaves out /.test(finding.message) ? `write those cells as plain numbers and show the sign with the column's ${code("format")}, such as ${code("$#,##0")}.` : `check the values it reads, or say what to show with ${code("if({{stores}} = 0, 0, {{saved}} / {{stores}})")}.`,
});
const variableFormat: RuleText = (finding, _context, helpers) => {
  const id = text(params(finding).id);
  // #1308: commas that would scale the number in Excel; the message says what is drawn.
  if (/ divides by 1,000 in Excel; /.test(finding.message)) return { message: finding.message, next: `store the value in the unit to show, such as 1.3 with ${code('0.0"M"')}, or quote a comma that is text.` };
  const declared = id ? helpers.valueAt(["variables", id, "format"]) : undefined;
  const reason = match(finding.message, /^(?:Number|Date) format '.*?' (.+)$/)?.[1];
  const kind = id ? helpers.valueAt(["variables", id, "type"]) : undefined;
  return {
    message: `The format${typeof declared === "string" ? ` ${code(declared)}` : ""} does not apply to ${kind ? `a ${String(kind)}` : "this"} value${id ? ` (${code(id)})` : ""}${reason ? `: it ${sentence(reason).replace(/\.$/, "")}` : ""}.`,
    next: `change the ${code("format")} of ${id ? code(id) : "the variable"} to one that fits its values, such as ${kind === "date" ? code("MMMM d, yyyy") : code("#,##0.0")}.`,
  };
};

const variableUnfilled: RuleText = (finding, _context, helpers) => {
  const token = match(finding.message, /^Template variable ("\{\{.+\}\}") is still in the text\.$/);
  if (token) {
    const literal = unquote(token[1]);
    const id = /\{\{\s*([a-z][a-z0-9-]*)/.exec(literal)?.[1] ?? literal;
    return {
      message: `${code(literal)} is still in the text, so it would show literally.`,
      next: `declare ${code(id)} under ${code("variables")} and give it a value, or replace the token with the real text.`,
    };
  }
  const id = text(params(finding).id) ?? match(finding.message, /^(?:required variable '(.+?)'|Template variable ("(?:[^"\\]|\\.)*")) has no value/)?.[1] ?? helpers.segments.at(-1);
  const inTemplate = /^Template variable/.test(finding.message);
  if (!id) return undefined;
  const name = id.startsWith('"') ? unquote(id) : id;
  if (inTemplate) {
    return {
      message: `Template variable ${code(name)} has no value yet.`,
      next: `fill it (${code("opf fill")}) before using the deck, or leave it while you edit the template.`,
    };
  }
  return {
    message: `Required variable ${code(name)} has no value, so ${code(`{{${name}}}`)} would show literally.`,
    next: `give it a ${code("value")}, or mark the deck ${code("template: true")}.`,
  };
};

const variableUnknown: RuleText = (finding, _context, helpers) => {
  const id = text(params(finding).id) ?? match(finding.message, /^'\{\{(.+?)\}\}' names no declared variable/)?.[1];
  if (!id) return undefined;
  const declared = keysAt(helpers, ["variables"]);
  const { close } = nearest(id, declared);
  return {
    message: `${code(`{{${id}}}`)} is not declared under ${code("variables")}.`,
    next: close.length ? `did you mean ${code(close[0])}? Or declare ${code(id)} under ${code("variables")}.` : `declare ${code(id)} under ${code("variables")}, or write ${code("\\{{")} for literal braces.`,
  };
};

const variableUnknownValue: RuleText = (finding, _context, helpers) => {
  const id = text(params(finding).id) ?? match(finding.message, /^A value was supplied for '(.+?)'/)?.[1];
  if (!id) return undefined;
  const declared = keysAt(helpers, ["variables"]);
  const { close } = nearest(id, declared);
  return {
    message: `A value was supplied for ${code(id)}, which is not declared.`,
    next: close.length ? `did you mean ${code(close[0])}? Or declare ${code(id)} under ${code("variables")}.` : `declare ${code(id)} under ${code("variables")}, or remove the value.`,
  };
};

const variableUnused: RuleText = (finding, _context, helpers) => {
  const id = text(params(finding).id) ?? helpers.segments.at(-1);
  if (!id) return undefined;
  return {
    message: `Variable ${code(id)} is declared but never used.`,
    next: `use it as ${code(`{{${id}}}`)} or ${code(`var:${id}`)} where it belongs, or remove its declaration.`,
  };
};

const variableTranslationDuplicate: RuleText = (finding, _context, helpers) => {
  const id = text(params(finding).id) ?? helpers.segments.at(-2);
  if (!id) return undefined;
  return { message: `Variable ${code(id)} has two translations whose language tags differ only in case.`, next: "remove one of the two keys: the first in the document is the one that is drawn." };
};

const variableTranslationUnused: RuleText = (finding, _context, helpers) => {
  const id = text(params(finding).id) ?? helpers.segments.at(-3);
  const tag = helpers.segments.at(-1);
  if (!id || !tag) return undefined;
  return { message: `The ${code(tag)} translation of ${code(id)} is never drawn: no slide and not the deck declares a language that selects it.`, next: `set ${code("language")} on the deck or on a slide, fix the tag, or remove the translation.` };
};

const variableReferenceUnknown: RuleText = (finding, _context, helpers) => {
  const id = text(params(finding).id) ?? match(finding.message, /^unknown variable '(.+?)'/)?.[1];
  if (!id) return undefined;
  const declared = keysAt(helpers, ["variables"]);
  const { close } = nearest(id, declared);
  return {
    message: `${code(`var:${id}`)} is not declared, so a default color is used.`,
    next: close.length ? `did you mean ${code(`var:${close[0]}`)}? Or declare ${code(id)} under ${code("variables")}.` : `declare ${code(id)} under ${code("variables")}, or use another color.`,
  };
};

// The names a run `color` may take besides a hex color and a `var:` reference (the color scheme's slots, roles and named colors).
const SCHEME_COLORS = ["accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "dark1", "dark2", "light1", "light2", "hyperlink", "followedHyperlink", "primary", "secondary", "accent", "background", "surface", "surfaceAlt", "text", "textSecondary", "positive", "negative", "neutral", "highlight", "related", "muted"];

const runColorUnrecognized: RuleText = (finding, _context, helpers) => {
  const value = text(params(finding).color) ?? match(finding.message, /^run color '(.+?)' is not/)?.[1] ?? text(helpers.valueAt(helpers.segments));
  if (!value) return undefined;
  const { close } = nearest(value, SCHEME_COLORS);
  return {
    message: `${code(`color: "${value}"`)} is not a hex color, a scheme color or a ${code("var:")} reference, so the theme color is used.`,
    next: close.length ? `did you mean ${code(close[0])}?` : `write a hex color like ${code("#1F4E79")}, a scheme color such as ${code("accent1")}, or ${code("var:")} and a variable id.`,
  };
};

const runAlignIgnored: RuleText = (finding) => {
  const container = text(params(finding).container);
  return {
    message: container === undefined ? `A run's ${code("align")} has no effect here.` : `A run's ${code("align")} has no effect in ${/^[aeiou]/u.test(container) ? "an" : "a"} ${container}.`,
    next: container === "table cell" ? `align the cell with ${code("style.align")} instead.` : container === "quote" ? `set ${code("align")} on the quote block instead.` : `remove it, or use it in the text of a text block, a shape block or an overlay shape.`,
  };
};

const runAlignConflict: RuleText = (finding) => {
  const { align, firstAlign } = params(finding);
  return {
    message: `This run says ${code(`align: "${String(align)}"`)}, but its paragraph already takes ${code(`"${String(firstAlign)}"`)} from its first aligned run, so it is ignored.`,
    next: `set ${code("align")} on the first run of the paragraph only.`,
  };
};

const numberingStartIgnored: RuleText = (_finding, _context, helpers) => {
  const owner = lastName(helpers.segments);
  return {
    message: `${code("start")} has no effect without ${code("numbering")} on ${owner ? `the ${code(owner)} list` : "this list"}.`,
    next: `add ${code("numbering")} to the list, or remove ${code("start")}.`,
  };
};

// FR-15: an anchor, distribute or tracks that has no effect where it is written; each names the key that would work.
const anchorIgnored: RuleText = (finding) => {
  const which = params(finding).case;
  if (which === "placement") return { message: `${code("anchor")} has no effect on a picture with ${code("placement")}, which bleeds it to a slide edge outside the cells.`, next: `remove ${code("placement")} to place the picture in its cell, or remove ${code("anchor")}.` };
  // Found by composition (anchor.x on a block that keeps its cell's width, anchor.y on one that fills its height, a shape whose box fills its
  // cell, a block that shares a region): the message names the block, its first sentence says what is ignored and the rest what to do.
  const [first, ...rest] = finding.message.split(/(?<=\.) /u);
  const next = rest.join(" ");
  return { message: first ?? finding.message, next: next ? `${next.charAt(0).toLowerCase()}${next.slice(1)}` : `remove the anchor, or give the block a cell of its own.` };
};
const distributeIgnored: RuleText = (finding) => params(finding).case === "weights"
  ? { message: `${code("distribute")} has no effect in a column with ${code("weights")}: the weights set the heights.`, next: `remove ${code("weights")} to let ${code("distribute")} place the height left over, or remove ${code("distribute")}.` }
  : { message: `${code("distribute")} has no effect in a grid of several rows and columns: the grid keeps its cells.`, next: `use ${code("mode: column")} or ${code("mode: row")} to distribute the blocks, or remove ${code("distribute")}.` };
const tracksIgnored: RuleText = () => ({
  message: `${code("tracks: shared")} has no effect without child groups: it lines up the blocks of groups side by side.`,
  next: `put each card's blocks in a group (a block with ${code("blocks")}), or remove ${code("tracks")}.`,
});

const slideSizeOutOfRange: RuleText = (finding) => {
  const { widthInches, heightInches } = params(finding);
  const size = typeof widthInches === "number" && typeof heightInches === "number" ? `A ${widthInches}×${heightInches} in slide` : "This slide size";
  return {
    message: `${size} is outside PowerPoint's 1 to 56 inch range, so PowerPoint may reject the export.`,
    next: `set ${code("design.dimensions")} to sizes between 1 and 56 inches, or to a preset.`,
  };
};

// ------------------------------------------------------------------------------------------------ catalogs and assets

const newerVersion: RuleText = (finding) => {
  const found = match(finding.message, /^(?:The value ("(?:[^"\\]|\\.)*"|[-\d.e+]+) of )?("(?:[^"\\]|\\.)*") is not part of OPF (\S+), and this file is written for OPF (\S+)\. (.*)\.$/);
  if (!found) return undefined;
  const value = found[1] === undefined ? "" : ` ${code(found[1].startsWith('"') ? unquote(found[1]) : found[1])}`;
  return {
    message: `${code(unquote(found[2]))}${value} is newer than this tool: the file is written for OPF ${found[4]}, the tool for OPF ${found[3]}. ${found[5]}.`,
    next: `use a tool for OPF ${found[4]} to see it. The file keeps it.`,
  };
};

const unsupportedVersion: RuleText = (finding) => {
  const found = match(finding.message, /^This file is written for OPF (\S+), and this tool reads OPF (\S+)\.$/);
  if (!found) return undefined;
  return { message: `This file is written for OPF ${found[1]}, and this tool reads OPF ${found[2]}.`, next: `open it with a tool for OPF ${found[1]}.` };
};

const undeclaredCatalog: RuleText = (finding) => {
  const found = match(finding.message, /^Reference ("(?:[^"\\]|\\.)*") names catalog group ("(?:[^"\\]|\\.)*"), which/);
  if (!found) return undefined;
  const reference = unquote(found[1]);
  const group = unquote(found[2]);
  const bare = reference.includes(":") ? reference.slice(reference.indexOf(":") + 1) : reference;
  return {
    message: `${code(reference)} uses catalog group ${code(group)}, which ${code("catalogs")} does not declare, so it can never resolve.`,
    next: `declare ${code(`catalogs.${group}`)}, or write ${code(bare)}.`,
  };
};

const assetReference: RuleText = (finding, _context, helpers) => {
  const id = unquote(match(finding.message, /^Asset ("(?:[^"\\]|\\.)*") is missing/)?.[1]);
  if (!id) return undefined;
  const ids = keysAt(helpers, ["assets"]);
  const suggested = (finding.suggestions ?? []).map((entry) => String(entry.value).replace(/^asset:/, ""));
  const known = ids.length ? ids : suggested;
  const { close } = nearest(id, known);
  const add = `add ${code(`assets.${id}`)}`;
  return {
    message: `${code(`asset:${id}`)} is not in ${code("assets")}.${known.length ? ` Assets: ${plainList(known)}.` : " This deck has no assets."}`,
    next: close.length ? `did you mean ${code(`asset:${close[0]}`)}? Or ${add}.` : known.length ? `pick one of ${plainList(known.slice(0, 4))}, or ${add}.` : `${add}.`,
  };
};

const assetCycle: RuleText = (finding) => {
  const chainText = match(finding.message, /^Asset references form a cycle: (.+)\.$/)?.[1];
  const chain = chainText ? chainText.split(" → ").map(unquote) : [];
  const first = chain[0];
  if (!first || chain.length < 2) return undefined;
  const through = chain.slice(1, -1);
  const how = through.length ? ` through ${codeList(through)}` : "";
  return {
    message: `Asset ${code(first)} points back to itself${how}.`,
    next: "give one link a real source (an https:// address or embedded data) instead of an `asset:` reference.",
  };
};

const assetDrawing: RuleText = (finding) => {
  const found = match(finding.message, /^The (light|dark) drawing of asset (".*?") is not drawn\. ([\s\S]+)$/);
  if (!found) return undefined;
  return {
    message: `The ${found[1]} drawing of asset ${code(unquote(found[2]!))} cannot follow the deck's colors, so the asset's ${code("src")} is drawn. ${found[3]}`,
    next: `use scheme colors such as ${code("var(--accent1)")}, and only paths, rectangles and linear gradients.`,
  };
};

const embeddedDataInline: RuleText = (finding) => {
  const found = match(finding.message, /^(?:An|(\d+)) embedded files? \((\d+) characters\)/);
  if (!found) return undefined;
  const count = Number(found[1] ?? 1), size = Number(found[2]).toLocaleString("en-US");
  return {
    message: count === 1 ? `An embedded file (${size} characters) is written in the middle of the deck, where it is used.` : `${count} embedded files (${size} characters) are written in the middle of the deck, where they are used.`,
    next: `move ${count === 1 ? "it" : "them"} to ${code("assets")} at the end, and write ${code("asset:<id>")} in ${count === 1 ? "its" : "their"} place.`,
  };
};

const assetsNotLast: RuleText = () => ({
  message: `${code("assets")} stands before other parts of the deck.`,
  next: `move it to the end, so the slides come first.`,
});

const KIND_SINGULAR = (kind: string): string => KIND_WORDS[kind] ?? kind.replace(/s$/, "");

const catalogRecord: RuleText = (finding, context) => {
  const [root, group, kind, id] = finding.path.split("/").slice(1).map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~"));
  if (root !== "catalogs" || !kind || !id) return undefined;
  const inner = describeFinding({ ...finding, ruleId: "opf/schema" }, context);
  const registered = finding.scope === "context";
  const record = `${registered ? "The registered" : "The embedded"} ${KIND_SINGULAR(kind)} ${code(id)}`;
  void group;
  return {
    message: `${record} is invalid: ${inner.message.charAt(0).toLowerCase()}${inner.message.slice(1)}`,
    next: inner.next ?? `fix the record; references to it are reported too.`,
  };
};

/** The place inside a layout record a template finding is about: `regions[1].size`, or "the layout" for the record itself. */
function layoutSpot(finding: Finding): { id?: string; spot: string } {
  const parts = finding.path.split("/").slice(1).map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~"));
  if (parts[0] === "catalogs" && parts[2] === "layouts") return { id: parts[3], spot: dotted(parts.slice(4)) };
  return { spot: dotted(parts) };
}

const layoutTemplate: RuleText = (finding) => {
  const { id, spot } = layoutSpot(finding);
  const detail = finding.message.trim().replace(/\.$/, "");
  return {
    message: `The layout's region list is malformed${spot ? ` at ${code(spot)}` : ""}${id ? ` (layout ${code(id)})` : ""}: ${detail}.`,
    next: spot ? `correct ${code(spot)} as described; the layout is not used until it is valid.` : "correct the layout as described; it is not used until it is valid.",
  };
};

const layoutRegion: RuleText = (finding) => {
  const { id, spot } = layoutSpot(finding);
  const detail = finding.message.trim().replace(/\.$/, "");
  const reserved = match(detail, /^'(.+?)' is reserved and cannot name a body region \(reserved: (.+)\)$/);
  if (reserved) {
    return {
      message: `Region name ${code(reserved[1])} is reserved, so it can't name a body region${id ? ` of layout ${code(id)}` : ""}. Reserved names: ${reserved[2]}.`,
      next: `rename it, for example ${code(`${reserved[1]}-area`)}.`,
    };
  }
  const twice = match(detail, /^region name '(.+?)' is used twice/);
  if (twice) {
    return {
      message: `Region name ${code(twice[1])} is used twice; names are unique across the whole layout.`,
      next: `rename one of them (for example ${code(freshName(twice[1] as string))}).`,
    };
  }
  const badName = match(detail, /^'(.+?)' is not a region name/);
  if (badName) {
    const bad = badName[1] as string;
    return {
      message: `${code(bad)} is not a valid region name: use lowercase letters, digits and hyphens, starting with a letter.`,
      next: `rename it, for example ${code(bad.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^[^a-z]+|-+$/g, "") || "body")}.`,
    };
  }
  return {
    message: `A region of the layout is not valid${spot ? ` at ${code(spot)}` : ""}${id ? ` (layout ${code(id)})` : ""}: ${detail}.`,
    next: spot ? `correct ${code(spot)} as described.` : "correct the layout as described.",
  };
};

/** What the engine does when a reference does not resolve, per kind (core: layouts compose automatically, everything else uses the engine default). */
const FALLBACK = (kind: string): string => (kind === "layouts" ? "the slide is laid out automatically" : "the engine default is used");

const unresolvedReference: RuleText = (finding, _context, helpers) => {
  const found = match(finding.message, /^([A-Z][A-Za-z ]*?) '(.+?)' resolves nowhere/);
  const kind = finding.lookup?.[2] ?? "";
  const reference = found?.[2] ?? (() => {
    const value = helpers.valueAt(helpers.segments);
    return typeof value === "string" ? value : undefined;
  })();
  if (!reference) return undefined;
  if (kind === "layouts" && reference === "auto" && /removed layout 'auto'/.test(finding.message)) {
    return {
      message: `Layout ${code("auto")} was removed in OPF 0.35: a slide without ${code("layout")} composes automatically, which is what ${code("auto")} did.`,
      next: `delete the ${code("layout")} key (the fix does).`,
    };
  }
  const replaced = kind === "layouts" ? /removed layout '.+?' \(use '(.+?)'(?: with design\.title\.position '(.+?)')?\)/.exec(finding.message) : undefined;
  const renamed = replaced?.[1], position = replaced?.[2];
  if (renamed && position) {
    return {
      message: `Layout ${code(reference)} was removed in OPF 0.35: ${code(renamed)} with the title beside the body (${code(`design.title.position: "${position}"`)}) replaced it.`,
      next: `change the layout to ${code(renamed)} and set the slide's ${code("design.title.position")} to ${code(position)} (the fix does both).`,
    };
  }
  if (renamed) {
    return {
      message: `Layout ${code(reference)} was removed in OPF 0.35: ${code(renamed)} replaced it.`,
      next: `change the layout to ${code(renamed)} (the fix does).`,
    };
  }
  const noun = cap(KIND_SINGULAR(kind || (found?.[1] ?? "catalog record").toLowerCase()));
  const colon = reference.indexOf(":");
  const group = colon > 0 ? reference.slice(0, colon) : undefined;
  const bare = colon > 0 ? reference.slice(colon + 1) : reference;
  const embeddedIn = group ? [group] : ["custom", "default"];
  const embedded = kind && embeddedIn.some((name) => isRecord(helpers.valueAt(["catalogs", name, kind, bare])));
  const suggestions = (finding.suggestions ?? []).slice(0, 5).map((entry) => String(entry.value));
  if (embedded) {
    // OPF 0.35: an embedded copy of a built-in layout from before 0.35 carries the fix that takes the current record.
    const moved = (finding.fixes ?? []).some((fix) => fix.id === "move-title-keys");
    const current = (finding.fixes ?? []).some((fix) => fix.id === "use-current-record" || fix.id === "rename-layout");
    return {
      message: `${noun} ${code(reference)} is embedded, but the record is invalid.`,
      next: moved ? `move its title keys to the 0.38 form (the fix does, as do ${code("opf fix -i")} and ${code("opf embed -i")}).` : current ? `take the current record (the fix does, as do ${code("opf fix -i")} and ${code("opf embed -i")}).` : `fix the record named in the other problems, or remove the reference.`,
    };
  }
  const message =
    group && /declares no catalogs\./.test(finding.message)
      ? `${noun} ${code(reference)} uses catalog group ${code(group)}, which the deck does not declare, so ${FALLBACK(kind)}.`
      : `${noun} ${code(reference)} is not embedded or in a registered catalog, so ${FALLBACK(kind)}.`;
  const { close } = nearest(reference, suggestions);
  const remove = kind === "layouts" ? "remove the reference to let OPF pick" : "remove the reference";
  // Core suggests only near misses (check-document's nearMisses). With none, say where the ids are listed instead of guessing one.
  const listed = kind ? `${code("search_catalog")} and ${code(`opf catalog ${kind}`)} list the ${KIND_SINGULAR(kind)} ids` : "";
  return {
    message,
    next: close.length
      ? `did you mean ${code(close[0])}?`
      : suggestions.length
        ? `choose one of ${codeList(suggestions, 5, "or")}, embed the record under ${code("catalogs.custom")}, or ${remove}.`
        : kind === "layouts"
          ? `remove ${code("layout")} and the slide composes automatically from its content, or use a layout that exists (${listed}); a record of your own goes under ${code("catalogs.custom")}.`
          : listed
            ? `use a ${KIND_SINGULAR(kind)} that exists (${listed}), embed the record under ${code("catalogs.custom")}, or ${remove}.`
            : `embed the record under ${code("catalogs.custom")}, register the catalog that defines it, or ${remove}.`,
  };
};

const catalogRecordNotInSource: RuleText = (finding) => {
  const found = match(finding.message, /^Record ("(?:[^"\\]|\\.)*") is embedded under catalogs\.([^.]+)\.(\w+), but the catalog registered for (.+?) has no /);
  if (!found) return undefined;
  const id = unquote(found[1]);
  const group = found[2] as string;
  return {
    message: `${code(id)} says it comes from ${found[4]}, but that catalog has no such record. It is treated as your own.`,
    next: `move it to ${code("catalogs.custom")}${group === "default" ? "" : ` and drop the ${code(`${group}:`)} prefix from its references`}, or use an id that the catalog publishes.`,
  };
};

const unusedReference: RuleText = (finding, _context, helpers) => {
  const id = text(params(finding).id) ?? match(finding.message, /^reference '(.+?)' is never cited/)?.[1];
  if (!id) return undefined;
  void helpers;
  return {
    message: `Reference ${code(id)} is never cited.`,
    next: `cite it from a text, bullet or list item (${code(`cite: "${id}"`)}), or remove it.`,
  };
};

// LH-14: an icon that resolves nowhere: the reference as written and the nearest names core suggests.
const iconUnknown: RuleText = (finding, _context, helpers) => {
  const value = helpers.valueAt(helpers.segments);
  if (typeof value !== "string") return undefined;
  const near = (finding.suggestions ?? []).slice(0, 3).map((entry) => String(entry.value));
  const set = /^No icon set ([a-z][a-z0-9-]*) /.exec(finding.message)?.[1];
  return {
    message: set ? `Icon set ${code(set)} is not embedded or registered, so ${code(value)} is not drawn.` : `${code(value)} is not an icon of its set or of the deck's ${code("icons")}, so it is not drawn.`,
    next: near.length ? `did you mean ${near.map((name) => code(name)).join(" or ")}?` : `pick a name the set has (search_icons finds them by keyword), add it to the deck's ${code("icons")}, or remove the icon.`,
  };
};

const iconInvalid: RuleText = (finding, _context, helpers) => {
  const value = helpers.valueAt(helpers.segments);
  if (typeof value !== "string") return undefined;
  const why = /has (.+?); an icon draws only/.exec(finding.message)?.[1];
  return {
    message: why ? `The SVG of ${code(value)} has ${why}, so it is not drawn.` : `${code(value)} cannot be drawn as an icon.`,
    next: "keep only shapes in its SVG (paths, circles, rectangles, lines, polygons), with no script, link or raster, or remove the icon.",
  };
};

const unusedDataset: RuleText = (finding, _context, helpers) => {
  const id = helpers.segments.at(-1) ?? unquote(match(finding.message, /^Dataset ("(?:[^"\\]|\\.)*") is never referenced/)?.[1]);
  if (!id) return undefined;
  return {
    message: `Dataset ${code(id)} is not used by any chart or table.`,
    next: `point a chart or table at it with ${code(`data: { dataset: "${id}" }`)}, or remove it.`,
  };
};

const unknownBeat: RuleText = (finding, _context, helpers) => {
  const found = match(finding.message, /^Slide (\d+) names beat ("(?:[^"\\]|\\.)*"), which narrative ("(?:[^"\\]|\\.)*") does not define/);
  if (!found) return undefined;
  const beat = unquote(found[2]);
  const narrative = unquote(found[3]);
  const beats = (finding.suggestions ?? []).map((entry) => String(entry.value));
  const { close } = nearest(beat, beats);
  void helpers;
  return {
    message: `Slide ${found[1]} names beat ${code(beat)}, which narrative ${code(narrative)} does not define.${beats.length ? ` Its beats include ${plainList(beats.slice(0, 5))}.` : ""}`,
    next: close.length ? `did you mean ${code(close[0])}?` : beats.length ? `use one of ${codeList(beats, 5, "or")}, or remove ${code("beat")}.` : `use a beat the narrative defines, or remove ${code("beat")}.`,
  };
};

const extendsChain: RuleText = (finding) => {
  const found = match(finding.message, /^([A-Z][a-z ]*?) '(.+?)' builds on '(.+?)', (which|more than)/);
  if (!found) return undefined;
  const noun = found[1]!, id = found[2]!, base = found[3]!, own = id.replace(/^.*:/, "") === base;
  return found[4] === "which"
    ? { message: `${noun} ${code(id)} builds on ${code(base)}, which builds on it in turn.`, next: own ? `write ${code(`default:${base}`)} to build on the default record of that name, or name another record.` : `change ${code("extends")} to a record that does not build on this one, or remove it.` }
    : { message: `${noun} ${code(id)} builds on ${code(base)}, more than eight records in all.`, next: `build on a record nearer to the first one.` };
};

const commentTargetUnknown: RuleText = (finding) => {
  const found = match(finding.message, /^This comment is about the (block|slide) ("(?:[^"\\]|\\.)*"), which/);
  if (!found) return undefined;
  const kind = found[1]!, id = unquote(found[2]);
  const ids = (finding.suggestions ?? []).map((entry) => String(entry.value));
  return {
    message: `This comment is about the ${kind} ${code(id)}, which the document does not have.`,
    next: chooseNext(id, ids, `remove ${code(kind)} to make it a comment on the whole deck`),
  };
};

const slideThemeDimensions: RuleText = (finding) => {
  const { slideDimensions, deckDimensions } = params(finding);
  const nice = (value: unknown): string | undefined => {
    const found = /^([\d.]+)x([\d.]+) px$/.exec(String(value ?? ""));
    return found ? `${Math.round(Number(found[1]))}×${Math.round(Number(found[2]))} px` : undefined;
  };
  const slide = nice(slideDimensions);
  const deck = nice(deckDimensions);
  return {
    message: `This slide's theme sets another slide size${slide && deck ? ` (${slide}; the deck is ${deck})` : ""}, which is ignored: a deck has one size.`,
    next: `set ${code("design.dimensions")} on the deck, or give every slide's theme the same dimensions.`,
  };
};

// ------------------------------------------------------------------------------------------------ policy

const contract: RuleText = (finding, _context, helpers) => {
  const actual = helpers.valueAt(helpers.segments);
  const allowed = (finding.suggestions ?? []).filter((entry) => entry.origin === "contract").map((entry) => entry.value);
  const standard = match(finding.message, /^This value is outside the allowed values for (.+)\.$/);
  const label = helpers.segments.length ? fieldLabel(helpers.segments) : "the deck";
  const allowedWords = allowed.length ? plainList(allowed.map((value) => (typeof value === "string" ? value : JSON.stringify(value))), 6) : undefined;
  const message = standard
    ? `${cap(label)} is ${actual === undefined ? "missing or unset" : describeValue(actual)}, which this host's policy does not allow.${allowedWords ? ` Allowed: ${allowedWords}.` : ""}`
    : keep(finding.message);
  return {
    message,
    next: allowed.length ? chooseNext(actual, allowed.map((value) => (typeof value === "string" ? value : JSON.stringify(value)))) : helpAsNext(finding, "change it to an allowed value."),
  };
};

export const FORMAT_TEXT: Readonly<Record<string, RuleText>> = {
  "opf/json-syntax": jsonSyntax,
  "opf/duplicate-key": duplicateKey,
  "opf/schema": schemaPlain,
  "opf/reference-id-duplicate": referenceIdDuplicate,
  "opf/cite-unknown-reference": citeUnknownReference,
  "opf/slide-link-unknown": slideLinkUnknown,
  "opf/cite-unsupported-location": citeUnsupportedLocation,
  "opf/caption-unsupported-payload": captionUnsupportedPayload,
  "opf/image-option-unsupported-payload": imageOptionUnsupportedPayload,
  "opf/chip-unsupported-payload": chipUnsupportedPayload,
  "opf/image-placement-invalid": imagePlacementInvalid,
  "opf/align-unsupported-payload": alignUnsupportedPayload,
  "opf/run-align-ignored": runAlignIgnored,
  "opf/run-align-conflict": runAlignConflict,
  "opf/shape-option-unsupported-payload": shapeOptionUnsupportedPayload,
  "opf/text-option-unsupported-payload": textOptionUnsupportedPayload,
  "opf/shape-adjust-unknown": shapeAdjustUnknown,
  "opf/shape-adjust-range": shapeAdjustRange,
  "opf/surface-ignored": surfaceIgnored,
  "opf/shape-link-hidden": shapeLinkHidden,
  "opf/shape-path-units": shapePathUnits,
  "opf/shape-anchor-size-unit": shapeAnchorSizeUnit,
  "opf/shape-anchor-missing": shapeAnchorMissing,
  "opf/connector-end-missing": connectorEndMissing,
  "opf/layout-placeholder-group": layoutPlaceholderGroup,
  "opf/dataset-unknown": datasetUnknown,
  "opf/datasource-unknown": datasourceUnknown,
  "opf/dataset-field-unknown": datasetFieldUnknown,
  "opf/data-column-duplicate": dataColumnDuplicate,
  "opf/chart-mapping-unknown-column": chartMappingUnknownColumn,
  "opf/chart-stock-series": chartStockSeries,
  "opf/chart-reference-axis-unavailable": chartReferenceAxisUnavailable,
  "opf/chart-reference-unsupported-type": chartReferenceUnsupportedType,
  "opf/number-format-invalid": numberFormatInvalid,
  "opf/variable-invalid-value": variableInvalidValue,
  "opf/variable-unknown-builtin": variableUnknownBuiltin,
  "opf/chart-highlight-unknown-name": chartHighlightUnknownName,
  "opf/diagram-highlight-unknown-name": diagramHighlightUnknownName,
  "opf/table-highlight-unknown-name": tableHighlightUnknownName,
  "opf/table-color-scale-unknown-column": tableColorScaleUnknownColumn,
  "opf/variable-format": variableFormat,
  "opf/variable-formula": variableFormula,
  "opf/variable-formula-result": variableFormulaResult,
  "opf/variable-unfilled": variableUnfilled,
  "opf/run-color-unrecognized": runColorUnrecognized,
  "opf/numbering-start-ignored": numberingStartIgnored,
  "opf/anchor-ignored": anchorIgnored,
  "opf/distribute-ignored": distributeIgnored,
  "opf/tracks-ignored": tracksIgnored,
  "opf/slide-size-out-of-range": slideSizeOutOfRange,
  "opf/newer-version": newerVersion,
  "opf/unsupported-version": unsupportedVersion,
  "opf/undeclared-catalog": undeclaredCatalog,
  "opf/asset-reference": assetReference,
  "opf/asset-cycle": assetCycle,
  "opf/asset-drawing": assetDrawing,
  "opf/embedded-data-inline": embeddedDataInline,
  "opf/assets-not-last": assetsNotLast,
  "opf/catalog-record": catalogRecord,
  "opf/layout-template": layoutTemplate,
  "opf/layout-region": layoutRegion,
  "opf/unresolved-reference": unresolvedReference,
  "opf/catalog-record-not-in-source": catalogRecordNotInSource,
  "opf/unused-reference": unusedReference,
  "opf/unused-dataset": unusedDataset,
  "opf/chip-unused": chipUnused,
  "opf/icon-unknown": iconUnknown,
  "opf/icon-invalid": iconInvalid,
  "opf/unknown-beat": unknownBeat,
  "opf/comment-target-unknown": commentTargetUnknown,
  "opf/extends-chain": extendsChain,
  "opf/slide-theme-dimensions": slideThemeDimensions,
  "opf/variable-unknown": variableUnknown,
  "opf/variable-unknown-value": variableUnknownValue,
  "opf/variable-unused": variableUnused,
  "opf/variable-translation-duplicate": variableTranslationDuplicate,
  "opf/variable-translation-unused": variableTranslationUnused,
  "opf/variable-reference-unknown": variableReferenceUnknown,
  "opf/contract": contract,
};
