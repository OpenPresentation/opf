/**
 * FR-18 in the title keys (OPF 0.38): the rule a title or a subtitle takes, `design.title.rule`, `design.titleSlide.title.rule` and
 * `design.subtitle.rule`: 'above', 'below', 'none' or `{ position, length, width, color, gap }`. These read a value the schema allows
 * into one normalized form and reject anything else, so the design resolution and composition agree on what a value means. FR-18: a block's
 * rule (`ContentPayload.rule`, BlockRule) is 'above', 'below' or `{ position, width, color }`, with the title rule's bounds. OPF 0.38 (A5): a rule's thickness is `width`, as a line's is everywhere.
 */

/** Where a rule stands: before the text ('above') or after it ('below'). */
export type RulePosition = 'above' | 'below';

/** A title's or subtitle's rule as composition reads it; the measures the author left out are absent (composition's TITLE_RULE_SIZE applies). */
export interface TitleRuleSpec {
  position: RulePosition;
  /** Reference pixels (at a 720 px short edge), or the heading area's whole width. */
  length?: number | 'full';
  /** The bar's thickness, in reference pixels (at a 720 px short edge). */
  width?: number;
  /** A ColorRef; absent, the tag's color. */
  color?: unknown;
  /** Reference pixels (at a 720 px short edge) between the rule and the text; absent, half the slide's gap. */
  gap?: number;
}

/** A block's rule as composition reads it (FR-18). */
export interface BlockRuleSpec {
  position: RulePosition;
  /** The rule's thickness, in reference pixels (at a 720 px short edge); absent, composition's LIST_RULE_WIDTH (the hairline between list rows). */
  width?: number;
  /** A ColorRef; absent, the scheme's border neutral. */
  color?: unknown;
}

/** The schema's bounds (BlockRule takes TitleRule's width bound). */
export const RULE_BOUNDS = Object.freeze({ length: 1280, width: 20, gap: 144 });
const RULE_KEYS = ['position', 'length', 'width', 'color', 'gap'];

const object = (value: unknown): Record<string, unknown> | undefined => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const positionOf = (value: unknown): RulePosition | undefined => value === 'above' || value === 'below' ? value : undefined;
const measure = (value: unknown, least: number, most: number, exclusive: boolean): boolean => typeof value === 'number' && Number.isFinite(value) && (exclusive ? value > least : value >= least) && value <= most;
const colorLike = (value: unknown): boolean => typeof value === 'string' ? value.trim() !== '' : object(value) !== undefined;

/**
 * A rule's value: the normalized rule, 'none', or undefined for a value the schema does not allow (absent included). The object form needs
 * its position; a measure out of the schema's range makes the whole value invalid, as the schema does.
 */
export function normalizeTitleRule(value: unknown): TitleRuleSpec | 'none' | undefined {
  if (value === 'none') return 'none';
  const position = positionOf(value);
  if (position) return { position };
  const entry = object(value);
  if (!entry) return undefined;
  const at = positionOf(entry.position);
  if (!at || Object.keys(entry).some(key => !RULE_KEYS.includes(key))) return undefined;
  if (entry.length !== undefined && entry.length !== 'full' && !measure(entry.length, 0, RULE_BOUNDS.length, true)) return undefined;
  if (entry.width !== undefined && !measure(entry.width, 0, RULE_BOUNDS.width, true)) return undefined;
  if (entry.color !== undefined && !colorLike(entry.color)) return undefined;
  if (entry.gap !== undefined && !measure(entry.gap, 0, RULE_BOUNDS.gap, false)) return undefined;
  return {
    position: at,
    ...(entry.length !== undefined ? { length: entry.length as number | 'full' } : {}),
    ...(entry.width !== undefined ? { width: entry.width as number } : {}),
    ...(entry.color !== undefined ? { color: entry.color } : {}),
    ...(entry.gap !== undefined ? { gap: entry.gap as number } : {}),
  };
}

/** Whether a value is a rule the schema allows ('above', 'below', 'none' or the object form). */
export const isTitleRule = (value: unknown): boolean => normalizeTitleRule(value) !== undefined;

const BLOCK_RULE_KEYS = ['position', 'width', 'color'];

/** A block rule's value, normalized; undefined for a value the schema does not allow (absent included). */
export function normalizeBlockRule(value: unknown): BlockRuleSpec | undefined {
  const position = positionOf(value);
  if (position) return { position };
  const entry = object(value);
  if (!entry) return undefined;
  const at = positionOf(entry.position);
  if (!at || Object.keys(entry).some(key => !BLOCK_RULE_KEYS.includes(key))) return undefined;
  if (entry.width !== undefined && !measure(entry.width, 0, RULE_BOUNDS.width, true)) return undefined;
  if (entry.color !== undefined && !colorLike(entry.color)) return undefined;
  return { position: at, ...(entry.width !== undefined ? { width: entry.width as number } : {}), ...(entry.color !== undefined ? { color: entry.color } : {}) };
}
