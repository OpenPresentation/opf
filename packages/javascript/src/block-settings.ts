/**
 * The settings of a shape, a picture or a connector, read from where the format keeps them (OPF 0.40): inside `shape`, `image` or
 * `connector`, each of which has a short form with no settings ("shape": "chevron", "image": "team.jpg").
 *
 * Drawing code wants one record with every setting of the block, whatever form the author chose. blockSettings gives it that: the
 * block's own keys, the settings of its shape or picture beside them, and `shape` as the DrawingML preset the geometry, the preview and
 * the PowerPoint export work with. It is a view for reading; it is never written back into a document.
 *
 * Shape names: the format spells out 28 names that DrawingML abbreviates (roundedRectangle is roundRect). They are translated here and
 * nowhere else on the way in, and by shapeNameOf on the way out (the PowerPoint importer, the editor's pickers, findings).
 */
import { PRESET_NAMES, PRESET_OF_NAME } from './generated/preset-names.js';
import { IMAGE_SOURCE } from './image-source.js';

type Rec = Record<string, any>;
const isRec = (value: unknown): value is Rec => value !== null && typeof value === 'object' && !Array.isArray(value);

const NAME_OF_PRESET: Readonly<Record<string, string>> = Object.freeze(Object.fromEntries(Object.entries(PRESET_OF_NAME).map(([name, preset]) => [preset, name])));

/** The 187 shape names of the format, in the order of its schema's families. */
export const SHAPE_NAMES: readonly string[] = Object.freeze(PRESET_NAMES.map((preset) => NAME_OF_PRESET[preset] ?? preset));
const NAMES: ReadonlySet<string> = new Set(SHAPE_NAMES);

/** Whether `value` is a shape name of the format. */
export const isShapeName = (value: unknown): value is string => typeof value === 'string' && NAMES.has(value);
/** The DrawingML preset a shape name draws; undefined for a name the format does not have. */
export const presetOfShape = (name: unknown): string | undefined => isShapeName(name) ? PRESET_OF_NAME[name] ?? name : undefined;
/** The shape name of a DrawingML preset (a string no preset has comes back unchanged). */
export const shapeNameOf = (preset: string): string => NAME_OF_PRESET[preset] ?? preset;

/** Marks a record blockSettings made, so asking twice gives the same record. Copied by a spread, ignored by JSON. */
export const SETTINGS = Symbol('opf.blockSettings');

/** The preset of a written name. A name the format does not have stays as written, so nothing draws it as something else by accident. */
const preset = (name: unknown): unknown => presetOfShape(name) ?? name;

/** `shape` as a frame takes it (a picture's mask, a surface, a card): a name, { name, adjust } or { path }. */
function frameShape(shape: unknown): Rec {
  if (!isRec(shape)) return shape === undefined ? {} : { shape: preset(shape) };
  const { name, ...rest } = shape;
  return { ...(name !== undefined ? { shape: preset(name) } : shape.path === undefined ? { shape: 'rect' } : {}), ...rest };
}

/**
 * Every setting of a content block or an overlay shape in one record: what the block holds itself, then what its picture, connector or
 * shape says. `image` stays as written. A block with none of the three comes back unchanged.
 */
export function blockSettings(block: unknown): Rec {
  if (!isRec(block)) return {};
  if ((block as Rec & { [SETTINGS]?: true })[SETTINGS]) return block;
  const { shape, ...own } = block;
  if (block.image !== undefined) {
    if (!isRec(block.image)) return { ...own, [SETTINGS]: true };
    const { src: _src, alt: _alt, title: _title, description: _description, mediaType: _mediaType, callouts: _callouts, shape: mask, ...settings } = block.image;
    return { ...own, ...settings, ...frameShape(mask), [SETTINGS]: true };
  }
  if (isRec(block.connector)) {
    const { adjust, stroke, alt, decorative } = block.connector;
    return { ...own, ...defined({ adjust, stroke, alt, decorative }), [SETTINGS]: true };
  }
  return shape === undefined ? block : { ...own, ...frameShape(shape), [SETTINGS]: true };
}

/** A surface's or a card's settings in one record: `shape` as a preset with its `adjust`, and the picture's fit, focus and overlay beside `image`. */
export function surfaceSettings(style: unknown): Rec {
  if (!isRec(style)) return {};
  if ((style as Rec & { [SETTINGS]?: true })[SETTINGS]) return style;
  const { shape, ...own } = style;
  const { fit, focus, overlay } = isRec(style.image) ? style.image : {} as Rec;
  return { ...own, ...frameShape(shape), ...defined({ fit, focus, overlay }), [SETTINGS]: true };
}

const defined = (values: Rec): Rec => Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));

/** Whether a block is a picture placed at an edge of the slide. */
export const isPlacedPicture = (block: unknown): boolean => isRec(block) && !Array.isArray(block.blocks) && isRec(block.image) && block.image.placement !== undefined;

const THEME_SLOTS: ReadonlySet<unknown> = new Set(['light1', 'light2', 'dark1', 'dark2']);

/** A background in the form the engines draw from, told apart by `type`. A gradient always has its angle; a picture's settings sit beside its `src`. */
export type BackgroundSettings =
  | { type: 'theme'; slot: 'light1' | 'light2' | 'dark1' | 'dark2' }
  | { type: 'solid'; color: unknown; opacity?: number }
  | { type: 'gradient'; gradient: Rec; opacity?: number; appearance?: 'dark' | 'light' }
  | { type: 'pattern'; pattern: Rec; opacity?: number }
  | ({ type: 'image'; src: string } & Rec);

/**
 * What a `background` says (design.background, a theme's background), undefined for none or for a value the format does not have.
 * The format writes a background as a shape's fill is written: a color or an image source as a string, or an object that holds
 * `color`, `gradient`, `pattern` or `image`. The name of one of the four background slots alone is PowerPoint's theme background, which a
 * `variant` replaces; every other background, `{ color: "dark2" }` too, is a fill of its own.
 */
export function backgroundSettings(value: unknown): BackgroundSettings | undefined {
  if (typeof value === 'string') {
    if (THEME_SLOTS.has(value)) return { type: 'theme', slot: value as 'light1' };
    return IMAGE_SOURCE.test(value) ? { type: 'image', src: value } : value ? { type: 'solid', color: value } : undefined;
  }
  if (!isRec(value)) return undefined;
  const opacity = value.opacity === undefined ? {} : { opacity: value.opacity as number }, appearance = value.appearance === undefined ? {} : { appearance: value.appearance as 'dark' };
  if (value.image !== undefined) {
    const picture = isRec(value.image) ? value.image : { src: value.image };
    return typeof picture.src === 'string' && picture.src ? { ...picture, type: 'image', src: picture.src, ...appearance, ...defined({ textPlacement: value.textPlacement }) } : undefined;
  }
  if (isRec(value.gradient)) return { type: 'gradient', gradient: { ...value.gradient, angle: value.gradient.angle ?? 90 }, ...opacity, ...appearance };
  if (isRec(value.pattern)) return { type: 'pattern', pattern: value.pattern, ...opacity };
  if (value.color === undefined) return undefined;
  if (value.lighten !== undefined || value.darken !== undefined) return { type: 'solid', color: value };
  return { type: 'solid', color: value.color, ...opacity };
}
