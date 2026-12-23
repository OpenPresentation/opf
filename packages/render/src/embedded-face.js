import { base64, base64Length } from "./base64.js";

// The faces a registry offers for embedding (`embeddedFonts`) carry their file as a data URL, which for the whole office pack is tens of
// megabytes of text, while a slide embeds the few faces it draws, cut to its characters. So `dataUrl` is made when it is first read: an
// enumerable accessor that answers the same string as a plain property (a spread, JSON or an assignment work as before). The renderer
// asks this module about the faces it made itself instead of reading the URL.
const sources = new WeakMap();

/** `fields` with the face's `dataUrl`, encoded on first read. `kept` holds the encoded URL of the registry's face, shared by every list. */
export function embeddedFace(fields, face) {
  const prefix = `data:font/${face.format};base64,`;
  const get = () => (face.dataUrl ??= prefix + base64(face.data));
  sources.set(get, { data: face.data, prefix });
  return Object.defineProperty(fields, "dataUrl", {
    get, enumerable: true, configurable: true,
    set(value) { Object.defineProperty(this, "dataUrl", { value, enumerable: true, configurable: true, writable: true }); },
  });
}

/** The bytes and URL prefix behind a face whose `dataUrl` is still the registry's own; undefined for any other face. */
export function embeddedSource(font) {
  const get = font === null || typeof font !== "object" ? undefined : Object.getOwnPropertyDescriptor(font, "dataUrl")?.get;
  return get && sources.get(get);
}

/** The length of the face's data URL. */
export function dataUrlLength(font) {
  const source = embeddedSource(font);
  return source ? source.prefix.length + base64Length(source.data) : font.dataUrl.length;
}

/** A copy of the face with some fields replaced; its data URL stays unread. */
export function withFields(font, fields) {
  return Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(font), ...Object.getOwnPropertyDescriptors(fields) });
}
