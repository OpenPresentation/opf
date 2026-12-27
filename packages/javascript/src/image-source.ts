// What a string shorthand that can also be a color or an icon's name accepts as a picture's source (opf.schema.json ImageSource): an
// asset, an address, a data URI, a library's picture (`opf-backgrounds:dune`) or a file: a path that starts with `./`, `../`, `/`, a
// Windows drive or `file:`, or one that ends in a file extension.
const FILE = String.raw`\.{1,2}/|/(?!/)|file:|[A-Za-z]:[\\/]`;
export const IMAGE_SOURCE = new RegExp(String.raw`^(?:asset:|https://|data:|${FILE}|(?!(?:var|slide|pkg|blob|http):)[a-z][a-z0-9-]+:[a-z0-9][a-z0-9-]*$|(?!//)[^:#]+\.[A-Za-z0-9]{2,5}$)`);
/** The same for an icon, whose file is an SVG; `<set>:<name>` and a bare name are icons of their own. */
export const ICON_SOURCE = new RegExp(String.raw`^(?:asset:|https://|data:|${FILE}|(?!//)[^:#]+\.[sS][vV][gG]$)`);
