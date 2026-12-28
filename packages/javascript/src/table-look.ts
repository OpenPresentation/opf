/**
 * How a table is drawn (OPF 0.40): `table.style`, `design.table`, `table.gap` and `table.highlight.columns`, resolved to the fill, text color
 * and edges of each cell. The preview, the PPTX export and the contrast check all ask here, so they draw and judge the same table.
 */
import {tableGroundMix,tableHeaderColor,tableHighlightColor} from './color.js';
import type {TableBorder,TableCellStyle} from './table.js';
export const TABLE_STYLE_PRESETS = ['lines','banded','grid','plain'] as const;
export type TableStylePreset = typeof TABLE_STYLE_PRESETS[number];
/** The colors of a table's header or body cells as written: ColorRefs, or `none` for no fill. */
export interface TableSectionLook { fill?: unknown; color?: unknown }
/** A table's resolved style: every field from the nearest level that writes it. */
export interface TableLook { preset: TableStylePreset; header: TableSectionLook; body: TableSectionLook }
type Edge = 'top'|'right'|'bottom'|'left';
/** What the look gives one cell, under the cell's own style. */
export interface TableCellLook {
  /** A ColorRef, `none`, or a share of the text color mixed into the ground the table sits on. Absent: the header's own soft fill, or no fill. */
  fill?: unknown;
  /** A share of the text color mixed into the ground (a shaded row, a tile). */
  mix?: number;
  color?: unknown;
  /** Absent: a rule under every row. Else the edges drawn, and no others. */
  borders?: Partial<Record<Edge,TableBorder>>;
}
/** Share of the text color mixed into the ground for the shaded rows of a banded table. */
export const TABLE_BAND_MIX = 0.08;
/** Share of the text color mixed into the ground for the body cells of a table with a `gap`. */
export const TABLE_TILE_MIX = 0.04;
/** The line under the header of a `plain` table, in reference pixels. */
const PLAIN_RULE_WIDTH = 1.5;
const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const preset = (value: unknown): TableStylePreset | undefined => (TABLE_STYLE_PRESETS as readonly unknown[]).includes(value) ? value as TableStylePreset : undefined;

/** The look of a table from its levels (`table.style`, then the design.table values), the nearest first: each field from the first level that writes it. */
export function resolveTableLook(levels: readonly unknown[]): TableLook {
  const look: TableLook = {preset: 'lines', header: {}, body: {}};
  for (const level of [...levels].reverse()) {
    const style = typeof level === 'string' ? {preset: level} : record(level);
    look.preset = preset(style.preset) ?? look.preset;
    for (const section of ['header', 'body'] as const) {
      const own = record(style[section]);
      for (const key of ['fill', 'color'] as const) if (own[key] !== undefined) look[section][key] = own[key];
    }
  }
  return look;
}
/** Whether a look draws as tables always have, so nothing but the cells' own styles counts. */
export function plainLines(look: TableLook): boolean {
  return look.preset === 'lines' && !Object.keys(look.header).length && !Object.keys(look.body).length;
}
/** The `gap` of a table in reference pixels, 0 without one. */
export function tableGap(table: unknown): number {
  const gap = record(table).gap;
  return typeof gap === 'number' && Number.isFinite(gap) && gap > 0 ? gap : 0;
}
/** The look of one cell. `bodyRow` counts from the first row after the header; `empty` says the cell shows nothing. */
export function tableCellLook(look: TableLook, cell: {header: boolean; row: number; column: number; rowSpan: number; colSpan: number}, table: {headerRows: number; gap: number; empty: boolean; rtl?: boolean}): TableCellLook {
  const section = cell.header ? look.header : look.body, shaded = look.preset === 'banded' && !cell.header && (cell.row - table.headerRows) % 2 === 0;
  const result: TableCellLook = {};
  if (section.color !== undefined) result.color = section.color;
  if (cell.header) {
    if (table.gap && cell.column === 0 && table.empty) result.fill = 'none';
    else if (section.fill !== undefined) result.fill = section.fill;
    else if (look.preset === 'banded') result.fill = 'primary';
    else if (look.preset === 'plain') result.fill = 'none';
  } else if (section.fill !== undefined && (look.preset !== 'banded' || shaded)) result.fill = section.fill;
  else if (shaded) result.mix = TABLE_BAND_MIX;
  else if (table.gap) result.mix = TABLE_TILE_MIX;
  if (table.gap || look.preset === 'banded') result.borders = {};
  else if (look.preset === 'grid') result.borders = {...(cell.row === 0 ? {top: {}} : {}), ...(cell.column === 0 ? {[table.rtl ? 'right' : 'left']: {}} : {}), [table.rtl ? 'left' : 'right']: {}, bottom: {}};
  else if (look.preset === 'plain') result.borders = cell.header ? {bottom: {color: 'text', width: PLAIN_RULE_WIDTH}} : {};
  return result;
}
/** The colors a table is drawn on and with: hex values, `highlight` the color of a highlighted column's header cell. */
export interface TablePaint { ground: string; text: string; highlight: string }
/** The fill of a cell: `ref`, a color as the document or the look names it, or `hex`, one the engine worked out. Neither: no fill. */
export interface TableCellFill { ref?: unknown; hex?: string; source?: 'own'|'scale'|'tint'|'highlight'|'look'|'header' }
/** The fill of a laid-out cell: its own, then the color scale's, then the highlight's, then the look's, then the header's soft fill. */
export function tableCellFill(cell: {header: boolean; style?: TableCellStyle; look?: TableCellLook; highlighted?: true; scaled?: {fill: string}}, paint: TablePaint): TableCellFill {
  if (cell.style?.fill != null) return {ref: cell.style.fill, source: 'own'};
  if (cell.scaled) return {hex: cell.scaled.fill, source: 'scale'};
  if (cell.highlighted) return cell.header ? {hex: paint.highlight, source: 'highlight'} : {hex: tableHighlightColor(paint.ground, paint.highlight, paint.text), source: 'tint'};
  if (cell.look?.fill === 'none') return {};
  if (cell.look?.fill !== undefined) return {ref: cell.look.fill, source: 'look'};
  if (cell.look?.mix !== undefined) return {hex: tableGroundMix(paint.ground, paint.text, cell.look.mix), source: 'look'};
  return cell.header ? {hex: tableHeaderColor(paint.ground, paint.text), source: 'header'} : {};
}
/** The names of icons that say "no", drawn in a gray of the text color: a check and a dash read apart at a glance. */
const ABSENT_ICON = /(?:^|[:-])(?:minus|dash|x|cross|close)$/;
/** Whether a table cell's icon (its reference) stands for something absent. */
export function absentIcon(reference: string): boolean { return ABSENT_ICON.test(reference); }
