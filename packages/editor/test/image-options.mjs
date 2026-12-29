// FA-22/FA-23 (OPF 0.15): image blocks carry their own framing (fit, focus, treatments, placement) and backgrounds take the
// flat image form. Each change is one validated, undoable patch.
import assert from "node:assert/strict";
import { composeSlide } from "@openpresentation/opf/composition";
import { resolveSlideContext } from "@openpresentation/opf";
import { createEditorSession } from "../dist/index.js";
import { IMAGE_TREATMENT_FIELDS, imageShadowChoice, prepareImageTreatment, readImageTreatments, setImageTreatment } from "../dist/image-options.js";
import { IMAGE_BACKGROUND_FITS, normalizeBackground, readBackground, setBackground } from "../dist/background-options.js";
import { DESIGN_OPTIONS, setDesignOption } from "../dist/design-options.js";
import { switchDimension } from "../dist/switches.js";
import { IMAGE_DESTINATIONS } from "../dist/content-controls.js";

const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const deck = () => ({
  assets: { photo: PIXEL },
  slides: [
    { title: "Where we ship", blocks: [{ type: "image", image: { src: "asset:photo", alt: "Routes" } }, { text: "Twelve ports" }, { blocks: [{ image: "asset:photo" }, { text: "Nested" }] }] },
    { title: "Cover", image: "asset:photo" },
  ],
});

// --- treatments: one patch, one undo step, null removes -----------------------------------------------------------
{
  const editor = createEditorSession(deck(), { rejectInvalid: true });
  const fields = {
    fit: "contain",
    focus: { x: 0.25, y: 0.75 },
    shape: "roundedRectangle",
    adjust: { adj: 0.1 },
    aspectRatio: 1.5,
    stroke: { color: "dark1", width: 4 },
    opacity: 0.8,
    recolor: { dark: "dark1", light: "accent1" },
    overlay: { color: "dark1", opacity: 0.4, edge: "bottom", size: 0.25 },
    placement: { edge: "end", size: 0.45 },
    // LH-132: how a person's picture is drawn in a team (it changes nothing on a lone picture).
    portrait: "side",
    shadow: "soft",
  };
  // FR-21: a placed picture takes no size (its band is its frame), so size is set in fr-21-block-size.mjs.
  assert.deepEqual(Object.keys(fields).sort(), IMAGE_TREATMENT_FIELDS.filter((key) => key !== "size").sort());
  const change = setImageTreatment(editor, "slides.0.blocks.0", fields);
  assert.equal(change.changed, true);
  assert.equal(editor.snapshot().undoDepth, 1);
  // The fields are one flat record; the picture holds each of them, the mask with its adjust values inside `shape`.
  const { shape, adjust, ...others } = fields, image0 = editor.get("slides.0.blocks.0.image");
  assert.deepEqual(image0.shape, { name: shape, adjust });
  for (const [key, value] of Object.entries(others)) assert.deepEqual(image0[key], value, key);
  const state = readImageTreatments(editor.presentation, "slides.0.blocks.0");
  assert.equal(state.placeable, true);
  assert.deepEqual(state.placement, { edge: "end", size: 0.45 });
  // The composition draws what was set: the block bleeds to the right edge and carries its fit and focus.
  const geometry = composeSlide(editor.presentation.slides[0], resolveSlideContext(editor.presentation, 0).options);
  const image = geometry.items.find((item) => item.path === "slides.0.blocks.0.image" || item.path === "slides.0.blocks.0");
  assert.ok(image?.image, "the composed image item carries its image geometry");
  assert.equal(image.image.fit, "contain");
  assert.equal(image.image.placement?.edge, "right");
  // Repeating is a no-op; null removes; a selection path (the image field) names the same block.
  assert.equal(setImageTreatment(editor, "slides.0.blocks.0", { fit: "contain" }).changed, false);
  setImageTreatment(editor, "slides.0.blocks.0.image", { placement: null, recolor: null });
  assert.equal(editor.get("slides.0.blocks.0.image.placement"), undefined);
  assert.equal(editor.get("slides.0.blocks.0.image.recolor"), undefined);
  editor.undo();
  editor.undo();
  assert.deepEqual(editor.presentation, deck());
  // The slide's own image (Slide.image) is not an image block: it takes no framing fields.
  assert.throws(() => setImageTreatment(editor, "slides.1", { fit: "contain" }), (error) => error.code === "not-an-image-block");
  // The image-treatments switch takes the same fields for one block.
  const switched = switchDimension(editor, "image-treatments", { shape: "ellipse" }, { path: "slides.0.blocks.0" });
  assert.equal(switched.scope, "block");
  assert.equal(editor.get("slides.0.blocks.0.image.shape"), "ellipse");
}

// --- placement rules: top-level blocks only, one per edge -----------------------------------------------------------
{
  const presentation = deck();
  presentation.slides[0].blocks[1] = { image: { src: "asset:photo", placement: { edge: "start" } } };
  assert.throws(() => prepareImageTreatment(presentation, "slides.0.blocks.0", { placement: { edge: "start" } }), (error) => error.code === "placement-edge-taken");
  assert.equal(prepareImageTreatment(presentation, "slides.0.blocks.0", { placement: { edge: "top", size: 0.3 } }).changed, true);
  assert.throws(() => prepareImageTreatment(presentation, "slides.0.blocks.2.blocks.0", { placement: { edge: "end" } }), (error) => error.code === "placement-not-top-level");
  assert.deepEqual(readImageTreatments(presentation, "slides.0.blocks.0").usedEdges, ["start"]);
  assert.equal(readImageTreatments(presentation, "slides.0.blocks.2.blocks.0").placeable, false);
  for (const [fields, message] of [
    [{ fit: "crop" }, /cover, contain, stretch/],
    [{ focus: { x: 2, y: 0 } }, /focus/i],
    [{ placement: { edge: "middle" } }, /edge/],
    [{ placement: { edge: "start", size: 0.95 } }, /0\.1 to 0\.9/],
    [{ overlay: { color: "dark1" } }, /opacity/],
    [{ stroke: { color: "nope", width: 2 } }, /stroke color/i],
    [{ slideImage: "x" }, /Unknown image treatment/],
  ])
    assert.throws(() => prepareImageTreatment(deck(), "slides.0.blocks.0", fields), message);
  assert.throws(() => prepareImageTreatment(deck(), "slides.0.blocks.1", { fit: "cover" }), (error) => error.code === "not-an-image-block");
}

// --- backgrounds: the picture with its settings and the image-source shorthand -------------------------------------------------
{
  assert.deepEqual([...IMAGE_BACKGROUND_FITS], ["cover", "contain", "stretch", "tile"]);
  assert.equal(normalizeBackground("asset:photo"), "asset:photo", "an image source is the cover-image shorthand");
  assert.equal(normalizeBackground("./images/harbour.jpg"), "./images/harbour.jpg");
  assert.equal(normalizeBackground("light1"), "light1");
  assert.equal(normalizeBackground("#ffffff"), "#FFFFFF");
  assert.throws(() => normalizeBackground("x"), (error) => error.code === "invalid-background");
  assert.equal(normalizeBackground({ image: "asset:photo" }), "asset:photo");
  const spec = { image: { src: "asset:photo", alt: "Ships at dawn", fit: "cover", focus: { x: 0.5, y: 0.7 }, opacity: 0.9, recolor: "grayscale", overlay: { color: "dark1", opacity: 0.4 } } };
  assert.deepEqual(normalizeBackground(spec), spec);
  assert.throws(() => normalizeBackground({ type: "image", image: { src: "asset:photo" } }), (error) => error.code === "invalid-background", "the kind is its key, not a `type`");
  assert.throws(() => normalizeBackground({ image: { ...spec.image, overlay: { color: "dark1", opacity: 2 } } }), (error) => error.code === "invalid-background");
  assert.deepEqual(normalizeBackground({ image: { ...spec.image, recolor: { dark: "dark1", light: "accent1" } } }).image.recolor, { dark: "dark1", light: "accent1" }, "a background takes a duotone recolor (FA-22 draft 3)");
  assert.throws(() => normalizeBackground({ image: { ...spec.image, recolor: "sepia" } }), (error) => error.code === "invalid-background");

  const editor = createEditorSession(deck(), { rejectInvalid: true });
  setBackground(editor, spec);
  assert.deepEqual(editor.get("design.background"), spec);
  setBackground(editor, { image: { src: "asset:photo", fit: "tile" } }, { slideIndex: 1 });
  assert.deepEqual(readBackground(editor.presentation, { slideIndex: 1 }), { type: "image", src: "asset:photo", fit: "tile", scope: "slide", value: { image: { src: "asset:photo", fit: "tile" } } });
  const deckState = readBackground(editor.presentation);
  assert.equal(deckState.alt, "Ships at dawn");
  assert.deepEqual(deckState.focus, { x: 0.5, y: 0.7 });
  assert.deepEqual(deckState.overlay, { color: "dark1", opacity: 0.4 });
  assert.equal(deckState.recolor, "grayscale");
  const geometry = composeSlide(editor.presentation.slides[0], resolveSlideContext(editor.presentation, 0).options);
  assert.equal(geometry.backgroundImage?.src, "asset:photo", "the composed slide carries the background image");
  assert.equal(geometry.backgroundImage.alt, "Ships at dawn");
  setBackground(editor, "asset:photo", { slideIndex: 0 });
  assert.deepEqual(readBackground(editor.presentation, { slideIndex: 0 }).type, "image");
}

// --- removed design keys are refused; image destinations are the background and the watermark ----------------------
{
  assert.deepEqual(DESIGN_OPTIONS.find((option) => option.id === "image.fit").values, ["cover", "contain", "stretch", "auto"]);
  const editor = createEditorSession(deck(), { rejectInvalid: true });
  setDesignOption(editor, "image.fit", "contain", { slideIndex: 0 });
  assert.equal(editor.get("slides.0.design.image.fit"), "contain");
  assert.throws(() => setDesignOption(editor, "slideImage", "asset:photo"), (error) => error.code === "unknown-design-option");
  assert.deepEqual(IMAGE_DESTINATIONS.map((entry) => entry.target), ["background", "watermark"]);
}

// --- a picture's shadow is the image's own field, beside its source ---
{
  const editor = createEditorSession({ name: "Shadow", slides: [{ blocks: [{ image: { src: "https://example.com/a.png", alt: "A" } }] }] });
  setImageTreatment(editor, "slides.0.blocks.0", { shadow: "soft" });
  assert.equal(editor.get("slides.0.blocks.0.image.shadow"), "soft");
  assert.equal(editor.get("slides.0.blocks.0.shadow"), undefined);
  assert.equal(imageShadowChoice("soft").value, "soft");
  assert.deepEqual([imageShadowChoice({ blur: 4 }).value, imageShadowChoice({ blur: 4 }).options.at(-1).value], ["own", "own"]);
  editor.undo();
  assert.equal(editor.get("slides.0.blocks.0.image.shadow"), undefined);
}

console.log("image options ok: block fit, focus, treatments and placement; image backgrounds; the removed design keys are refused");
