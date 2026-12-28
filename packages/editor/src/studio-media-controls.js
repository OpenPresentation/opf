import { mediaObjects } from "./studio-media.js";
import { IMAGE_EDGES, IMAGE_FITS, readImageTreatments, setImageTreatment } from "./image-options.js";
import { EMBED_ASPECT_PRESETS, readEmbed, setEmbed } from "./embed-options.js";
import { countAssetReferences } from "./image-crop.js";
import { imageField } from "./studio-brand-controls.js";
import { assetIdOf, prepareImageAsset, readImageFile } from "./assets.js";

export async function addPictureAsset(editor, file) {
  const before = editor.readSource().text;
  const image = await readImageFile(file);
  const after = editor.readSource();
  if (before !== after.text || after.draft) throw new Error("The document changed. Choose the image again.");
  const deck = editor.getDocument();
  const asset = prepareImageAsset(deck, image);
  const slide = { title: "New picture", blocks: [{ image: { src: asset.reference, fit: "contain" } }] };
  editor.session.applyPatch([...asset.patches, { op: "add", path: "/slides/-", value: slide }], { rejectInvalid: true });
  editor.setSlide(deck.slides.length);
  return "assets." + asset.id;
}

const record = value => typeof value === "string" ? { src: value } : value;
function replace(editor, target, value) {
  const path = "/" + (target.parts ?? target.path.split(".")).join("/");
  editor.session.applyPatch([{ op: "replace", path, value }], { rejectInvalid: true });
}

function choice(select, label, options, selected, apply) {
  const current = String(selected ?? "Inherit");
  select(label, [...new Set([current, ...options])], current, item => {
    if (item !== current) apply(item);
  });
}
function imageControls(target, editor, select) {
  const { owner } = target;
  if (!owner.includes(".blocks.")) return;
  const current = readImageTreatments(editor.getDocument(), owner);
  const set = (patch) => setImageTreatment(editor.session, owner, patch);
  choice(select, "Picture fit", IMAGE_FITS, current.fit, fit => set({ fit }));
  choice(select, "Mask", ["rectangle", "roundedRectangle", "ellipse", "hexagon", "diamond"], current.shape, shape =>
    set({ shape, adjust: null }));
  choice(select, "Picture opacity", ["1", "0.8", "0.6", "0.4"], current.opacity ?? 1, value => set({ opacity: Number(value) }));
  const focus = current.focus ?? { x: 0.5, y: 0.5 };
  for (const axis of ["x", "y"]) choice(select, "Focus " + axis, ["0", "0.25", "0.5", "0.75", "1"], focus[axis],
    value => set({ fit: "cover", focus: { ...focus, [axis]: Number(value) } }));
  if (current.placeable) {
    const edges = IMAGE_EDGES.filter(edge => !current.usedEdges.includes(edge));
    choice(select, "Slide edge", ["Inline", ...edges], current.placement?.edge ?? "Inline",
      edge => set({ placement: edge === "Inline" ? null : { ...current.placement, edge } }));
    if (current.placement) choice(select, "Edge share", ["0.25", "0.4", "0.5", "0.6", "0.75"], current.placement.size ?? 0.5,
      size => set({ placement: { ...current.placement, size: Number(size) } }));
  }
}

function mediaControls(target, editor, select, fields, choose, upload) {
  const { family, value, owner } = target;
  if (family === "embed") {
    const current = readEmbed(editor.getDocument(), owner);
    const set = patch => setEmbed(editor.session, owner, patch);
    const options = EMBED_ASPECT_PRESETS;
    const ratio = current.aspectRatio ?? options[0].value;
    choice(select, "Frame ratio", options.map(item => item.id), options.find(item => item.value === ratio)?.id ?? ratio,
      id => set({ aspectRatio: options.find(item => item.id === id).value }));
    fields?.([["title", "Page title", current.title], ["source", "Page address", current.src], ["preview", "Preview image", current.preview]],
      next => set({ src: next.source, title: next.title || null, preview: next.preview || null }));
    imageField(editor, upload, "Upload preview", preview => set({ preview }));
    return;
  }
  if (family === "image") imageControls(target, editor, select);
  const media = record(family === "asset" ? value : value[family]);
  const controls = [["title", family === "asset" ? "Asset title" : family === "video" ? "Video title" : "Picture title", media.title],
    ["alt", "Alternative text", media.alt]];
  if (!media.src.startsWith("data:")) controls.push(["source", "Source", media.src]);
  if (family === "asset") controls.push(["mediaType", "Media type", media.mediaType]);
  const caption = owner && (value.caption == null || typeof value.caption === "string");
  if (caption) controls.push(["caption", "Caption", value.caption]);
  fields?.(controls, next => {
    const updated = { ...media };
    for (const [key, , initial] of controls) {
      if (key === "caption" || next[key] === (initial ?? "")) continue;
      if (key === "source") updated.src = next[key].trim();
      else if (next[key]) updated[key] = next[key];
      else delete updated[key];
    }
    if (!updated.src) throw new Error("Choose a source for this media item.");
    if (family === "asset") return replace(editor, target, updated);
    const block = { ...editor.session.get(owner), [family]: updated };
    if (caption) {
      if (next.caption) block.caption = next.caption;
      else delete block.caption;
    }
    editor.session.set(owner, block, { rejectInvalid: true });
  });
  if (family === "image" || (family === "asset" && !media.mediaType?.startsWith("video/"))) {
    imageField(editor, upload, family === "image" ? "Replace picture" : "Replace asset", (src, mediaType) =>
      replace(editor, target, { ...media, src, mediaType }));
  }
}

export function mediaSettings(deck, target) {
  const { family, value } = target;
  if (!Object.hasOwn(mediaStudios, family)) return {};
  const source = family === "embed" ? value.embed.preview : value[family];
  const id = family === "asset" ? target.id : assetIdOf(source);
  return id ? { asset: id, references: countAssetReferences(deck, id), record: deck.assets?.[id] } : {};
}

export const mediaStudios = Object.fromEntries(["image", "video", "embed", "asset"].map(kind => [
  kind, { kind, objects: (deck, index) => mediaObjects(deck, index, kind), controls: mediaControls },
]));
