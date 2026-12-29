// Picture libraries. A picture is named `<library>:<picture>` (`opf-maps:us-states`) wherever a deck writes a picture's source, as an
// icon is named `<set>:<name>`. A host registers libraries on its catalogs (`pictureLibraries`), each a record or a function that loads
// it. This module never reads a picture: a library says where its file is (an https address or a data URI) and what it shows.
//
// Engines never see a name. `expandPictures` returns a copy of the deck in which each name is an entry of the deck's `assets`
// (`asset:opf-maps.us-states`), so previews, exports and rules follow it as they follow any asset, and what the deck writes wins.
import { parseDrawing } from './drawing.js';
import { nearIconNames } from './icons.js';
import { LOGO_SHAPES } from './logos.js';
import { type PictureName, parsePictureName, rememberPictures } from './picture-names.js';

export { type PictureName, parsePictureName } from './picture-names.js';

/** One picture of a library. */
export interface LibraryPicture {
  /** The file: an https address or a data URI. */
  src: string;
  /** An SVG's PNG copy, for a host that cannot draw an SVG as a PNG itself (PowerPoint needs both). */
  png?: string;
  alt?: string;
  title?: string;
  mediaType?: string;
  width?: number;
  height?: number;
  /** The point that stays in view when the picture is cropped, and whether it is dark or light, for a background. */
  focus?: { x: number; y: number };
  appearance?: 'dark' | 'light';
  /**
   * The picture as a drawing in the deck's colors: SVG text whose colors are scheme colors (`var(--accent1)`), for light slides and for
   * dark ones. `src` is what a tool without drawings shows. A drawing suits both kinds of slide, so it has no `appearance`.
   */
  drawing?: { light: string; dark?: string };
  credit?: string;
}
/** A library: its name, license and pictures. `names` lists every picture when `pictures` holds only the ones asked for. */
export interface PictureLibraryRecord {
  name: string;
  license: string;
  credit?: string;
  pictures: Readonly<Record<string, LibraryPicture>>;
  names?: readonly string[];
}
export interface PictureLibraryRequest { pictures?: readonly string[] }
export type PictureLibraryLoader = (request?: PictureLibraryRequest) => Promise<unknown>;
export type RegisteredPictureLibrary = PictureLibraryRecord | PictureLibraryLoader;

export interface ResolvedPicture extends LibraryPicture { reference: string; library: string; picture: string; license: string }
export type PictureResolution =
  | { ok: true; picture: ResolvedPicture }
  | { ok: false; code: 'picture-unknown' | 'picture-unloaded'; message: string; suggestions?: string[] };
export interface PictureOptions {
  /** The catalogs the host registered: their `pictureLibraries` are where a name resolves. */
  catalogs?: readonly unknown[];
}

type Rec = Record<string, unknown>;
const isRec = (value: unknown): value is Rec => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What a key of a deck holds that is not drawn as a picture: data, records other keys name, and a chart's or table's cells. */
const NOT_PICTURES: ReadonlySet<string> = new Set(['assets', 'icons', 'catalogs', 'datasets', 'datasources', 'extensions', 'chart', 'table', 'variables']);
const PICTURE_KEYS: ReadonlySet<string> = new Set(['image', 'photo', 'preview', 'watermark']);

/** One place a deck writes a picture: the key, and the object and key that hold its value (a source string or `{ src }`). */
export interface PicturePlace { key: string; holder: Rec; name: string; path: string }

/**
 * Every place a deck (or a part of it) draws a picture: a block, a view, a card's surface, a shape, a quote's or a speaker's photo, a
 * header or footer, a watermark, a background, a logo, an image variable and a clip's or a web page's preview. Not its icons.
 */
export function picturePlaces(presentation: unknown): PicturePlace[] {
  const found: PicturePlace[] = [];
  const add = (key: string, holder: Rec, name: string, path: string) => { found.push({ key, holder, name, path: `${path}/${name}` }); };
  const hasSource = (value: unknown) => typeof value === 'string' || (isRec(value) && typeof value.src === 'string');
  const logo = (holder: Rec, path: string) => {
    const value = holder.logo;
    if (hasSource(value)) { add('logo', holder, 'logo', path); return; }
    if (!isRec(value)) return;
    for (const shape of LOGO_SHAPES) {
      const entry = value[shape];
      if (hasSource(entry)) add('logo', value, shape, `${path}/logo`);
      else if (isRec(entry)) for (const tone of ['onLight', 'onDark']) if (hasSource(entry[tone])) add('logo', entry, tone, `${path}/logo/${shape}`);
    }
  };
  const visit = (value: unknown, path: string): void => {
    if (Array.isArray(value)) { value.forEach((entry, index) => { visit(entry, `${path}/${index}`); }); return; }
    if (!isRec(value)) return;
    for (const [key, child] of Object.entries(value)) {
      if (NOT_PICTURES.has(key)) continue;
      if (key === 'logo') logo(value, path);
      else if (key === 'background') {
        // A background is an image source itself or holds the picture in `image`: both are the place 'background', which takes the picture's appearance.
        if (typeof child === 'string') add(key, value, key, path);
        else if (isRec(child) && hasSource(child.image)) { add(key, child, 'image', `${path}/background`); continue; }
      } else if (PICTURE_KEYS.has(key) && hasSource(child)) add(key, value, key, path);
      visit(child, `${path}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`);
    }
  };
  visit(presentation, '');
  const variables = isRec(presentation) && isRec(presentation.variables) ? presentation.variables : {};
  for (const [id, variable] of Object.entries(variables)) if (isRec(variable) && variable.type === 'image' && hasSource(variable.value)) add('variable', variable, 'value', `/variables/${id}`);
  return found;
}

/** The registered libraries by id. The first catalog that registers an id wins. */
function libraries(catalogs: readonly unknown[] | undefined): Map<string, RegisteredPictureLibrary> {
  const found = new Map<string, RegisteredPictureLibrary>();
  for (const catalog of catalogs ?? []) {
    const own = isRec(catalog) ? catalog.pictureLibraries : undefined;
    if (isRec(own)) for (const [id, library] of Object.entries(own)) if (!found.has(id) && (typeof library === 'function' || isRec(library))) found.set(id, library as unknown as RegisteredPictureLibrary);
  }
  return found;
}

const unknown = (message: string, suggestions: string[] = []): PictureResolution => ({ ok: false, code: 'picture-unknown', message, ...(suggestions.length ? { suggestions } : {}) });

/** One picture of a loaded library. */
function pictureOf(library: unknown, name: PictureName): PictureResolution {
  const reference = `${name.library}:${name.picture}`;
  if (!isRec(library) || !isRec(library.pictures)) return { ok: false, code: 'picture-unloaded', message: `The picture library ${name.library} could not be read: it has no pictures.` };
  const names = Array.isArray(library.names) ? library.names as string[] : Object.keys(library.pictures);
  const picture = Object.hasOwn(library.pictures, name.picture) ? library.pictures[name.picture] : undefined;
  if (picture === undefined) {
    if (names.includes(name.picture)) return { ok: false, code: 'picture-unloaded', message: `The picture ${reference} could not be read from its library.` };
    return unknown(`The picture library ${name.library} has no picture ${name.picture}.`, nearIconNames(name.picture, names).map((near) => `${name.library}:${near}`));
  }
  // A library is a host's data, not the deck author's: it may point to the web or hold the file, never to a file of this machine.
  const safe = (source: unknown) => typeof source === 'string' && /^(?:https:\/\/|data:image\/)/i.test(source);
  if (!isRec(picture) || !safe(picture.src)) return { ok: false, code: 'picture-unloaded', message: `The picture ${reference} has no https address or embedded file in its library.` };
  const { png, drawing, appearance, ...rest } = picture as unknown as LibraryPicture;
  // A drawing suits light and dark slides, so it leaves the slide's appearance alone.
  const drawn = isRec(drawing) && parseDrawing(drawing.light) ? { drawing: { light: drawing.light, ...(parseDrawing(drawing.dark) ? { dark: drawing.dark! } : {}) } } : undefined;
  const credit = rest.credit ?? (typeof library.credit === 'string' ? library.credit : undefined);
  return { ok: true, picture: { ...rest, ...(drawn ?? (appearance ? { appearance } : {})), ...(safe(png) ? { png: png! } : {}), ...(credit ? { credit } : {}), reference, ...name, license: String(library.license ?? '') } };
}

/** Resolve names, asking each library once for all the pictures it is named for. */
async function resolveAll(names: readonly PictureName[], options: PictureOptions): Promise<Map<string, PictureResolution>> {
  const registered = libraries(options.catalogs), asked = new Map<string, Set<string>>(), resolved = new Map<string, PictureResolution>();
  for (const { library, picture } of names) (asked.get(library) ?? asked.set(library, new Set()).get(library)!).add(picture);
  await Promise.all([...asked].map(async ([id, pictures]) => {
    const settle = (answer: (name: PictureName) => PictureResolution) => { for (const picture of pictures) resolved.set(`${id}:${picture}`, answer({ library: id, picture })); };
    const library = registered.get(id);
    if (!library) {
      const known = [...registered.keys()].sort();
      settle(({ picture }) => unknown(`No picture library ${id} is registered${known.length ? ` (libraries: ${known.join(', ')})` : ''}.`, nearIconNames(id, known).map((near) => `${near}:${picture}`)));
      return;
    }
    let loaded: unknown = library;
    if (typeof library === 'function') {
      try { loaded = await library({ pictures: [...pictures].sort() }); } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        settle(({ picture }) => ({ ok: false, code: 'picture-unloaded', message: `The picture ${id}:${picture} could not be loaded: ${reason}` }));
        return;
      }
      if (isRec(loaded) && isRec(loaded.default) && !isRec(loaded.pictures)) loaded = loaded.default;
    }
    settle((name) => pictureOf(loaded, name));
  }));
  return resolved;
}

/** Look up one name: the address, description, credit and license of its picture. The picture itself is not read. */
export async function resolvePicture(reference: string, options: PictureOptions = {}): Promise<PictureResolution> {
  const name = parsePictureName(reference);
  if (!name) return unknown(`${JSON.stringify(reference)} is not a picture's name: write "<library>:<picture>", such as "opf-maps:us-states".`);
  return (await resolveAll([name], options)).get(`${name.library}:${name.picture}`)!;
}

export interface ExpandedPictures<T> {
  /** The deck with each name as an entry of its `assets`; the deck itself when it names no picture. */
  document: T;
  /** The pictures the deck uses, each once. */
  used: ResolvedPicture[];
  /** The names that did not resolve, left as written, with the JSON Pointer of each place. */
  missing: { path: string; reference: string; code: 'picture-unknown' | 'picture-unloaded'; message: string; suggestions?: string[] }[];
}

/**
 * Give a deck the pictures it names. Each name becomes an entry of `assets` with the library's address and description, and the place
 * that names it refers to the entry. A background also takes the library's `appearance` and `focus`. What the deck writes wins. An
 * `icon` may name a library's picture too, when no icon set has that id. `raster` uses an SVG's PNG copy where the library has one.
 *
 * `remember` is for a host that draws the deck as written (`toSvg`) and answers the names in its `imageResolver`: the drawing then knows
 * the tone and focus of a background and the file of an icon. It is kept by name for the whole process, so a server that draws the
 * decks of several customers draws the `document` returned here instead.
 */
export async function expandPictures<T>(document: T, options: PictureOptions & { raster?: boolean; remember?: boolean } = {}): Promise<ExpandedPictures<T>> {
  if (!isRec(document)) return { document, used: [], missing: [] };
  const copy = structuredClone(document) as Rec;
  const iconSets = new Set<string>();
  const catalogs = isRec(copy.catalogs) ? Object.values(copy.catalogs) : [];
  for (const catalog of [...catalogs, ...(options.catalogs ?? [])]) if (isRec(catalog) && isRec(catalog.iconSets)) for (const id of Object.keys(catalog.iconSets)) iconSets.add(id);
  const registered = libraries(options.catalogs);

  const wanted: { place: PicturePlace; name: PictureName }[] = [];
  const want = (place: PicturePlace, icon = false) => {
    const value = place.holder[place.name], name = parsePictureName(isRec(value) ? value.src : value);
    if (name && (!icon || (registered.has(name.library) && !iconSets.has(name.library)))) wanted.push({ place, name });
  };
  for (const place of picturePlaces(copy)) want(place);
  if (isRec(copy.assets)) for (const id of Object.keys(copy.assets)) want({ key: 'asset', holder: copy.assets, name: id, path: `/assets/${id}` });
  const icons = (value: unknown, path: string): void => {
    if (Array.isArray(value)) { value.forEach((entry, index) => { icons(entry, `${path}/${index}`); }); return; }
    if (!isRec(value)) return;
    for (const [key, child] of Object.entries(value)) {
      if (key === 'icon') { if (isRec(child)) want({ key, holder: child, name: 'name', path: `${path}/icon/name` }, true); else want({ key, holder: value, name: key, path: `${path}/icon` }, true); }
      else icons(child, `${path}/${key}`);
    }
  };
  icons(copy.slides, '/slides');
  if (!wanted.length) return { document, used: [], missing: [] };

  const resolved = await resolveAll(wanted.map(({ name }) => name), options);
  if (options.remember) rememberPictures([...resolved].map(([reference, answer]) => [reference, answer.ok
    ? { src: answer.picture.src, ...(answer.picture.appearance ? { appearance: answer.picture.appearance } : {}), ...(answer.picture.focus ? { focus: answer.picture.focus } : {}), ...(answer.picture.drawing ? { drawing: answer.picture.drawing } : {}) }
    : undefined] as const));
  const used = new Map<string, ResolvedPicture>(), missing: ExpandedPictures<T>['missing'] = [], entries = new Map<string, string>();
  const assets: Rec = isRec(copy.assets) ? copy.assets : {};
  const entryOf = (picture: ResolvedPicture): Rec => ({
    src: options.raster && picture.png ? picture.png : picture.src,
    ...(picture.alt !== undefined ? { alt: picture.alt } : {}),
    ...(picture.title !== undefined ? { title: picture.title } : {}),
    ...(picture.credit !== undefined ? { description: picture.credit } : {}),
    ...(picture.mediaType !== undefined && !(options.raster && picture.png) ? { mediaType: picture.mediaType } : {}),
    ...(picture.drawing ? { drawing: picture.drawing } : {}),
  });
  const assetFor = (picture: ResolvedPicture): string => {
    const known = entries.get(picture.reference);
    if (known) return known;
    let id = `${picture.library}.${picture.picture}`;
    while (Object.hasOwn(assets, id)) id += '_';
    assets[id] = entryOf(picture);
    entries.set(picture.reference, `asset:${id}`);
    return `asset:${id}`;
  };
  for (const { place, name } of wanted) {
    const reference = `${name.library}:${name.picture}`, answer = resolved.get(reference)!, { holder } = place, value = holder[place.name];
    if (!answer.ok) { missing.push({ path: isRec(value) ? `${place.path}/src` : place.path, reference, code: answer.code, message: answer.message, ...(answer.suggestions ? { suggestions: answer.suggestions } : {}) }); continue; }
    const { picture } = answer;
    used.set(reference, picture);
    if (place.key === 'asset') { const entry = entryOf(picture); holder[place.name] = isRec(value) ? { ...entry, ...value, src: entry.src } : entry; continue; }
    const src = assetFor(picture);
    if (place.key === 'background') {
      const image = { ...(picture.focus ? { focus: picture.focus } : {}), ...(isRec(value) ? value : {}), src }, appearance = picture.appearance ? { appearance: picture.appearance } : {};
      if (place.name === 'background') holder.background = { image, ...appearance };
      else Object.assign(holder, { image, ...appearance, ...(holder.appearance !== undefined ? { appearance: holder.appearance } : {}) });
    } else holder[place.name] = isRec(value) ? { ...value, src } : src;
  }
  if (used.size) copy.assets = assets;
  return { document: copy as T, used: [...used.values()], missing };
}
