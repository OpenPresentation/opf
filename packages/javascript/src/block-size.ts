/**
 * FR-21: the size of an image or shape block in its cell (schema `BlockSize`, the payload key BLOCK_SIZE_KEY). A block with a size is
 * drawn at that size where its anchor puts it (sizedBlockOffset; composition.ts sizedAnchorOf chooses the block's own anchor, its
 * container's, its region's, each direction by itself, else where a block without a size would sit and the start edge of start-aligned
 * text stacked with it), and the rest of the cell stays empty; in a column a size that fixes the block's height, and in a row or a grid one
 * that fixes its width (narrowSizedColumns: no narrower than its caption needs), also sets the room the block asks for, so the blocks
 * beside it share the rest (composition.ts). Without the key nothing here runs, so a deck without it composes exactly as before.
 *
 * The key's name is this one constant in code and the one schema `$def` (`BlockSize`), so a rename is mechanical.
 */
export const BLOCK_SIZE_KEY = 'size' as const;

/** The four dimensions of a block size: fractions of the cell (`width`, `height`) or reference pixels at a 720-pixel short edge. */
export interface BlockSize { width?: number; height?: number; widthPx?: number; heightPx?: number }

interface Box { x: number; y: number; width: number; height: number }

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const positive = (value: unknown, max: number): number | undefined => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= max ? value : undefined;

/**
 * The block's size as the schema allows it, or undefined when the block has none (or only values validation refuses: a document
 * being edited may hold them, and composition then draws the block as if it had no size). A dimension given both ways keeps the
 * fraction, as validation reports.
 */
export function blockSize(host: unknown): BlockSize | undefined {
  const value = isRecord(host) ? host[BLOCK_SIZE_KEY] : undefined;
  if (!isRecord(value)) return undefined;
  const width = positive(value.width, 1), height = positive(value.height, 1);
  const widthPx = width === undefined ? positive(value.widthPx, 1280) : undefined, heightPx = height === undefined ? positive(value.heightPx, 1280) : undefined;
  if (width === undefined && height === undefined && widthPx === undefined && heightPx === undefined) return undefined;
  return { ...(width !== undefined ? { width } : {}), ...(height !== undefined ? { height } : {}), ...(widthPx !== undefined ? { widthPx } : {}), ...(heightPx !== undefined ? { heightPx } : {}) };
}

/** The width and height a size asks for in a cell of `cell` (canvas px; `scale` is canvas px per reference px), before clamping. */
function requested(size: BlockSize, cell: { width: number; height: number }, scale: number): { width?: number; height?: number } {
  const width = size.width !== undefined ? size.width * cell.width : size.widthPx !== undefined ? size.widthPx * scale : undefined;
  const height = size.height !== undefined ? size.height * cell.height : size.heightPx !== undefined ? size.heightPx * scale : undefined;
  return { ...(width !== undefined ? { width } : {}), ...(height !== undefined ? { height } : {}) };
}

/** A dimension a pixel size asked for beyond its cell: what was asked and what the cell holds (reference px). */
export interface BlockSizeClamp { dimension: 'width' | 'height'; requestedPx: number; cellPx: number }

/**
 * Where a sized block sits in its cell, one value per direction: `x` across the cell (`start` is the edge a line of the deck's
 * direction starts on) and `y` down it. Left out, `x` is centered and `y` is the top. composition.ts (sizedAnchorOf) gives the block's
 * own anchor, else its container's composition.anchor, else its layout region's (each direction by itself), else where a block without a
 * size would sit (and the start edge of start-aligned text it is stacked with).
 */
export interface BlockSizeAnchor { x?: 'start' | 'center' | 'end'; y?: 'top' | 'middle' | 'bottom' }

/**
 * The offset of a sized block of `size` from the top-left corner of its `cell` (both canvas px): along a direction its anchor gives it
 * goes to the start, center or end of the cell (top, middle or bottom down it); left out, it is centered across and at the top.
 * `rtl` mirrors `start` and `end` across the cell. This function alone decides a sized block's position from the anchor it is given.
 */
export function sizedBlockOffset(cell: { width: number; height: number }, size: { width: number; height: number }, anchor: BlockSizeAnchor = {}, rtl = false): { x: number; y: number } {
  const spareX = Math.max(0, cell.width - size.width), spareY = Math.max(0, cell.height - size.height);
  const start = anchor.x === 'start' ? !rtl : anchor.x === 'end' ? rtl : undefined;
  return {
    x: start === undefined ? spareX / 2 : start ? 0 : spareX,
    y: anchor.y === 'middle' ? spareY / 2 : anchor.y === 'bottom' ? spareY : 0,
  };
}

/** Whether a size gives both sides (a width and a height, each as a fraction or in pixels): the sized box is then the block's frame. */
export function sizesBothSides(size: BlockSize): boolean {
  return (size.width !== undefined || size.widthPx !== undefined) && (size.height !== undefined || size.heightPx !== undefined);
}

/**
 * The box a sized block is drawn in inside `cell`: the size's width and height, each at most the cell's, placed by sizedBlockOffset. A side the size leaves out follows the frame's known proportions `aspect` (width / height: the block's
 * aspectRatio, a round picture's 1, a preset's, a contained picture's own), kept inside the cell; with no known proportions it is the
 * cell's. `clamped` lists a pixel dimension larger than the cell, drawn at the cell's, and a pixel side the block's proportions shrink
 * to keep the other side inside the cell (a fraction that shrinks so stays silent, as `width: 1` does).
 */
export function sizedBox(size: BlockSize, cell: Box, scale: number, anchor: BlockSizeAnchor = {}, aspect?: number, rtl = false): { box: Box; clamped: BlockSizeClamp[] } {
  const asked = requested(size, cell, scale), clamped: BlockSizeClamp[] = [];
  const fit = (dimension: 'width' | 'height'): number => {
    const want = asked[dimension], room = cell[dimension];
    if (want === undefined) return room;
    // Half a canvas pixel of rounding is not a clamp.
    if (want > room + 0.5) clamped.push({ dimension, requestedPx: round(want / scale), cellPx: round(room / scale) });
    return Math.min(want, room);
  };
  let width = fit('width'), height = fit('height');
  // A pixel side the block's proportions shrink below what was asked: one finding per side, at the size it is drawn.
  const shrunk = (dimension: 'width' | 'height', drawn: number) => {
    const want = asked[dimension]!, entry = clamped.find(item => item.dimension === dimension);
    if (drawn >= want - 0.5) return;
    if (entry) entry.cellPx = round(drawn / scale);
    else clamped.push({ dimension, requestedPx: round(want / scale), cellPx: round(drawn / scale) });
  };
  if (aspect !== undefined && aspect > 0 && (asked.width === undefined) !== (asked.height === undefined)) {
    if (asked.width !== undefined) {
      height = Math.min(cell.height, width / aspect);
      width = height * aspect;
      if (size.widthPx !== undefined) shrunk('width', width);
    } else {
      width = Math.min(cell.width, height * aspect);
      height = width / aspect;
      if (size.heightPx !== undefined) shrunk('height', height);
    }
  }
  const offset = sizedBlockOffset(cell, { width, height }, anchor, rtl);
  return { box: { x: cell.x + offset.x, y: cell.y + offset.y, width, height }, clamped };
}

/**
 * The height a size fixes in a cell `width` wide, whatever the cell's height: `heightPx`, or a width (`width` or `widthPx`, at most
 * the cell's) over the frame's known proportions `aspect` (width / height). Undefined when the height follows the cell (a `height`
 * fraction, or a width with no known proportions).
 */
export function fixedBlockHeight(size: BlockSize, width: number, scale: number, aspect: number | undefined): number | undefined {
  if (size.heightPx !== undefined) return size.heightPx * scale;
  if (size.height !== undefined || !aspect || !(aspect > 0)) return undefined;
  const asked = size.width !== undefined ? size.width * width : size.widthPx !== undefined ? size.widthPx * scale : undefined;
  return asked === undefined ? undefined : Math.min(asked, width) / aspect;
}

/** Whether a size fixes the block's height in any cell (fixedBlockHeight is defined for every width). */
export function fixesBlockHeight(size: BlockSize, aspect: number | undefined): boolean {
  return size.heightPx !== undefined || (size.height === undefined && (size.width !== undefined || size.widthPx !== undefined) && !!aspect && aspect > 0);
}

/**
 * The width a size fixes in a cell `height` tall, whatever the cell's width: `widthPx`, or a height (`height` or `heightPx`, at most
 * the cell's) times the frame's known proportions `aspect`. Undefined when the width follows the cell.
 */
export function fixedBlockWidth(size: BlockSize, height: number, scale: number, aspect: number | undefined): number | undefined {
  if (size.widthPx !== undefined) return size.widthPx * scale;
  if (size.width !== undefined || !aspect || !(aspect > 0)) return undefined;
  const asked = size.height !== undefined ? size.height * height : size.heightPx !== undefined ? size.heightPx * scale : undefined;
  return asked === undefined ? undefined : Math.min(asked, height) * aspect;
}

const round = (value: number): number => Math.round(value * 10) / 10;
