import { assetSource } from "@openpresentation/opf";
import { brandObjects, sampleMark } from "./studio-brand.js";
import { imageDataUri, readImageFile } from "./assets.js";
import {
  HEADER_FOOTER_ZONES, LOGO_BACKGROUNDS, LOGO_SHAPES, ZONE_VALUES, insertZoneValue,
  readLogoChoice, readOrganizationLogo, setDesignOption, setHeaderFooterZone, setOrganizationLogo,
} from "./design-options.js";

function scope(target) {
  return target.path.startsWith("slides.") ? { slideIndex: Number(target.path.split(".")[1]) } : {};
}

export function imageField(editor, upload, label, apply) {
  upload?.(label, async (file) => {
    const before = editor.readSource().text;
    const image = await readImageFile(file);
    const after = editor.readSource();
    if (before !== after.text || after.draft) throw new Error("The document changed. Choose the image again.");
    apply(imageDataUri(image.bytes, image.mediaType), image.mediaType);
  });
}

function furniture(target, editor, select, fields, choose, upload) {
  const { value, key, path } = target;
  const options = scope(target);
  const zone = HEADER_FOOTER_ZONES[choose?.("Zone", 3, HEADER_FOOTER_ZONES) ?? 0];
  const item = value[zone] ?? {};
  const update = (changes) => setHeaderFooterZone(editor.session, key, zone, changes, options);
  const entries = [["text", "Zone text", item.text]];
  if (typeof item.date === "string" || item.date == null) entries.push(["date", "Fixed date", item.date]);
  fields?.(entries, (values) => update(Object.fromEntries(entries.filter(([k]) => values[k] !== (item[k] ?? "")).map(([k]) => [k, values[k]]))));
  select("Insert value", ["Choose…", ...ZONE_VALUES.map(v => v.label)], "Choose…", (choice) => {
    const token = ZONE_VALUES.find(v => v.label === choice);
    if (token) insertZoneValue(editor.session, key, zone, token.name, options);
  });
  for (const [field, label, choices] of [["fontSize", "Type size", [12, 14, 16, 18, 20, 24]], ["fontWeight", "Type weight", [400, 500, 600, 700]]]) {
    const current = String(value[field] ?? "Inherit");
    select(label, [...new Set(["Inherit", ...choices.map(String), current])], current, (choice) => {
      const next = value === "none" ? {} : { ...value };
      if (choice === "Inherit") delete next[field];
      else next[field] = Number(choice);
      editor.session.set(path, next, { rejectInvalid: true });
    });
  }
  imageField(editor, upload, "Zone image", (image) => update({ image }));
}

function watermark(target, editor, select, fields, _choose, upload) {
  const { path, value } = target;
  const opacity = value.opacity ?? 0.08;
  const stamp = (next) => editor.session.set(path, next, { rejectInvalid: true });
  fields?.([["text", "Stamp text", value.text]], ({ text }) => stamp({ text, opacity }));
  if (value !== "none") select("Opacity", [...new Set(["0.05", "0.08", "0.12", "0.15", "0.2", "0.3", String(opacity)])], String(opacity), (choice) =>
    stamp({ ...(value.text != null ? { text: value.text } : { src: value.src ?? value }), opacity: Number(choice) }));
  imageField(editor, upload, "Stamp image", (src) => stamp({ src, opacity }));
}

function logo(target, editor, select, _fields, choose, upload) {
  const deck = editor.getDocument();
  const { organization } = target;
  const state = readOrganizationLogo(deck, { organization });
  const choice = readLogoChoice(deck);
  const variants = LOGO_SHAPES.filter(shape => state.shapes[shape]);
  const shape = variants.includes(choice.shape) ? choice.shape : variants[0] ?? "all";
  if (variants.length) select("Cover variant", variants, shape, (next) =>
    setDesignOption(editor.session, "logo", { organization: state.organization.id, shape: next }));
  const split = state.shapes[shape];
  const backgrounds = split?.onLight || split?.onDark ? ["onLight", "onDark", "both"] : LOGO_BACKGROUNDS;
  const background = shape === "all" ? "both" : backgrounds[choose?.("Background", 3, backgrounds) ?? 0];
  const replace = (source) => setOrganizationLogo(editor.session, shape, source, { organization, background });
  const selected = split?.[background] ?? state.all;
  const source = selected?.src && assetSource(deck, selected.src);
  const current = ["Orchard", "Harbor"].find(name => sampleMark(name, shape, background === "onDark").src === source) ?? "Custom";
  select("Artwork", current === "Custom" ? ["Custom", "Orchard", "Harbor"] : ["Orchard", "Harbor"], current, (name) => {
    if (name !== "Custom") replace(sampleMark(name, shape, background === "onDark"));
  });
  imageField(editor, upload, "Logo image", replace);
}

export const brandStudios = Object.fromEntries(Object.entries({ furniture, watermark, logo }).map(([kind, controls]) => [
  kind, { kind, objects: (deck, index) => brandObjects(deck, index, kind), controls },
]));
