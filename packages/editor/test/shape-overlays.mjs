import assert from "node:assert/strict";
import { createEditorSession } from "../src/index.js";
import { readShape, setShapeProperties } from "../src/shape-options.js";
import { setDesignOption } from "../src/design-options.js";
import { CONNECTOR_ROUTES, OVERLAY_ANCHOR_EDGES, OVERLAY_LAYER_MOVES, connectShapes, detachOverlay, insertOverlayShape, listConnectionEnds, listTableCellTargets, moveOverlayLayer, overlayPathForSelection, prepareConnect, readOverlay, slideIsRtl, removeOverlay, repeatOverlay, setConnector, setOverlayAnchor, setOverlayFrame } from "../src/shape-overlays.js";

// SH-06 part B: overlay shapes and connectors as one undoable step each: insert, move and resize (fractions, or an anchored shape keeps its `at`),
// restack (array order), remove, connect two blocks or overlays (ends without an id get one), change a connector.
const deck = () => ({
  name: "Overlays",
  slides: [
    {
      id: "s",
      title: "Slide",
      blocks: [{ id: "alpha", text: "Alpha" }, { text: "Beta" }],
      shapes: [
        { id: "note", shape: "rectangleCallout", text: "Hi", x: 0.1, y: 0.5, width: 0.2, height: 0.12 },
        { id: "badge", shape: "ellipse", at: { block: "alpha", edge: "top", offset: 8, widthPx: 40, heightPx: 40 } },
        { connector: { from: "alpha", to: "note", stroke: { width: 2 } } },
      ],
    },
    { id: "plain", title: "Plain", text: "Only text" },
  ],
});
const session = () => createEditorSession(deck());
const fails = (action, code) => assert.throws(action, (error) => error.code === code, code);

// reading
{
  const doc = deck();
  assert.equal(overlayPathForSelection(doc, "slides.0.shapes.0.text"), "slides.0.shapes.0");
  assert.equal(overlayPathForSelection(doc, "slides.0.shapes.9"), undefined);
  assert.equal(overlayPathForSelection(doc, "slides.0.blocks.0"), undefined);
  assert.deepEqual([readOverlay(doc, "slides.0.shapes.0").kind, readOverlay(doc, "slides.0.shapes.0").placement], ["shape", "fractions"]);
  assert.deepEqual([readOverlay(doc, "slides.0.shapes.1").kind, readOverlay(doc, "slides.0.shapes.1").placement], ["shape", "at"]);
  assert.deepEqual([readOverlay(doc, "slides.0.shapes.2").kind, readOverlay(doc, "slides.0.shapes.2").placement, readOverlay(doc, "slides.0.shapes.2").count], ["connector", "none", 3]);
  assert.deepEqual(listConnectionEnds(doc, 0).map((end) => [end.kind, end.id ?? null]), [["block", "alpha"], ["block", null], ["shape", "note"], ["shape", "badge"]], "blocks and overlay shapes, not connectors");
  assert.deepEqual(CONNECTOR_ROUTES, ["straight", "elbow", "curved"]);
  assert.deepEqual(OVERLAY_LAYER_MOVES, ["front", "forward", "backward", "back"]);
}

// inserting, with undo
{
  const editor = session();
  const change = insertOverlayShape(editor, { slideIndex: 0, shape: "star5", center: { x: 0.8, y: 0.3 } });
  assert.equal(change.path, "slides.0.shapes.3");
  const added = editor.presentation.slides[0].shapes[3];
  assert.equal(added.shape, "star5");
  assert.ok(Math.abs(added.width - 0.2) < 1e-9 && Math.abs((added.height * 720) / (added.width * 1280) - 1) < 0.01, "a star keeps its square proportions on a 16:9 slide");
  assert.ok(added.x > 0.6 && added.y > 0.1 && added.x + added.width <= 1);
  editor.undo();
  assert.equal(editor.presentation.slides[0].shapes.length, 3);
  // a slide with no overlays gets the array
  insertOverlayShape(editor, { slideIndex: 1, shape: "rectangle", frame: { x: 0.1, y: 0.1, width: 0.3, height: 0.2 }, block: { text: "Note" } });
  assert.deepEqual(editor.presentation.slides[1].shapes, [{ shape: "rectangle", x: 0.1, y: 0.1, width: 0.3, height: 0.2, text: "Note" }]);
  editor.undo();
  assert.equal(editor.presentation.slides[1].shapes, undefined);
  fails(() => insertOverlayShape(editor, { slideIndex: 0, shape: "nope" }), "invalid-overlay");
  fails(() => insertOverlayShape(editor, { slideIndex: 7, shape: "rectangle" }), "invalid-overlay");
}

// move and resize: signed positions, without pulling an intentional bleed onto the slide
{
  const editor = session();
  setOverlayFrame(editor, "slides.0.shapes.0.shape", { x: 0.4, y: 0.3 });
  assert.deepEqual(Object.fromEntries(["x", "y", "width", "height"].map((key) => [key, editor.presentation.slides[0].shapes[0][key]])), { x: 0.4, y: 0.3, width: 0.2, height: 0.12 });
  setOverlayFrame(editor, "slides.0.shapes.0", { x: 5, y: -3 });
  assert.deepEqual([editor.presentation.slides[0].shapes[0].x, editor.presentation.slides[0].shapes[0].y], [5, -3], "signed positions are preserved");
  setOverlayFrame(editor, "slides.0.shapes.0", { width: 0.5 });
  assert.equal(editor.presentation.slides[0].shapes[0].x, 5, "resizing preserves the authored origin");
  setOverlayFrame(editor, "slides.0.shapes.0", { x: 0.12345678 });
  assert.equal(editor.presentation.slides[0].shapes[0].x, 0.1235, "four places");
  const same = setOverlayFrame(editor, "slides.0.shapes.0", { x: 0.1235 });
  assert.equal(same.changed, false);
  editor.undo();
  assert.equal(editor.presentation.slides[0].shapes[0].x, 5);
  fails(() => setOverlayFrame(editor, "slides.0.shapes.0", { offset: 3 }), "invalid-overlay");
  fails(() => setOverlayFrame(editor, "slides.0.shapes.0", { z: 1 }), "invalid-overlay");
  fails(() => setOverlayFrame(editor, "slides.0.shapes.2", { x: 0.1 }), "not-an-overlay");
  fails(() => setOverlayFrame(editor, "slides.0.blocks.0", { x: 0.1 }), "not-an-overlay");
}

// an attached shape keeps its anchor; detaching frees it
{
  const editor = session();
  setOverlayFrame(editor, "slides.0.shapes.1", { offset: 20, widthPx: 60, heightPx: 60 });
  assert.deepEqual(editor.presentation.slides[0].shapes[1].at, { block: "alpha", edge: "top", offset: 20, widthPx: 60, heightPx: 60 });
  fails(() => setOverlayFrame(editor, "slides.0.shapes.1", { x: 0.2 }), "overlay-anchored");
  detachOverlay(editor, "slides.0.shapes.1", { x: 0.7, y: 0.2, width: 0.05, height: 0.09 });
  assert.deepEqual(editor.presentation.slides[0].shapes[1], { id: "badge", shape: "ellipse", x: 0.7, y: 0.2, width: 0.05, height: 0.09 });
  editor.undo();
  assert.equal(editor.presentation.slides[0].shapes[1].at.offset, 20, "one undo reattaches it");
  fails(() => detachOverlay(editor, "slides.0.shapes.0", { x: 0, y: 0, width: 0.1, height: 0.1 }), "invalid-overlay");
}

// stacking is the array order
{
  const editor = session();
  const names = () => editor.presentation.slides[0].shapes.map((entry) => entry.id ?? "connector");
  assert.deepEqual(names(), ["note", "badge", "connector"]);
  assert.equal(moveOverlayLayer(editor, "slides.0.shapes.0", "forward").path, "slides.0.shapes.1");
  assert.deepEqual(names(), ["badge", "note", "connector"]);
  moveOverlayLayer(editor, "slides.0.shapes.1", "front");
  assert.deepEqual(names(), ["badge", "connector", "note"]);
  moveOverlayLayer(editor, "slides.0.shapes.2", "back");
  assert.deepEqual(names(), ["note", "badge", "connector"]);
  moveOverlayLayer(editor, "slides.0.shapes.2", "backward");
  assert.deepEqual(names(), ["note", "connector", "badge"]);
  assert.equal(moveOverlayLayer(editor, "slides.0.shapes.2", "front").changed, false, "already on top");
  assert.equal(moveOverlayLayer(editor, "slides.0.shapes.0", "back").changed, false);
  editor.undo();
  editor.undo();
  assert.deepEqual(names(), ["badge", "connector", "note"], "undo restores the order a step at a time");
  fails(() => moveOverlayLayer(editor, "slides.0.shapes.0", "sideways"), "invalid-overlay");
}

// removing a shape takes the connectors on it
{
  const editor = session();
  const change = removeOverlay(editor, "slides.0.shapes.0");
  assert.deepEqual(change.removed, ["slides.0.shapes.0", "slides.0.shapes.2"], "the callout and the connector that ended on it");
  assert.deepEqual(editor.presentation.slides[0].shapes.map((entry) => entry.id), ["badge"]);
  removeOverlay(editor, "slides.0.shapes.0");
  assert.equal(editor.presentation.slides[0].shapes, undefined, "an empty shapes array goes");
  editor.undo();
  editor.undo();
  assert.equal(editor.presentation.slides[0].shapes.length, 3);
  const connectorOnly = session();
  removeOverlay(connectorOnly, "slides.0.shapes.2");
  assert.equal(connectorOnly.presentation.slides[0].shapes.length, 2);
}

// FR-26: a shape repeated on every slide moves to design.decoration, and one undo takes it back
{
  const editor = session(), before = structuredClone(editor.presentation);
  const { id, layer, ...entry } = before.slides[0].shapes[0];
  const change = repeatOverlay(editor, "slides.0.shapes.0");
  assert.deepEqual(change.removed, ["slides.0.shapes.0", "slides.0.shapes.2"], "with the connector that ended on it");
  assert.deepEqual(editor.presentation.design.decoration, [entry], "without the id and the layer a decoration does not take");
  setDesignOption(editor, "decoration", [], { slideIndex: 0 });
  assert.deepEqual(editor.presentation.slides[0].design, { decoration: [] }, "a slide hides it with an empty list");
  editor.undo();
  editor.undo();
  assert.deepEqual(editor.presentation, before);
  assert.throws(() => repeatOverlay(editor, "slides.0.shapes.1"), (error) => error.code === "overlay-anchored");
}

// connecting: ids are given, one undo takes everything back
{
  const editor = session();
  const change = connectShapes(editor, { slideIndex: 0, from: "slides.0.blocks.1.text", to: "slides.0.shapes.1.shape", route: "elbow", stroke: { end: { type: "triangle" } } });
  assert.equal(change.path, "slides.0.shapes.3");
  const slide = editor.presentation.slides[0];
  assert.equal(slide.blocks[1].id, "beta", "the block with no id gets one, from its text");
  assert.deepEqual(slide.shapes[3], { connector: { from: "beta", to: "badge", route: "elbow", stroke: { end: { type: "triangle" } } } });
  editor.undo();
  assert.equal(editor.presentation.slides[0].blocks[1].id, undefined, "one undo takes the ids and the connector back");
  assert.equal(editor.presentation.slides[0].shapes.length, 3);
  // straight is the default and is not written
  connectShapes(editor, { slideIndex: 0, from: "slides.0.blocks.0", to: "slides.0.blocks.1" });
  assert.deepEqual(editor.presentation.slides[0].shapes[3].connector, { from: "alpha", to: "beta" });
  // an overlay with no id gets one too
  const noId = createEditorSession({ name: "x", slides: [{ title: "a", blocks: [{ text: "One" }], shapes: [{ shape: "star5", x: 0.5, y: 0.5, width: 0.1, height: 0.1 }] }] });
  connectShapes(noId, { slideIndex: 0, from: "slides.0.blocks.0", to: "slides.0.shapes.0" });
  assert.equal(noId.presentation.slides[0].shapes[0].id, "star5");
  assert.equal(noId.presentation.slides[0].blocks[0].id, "one");
  // a slide that has no shapes gets the array
  const plain = createEditorSession({ name: "x", slides: [{ title: "a", blocks: [{ text: "One" }, { text: "Two" }] }] });
  connectShapes(plain, { slideIndex: 0, from: "slides.0.blocks.0", to: "slides.0.blocks.1", route: "curved" });
  assert.deepEqual(plain.presentation.slides[0].shapes, [{ connector: { from: "one", to: "two", route: "curved" } }]);
  // refusals
  fails(() => connectShapes(editor, { slideIndex: 0, from: "slides.0.blocks.0", to: "slides.0.blocks.0" }), "invalid-overlay");
  fails(() => connectShapes(editor, { slideIndex: 0, from: "slides.0.blocks.0", to: "slides.0.shapes.2" }), "invalid-overlay");
  fails(() => connectShapes(editor, { slideIndex: 0, from: "slides.0.blocks.0", to: "slides.1.title" }), "invalid-overlay");
  fails(() => connectShapes(editor, { slideIndex: 0, from: "slides.0.blocks.0", to: "slides.0.blocks.1", route: "zigzag" }), "invalid-overlay");
  assert.throws(() => prepareConnect(editor.presentation, { from: "a", to: "b" }), /slideIndex/);
}

// changing a connector and its line
{
  const editor = session();
  setConnector(editor, "slides.0.shapes.2", { route: "curved", fromSite: 1, toSite: 3 });
  assert.deepEqual(editor.presentation.slides[0].shapes[2].connector, { from: { id: "alpha", site: 1 }, to: { id: "note", site: 3 }, route: "curved", stroke: { width: 2 } });
  setConnector(editor, "slides.0.shapes.2.stroke", { route: "straight", fromSite: null });
  assert.deepEqual(editor.presentation.slides[0].shapes[2].connector, { from: "alpha", to: { id: "note", site: 3 }, stroke: { width: 2 } });
  setConnector(editor, "slides.0.shapes.2", { to: "slides.0.shapes.1" });
  assert.deepEqual(editor.presentation.slides[0].shapes[2].connector.to, { id: "badge", site: 3 }, "the site stays with the end it was set on");
  fails(() => setConnector(editor, "slides.0.shapes.2", { route: "wavy" }), "invalid-overlay");
  fails(() => setConnector(editor, "slides.0.shapes.2", { fromSite: -1 }), "invalid-overlay");
  fails(() => setConnector(editor, "slides.0.shapes.0", { route: "elbow" }), "not-an-overlay");
  // its line and accessibility keys go through setShapeProperties; a shape's keys are refused
  setShapeProperties(editor, "slides.0.shapes.2", { stroke: { width: 3, end: { type: "stealth" } }, alt: "Alpha to the callout" });
  assert.deepEqual(editor.presentation.slides[0].shapes[2].connector.stroke, { width: 3, end: { type: "stealth" } });
  assert.equal(editor.presentation.slides[0].shapes[2].connector.alt, "Alpha to the callout");
  fails(() => setShapeProperties(editor, "slides.0.shapes.2", { fill: "accent1" }), "not-a-shape-block");
  // a shape's keys go through the same command on an overlay shape
  setShapeProperties(editor, "slides.0.shapes.0.shape", { fill: "accent2", rotate: 10 });
  assert.deepEqual([editor.presentation.slides[0].shapes[0].shape.fill, editor.presentation.slides[0].shapes[0].shape.rotate], ["accent2", 10]);
}

// Off-slide insertion, detachment and ordinary editing keep the signed origin and remain undoable.
{
 const editor=session();
 insertOverlayShape(editor,{slideIndex:1,shape:'ellipse',frame:{x:-0.1,y:-0.1,width:0.4,height:0.7}});
 assert.equal(editor.presentation.slides[1].shapes[0].y,-0.1);
 detachOverlay(editor,'slides.0.shapes.1',{x:-0.05,y:-0.1,width:0.1,height:0.1});
 assert.equal(editor.presentation.slides[0].shapes[1].y,-0.1);
 setOverlayFrame(editor,'slides.0.shapes.1',{width:0.3});
 assert.equal(editor.presentation.slides[0].shapes[1].x,-0.05);
 assert.equal(editor.presentation.slides[0].shapes[1].y,-0.1);
 editor.undo();editor.undo();
 assert.equal(editor.presentation.slides[0].shapes[1].at.block,'alpha');
}

// A picture placed on a slide is moved, fitted, named and joined as an overlay shape is, and refuses what a picture does not take.
{
  const document = deck(), picture = {x: 0.1, y: 0.1, width: 0.2, height: 0.2, image: {src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", alt: "Logo"}};
  document.slides[1].shapes = [picture, {...picture, x: 0.5}];
  const editor = createEditorSession(document), path = "slides.1.shapes.0", entry = () => editor.presentation.slides[1].shapes[0];
  assert.deepEqual([readShape(editor.presentation, path).picture, readShape(editor.presentation, "slides.0.shapes.0").picture], [true, false]);
  setOverlayFrame(editor, path, {x: 0.3});
  setShapeProperties(editor, path, {fit: "contain", decorative: true, opacity: 0.5});
  assert.deepEqual([entry().x, entry().image.fit, entry().image.alt, entry().image.opacity], [0.3, "contain", "", 0.5]);
  setShapeProperties(editor, path, {fit: "cover"});
  assert.equal(entry().image.fit, undefined, "cover is the default, so it is not written");
  fails(() => setShapeProperties(editor, path, {fill: "accent1"}), "invalid-opf-edit");
  assert.equal(listConnectionEnds(editor.presentation, 1).at(-1).label, "Logo");
}

// opf#1954: a column, row or cell of a table, the corners, the cut and the group.
{
  const document = deck();
  document.slides[1].blocks = [{id: "plans", table: {columns: ["", "Free", {value: "Pro"}], rows: [["Decks", "3", "9"], [[{text: "Pri"}, {text: "ce"}], "0", "19"]]}}, {text: "No table"}];
  document.slides[1].shapes = [{shape: "rectangle", x: 0.1, y: 0.1, width: 0.2, height: 0.1}];
  const editor = createEditorSession(document), path = "slides.1.shapes.0", entry = () => editor.presentation.slides[1].shapes[0];
  assert.deepEqual(listTableCellTargets(editor.presentation, 1).map(({id, columns, rows}) => ({id, columns, rows})), [{id: "plans", columns: [{index: 0, name: ""}, {index: 1, name: "Free"}, {index: 2, name: "Pro"}], rows: [{index: 0, name: "Decks"}, {index: 1, name: "Price"}]}]);
  assert.deepEqual(listTableCellTargets(editor.presentation, 0), []);
  for (const edge of OVERLAY_ANCHOR_EDGES) setOverlayAnchor(editor, path, {block: "plans", column: "Pro", row: 1, edge, width: 1, height: 1, clip: true});
  assert.deepEqual([entry().at.edge, entry().at.column, entry().at.clip], ["bottom-end", "Pro", true]);
  assert.throws(() => setOverlayAnchor(createEditorSession(editor.presentation, {rejectInvalid: true}), path, {block: "plans", column: "Pro", point: 0, edge: "top"}), "a chart point and a table column are not combined");
  setShapeProperties(editor, path, {group: " frame ", textCurve: "wave"});
  assert.deepEqual([entry().group, entry().shape.textCurve], ["frame", "wave"]);
  setShapeProperties(editor, path, {group: ""});
  assert.equal(entry().group, undefined);
}
console.log("shape overlays ok");

// Use the same direction as composition, including inline/slide overrides.
{
  for (const [language, expected] of [['ar-SA', true], ['en-US', false], [{bcp47: 'ar-SA', direction: 'rtl'}, true], [{bcp47: 'ar-SA', direction: 'ltr'}, false], [{bcp47: 'en-US', direction: 'rtl'}, true]]) {
    const editor = createEditorSession({...deck(), language});
    assert.equal(slideIsRtl(editor.presentation, 0), expected, JSON.stringify(language));
  }
  const document = {...deck(), language: {bcp47: 'ar-SA', direction: 'rtl'}};
  document.slides[1].language = {bcp47: 'en-US', direction: 'ltr'};
  assert.equal(slideIsRtl(document, 0), true); assert.equal(slideIsRtl(document, 1), false);
  const editor = createEditorSession(document);
  setOverlayFrame(editor, 'slides.0.shapes.0', {x: -0.1, y: -0.2});
  assert.equal(editor.presentation.slides[0].shapes[0].x, -0.1);
  editor.undo(); assert.equal(editor.presentation.slides[0].shapes[0].x, 0.1);
}

// An explicitly authored center may cross the slide. Only omission uses the visible gallery default.
{
  for (const center of [{x:-.1,y:-.2},{x:1.2,y:1.3}]) {
    const editor=session(),before=structuredClone(editor.presentation);
    insertOverlayShape(editor,{slideIndex:0,shape:'ellipse',center});
    const entry=editor.presentation.slides[0].shapes.at(-1);
    assert.ok(Math.abs(entry.x+entry.width/2-center.x)<.0001);assert.ok(Math.abs(entry.y+entry.height/2-center.y)<.0001);
    assert.ok(center.x<0?entry.x<0:entry.x>1);assert.ok(entry.width>0&&entry.width<=1&&entry.height>0&&entry.height<=1);
    editor.undo();assert.deepEqual(editor.presentation,before,'one Undo removes exactly the signed-center insertion');
  }
  const editor=session();insertOverlayShape(editor,{slideIndex:0,shape:'ellipse'});const entry=editor.presentation.slides[0].shapes.at(-1);
  assert.ok(entry.x>=0&&entry.y>=0&&entry.x+entry.width<=1&&entry.y+entry.height<=1,'omitted center stays visible');
  for(const key of ['x','y'])for(const value of [NaN,Infinity,-Infinity]) {const before=structuredClone(editor.presentation);fails(()=>insertOverlayShape(editor,{slideIndex:0,shape:'ellipse',center:{x:.5,y:.5,[key]:value}}),'invalid-overlay');assert.deepEqual(editor.presentation,before);}
}
console.log('signed explicit center insertion and default visible placement passed');
