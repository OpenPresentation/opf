// RR-06: design-level options without opening All properties. Every option is one validated
// patch, one undo step, the right scope (deck or slide), and the preview and the PPTX export
// follow the document.
import assert from "node:assert/strict";
import { schemas, validate } from "@openpresentation/opf";
import { toSvg } from "@openpresentation/opf-render/svg";
import * as pptx from "@openpresentation/opf-pptx";
import { resolveSlideContext } from "@openpresentation/opf";
import { gallery as defaultCatalog } from "@openpresentation/gallery";
import { createEditorSession } from "../dist/index.js";
import { switchDimension } from "../dist/switches.js";
import {
  DESIGN_OPTIONS,
  HEADER_FOOTER_ZONES,
  LOGO_BACKGROUNDS,
  LOGO_SHAPES,
  ZONE_FIELDS,
  ZONE_VALUES,
  designWarnings,
  getDesignOption,
  headerFooterState,
  insertZoneLogo,
  insertZoneValue,
  listOrganizations,
  logoReference,
  parseLogoReference,
  prepareDesignOption,
  prepareOrganizationLogo,
  prepareZoneLogo,
  prepareZoneValue,
  readHeaderFooterZone,
  readLogoChoice,
  readOrganizationLogo,
  setDesignOption,
  setHeaderFooterZone,
  setOrganizationLogo,
} from "../dist/design-options.js";

const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP0cAAAAASUVORK5CYII=";
const deck = () => ({
  name: "Design options fixture",
  design: { theme: "night", fontScheme: "aptos", colorScheme: "cool-horizon" },
  organization: { id: "acme", name: "Acme" },
  assets: { logo: PIXEL, mark: PIXEL, photo: PIXEL },
  slides: [
    { id: "cover", layout: "cover", title: "Quarterly review", subtitle: "Design options" },
    { id: "list", title: "List", list: ["First point", "Second point", "Third point"] },
    { id: "data", title: "Data", blocks: [{ chart: { type: "column", data: { columns: ["Q", "V"], rows: [["Q1", 12], ["Q2", 18]] } } }, { text: "Supporting text" }] },
  ],
});
const catalogs = [defaultCatalog];
const session = (presentation = deck()) => createEditorSession(presentation, { rejectInvalid: true, catalogs });
const svg = (presentation, slideIndex = 0) => toSvg(presentation, slideIndex + 1, { catalogs });

// The descriptor list is the documented set, and every enum matches the installed schema.
{
  assert.deepEqual(
    DESIGN_OPTIONS.map((option) => option.id),
    ["title.align", "title.position", "title.width", "title.hidden", "title.fontSize", "title.rule", "titleSlide.title.align", "titleSlide.title.fontSize", "titleSlide.title.rule", "subtitle.align", "subtitle.fontSize", "align", "list.bullet", "list.nodeStyle", "timeline.style", "timeline.marker", "timeline.bleed", "surface", "image.fit", "image.radius", "accentFont", "logo", "watermark", "decoration"],
  );
  const design = schemas.presentation.$defs.Design.properties;
  // OPF 0.38: a style object's field (`title.align`) follows its definition (TitleStyle, SubtitleStyle).
  const fieldSchema = (id) => {
    if (!id.includes(".")) return design[id];
    const owner = id.slice(0, id.lastIndexOf(".")), field = id.slice(id.lastIndexOf(".") + 1);
    const definition = { title: "TitleStyle", subtitle: "SubtitleStyle", "titleSlide.title": "TitleSlideTitleStyle", "titleSlide.subtitle": "SubtitleStyle", list: "DesignList", timeline: "DesignTimeline", image: "DesignImage" }[owner];
    const property = schemas.presentation.$defs[definition].properties[field];
    // A field that names a definition (position: TitlePosition) follows it.
    return property.$ref ? schemas.presentation.$defs[property.$ref.split("/").at(-1)] : property;
  };
  // A property that references a definition (FR-12: ListBullet, a type or a styling object) offers the values of its string branch.
  const enumOf = (property) => {
    const resolved = property.$ref ? schemas.presentation.$defs[property.$ref.split("/").pop()] : property;
    return resolved.enum ?? resolved.oneOf?.find((branch) => branch.enum)?.enum;
  };
  for (const option of DESIGN_OPTIONS.filter((entry) => entry.type === "enum")) assert.deepEqual([...option.values], enumOf(fieldSchema(option.id)), `${option.id} values follow the schema`);
  for (const option of DESIGN_OPTIONS.filter((entry) => entry.type === "number")) assert.deepEqual([option.min, option.max], [fieldSchema(option.id).minimum, fieldSchema(option.id).maximum], option.id);
  // FR-19: the size options' keywords and their largest number are the schema's.
  for (const size of DESIGN_OPTIONS.filter((entry) => entry.type === "size")) {
    assert.deepEqual([...size.values], fieldSchema(size.id).oneOf[0].enum, size.id);
    assert.equal(size.max, fieldSchema(size.id).oneOf[1].maximum, size.id);
  }
  assert.deepEqual([...LOGO_SHAPES], Object.keys(schemas.presentation.$defs.OrganizationLogo.properties), "logo shapes follow the schema");
  assert.deepEqual([...LOGO_BACKGROUNDS], ["both", "onLight", "onDark"]);
  assert.equal(schemas.presentation.$defs.LogoSet, undefined, "the 12-field LogoSet is gone");
  assert.deepEqual([...HEADER_FOOTER_ZONES], ["start", "center", "end"]);
  // FA-31: the zone fields are the schema's (generated values are variables in `text`, not fields).
  assert.deepEqual([...ZONE_FIELDS].sort(), Object.keys(schemas.presentation.$defs.HeaderFooterItem.properties).sort(), "zone fields follow the schema");
  assert.deepEqual(ZONE_VALUES.map((value) => value.token), ["{{slide.number}}", "{{deck.slideCount}}", "{{slide.section}}", "{{organization.name}}", "{{speaker.name}}", "{{deck.name}}"]);
  assert.deepEqual(ZONE_VALUES.map((value) => value.label), ["Slide number", "Slide count", "Section", "Organization", "Speaker", "Deck name"]);
}

// Each option: patch, scope, one undo step, preview, and export.
const cases = [
  { option: "title.align", value: "end", slide: 0, patch: { op: "add", path: "/design/title", value: { align: "end" } }, preview: true },
  { option: "align", value: "center", slide: 1, patch: { op: "add", path: "/design/align", value: "center" } },
  // OPF 0.35: the title beside the body, in the start column; the list slide (automatic composition) draws it there.
  { option: "title.position", value: "start", slide: 1, patch: { op: "add", path: "/design/title", value: { position: "start" } }, preview: true },
  // The line above or below a title (opf#1722), on every title or on title slides only.
  { option: "title.rule", value: "below", slide: 1, patch: { op: "add", path: "/design/title", value: { rule: "below" } }, preview: true },
  { option: "titleSlide.title.rule", value: "below", slide: 0, patch: { op: "add", path: "/design/titleSlide", value: { title: { rule: "below" } } }, preview: true },
  { option: "surface", value: "card", slide: 1, patch: { op: "add", path: "/design/surface", value: "card" }, preview: true },
  { option: "accentFont", value: "Georgia", slide: 0, patch: { op: "replace", path: "/design/fontScheme", value: { id: "aptos", accent: "Georgia" } } },
  // RR-71: design.logo picks the organization and shape that covers, sections and bullets draw; the organization has the logo.
  { option: "logo", value: "var:organization.logo.icon", slide: 0, setup: (editor) => setOrganizationLogo(editor, "all", "asset:logo"), patch: { op: "add", path: "/design/logo", value: "var:organization.logo.icon" } },
  { option: "watermark", value: { src: "asset:mark", opacity: 0.1 }, slide: 1, patch: { op: "add", path: "/design/watermark", value: { src: "asset:mark", opacity: 0.1 } }, preview: true },
  { option: "image.fit", value: "contain", slide: 2, patch: { op: "add", path: "/design/image", value: { fit: "contain" } } },
  // list.bullet "image" needs a logo to draw; the fixture gives the organization one first.
  { option: "list.bullet", value: "image", slide: 1, setup: (editor) => setOrganizationLogo(editor, "all", "asset:logo"), patch: { op: "add", path: "/design/list", value: { bullet: "image" } }, preview: true },
  // list.bullet "none" draws no marker and no indent (label-and-description lists) and needs no logo.
  { option: "list.bullet", value: "none", slide: 1, patch: { op: "add", path: "/design/list", value: { bullet: "none" } }, preview: true },
  // OPF 0.40: the look of the shapes a list is drawn as in a diagram layout.
  { option: "timeline.style", value: "stems", slide: 1, patch: { op: "add", path: "/design/timeline", value: { style: "stems" } } },
  { option: "timeline.marker", value: "badge", slide: 1, patch: { op: "add", path: "/design/timeline", value: { marker: "badge" } } },
  { option: "timeline.bleed", value: true, slide: 1, patch: { op: "add", path: "/design/timeline", value: { bleed: true } } },
  { option: "list.nodeStyle", value: "pale", slide: 1, patch: { op: "add", path: "/design/list", value: { nodeStyle: "pale" } } },
];
for (const entry of cases) {
  const editor = session();
  entry.setup?.(editor);
  const baseline = editor.snapshot().undoDepth;
  const original = editor.presentation;
  const before = svg(original, entry.slide);
  const events = [];
  editor.subscribe((event) => events.push(event));

  const change = setDesignOption(editor, entry.option, entry.value);
  assert.equal(change.changed, true, entry.option);
  assert.deepEqual(change.patches, [entry.patch], `${entry.option} patch`);
  assert.equal(change.scope, "deck");
  assert.equal(editor.validation.valid, true, `${entry.option} valid`);
  assert.equal(validate(editor.presentation, { only: ["format"] }).valid, true);
  assert.equal(editor.snapshot().undoDepth, baseline + 1, `${entry.option} is one undo step`);
  assert.equal(events.length, 1);
  assert.equal(events[0].meta.source, "design-option");
  assert.equal(events[0].meta.option, entry.option);
  // prepareDesignOption is the same patch without a session and does not touch its input.
  const prepared = prepareDesignOption(original, entry.option, entry.value);
  assert.deepEqual(prepared.patches, change.patches);
  assert.deepEqual(prepared.presentation, editor.presentation);
  assert.deepEqual(original, entry.setup ? original : deck());
  // Preview and export follow the document.
  const switched = editor.presentation;
  if (entry.preview) assert.notEqual(svg(switched, entry.slide), before, `${entry.option}: the preview changes`);
  const bytes = await pptx.toPptx(structuredClone(switched), { strictAssets: true, catalogs });
  assert.ok(bytes.byteLength > 0, `${entry.option}: exports after the change`);
  // Undo and redo.
  assert.deepEqual(editor.undo().presentation, original, `${entry.option} undo`);
  assert.equal(svg(editor.presentation, entry.slide), before, `${entry.option}: undo restores the preview`);
  assert.deepEqual(editor.redo().presentation, switched, `${entry.option} redo`);
  // The same value again commits nothing.
  const repeat = setDesignOption(editor, entry.option, entry.value);
  assert.equal(repeat.changed, false, `${entry.option} repeat`);
  assert.equal(editor.snapshot().undoDepth, baseline + 1);
  // getDesignOption reads it back.
  const read = getDesignOption(editor.presentation, entry.option);
  assert.notEqual(read.value, undefined, `${entry.option} reads back`);
  assert.equal(read.scope, "deck");
}

// OPF 0.15: the default image fit of a slide is drawn by the renderer; the slide image and image fill are gone.
{
  const presentation = deck();
  presentation.slides[2].blocks[1] = { image: "asset:photo" };
  const editor = session(presentation);
  const before = svg(editor.presentation, 2);
  // A slide with no layout gives its one picture among other blocks a cover-cropped track (LH-80), so contain, which keeps it whole in
  // the flow, is the fit that changes the preview.
  setDesignOption(editor, "image.fit", "contain", { slideIndex: 2 });
  assert.equal(editor.get("slides.2.design.image.fit"), "contain");
  assert.notEqual(svg(editor.presentation, 2), before, "image.fit: the preview changes");
}

// Slide scope writes the slide, never the deck; null removes it so the deck value shows again.
{
  const editor = session();
  setDesignOption(editor, "title.align", "center");
  const change = setDesignOption(editor, "title.align", "start", { slideIndex: 1 });
  assert.deepEqual(change.patches, [{ op: "add", path: "/slides/1/design", value: { title: { align: "start" } } }]);
  assert.equal(change.scope, "slide");
  assert.deepEqual(getDesignOption(editor.presentation, "title.align", { slideIndex: 1 }), { value: "start", scope: "slide", inherited: false });
  assert.deepEqual(getDesignOption(editor.presentation, "title.align", { slideIndex: 0 }), { value: "center", scope: "deck", inherited: true });
  setDesignOption(editor, "title.align", "end", { slideIndex: 0 });
  assert.notEqual(svg(editor.presentation, 0), svg(session(deck()).presentation, 0), "a slide alignment changes that slide");
  assert.equal(svg(editor.presentation, 2), svg(session(Object.assign(deck(), { design: { ...deck().design, title: { align: "center" } } })).presentation, 2));
  editor.undo();
  setDesignOption(editor, "title.align", null, { slideIndex: 1 });
  assert.equal(editor.get("slides.1.design.title"), undefined);
  // A deck change reports the slides that hide it, and can clear them in the same transaction.
  setDesignOption(editor, "title.align", "end", { slideIndex: 2 });
  const shadowed = setDesignOption(editor, "title.align", "start");
  assert.deepEqual(shadowed.shadowed, [2]);
  const depth = editor.snapshot().undoDepth;
  const cleared = setDesignOption(editor, "title.align", "end", { clearSlideOverrides: true });
  assert.deepEqual(cleared.patches.map((patch) => patch.op), ["replace", "remove"]);
  assert.deepEqual(cleared.shadowed, []);
  assert.equal(editor.snapshot().undoDepth, depth + 1);
  assert.throws(() => setDesignOption(editor, "organizationLogo", "asset:logo"), (error) => error.code === "unknown-design-option", "the organization logo is edited with setOrganizationLogo");
  assert.throws(() => setDesignOption(editor, "title.align", "start", { slideIndex: 9 }), (error) => error.code === "slide-index-out-of-range");
}

// OPF 0.35 design.title.position: a slide's own value moves only that slide's title beside its body; the cover keeps its centered title.
{
  const editor = session();
  const cover = svg(editor.presentation, 0), list = svg(editor.presentation, 1), data = svg(editor.presentation, 2);
  const change = setDesignOption(editor, "title.position", "start", { slideIndex: 2 });
  assert.deepEqual(change.patches, [{ op: "add", path: "/slides/2/design", value: { title: { position: "start" } } }]);
  assert.deepEqual(getDesignOption(editor.presentation, "title.position", { slideIndex: 2 }), { value: "start", scope: "slide", inherited: false });
  assert.notEqual(svg(editor.presentation, 2), data, "the slide's title moves beside its body");
  assert.equal(svg(editor.presentation, 1), list, "another slide keeps its title on top");
  setDesignOption(editor, "title.position", "start");
  assert.equal(svg(editor.presentation, 0), cover, "a cover (no body) keeps its centered title");
  assert.notEqual(svg(editor.presentation, 1), list);
  setDesignOption(editor, "title.position", "top", { slideIndex: 1 });
  assert.equal(svg(editor.presentation, 1), list, "top on the slide wins over the deck's start");
  assert.throws(() => setDesignOption(editor, "title.position", "left"), (error) => error.code === "invalid-design-value");
}

// OPF 0.40: image.radius takes a corner in slide pixels, beside the fit.
{
  const editor = session();
  setDesignOption(editor, "image.fit", "contain");
  setDesignOption(editor, "image.radius", 16);
  assert.deepEqual(editor.presentation.design.image, { fit: "contain", radius: 16 });
  for (const bad of [-1, 201, "16", NaN]) assert.throws(() => setDesignOption(editor, "image.radius", bad), (error) => error.code === "invalid-design-value", String(bad));
  assert.deepEqual(getDesignOption(editor.presentation, "image.radius", { slideIndex: 0 }), { value: 16, scope: "deck", inherited: true });
  setDesignOption(editor, "image.radius", null);
  assert.deepEqual(editor.presentation.design.image, { fit: "contain" });
}

// OPF 0.40: title.width takes a share in its range, title.hidden true or false, each beside the title's other fields.
{
  const editor = session();
  setDesignOption(editor, "title.position", "start", { slideIndex: 2 });
  setDesignOption(editor, "title.width", 0.28, { slideIndex: 2 });
  assert.deepEqual(editor.presentation.slides[2].design.title, { position: "start", width: 0.28 });
  for (const bad of [0.1, 0.7, "0.28", NaN]) assert.throws(() => setDesignOption(editor, "title.width", bad), (error) => error.code === "invalid-design-value", String(bad));
  setDesignOption(editor, "title.width", null, { slideIndex: 2 });
  setDesignOption(editor, "title.position", "bottom", { slideIndex: 2 });
  assert.deepEqual(editor.presentation.slides[2].design.title, { position: "bottom" });
  setDesignOption(editor, "title.hidden", true);
  assert.deepEqual(getDesignOption(editor.presentation, "title.hidden", { slideIndex: 2 }), { value: true, scope: "deck", inherited: true });
  setDesignOption(editor, "title.hidden", false, { slideIndex: 2 });
  assert.deepEqual(editor.presentation.slides[2].design.title, { position: "bottom", hidden: false });
  setDesignOption(editor, "title.hidden", null, { slideIndex: 2 });
  assert.deepEqual(editor.presentation.slides[2].design.title, { position: "bottom" });
  assert.throws(() => setDesignOption(editor, "title.hidden", "yes"), (error) => error.code === "invalid-design-value");
}

// FR-19, OPF 0.38 title.fontSize and titleSlide.title.fontSize: auto or points, per deck or slide; one field of its object is written, and
// bad values are refused.
{
  const editor = session();
  const data = svg(editor.presentation, 2);
  const change = setDesignOption(editor, "title.fontSize", 40, { slideIndex: 2 });
  assert.deepEqual(change.patches, [{ op: "add", path: "/slides/2/design", value: { title: { fontSize: 40 } } }]);
  assert.deepEqual(getDesignOption(editor.presentation, "title.fontSize", { slideIndex: 2 }), { value: 40, scope: "slide", inherited: false });
  assert.notEqual(svg(editor.presentation, 2), data, "the slide's title is drawn at 40 pt");
  // A second field joins the object; removing one keeps the other.
  setDesignOption(editor, "title.align", "center", { slideIndex: 2 });
  assert.deepEqual(editor.get("slides.2.design.title"), { fontSize: 40, align: "center" });
  setDesignOption(editor, "title.align", null, { slideIndex: 2 });
  assert.deepEqual(editor.get("slides.2.design.title"), { fontSize: 40 });
  setDesignOption(editor, "titleSlide.title.fontSize", 60);
  assert.deepEqual(editor.get("design.titleSlide"), { title: { fontSize: 60 } });
  assert.deepEqual(getDesignOption(editor.presentation, "titleSlide.title.fontSize", { slideIndex: 1 }), { value: 60, scope: "deck", inherited: true });
  setDesignOption(editor, "title.fontSize", null, { slideIndex: 2 });
  assert.equal(editor.get("slides.2.design.title"), undefined, "removing the last field removes the object");
  assert.equal(svg(editor.presentation, 2), data, "design.titleSlide keeps a slide on a supporting layout at its automatic title");
  for (const bad of ["large", "display", 0, -4, 4001, "60"]) assert.throws(() => setDesignOption(editor, "title.fontSize", bad), (error) => error.code === "invalid-design-value", String(bad));
}

// Validation: bad values never reach the document.
{
  const editor = session();
  const bad = [
    ["title.align", "middle", "invalid-design-value"],
    ["surface", "yes", "invalid-design-value"],
    ["accentFont", "  ", "invalid-design-value"],
    ["watermark", { src: "asset:mark", opacity: 2 }, "invalid-design-value"],
    ["watermark", { src: "asset:mark", opacity: -1 }, "invalid-design-value"],
    ["image.fit", "crop", "invalid-design-value"],
    ["slideImage", "asset:photo", "unknown-design-option"],
    ["logo", 4, "invalid-design-value"],
    ["logo", "asset:logo", "invalid-design-value"],
    ["logo", "var:organization.logo.banner", "invalid-design-value"],
    ["logo", { shape: "huge" }, "invalid-design-value"],
    ["logo", "var:organization.zz.logo", "unknown-organization"],
    ["nope", "x", "unknown-design-option"],
  ];
  for (const [option, value, code] of bad) assert.throws(() => setDesignOption(editor, option, value), (error) => error.code === code, `${option} ${JSON.stringify(value)}`);
  assert.throws(() => setDesignOption(editor, "title.align"), (error) => error.code === "invalid-design-value");
  assert.equal(editor.snapshot().undoDepth, 0);
  assert.deepEqual(editor.presentation, deck());
  assert.throws(() => setDesignOption({}, "title.align", "start"), (error) => error.code === "invalid-editor");
  // The organization logo needs an organization.
  const none = createEditorSession({ slides: [{ title: "x", text: "y" }] });
  assert.throws(() => setOrganizationLogo(none, "all", "asset:logo"), (error) => error.code === "missing-owner");
}

// Accent font: object-form font scheme overrides, collapsing back to the bare id.
{
  // The accent font reaches the resolved fonts and the export names it (the FF-08 typeface check).
  {
    // The accent font draws the cover tag.
    const editor = session({ ...deck(), slides: [{ id: "cover", title: "Quarterly review", tag: "New", subtitle: "Design options" }] });
    setDesignOption(editor, "accentFont", "Georgia");
    const fonts = resolveSlideContext(editor.presentation, 0, { catalogs }).options.fontFamilies;
    assert.equal(fonts.accent, "Georgia");
    const bytes = await pptx.toPptx(structuredClone(editor.presentation), { strictAssets: true, catalogs });
    const result = pptx.checkTypefaces(bytes, { families: Object.values(fonts), monospace: [fonts.code] });
    assert.deepEqual(result.violations, [], "the export names only the chosen fonts");
    assert.ok(result.fontsUsed.includes("Georgia"), "the export uses the accent font");
  }
  const editor = session();
  setDesignOption(editor, "accentFont", "Georgia");
  assert.deepEqual(editor.get("design.fontScheme"), { id: "aptos", accent: "Georgia" });
  assert.deepEqual(getDesignOption(editor.presentation, "accentFont"), { value: "Georgia", scope: "deck", inherited: false });
  setDesignOption(editor, "accentFont", "Lora");
  assert.equal(editor.get("design.fontScheme.accent"), "Lora");
  setDesignOption(editor, "accentFont", null);
  assert.equal(editor.get("design.fontScheme"), "aptos", "a lone id collapses to the string form");
  // A slide inherits the deck's scheme and adds its own accent.
  const slide = setDesignOption(editor, "accentFont", "Georgia", { slideIndex: 1 });
  assert.deepEqual(slide.patches, [{ op: "add", path: "/slides/1/design", value: { fontScheme: { id: "aptos", accent: "Georgia" } } }]);
  assert.deepEqual(getDesignOption(editor.presentation, "accentFont", { slideIndex: 1 }), { value: "Georgia", scope: "slide", inherited: false });
}

// Watermark and slide image merge into the existing object; null fields remove; false suppresses.
{
  const editor = session();
  setDesignOption(editor, "watermark", "asset:mark");
  assert.equal(editor.get("design.watermark"), "asset:mark", "a source alone stays a bare source");
  setDesignOption(editor, "watermark", { opacity: 0.25 });
  assert.deepEqual(editor.get("design.watermark"), { src: "asset:mark", opacity: 0.25 });
  setDesignOption(editor, "watermark", { src: "asset:logo" });
  assert.deepEqual(editor.get("design.watermark"), { src: "asset:logo", opacity: 0.25 });
  setDesignOption(editor, "watermark", "none", { slideIndex: 1 });
  assert.equal(editor.get("slides.1.design.watermark"), "none", "a slide can suppress the inherited watermark");
  setDesignOption(editor, "watermark", null);
  assert.equal(editor.get("design.watermark"), undefined);
}

// RR-71: logos live on the organization. One image sets every shape; a shape has its own image, optionally one per background.
{
  const editor = session();
  assert.deepEqual(listOrganizations(editor.presentation), [{ index: 0, id: "acme", name: "Acme", primary: true, hasLogo: false }]);
  assert.deepEqual(readOrganizationLogo(editor.presentation).shapes, {});
  // One image serves every shape: the bare asset.
  const all = setOrganizationLogo(editor, "all", "asset:logo");
  assert.deepEqual(all.patches, [{ op: "add", path: "/organization/logo", value: "asset:logo" }]);
  assert.equal(all.option, "organizationLogo");
  assert.equal(readOrganizationLogo(editor.presentation).all, "asset:logo");
  assert.equal(setOrganizationLogo(editor, "all", "asset:logo").changed, false, "the same image again changes nothing");
  // Setting a shape keeps the bare image as the full logo.
  const icon = setOrganizationLogo(editor, "icon", "asset:mark");
  assert.deepEqual(icon.patches, [{ op: "replace", path: "/organization/logo", value: { full: "asset:logo", icon: "asset:mark" } }]);
  assert.deepEqual(readOrganizationLogo(editor.presentation), { organization: { index: 0, id: "acme", name: "Acme", primary: true, hasLogo: true }, shapes: { full: { both: "asset:logo" }, icon: { both: "asset:mark" } } });
  // A background splits the shape; the other background keeps what the shape had.
  setOrganizationLogo(editor, "icon", "asset:photo", { background: "onDark" });
  assert.deepEqual(editor.get("organization.logo.icon"), { onLight: "asset:mark", onDark: "asset:photo" });
  assert.deepEqual(readOrganizationLogo(editor.presentation).shapes.icon, { onLight: "asset:mark", onDark: "asset:photo" });
  setOrganizationLogo(editor, "wordmark", { src: "asset:mark", alt: "Acme wordmark" }, { background: "onLight" });
  assert.deepEqual(editor.get("organization.logo.wordmark"), { onLight: { src: "asset:mark", alt: "Acme wordmark" } }, "a lone background is kept as written");
  // Clearing one background leaves the other; clearing both removes the shape; both = one image replaces the split.
  setOrganizationLogo(editor, "icon", null, { background: "onLight" });
  assert.deepEqual(editor.get("organization.logo.icon"), { onDark: "asset:photo" });
  setOrganizationLogo(editor, "icon", "asset:mark");
  assert.equal(editor.get("organization.logo.icon"), "asset:mark");
  setOrganizationLogo(editor, "wordmark", null);
  assert.equal(editor.get("organization.logo.wordmark"), undefined);
  // The last shape that is a plain full image collapses back to the bare image; clearing everything removes the logo.
  setOrganizationLogo(editor, "icon", null);
  assert.equal(editor.get("organization.logo"), "asset:logo");
  setOrganizationLogo(editor, "all", null);
  assert.equal(editor.get("organization.logo"), undefined);
  assert.equal(setOrganizationLogo(editor, "all", null).changed, false);
  assert.deepEqual(editor.presentation, deck(), "nothing else changed");
  // Every edit is one undo step, validated, and prepared without a session.
  const depth = editor.snapshot().undoDepth;
  setOrganizationLogo(editor, "full", "asset:logo", { background: "onLight" });
  setOrganizationLogo(editor, "full", "asset:mark", { background: "onDark" });
  assert.equal(editor.snapshot().undoDepth, depth + 2);
  assert.equal(editor.validation.valid, true);
  assert.deepEqual(prepareOrganizationLogo(editor.presentation, "full", "asset:photo").presentation.organization.logo, "asset:photo", "a lone plain full collapses to the bare image");
  editor.undo();
  assert.deepEqual(editor.get("organization.logo"), { full: { onLight: "asset:logo" } });
  editor.undo();
  assert.equal(editor.get("organization.logo"), undefined);
  // Refusals change nothing.
  const before = JSON.stringify(editor.presentation);
  for (const [args, code] of [
    [["huge", "asset:logo"], "invalid-design-value"],
    [["icon", "asset:logo", { background: "dark" }], "invalid-design-value"],
    [["all", "asset:logo", { background: "onLight" }], "invalid-design-value"],
    [["icon", "  "], "invalid-design-value"],
    [["icon", 5], "invalid-design-value"],
    [["icon", "asset:logo", { organization: "nobody" }], "unknown-organization"],
    [["icon", "asset:logo", { organization: 4 }], "unknown-organization"],
  ])
    assert.throws(() => setOrganizationLogo(editor, ...args), (error) => error.code === code, JSON.stringify(args));
  assert.equal(JSON.stringify(editor.presentation), before);
  // An uploaded or typed source is trimmed.
  setOrganizationLogo(editor, "all", "  asset:logo  ");
  assert.equal(editor.get("organization.logo"), "asset:logo");
}

// Several organizations: the primary one by default (role primary, else the first), another by id or index.
{
  const organization = [{ id: "beta", name: "Beta", logo: "asset:photo" }, { id: "acme", name: "Acme", role: "primary" }];
  const editor = session({ ...deck(), organization });
  assert.deepEqual(listOrganizations(editor.presentation).map((entry) => [entry.index, entry.id, entry.primary, entry.hasLogo]), [[0, "beta", false, true], [1, "acme", true, false]]);
  assert.equal(readOrganizationLogo(editor.presentation).organization.id, "acme", "the primary organization by default");
  assert.equal(setOrganizationLogo(editor, "all", "asset:logo").patches[0].path, "/organization/1/logo");
  assert.equal(setOrganizationLogo(editor, "icon", "asset:mark", { organization: "beta" }).patches[0].path, "/organization/0/logo");
  assert.deepEqual(editor.get("organization.0.logo"), { full: "asset:photo", icon: "asset:mark" });
  assert.equal(setOrganizationLogo(editor, "all", "asset:mark", { organization: 0 }).patches[0].path, "/organization/0/logo", "an organization by index");
  assert.equal(readOrganizationLogo(editor.presentation, { organization: "beta" }).all, "asset:mark");
  assert.equal(readOrganizationLogo(session().presentation, {}).organization.id, "acme");
  assert.equal(readOrganizationLogo({ slides: [] }), null, "no organization, nothing to read");
  // Without a role the first organization is primary; a single organization may have no id.
  assert.equal(listOrganizations({ organization: [{ id: "a", name: "A" }, { id: "b", name: "B" }] }).find((entry) => entry.primary).index, 0);
  assert.deepEqual(listOrganizations({ organization: { name: "Solo" } }), [{ index: 0, name: "Solo", primary: true, hasLogo: false }]);
}

// RR-71: design.logo picks the organization and shape that covers, sections and picture bullets draw, or none.
{
  const organization = [
    { id: "acme", name: "Acme", role: "primary", logo: { full: { onLight: "asset:logo", onDark: "asset:mark" }, icon: "asset:mark" } },
    { id: "beta", name: "Beta", logo: "asset:photo" },
    { id: "gamma", name: "Gamma" },
  ];
  // Three cover slides on a light background (only covers and sections draw the logo), so the onLight artwork is the one drawn.
  const covers = ["One", "Two", "Three"].map((title) => ({ layout: "cover", title, subtitle: "Cover", design: { background: "#ffffff" } }));
  const editor = session({ ...deck(), organization, slides: covers });
  const drawn = (index = 0) => editor.composeSlide(index).logo;
  assert.deepEqual(readLogoChoice(editor.presentation), { mode: "primary", value: undefined, scope: "default", inherited: false });
  assert.equal(drawn().reference, "var:organization.logo", "the primary organization's full logo");
  assert.equal(drawn().source, "asset:logo");
  // A specific organization writes the var: string.
  const beta = setDesignOption(editor, "logo", { organization: "beta" });
  assert.deepEqual(beta.patches, [{ op: "add", path: "/design/logo", value: "var:organization.beta.logo" }]);
  assert.deepEqual(readLogoChoice(editor.presentation), { mode: "reference", organization: "beta", value: "var:organization.beta.logo", scope: "deck", inherited: false });
  assert.equal(drawn().reference, "var:organization.beta.logo");
  assert.equal(drawn().source, "asset:photo");
  // A shape: with an organization, or the primary organization's.
  setDesignOption(editor, "logo", { organization: "acme", shape: "icon" });
  assert.equal(editor.get("design.logo"), "var:organization.acme.logo.icon");
  setDesignOption(editor, "logo", { shape: "wordmark" });
  assert.equal(editor.get("design.logo"), "var:organization.logo.wordmark");
  assert.deepEqual(readLogoChoice(editor.presentation), { mode: "reference", shape: "wordmark", value: "var:organization.logo.wordmark", scope: "deck", inherited: false });
  assert.equal(drawn().source, "asset:logo", "a missing shape falls back to full");
  setDesignOption(editor, "logo", "var:organization.gamma.logo");
  assert.ok(!drawn(), "an organization without a logo draws none, and never another organization's");
  assert.deepEqual(designWarnings(editor.presentation, 0).map((warning) => [warning.code, warning.path]), [["unresolved-logo", "design.logo"]]);
  // None is "none"; unset (null) goes back to the primary organization's logo.
  const none = setDesignOption(editor, "logo", "none");
  assert.deepEqual(none.patches, [{ op: "replace", path: "/design/logo", value: "none" }]);
  assert.equal(readLogoChoice(editor.presentation).mode, "none");
  assert.ok(!drawn(), "none draws no logo");
  assert.deepEqual(designWarnings(editor.presentation, 0), []);
  setDesignOption(editor, "logo", null);
  assert.equal(editor.get("design.logo"), undefined);
  assert.equal(drawn().reference, "var:organization.logo");
  // On a slide: its own choice wins, reads with its scope, and null inherits the deck's again.
  setDesignOption(editor, "logo", { organization: "beta" });
  setDesignOption(editor, "logo", "none", { slideIndex: 1 });
  assert.deepEqual(readLogoChoice(editor.presentation, { slideIndex: 1 }), { mode: "none", value: "none", scope: "slide", inherited: false });
  assert.deepEqual(readLogoChoice(editor.presentation, { slideIndex: 2 }), { mode: "reference", organization: "beta", value: "var:organization.beta.logo", scope: "deck", inherited: true });
  assert.ok(!drawn(1));
  assert.equal(drawn(2).reference, "var:organization.beta.logo");
  setDesignOption(editor, "logo", "var:organization.logo", { slideIndex: 2 });
  assert.equal(drawn(2).reference, "var:organization.logo", "an explicit primary reference overrides the deck's choice on one slide");
  setDesignOption(editor, "logo", null, { slideIndex: 1 });
  assert.equal(editor.get("slides.1.design.logo"), undefined);
  assert.equal(drawn(1).reference, "var:organization.beta.logo");
  // The picture bullet uses the icon shape.
  setDesignOption(editor, "logo", null);
  assert.deepEqual(setDesignOption(editor, "list.bullet", "image").warnings, []);
  setDesignOption(editor, "logo", "none");
  assert.deepEqual(designWarnings(editor.presentation, 0).map((warning) => warning.path), ["design.list.bullet"], "no logo resolves for the bullets");
  // The helpers.
  assert.deepEqual(parseLogoReference("var:organization.logo"), {});
  assert.deepEqual(parseLogoReference("var:organization.logo.icon"), { shape: "icon" });
  assert.deepEqual(parseLogoReference("var:organization.beta.logo"), { organization: "beta" });
  assert.deepEqual(parseLogoReference("var:organization.beta.logo.wordmark"), { organization: "beta", shape: "wordmark" });
  assert.equal(parseLogoReference("var:organization.name"), null);
  assert.equal(parseLogoReference("asset:logo"), null);
  assert.equal(logoReference({ organization: "beta", shape: "stacked" }), "var:organization.beta.logo.stacked");
  assert.equal(logoReference(), "var:organization.logo");
  assert.throws(() => logoReference({ shape: "huge" }), (error) => error.code === "invalid-design-value");
  assert.throws(() => logoReference({ organization: "has space" }), (error) => error.code === "invalid-design-value");
  // The picker's choice is on the descriptor, with `design.logo` as its path.
  assert.equal(DESIGN_OPTIONS.find((option) => option.id === "logo").path, "design.logo");
}

// Header and footer zones: merge fields, drop empties, keep suppression, warn when a logo reference has no logo.
{
  const editor = session();
  const text = setHeaderFooterZone(editor, "footer", "center", { text: "Confidential" });
  assert.deepEqual(text.patches, [{ op: "add", path: "/design/footer", value: { center: { text: "Confidential" } } }]);
  assert.ok(svg(editor.presentation, 1).includes("Confidential"), "the footer draws");
  setHeaderFooterZone(editor, "footer", "end", { text: "{{slide.number}}" });
  assert.deepEqual(editor.get("design.footer"), { center: { text: "Confidential" }, end: { text: "{{slide.number}}" } });
  assert.ok(/>2</.test(svg(editor.presentation, 1)), "the slide number token draws the slide's number");
  const logo = setHeaderFooterZone(editor, "header", "start", { image: "var:organization.logo.icon" });
  assert.deepEqual(logo.warnings.map((warning) => warning.code), ["unresolved-logo"], "a logo reference with no logo is reported");
  assert.equal(logo.warnings[0].path, "design.header.start.image");
  assert.deepEqual(designWarnings(editor.presentation, 0).length, 1);
  setOrganizationLogo(editor, "all", "asset:logo");
  assert.deepEqual(designWarnings(editor.presentation, 0), [], "an organization logo resolves it");
  assert.deepEqual(readHeaderFooterZone(editor.presentation, "header", "start"), { image: "var:organization.logo.icon" });
  // Removing the last field removes the zone, then the header.
  setHeaderFooterZone(editor, "header", "start", { image: null });
  assert.equal(editor.get("design.header"), undefined);
  // false, null and "" all remove; unknown fields are refused.
  setHeaderFooterZone(editor, "footer", "end", { text: null });
  assert.equal(editor.get("design.footer.end"), undefined);
  assert.throws(() => setHeaderFooterZone(editor, "footer", "end", { sparkle: true }), (error) => error.code === "invalid-design-value");
  // The 0.16 flags and the 0.17 logo flag are gone with no alias; the message says what to write instead.
  assert.throws(() => setHeaderFooterZone(editor, "footer", "end", { logo: true }), (error) => error.code === "invalid-design-value" && error.message.includes("Unknown header/footer field: logo.") && error.message.includes("var:organization.logo.icon"));
  for (const [key, token] of [["organization", "{{organization.name}}"], ["speaker", "{{speaker.name}}"], ["section", "{{slide.section}}"], ["slideNumber", "{{slide.number}}"], ["slideNumberFormat", "{{deck.slideCount}}"]])
    assert.throws(() => setHeaderFooterZone(editor, "footer", "end", { [key]: key === "slideNumberFormat" ? "{current}" : true }), (error) => error.code === "invalid-design-value" && error.message.includes(`Unknown header/footer field: ${key}.`) && error.message.includes(token), key);
  assert.equal(editor.get("design.footer.end"), undefined, "a refused field changes nothing");
  assert.throws(() => setHeaderFooterZone(editor, "middle", "end", { text: "x" }), (error) => error.code === "invalid-design-value");
  assert.throws(() => setHeaderFooterZone(editor, "footer", "top", { text: "x" }), (error) => error.code === "invalid-design-value");
  // A slide scope writes the slide; a suppressed footer is replaced when a zone is set.
  setDesignOption(editor, "title.align", "start");
  editor.set("slides.1.design", { footer: "none" });
  setHeaderFooterZone(editor, "footer", "start", { text: "Only here" }, { slideIndex: 1 });
  assert.deepEqual(editor.get("slides.1.design.footer"), { start: { text: "Only here" } });
  const export_ = await pptx.toPptx(structuredClone(editor.presentation), { strictAssets: true, catalogs });
  assert.ok(export_.byteLength > 0);
  // Picture bullets without a logo are reported too.
  const bare = session();
  assert.deepEqual(setDesignOption(bare, "list.bullet", "image").warnings.map((warning) => warning.path), ["design.list.bullet"]);
}

// A slide's own header replaces the deck's whole one: the first slide edit copies the deck's zones, so nothing else disappears.
{
  const editor = session();
  setHeaderFooterZone(editor, "footer", "start", { text: "Acme" });
  setHeaderFooterZone(editor, "footer", "end", { text: "{{slide.number}}" });
  assert.deepEqual(headerFooterState(editor.presentation, "footer", { slideIndex: 1 }), { own: false, inherited: true, hidden: false });
  assert.deepEqual(readHeaderFooterZone(editor.presentation, "footer", "start", { slideIndex: 1 }), { text: "Acme" }, "a slide reads the deck's zone it inherits");
  const edit = setHeaderFooterZone(editor, "footer", "center", { text: "Draft" }, { slideIndex: 1 });
  assert.deepEqual(edit.patches, [{ op: "add", path: "/slides/1/design", value: { footer: { start: { text: "Acme" }, end: { text: "{{slide.number}}" }, center: { text: "Draft" } } } }]);
  assert.deepEqual(headerFooterState(editor.presentation, "footer", { slideIndex: 1 }), { own: true, inherited: false, hidden: false });
  assert.equal(editor.get("design.footer.center"), undefined, "the deck is untouched");
  // Clearing a zone the slide only inherited overrides it for this slide, and the other zones stay.
  setHeaderFooterZone(editor, "footer", "start", { text: null }, { slideIndex: 2 });
  assert.deepEqual(editor.get("slides.2.design.footer"), { end: { text: "{{slide.number}}" } });
  // A slide emptied entirely hides the furniture instead of inheriting it again.
  setHeaderFooterZone(editor, "footer", "start", { text: null }, { slideIndex: 0 });
  setHeaderFooterZone(editor, "footer", "end", { text: null }, { slideIndex: 0 });
  assert.equal(editor.get("slides.0.design.footer"), "none");
  assert.deepEqual(headerFooterState(editor.presentation, "footer", { slideIndex: 0 }), { own: true, inherited: false, hidden: true });
  // The deck without any header or footer stays simple: no copy, no false.
  const bare = session();
  setHeaderFooterZone(bare, "header", "start", { text: "Only" }, { slideIndex: 0 });
  assert.deepEqual(bare.get("slides.0.design.header"), { start: { text: "Only" } });
  setHeaderFooterZone(bare, "header", "start", { text: null }, { slideIndex: 0 });
  assert.equal(bare.get("slides.0.design.header"), undefined);
}

// A watermark opacity needs a watermark image first; the font scheme keeps an accent font when it changes.
{
  const editor = session();
  assert.throws(() => setDesignOption(editor, "watermark", { opacity: 0.2 }), (error) => error.code === "invalid-design-value" && /image before setting its opacity/.test(error.message));
  assert.equal(editor.snapshot().undoDepth, 0);
  setDesignOption(editor, "accentFont", "Georgia");
  const switched = switchDimension(editor, "font-schemes", "georgia");
  assert.deepEqual(editor.get("design.fontScheme"), { id: "georgia", accent: "Georgia" }, "the accent font survives a font scheme switch");
  assert.equal(switched.changed, true);
  setDesignOption(editor, "accentFont", null);
  assert.equal(editor.get("design.fontScheme"), "georgia");
  // A slide switch keeps the slide's own accent too.
  setDesignOption(editor, "accentFont", "Lora", { slideIndex: 1 });
  switchDimension(editor, "font-schemes", "tahoma", { slideIndex: 1 });
  assert.deepEqual(editor.get("slides.1.design.fontScheme"), { id: "tahoma", accent: "Lora" });
}

// Every header/footer part the schema has, per zone: validation, flags, date and format, warnings, export.
{
  const editor = session();
  setHeaderFooterZone(editor, "footer", "start", { text: "Acme", socials: true });
  setHeaderFooterZone(editor, "footer", "start", { image: "asset:photo" });
  setHeaderFooterZone(editor, "footer", "end", { text: "Page {{slide.number}} of {{deck.slideCount}}", date: { format: "MMMM d, yyyy" } });
  assert.deepEqual(editor.get("design.footer.start"), { text: "Acme", socials: true, image: "asset:photo" });
  assert.deepEqual(editor.get("design.footer.end"), { text: "Page {{slide.number}} of {{deck.slideCount}}", date: { format: "MMMM d, yyyy" } });
  // A fixed date replaces the current date; false removes a flag or the date.
  setHeaderFooterZone(editor, "footer", "end", { date: "2026-10-01" });
  assert.equal(editor.get("design.footer.end.date"), "2026-10-01");
  setHeaderFooterZone(editor, "footer", "end", { date: false });
  assert.deepEqual(editor.get("design.footer.end"), { text: "Page {{slide.number}} of {{deck.slideCount}}" });
  setHeaderFooterZone(editor, "footer", "start", { socials: false, image: null });
  assert.deepEqual(editor.get("design.footer.start"), { text: "Acme" });
  // Friendly validation before the schema.
  const bad = (fields, pattern) => assert.throws(() => setHeaderFooterZone(editor, "footer", "center", fields), (error) => error.code === "invalid-design-value" && pattern.test(error.message), JSON.stringify(fields));
  bad({ logo: true }, /Unknown header\/footer field: logo/);
  bad({ socials: "yes" }, /socials is true or false/);
  bad({ text: 4 }, /Text is a string/);
  bad({ date: { format: "  " } }, /date format uses tokens/);
  bad({ dateFormat: "yyyy" }, /Unknown header\/footer field: dateFormat\. Write date: \{ format \}/);
  bad({ date: { value: "Autumn", format: "yyyy" } }, /written YYYY-MM-DD/);
  assert.equal(editor.get("design.footer.center"), undefined);
  // A fixed date that is not ISO is fine as literal text when there is no format; with a format it must be ISO.
  setHeaderFooterZone(editor, "footer", "center", { date: "Autumn 2026" });
  assert.equal(editor.get("design.footer.center.date"), "Autumn 2026");
  assert.throws(() => setHeaderFooterZone(editor, "footer", "center", { date: { value: "Autumn 2026", format: "yyyy" } }), (error) => /written YYYY-MM-DD/.test(error.message));
  setHeaderFooterZone(editor, "footer", "center", { date: null });
  // Warnings for parts with nothing to show.
  const warned = setHeaderFooterZone(editor, "header", "end", { text: "{{organization.name}}", socials: true });
  assert.deepEqual(warned.warnings.map((warning) => warning.path).filter((path) => path.startsWith("design.header")), ["design.header.end.socials"], "the organization exists; its socials do not");
  const none = createEditorSession({ slides: [{ title: "x", text: "y" }] });
  const both = setHeaderFooterZone(none, "footer", "start", { text: "{{organization.name}} {{speaker.name}}", socials: true });
  assert.deepEqual(both.warnings.map((warning) => warning.path), ["design.footer.start.socials", "design.footer.start.text", "design.footer.start.text"], "no organization, no speaker, no socials");
  assert.deepEqual(both.warnings.filter((warning) => warning.path.endsWith(".text")).map((warning) => warning.message), [
    "The footer start zone shows {{organization.name}}, but the presentation has no value for it.",
    "The footer start zone shows {{speaker.name}}, but the presentation has no value for it.",
  ]);
  // A section the slide does not have, an escaped token and a token repeated in a zone.
  const sectioned = createEditorSession({ slides: [{ title: "One", section: "Intro", text: "a" }, { title: "Two", text: "b" }] });
  setHeaderFooterZone(sectioned, "header", "end", { text: "{{slide.section}} {{ slide.section }} \\{{speaker.name}}" });
  assert.deepEqual(designWarnings(sectioned.presentation, 0), [], "slide 1 has a section; an escaped token is literal text");
  assert.deepEqual(designWarnings(sectioned.presentation, 1).map((warning) => [warning.path, warning.message]), [["design.header.end.text", "The header end zone shows {{slide.section}}, but this slide has no section."]]);
  // Preview and export carry the parts.
  const parts = createEditorSession({ ...deck(), organization: { id: "acme", name: "Acme Corp", socials: { linkedin: "acme" } } }, { rejectInvalid: true });
  setHeaderFooterZone(parts, "footer", "start", { text: "{{organization.name}}\nConfidential" });
  setHeaderFooterZone(parts, "footer", "end", { text: "Page {{slide.number}} of {{deck.slideCount}}" });
  const drawn = svg(parts.presentation, 1);
  assert.ok(drawn.includes("Acme Corp") && drawn.includes("Confidential") && /Page 2 of 3/.test(drawn), "the zone parts draw");
  assert.ok((await pptx.toPptx(structuredClone(parts.presentation), { strictAssets: true, catalogs })).byteLength > 0);
}

// FA-31: "Insert value" puts a variable token into a zone's text at the caret, as one undoable, validated edit.
{
  const editor = session();
  // An empty zone gets the token; the edit is a single patch and one undo step.
  const first = insertZoneValue(editor, "footer", "end", "slide.number");
  assert.deepEqual(first.patches, [{ op: "add", path: "/design/footer", value: { end: { text: "{{slide.number}}" } } }]);
  assert.equal(editor.snapshot().undoDepth, 1);
  // At the end by default, in the middle with offsets, over a selection when start and end differ.
  insertZoneValue(editor, "footer", "end", "deck.slideCount");
  assert.equal(editor.get("design.footer.end.text"), "{{slide.number}}{{deck.slideCount}}");
  setHeaderFooterZone(editor, "footer", "end", { text: "Page  of " });
  insertZoneValue(editor, "footer", "end", "slide.number", { start: 5, end: 5 });
  assert.equal(editor.get("design.footer.end.text"), "Page {{slide.number}} of ");
  insertZoneValue(editor, "footer", "end", "deck.slideCount");
  assert.equal(editor.get("design.footer.end.text"), "Page {{slide.number}} of {{deck.slideCount}}");
  const depth = editor.snapshot().undoDepth;
  insertZoneValue(editor, "footer", "end", "slide.section", { start: 0, end: 4 });
  assert.equal(editor.get("design.footer.end.text"), "{{slide.section}} {{slide.number}} of {{deck.slideCount}}", "a selection is replaced");
  // Undo restores the text before the insert; redo puts it back.
  editor.undo();
  assert.equal(editor.get("design.footer.end.text"), "Page {{slide.number}} of {{deck.slideCount}}");
  assert.equal(editor.snapshot().undoDepth, depth, "one insert is one undo step");
  editor.redo();
  assert.equal(editor.get("design.footer.end.text"), "{{slide.section}} {{slide.number}} of {{deck.slideCount}}");
  editor.undo();
  // Text typed in a box but not yet committed is the base: it commits together with the token.
  const typed = insertZoneValue(editor, "header", "start", "organization.name", { text: "From ", start: 5, end: 5 });
  assert.equal(editor.get("design.header.start.text"), "From {{organization.name}}");
  assert.equal(typed.changed, true);
  editor.undo();
  assert.equal(editor.get("design.header.start"), undefined, "undo removes the whole header edit, typed text included");
  // Every menu value inserts its token and the document stays valid; each draws in the preview.
  const all = createEditorSession({ ...deck(), speaker: [{ id: "ada", name: "Ada Lovelace" }], slides: [{ ...deck().slides[0], section: "Intro" }, ...deck().slides.slice(1)] }, { rejectInvalid: true, catalogs });
  const places = [["header", "start"], ["header", "center"], ["header", "end"], ["footer", "start"], ["footer", "center"], ["footer", "end"]];
  ZONE_VALUES.forEach((value, index) => {
    const [which, zone] = places[index];
    insertZoneValue(all, which, zone, value.name);
    assert.equal(all.get(`design.${which}.${zone}.text`), value.token, value.name);
  });
  const drawnAll = svg(all.presentation, 0);
  for (const shown of ["Intro", "Acme", "Ada Lovelace", "Design options fixture"]) assert.ok(drawnAll.includes(shown), `${shown} draws on slide 1`);
  assert.ok(/>1</.test(drawnAll) && /3</.test(drawnAll), "the slide number and the slide count draw on slide 1");
  // A slide scope inserts into the slide's own copy of the footer and leaves the deck alone.
  insertZoneValue(editor, "footer", "start", "slide.number", { slideIndex: 1 });
  assert.equal(editor.get("slides.1.design.footer.start.text"), "{{slide.number}}");
  assert.equal(editor.get("design.footer.start"), undefined);
  // Refusals change nothing.
  const before = JSON.stringify(editor.presentation);
  assert.throws(() => insertZoneValue(editor, "footer", "end", "slide.title"), (error) => error.code === "invalid-design-value");
  assert.throws(() => insertZoneValue(editor, "footer", "end", "slide.number", { start: 99 }), (error) => error.code === "invalid-selection");
  assert.throws(() => insertZoneValue(editor, "footer", "end", "slide.number", { start: 3, end: 1 }), (error) => error.code === "invalid-selection");
  assert.throws(() => insertZoneValue(editor, "middle", "end", "slide.number"), (error) => error.code === "invalid-design-value");
  assert.equal(JSON.stringify(editor.presentation), before);
  assert.equal(prepareZoneValue(deck(), "footer", "end", "slide.number").changed, true, "prepare computes the patch without a session");
}

// RR-71: "Insert logo" makes a zone show the organization's logo: its image is a var:organization.logo.<shape> reference, one undoable,
// validated edit. The preview draws the artwork that suits each slide's background (onLight or onDark).
{
  const svgUri = (fill) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="${fill}"/></svg>`).toString("base64")}`;
  const RED = svgUri("#ff0000");
  const BLUE = svgUri("#0000ff");
  const GREEN = svgUri("#00ff00");
  const editor = session({
    ...deck(),
    organization: [
      { id: "acme", name: "Acme", role: "primary" },
      { id: "beta", name: "Beta", logo: { stacked: GREEN } },
    ],
    assets: { ...deck().assets, red: RED, blue: BLUE },
    slides: [{ ...deck().slides[0], design: { background: "#ffffff" } }, { ...deck().slides[1], design: { background: "#000000" } }, deck().slides[2]],
  });
  // The primary organization's icon by default; its logo is not set yet, so the edit works and says so.
  const first = insertZoneLogo(editor, "footer", "end");
  assert.deepEqual(first.patches, [{ op: "add", path: "/design/footer", value: { end: { image: "var:organization.logo.icon" } } }]);
  assert.deepEqual(first.warnings.map((warning) => [warning.code, warning.path]), [["unresolved-logo", "design.footer.end.image"]]);
  assert.equal(first.option, "footer");
  assert.equal(first.zone, "end");
  assert.equal(editor.snapshot().undoDepth, 1, "one undo step");
  assert.equal(editor.composeSlide(0).furniture.parts.length, 0, "no logo, nothing drawn");
  // With the logo set the zone draws it, the onLight artwork on a light slide and the onDark artwork on a dark one.
  setOrganizationLogo(editor, "icon", "asset:red", { background: "onLight" });
  setOrganizationLogo(editor, "icon", "asset:blue", { background: "onDark" });
  assert.deepEqual(designWarnings(editor.presentation, 0), []);
  const partOf = (index) => editor.composeSlide(index).furniture.parts.find((part) => part.field === "image");
  assert.equal(partOf(0).image, "asset:red");
  assert.equal(partOf(0).sourcePath, "organization.0.logo.icon.onLight");
  assert.equal(partOf(1).image, "asset:blue");
  assert.equal(partOf(1).sourcePath, "organization.0.logo.icon.onDark");
  assert.equal(partOf(1).reference, "var:organization.logo.icon");
  assert.ok(svg(editor.presentation, 0).includes(RED) && !svg(editor.presentation, 0).includes(BLUE), "the light slide draws the onLight artwork");
  assert.ok(svg(editor.presentation, 1).includes(BLUE) && !svg(editor.presentation, 1).includes(RED), "the dark slide draws the onDark artwork");
  assert.ok((await pptx.toPptx(structuredClone(editor.presentation), { strictAssets: true, catalogs })).byteLength > 0, "the export carries it");
  // Shapes and organizations: full is the plain reference, a named organization is addressed by id.
  for (const [shape, image] of [["full", "var:organization.logo"], ["stacked", "var:organization.logo.stacked"], ["icon", "var:organization.logo.icon"], ["wordmark", "var:organization.logo.wordmark"]]) {
    insertZoneLogo(editor, "header", "start", { shape });
    assert.equal(editor.get("design.header.start.image"), image, shape);
  }
  const beta = insertZoneLogo(editor, "header", "start", { shape: "stacked", organization: "beta" });
  assert.equal(editor.get("design.header.start.image"), "var:organization.beta.logo.stacked");
  assert.deepEqual(beta.warnings, [], "beta has the stacked logo");
  assert.ok(svg(editor.presentation, 0).includes(GREEN), "another organization's logo draws");
  assert.deepEqual(insertZoneLogo(editor, "header", "start", { shape: "stacked", organization: "beta" }).changed, false, "the same again commits nothing");
  // It replaces an image the zone had, and Undo brings it back.
  setHeaderFooterZone(editor, "header", "center", { text: "Draft", image: "asset:photo" });
  const depth = editor.snapshot().undoDepth;
  insertZoneLogo(editor, "header", "center");
  assert.deepEqual(readHeaderFooterZone(editor.presentation, "header", "center"), { text: "Draft", image: "var:organization.logo.icon" });
  assert.equal(editor.snapshot().undoDepth, depth + 1);
  editor.undo();
  assert.deepEqual(readHeaderFooterZone(editor.presentation, "header", "center"), { text: "Draft", image: "asset:photo" });
  editor.redo();
  assert.equal(editor.get("design.header.center.image"), "var:organization.logo.icon");
  // A slide scope writes the slide's own copy of the footer and leaves the deck alone.
  const slideScoped = insertZoneLogo(editor, "footer", "start", { slideIndex: 2, shape: "wordmark" });
  assert.deepEqual(editor.get("slides.2.design.footer"), { end: { image: "var:organization.logo.icon" }, start: { image: "var:organization.logo.wordmark" } });
  assert.equal(editor.get("design.footer.start"), undefined);
  assert.equal(slideScoped.scope, "slide");
  // prepare computes the patch without a session; refusals change nothing.
  const before = JSON.stringify(editor.presentation);
  assert.equal(prepareZoneLogo(deck(), "footer", "start").presentation.design.footer.start.image, "var:organization.logo.icon");
  assert.throws(() => insertZoneLogo(editor, "footer", "start", { shape: "huge" }), (error) => error.code === "invalid-design-value");
  assert.throws(() => insertZoneLogo(editor, "footer", "start", { organization: "nobody" }), (error) => error.code === "unknown-organization");
  assert.throws(() => insertZoneLogo(editor, "middle", "start"), (error) => error.code === "invalid-design-value");
  assert.throws(() => insertZoneLogo(editor, "footer", "top"), (error) => error.code === "invalid-design-value");
  assert.equal(JSON.stringify(editor.presentation), before);
  // The zone image is a plain field: clearing it removes the logo.
  setHeaderFooterZone(editor, "header", "center", { image: null });
  assert.deepEqual(readHeaderFooterZone(editor.presentation, "header", "center"), { text: "Draft" });
}

// Undo and redo through a sequence keep every step separate.
{
  const editor = session();
  setDesignOption(editor, "title.align", "center");
  setDesignOption(editor, "surface", "card");
  setHeaderFooterZone(editor, "footer", "center", { text: "Draft" });
  assert.equal(editor.snapshot().undoDepth, 3);
  editor.undo();
  assert.equal(editor.get("design.footer"), undefined);
  assert.equal(editor.get("design.surface"), "card");
  editor.undo();
  editor.undo();
  assert.deepEqual(editor.presentation, deck());
  editor.redo();
  editor.redo();
  editor.redo();
  assert.equal(editor.get("design.footer.center.text"), "Draft");
}

console.log(`Design options: ${cases.length} options with patch, scope, undo/redo, preview and export; slide scope, shadowing, validation, accent font, watermark and slide image merging, organization logos, the logo choice, header/footer zones, Insert logo and logo warnings.`);
