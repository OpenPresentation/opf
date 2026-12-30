// The 3D models of a deck, read once before it is drawn: `prepareModels(deck, { read })` gives the `models` option of `toSvg`, which draws each
// model as a still picture with its labels. Nothing is loaded for a deck without a model.
import { assetSource, modelValue, resolveVariables } from "@openpresentation/opf";

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/** Pictures inside a model file are read at most this large. */
const MAX_TEXTURE_SIDE = 2048;

/** The models a deck shows, in slide order: `{ value, source, path }`, `source` with its asset references followed. */
export function modelsOf(presentation) {
  const found = [];
  if (!isRecord(presentation) || !Array.isArray(presentation.slides)) return found;
  const visit = (node, path) => {
    if (Array.isArray(node)) node.forEach((child, index) => visit(child, `${path}.${index}`));
    else if (isRecord(node)) for (const [key, child] of Object.entries(node)) {
      const value = key === "model" ? modelValue(child) : undefined;
      if (value) found.push({ value, source: assetSource(presentation, value.src), path: `${path}.${key}` });
      else if (key !== "data" && key !== "design" && key !== "metadata") visit(child, `${path}.${key}`);
    }
  };
  presentation.slides.forEach((slide, index) => visit(slide, `slides.${index}`));
  return found;
}

function dataBytes(uri) {
  const comma = uri.indexOf(",");
  if (comma < 0 || !/;base64$/i.test(uri.slice(0, comma))) return undefined;
  return Uint8Array.from(atob(uri.slice(comma + 1).replace(/\s+/g, "")), (char) => char.charCodeAt(0));
}

/** Pixels of one or three numbers as RGBA. */
function withOpacity(data, channels) {
  const count = data.length / channels, out = new Uint8Array(count * 4);
  for (let at = 0; at < count; at++) { for (let part = 0; part < 3; part++) out[at * 4 + part] = data[at * channels + (channels < 3 ? 0 : part)]; out[at * 4 + 3] = 255; }
  return out;
}

/**
 * Reads the deck's model files. `read(source)` gives a file's bytes (a Uint8Array) or null; a data URI needs no `read`. `decode(bytes,
 * mediaType, { maxSide })` gives the pixels of a picture inside a model. `variables` are the values the deck is drawn with. Returns undefined
 * for a deck without models.
 */
export async function prepareModels(presentation, { read, decode, variables } = {}) {
  let deck = presentation;
  try { deck = resolveVariables(presentation, variables ?? {}, { examples: variables === undefined }).presentation; } catch { /* drawn as written, or refused, by the renderer */ }
  const sources = [...new Set(modelsOf(deck).map(({ source }) => source).filter((source) => !source.startsWith("asset:")))];
  if (!sources.length) return undefined;
  const [{ readModelFile, modelCamera, modelPins, modelRoom, projectModel, MODEL_MAX_BYTES }, { drawModel, rgbaPng }, { base64 }] = await Promise.all([import("@openpresentation/opf/model-file"), import("./model-still.js"), import("./base64.js")]);
  const files = new Map();
  await Promise.all(sources.map(async (source) => {
    try {
      const bytes = /^data:/i.test(source) ? dataBytes(source) : await read?.(source);
      if (!bytes) return files.set(source, { code: "model-missing", problem: "The file was not found, or may not be read here." });
      if (bytes.length > MODEL_MAX_BYTES) return files.set(source, { code: "model-unsupported", problem: `The file is larger than ${MODEL_MAX_BYTES / 1024 / 1024} MB.` });
      const file = readModelFile(bytes), notes = [];
      for (const image of file.images) {
        try {
          if (!decode) throw new Error("nothing here reads pictures");
          const { width, height, data, channels = 4 } = await decode(image.bytes, image.mediaType, { maxSide: MAX_TEXTURE_SIDE });
          image.pixels = { width, height, data: channels === 4 ? data : withOpacity(data, channels) };
        } catch (error) { notes.push(`A picture on the model's surface could not be read (${error instanceof Error ? error.message : String(error)}), so that surface has a plain color.`); }
      }
      return files.set(source, { bytes, file, notes, poses: new Map(), stills: new Map() });
    } catch (error) { return files.set(source, { code: error?.code === "model-unsupported" ? error.code : "model-unreadable", problem: error instanceof Error ? error.message : String(error) }); }
  }));

  const pose = (entry, apart) => { if (!entry.poses.has(apart)) entry.poses.set(apart, entry.file.pose(apart ? 1 : 0)); return entry.poses.get(apart); };
  return {
    /** The bytes of a model that was read. */
    bytes: (source) => files.get(source)?.bytes,
    /** Why a model was not read: `{ code, problem }`, or undefined. */
    problem: (source) => { const entry = files.get(source); return entry ? (entry.file ? undefined : { code: entry.code, problem: entry.problem }) : { code: "model-missing", problem: "The file was not read before the drawing." }; },
    /** The parsed file (`ModelFile`), for an exporter that writes the model itself. */
    file: (source) => files.get(source)?.file,
    /**
     * The still picture of `value` in `frame` ({ width, height }, in the slide's pixels): `{ png, href, camera, pins, notes }`. A pin is where a label holds
     * on in the frame, `{ part, text, above, x, y, seen }`, or undefined for a part the file does not have. `scale` is the slide's short edge over 720.
     */
    still(source, value, frame, { slideHeight, scale = 1, pixels = 2, picture = true }) {
      const entry = files.get(source);
      if (!entry?.file) return undefined;
      const key = JSON.stringify([value.view, value.labels, value.apart !== undefined, Math.round(frame.width * 10), Math.round(frame.height * 10), slideHeight, scale, pixels, picture]);
      if (!entry.stills.has(key)) {
        const apart = value.apart !== undefined && entry.file.comesApart, posed = pose(entry, apart), camera = modelCamera(posed, value.view, frame, slideHeight, modelRoom(value, scale));
        const drawn = picture || value.labels.length ? drawModel(posed, camera, frame, slideHeight, picture ? pixels : 1) : undefined, notes = [...entry.notes];
        const pins = modelPins(posed, value.labels).map((pin) => {
          if (!pin) return undefined;
          const point = pin.points.find(drawn.seen);
          return { part: pin.part, text: pin.text, above: pin.above, ...projectModel(point ?? pin.points[0], camera, frame, slideHeight), seen: point !== undefined };
        });
        if (value.apart !== undefined && !entry.file.comesApart) notes.push("The file has no animation named 'apart', so the model stays whole.");
        if (value.view.at !== undefined && !posed.part(value.view.at)) notes.push(`The file has no part named '${value.view.at}', so the camera looks at the middle of the model.`);
        const png = picture ? rgbaPng(drawn) : undefined;
        entry.stills.set(key, { ...(png ? { png, href: `data:image/png;base64,${base64(png)}` } : {}), camera, apart, pins, notes });
      }
      return entry.stills.get(key);
    },
  };
}
