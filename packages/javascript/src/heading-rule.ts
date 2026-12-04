/**
 * FR-18 (OPF 0.38): the rules a title and a block take. A title's rule (`design.titleRule`, a layout's `title` region `rule`) is
 * 'above', 'below', 'none' or `{ position, width, thickness, color, gap }`; a block's rule (`ContentPayload.rule`) is 'above', 'below'
 * or `{ position, color, thickness }`. These read a value the schema allows into one normalized form and reject anything else, so the
 * design resolution, the layout template and composition agree on what a value means.
 */

/** Where a rule stands: before the title or block ('above') or after it ('below'). */
export type RulePosition = 'above' | 'below';

/** A title's rule as composition reads it; the measures the author left out are absent (composition's TITLE_RULE_SIZE applies). */
export interface HeadingRuleSpec {
  position: RulePosition;
  /** Reference pixels, or the heading area's whole width. */
  width?: number | 'full';
  /** Reference pixels. */
  thickness?: number;
  /** A ColorRef; absent, the tag's color. */
  color?: unknown;
  /** Reference pixels between the rule and the title; absent, half the slide's gap. */
  gap?: number;
}

/** A block's rule as composition reads it. */
export interface BlockRuleSpec {
  position: RulePosition;
  /** A ColorRef; absent, the scheme's border neutral. */
  color?: unknown;
  /** Reference pixels; absent, composition's LIST_RULE_WIDTH (the hairline between list rows). */
  thickness?: number;
}

const object = (value: unknown): Record<string, unknown> | undefined => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const positionOf = (value: unknown): RulePosition | undefined => value === 'above' || value === 'below' ? value : undefined;
const measure = (value: unknown, least: number, most: number, exclusive: boolean): boolean => typeof value === 'number' && Number.isFinite(value) && (exclusive ? value > least : value >= least) && value <= most;
const colorLike = (value: unknown): boolean => typeof value === 'string' ? value.trim() !== '' : object(value) !== undefined;

/**
 * A title rule's value: the normalized rule, 'none', or undefined for a value the schema does not allow (absent included). The object
 * form needs its position; a measure out of the schema's range makes the whole value invalid, as the schema does.
 */
export function headingRule(value: unknown): HeadingRuleSpec | 'none' | undefined {
  if (value === 'none') return 'none';
  const position = positionOf(value);
  if (position) return { position };
  const entry = object(value);
  if (!entry) return undefined;
  const at = positionOf(entry.position);
  if (!at || Object.keys(entry).some(key => !['position', 'width', 'thickness', 'color', 'gap'].includes(key))) return undefined;
  if (entry.width !== undefined && entry.width !== 'full' && !measure(entry.width, 0, 1920, true)) return undefined;
  if (entry.thickness !== undefined && !measure(entry.thickness, 0, 40, true)) return undefined;
  if (entry.gap !== undefined && !measure(entry.gap, 0, 120, false)) return undefined;
  if (entry.color !== undefined && !colorLike(entry.color)) return undefined;
  return {
    position: at,
    ...(entry.width !== undefined ? { width: entry.width as number | 'full' } : {}),
    ...(entry.thickness !== undefined ? { thickness: entry.thickness as number } : {}),
    ...(entry.color !== undefined ? { color: entry.color } : {}),
    ...(entry.gap !== undefined ? { gap: entry.gap as number } : {}),
  };
}

/** Whether a value is a title rule the schema allows ('above', 'below', 'none' or the object form). */
export const isHeadingRule = (value: unknown): boolean => headingRule(value) !== undefined;

/** A block rule's value, normalized; undefined for a value the schema does not allow (absent included). */
export function blockRule(value: unknown): BlockRuleSpec | undefined {
  const position = positionOf(value);
  if (position) return { position };
  const entry = object(value);
  if (!entry) return undefined;
  const at = positionOf(entry.position);
  if (!at || Object.keys(entry).some(key => !['position', 'color', 'thickness'].includes(key))) return undefined;
  if (entry.thickness !== undefined && !measure(entry.thickness, 0, 20, true)) return undefined;
  if (entry.color !== undefined && !colorLike(entry.color)) return undefined;
  return { position: at, ...(entry.color !== undefined ? { color: entry.color } : {}), ...(entry.thickness !== undefined ? { thickness: entry.thickness as number } : {}) };
}
