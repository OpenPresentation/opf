// A library's picture by its name (`opf-maps:us-states`), and what `expandPictures(deck, { remember: true })` learned of it. The
// synchronous code (composition, colors, icons) reads it for a deck that is drawn as written, its names answered by the host's `imageResolver`.
export interface PictureName { library: string; picture: string }
/** What a library says of a picture that the drawing of its slide depends on, beside the picture itself. */
export interface RememberedPicture { src: string; appearance?: 'dark' | 'light'; focus?: { x: number; y: number }; drawing?: { light: string; dark?: string } }

/** Two characters at least, so a Windows drive (`C:pictures`) is a path. */
const NAME = /^([a-z][a-z0-9-]+):([a-z0-9][a-z0-9-]*)$/;
/** Words that already mean something before a colon. No library can take them. */
const RESERVED: ReadonlySet<string> = new Set(['asset', 'blob', 'data', 'file', 'http', 'https', 'pkg', 'slide', 'var']);

/** A `<library>:<picture>` name, or undefined for any other source (an address, a path, a data URI, an `asset:` reference). */
export function parsePictureName(value: unknown): PictureName | undefined {
  const match = typeof value === 'string' ? NAME.exec(value.trim()) : null;
  return match && !RESERVED.has(match[1]!) ? { library: match[1]!, picture: match[2]! } : undefined;
}

/** Shared by every copy of core in the process, as the icon registry is (icons.ts): the copy that loads may not be the one that draws. */
const PICTURES = Symbol.for('@openpresentation/opf/remembered-pictures/v1');
type Remembered = ReadonlyMap<string, RememberedPicture>;
const shared = globalThis as Record<symbol, Remembered | undefined>;
const same = (a: RememberedPicture | undefined, b: RememberedPicture | undefined) => a === b || (a !== undefined && b !== undefined && a.src === b.src && a.appearance === b.appearance && a.focus?.x === b.focus?.x && a.focus?.y === b.focus?.y && a.drawing?.light === b.drawing?.light && a.drawing?.dark === b.drawing?.dark);

/** Keep what the libraries answered, by name; `undefined` forgets a name that no longer resolves. A change makes a new map (rememberedPictures). */
export function rememberPictures(answers: Iterable<readonly [string, RememberedPicture | undefined]>): void {
  const current = shared[PICTURES], next = new Map(current);
  let changed = false;
  for (const [reference, picture] of answers) {
    if (same(current?.get(reference), picture)) continue;
    changed = true;
    if (picture) next.set(reference, picture); else next.delete(reference);
  }
  if (changed) shared[PICTURES] = next;
}
let reads = 0;
/** How many library names this copy of core has looked up: whether a composition depends on what is remembered (composition-cache.ts). */
export const pictureReads = (): number => reads;
/** Everything remembered; another map once anything in it changed. */
export const rememberedPictures = (): Remembered | undefined => shared[PICTURES];
/** What is remembered of the picture a source names; undefined for any other source. */
export function rememberedPicture(source: unknown): RememberedPicture | undefined {
  const name = parsePictureName(source);
  if (!name) return undefined;
  reads++;
  return shared[PICTURES]?.get(`${name.library}:${name.picture}`);
}
