// Between what native PowerPoint objects hold and how OPF writes it (OPF 0.40).
//
// The importer reads a native shape, picture or connector into one flat record: the block's keys, its settings beside them, and the DrawingML
// preset as its shape. The records the export tags its pictures with are that same view (core's blockSettings). OPF writes the settings inside
// `shape`, `image` and `connector` and spells the shape names out; core's one rewrite step, which `opf fix` uses too, puts them there. It leaves
// what is already in that form alone, so it is applied when a value is checked and once more when the document is finished.
import {renameRecordKeys} from '@openpresentation/opf';

/** A document, slide, block or overlay entry as OPF writes it. */
export const inFormat = value => renameRecordKeys(value);

/** A background read from a slide (`{type: 'solid', color}`, `{type: 'image', src, fit}` ...) as `design.background` states it. */
export const backgroundInFormat = value => value === undefined ? undefined : renameRecordKeys({design: {background: value}}).design.background;

/** The keys of an `image` object that say what the picture is; the others say how it is drawn. */
const PICTURE_ITSELF = ['src', 'alt', 'title', 'description', 'mediaType', 'callouts'];
/** An image without its drawing settings, which a picture's record keeps on their own. */
export const pictureItself = image => image !== null && typeof image === 'object' && !Array.isArray(image) ? Object.fromEntries(Object.entries(image).filter(([key]) => PICTURE_ITSELF.includes(key))) : image;
