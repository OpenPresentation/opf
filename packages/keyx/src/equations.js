// Equations, which the format has no object for: how an outline says which equation it is.
import { mathToText, parseMath } from '@openpresentation/opf/composition';

/** The extra width of a piece of text beside an equation, in pixels. */
export const SPARE = 24;
/** The description of the group that holds a title with an equation in it. */
export const TITLE_LINE = 'Title';

/** An equation's description, for people who listen to the slide and for the way back: what it says, then its LaTeX. */
export const equationWords = (words, tex) => `${words} (LaTeX: ${tex})`;

/** The equation a description names. Undefined unless its words and its LaTeX still say the same. */
export function equationIn(description) {
  const [, words, tex] = /^([\s\S]*?) \(LaTeX: ([\s\S]+)\)$/.exec(description ?? '') ?? [];
  if (!tex) return undefined;
  const parsed = parseMath(tex);
  return !parsed.issue && mathToText(parsed.node) === words ? { tex, words } : undefined;
}
