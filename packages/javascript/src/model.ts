/**
 * The `model` content kind: a 3D model that a web presenter shows live, PowerPoint gets as a real 3D model and every other output as a
 * still picture. These helpers read the authored value and place its labels, so every engine draws a model the same way. The file itself is
 * read by `@openpresentation/opf/model-file`.
 */

/** Where the camera stands, with its defaults. */
export interface ModelViewValue { turn: number; tilt: number; zoom: number; at?: string }

/** A model as authored in object form (a string is `{ src }`), with its defaults. */
export interface ModelValue {
  src: string;
  alt?: string;
  view: ModelViewValue;
  spin: boolean;
  /** The names pinned to parts, in source order. */
  labels: { part: string; text: string }[];
  apart?: "auto" | "click";
  preview?: string;
}

export const MODEL_DEFAULT_VIEW: Readonly<ModelViewValue> = Object.freeze({ turn: 30, tilt: 15, zoom: 1 });

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

/** The object form of a `model` value, or undefined when it is neither a source nor an object with one. */
export function modelValue(value: unknown): ModelValue | undefined {
  const own: Record<string, unknown> = typeof value === "string" ? { src: value } : isRecord(value) ? value : {};
  if (typeof own.src !== "string" || own.src === "") return undefined;
  const view = isRecord(own.view) ? own.view : {}, labels = isRecord(own.labels) ? own.labels : {};
  const number = (key: "turn" | "tilt" | "zoom") => (typeof view[key] === "number" && Number.isFinite(view[key]) ? view[key] : MODEL_DEFAULT_VIEW[key]);
  return {
    src: own.src,
    ...(typeof own.alt === "string" ? { alt: own.alt } : {}),
    view: { turn: number("turn"), tilt: number("tilt"), zoom: number("zoom") > 0 ? number("zoom") : 1, ...(typeof view.at === "string" && view.at !== "" ? { at: view.at } : {}) },
    spin: own.spin === true,
    labels: Object.entries(labels).flatMap(([part, text]) => (typeof text === "string" && text !== "" ? [{ part, text }] : [])),
    ...(own.apart === "auto" || own.apart === "click" ? { apart: own.apart } : {}),
    ...(typeof own.preview === "string" && own.preview !== "" ? { preview: own.preview } : {}),
  };
}

/** The size of a label's text, in reference pixels, and the room around it. */
export const MODEL_LABEL = Object.freeze({ fontSize: 20, height: 40, padding: 18, gap: 14, reach: 72, edge: 12, dot: 5 });
/** The room a model with labels leaves above and below it for them, in reference pixels. */
export const MODEL_LABEL_ROOM = MODEL_LABEL.height + MODEL_LABEL.edge * 2;

/** A label to place: the point of its part on the slide, whether it stands above or below, and the width of its text. */
export interface ModelLabelInput { x: number; y: number; above: boolean; textWidth: number }
/** A placed label: its box, and the line from the box to the point. */
export interface ModelLabelPlace { x: number; y: number; width: number; height: number; line: { x1: number; y1: number; x2: number; y2: number } }

/**
 * The labels of a model in its frame: one row above the parts and one below, moved apart so that none covers another. `scale` is the slide's
 * short edge in reference pixels over 720. The places come back in the order of `labels`.
 */
export function placeModelLabels(labels: readonly ModelLabelInput[], frame: { x: number; y: number; width: number; height: number }, scale = 1): ModelLabelPlace[] {
  const out: ModelLabelPlace[] = new Array(labels.length), height = MODEL_LABEL.height * scale, edge = MODEL_LABEL.edge * scale, gap = MODEL_LABEL.gap * scale;
  for (const above of [true, false]) {
    const row = labels.flatMap((label, index) => (label.above === above ? [{ label, index, width: label.textWidth + MODEL_LABEL.padding * 2 * scale, at: label.x }] : [])).sort((a, b) => a.at - b.at);
    if (!row.length) continue;
    const low = frame.x + edge, high = frame.x + frame.width - edge;
    // Each pass pushes neighbors apart, then a sweep from each side keeps the row inside the frame.
    for (let pass = 0; pass < 24; pass++) {
      for (let index = 1; index < row.length; index++) {
        const a = row[index - 1]!, b = row[index]!, over = (a.width + b.width) / 2 + gap - (b.at - a.at);
        if (over > 0) { a.at -= over / 2; b.at += over / 2; }
      }
      for (const entry of row) entry.at = Math.max(low + entry.width / 2, Math.min(high - entry.width / 2, entry.at));
    }
    for (let index = 1; index < row.length; index++) row[index]!.at = Math.max(row[index]!.at, row[index - 1]!.at + (row[index - 1]!.width + row[index]!.width) / 2 + gap);
    for (let index = row.length - 1; index >= 0; index--) {
      const next = row[index + 1];
      row[index]!.at = Math.min(row[index]!.at, next ? next.at - (next.width + row[index]!.width) / 2 - gap : high - row[index]!.width / 2);
    }
    const ys = row.map((entry) => entry.label.y), reach = MODEL_LABEL.reach * scale;
    const middle = above ? Math.max(frame.y + edge + height / 2, Math.min(...ys) - reach) : Math.min(frame.y + frame.height - edge - height / 2, Math.max(...ys) + reach);
    for (const { label, index, width, at } of row) out[index] = {
      x: at - width / 2, y: middle - height / 2, width, height,
      line: { x1: at, y1: above ? middle + height / 2 : middle - height / 2, x2: label.x, y2: label.y },
    };
  }
  return out;
}

/** Files of other 3D programs, which no engine reads. */
const OTHER_3D_FILE = /\.(?:gltf|obj|fbx|stl|dae|ply|usd[acz]?|3mf|blend|step|stp|iges|igs)(?:[?#]|$)/i;
/** Whether a model's source is a 3D file of another kind than the one the format takes (`.glb`). */
export const isOtherModelFile = (source: string): boolean => !/^data:/i.test(source) && OTHER_3D_FILE.test(source);
