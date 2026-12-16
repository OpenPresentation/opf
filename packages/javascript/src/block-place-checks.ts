/**
 * FR-15: the static cases where a container's `distribute` or `tracks`, or a block's `anchor`, has no effect (validation warnings
 * `opf/distribute-ignored`, `opf/tracks-ignored`, `opf/anchor-ignored`). Each finding names the key that would work.
 */
import { isRecord } from "./content-walk.js";

export type BlockPlaceFindingCode = "anchor-ignored" | "distribute-ignored" | "tracks-ignored";
/** One finding: the code, the keys below the payload it points at, the message and its parameters (the case). */
export interface BlockPlaceFinding { code: BlockPlaceFindingCode; keys: string[]; message: string; params: Record<string, unknown> }

/** Whether a payload is a shape block (a `shape` with no `image`, or a `path`), whose anchor places its text. */
const shapeBlock = (payload: Record<string, unknown>): boolean => (payload.shape !== undefined && payload.image === undefined) || payload.path !== undefined;

/** The findings of one payload: a slide (its own root payload) or a block. */
export function blockPlaceFindings(payload: Record<string, unknown>): BlockPlaceFinding[] {
  const findings: BlockPlaceFinding[] = [];
  const composition = isRecord(payload.composition) ? payload.composition : undefined, blocks = Array.isArray(payload.blocks) ? payload.blocks : undefined;
  if (composition?.distribute !== undefined) {
    const weighted = Array.isArray(composition.weights) && composition.weights.length > 0, columns = typeof composition.columns === "number" ? composition.columns : undefined;
    if (composition.mode === "column" && weighted)
      findings.push({ code: "distribute-ignored", keys: ["composition", "distribute"], message: "composition.distribute has no effect in a column with weights: the weights set the heights. Remove weights to let distribute spread the height left over, or remove distribute.", params: { case: "weights" } });
    else if (composition.mode === "grid" && columns !== 1 && !(columns !== undefined && blocks !== undefined && columns >= blocks.length))
      findings.push({ code: "distribute-ignored", keys: ["composition", "distribute"], message: "composition.distribute has no effect in a grid of several rows and columns: the grid keeps its cells. Use mode column or row to distribute the blocks, or remove distribute.", params: { case: "grid" } });
  }
  if (composition?.tracks === "shared" && !(blocks ?? []).some(block => isRecord(block) && Array.isArray(block.blocks)))
    findings.push({ code: "tracks-ignored", keys: ["composition", "tracks"], message: "composition.tracks: shared has no effect without child groups: it lines up the blocks of groups side by side. Put each card's blocks in a group (a block with blocks), or remove tracks.", params: {} });
  const anchor = isRecord(payload.anchor) ? payload.anchor : undefined;
  if (anchor && payload.placement !== undefined)
    findings.push({ code: "anchor-ignored", keys: ["anchor"], message: "anchor has no effect on a picture with placement, which bleeds it to a slide edge outside the cells. Remove placement to place the picture in its cell, or remove anchor.", params: { case: "placement" } });
  else if (anchor && shapeBlock(payload)) {
    // A shape is a box that holds text: its anchor places the text (y top, middle or bottom), so x and y stretch place nothing.
    if (anchor.x !== undefined)
      findings.push({ code: "anchor-ignored", keys: ["anchor", "x"], message: "anchor.x has no effect on a shape block: a shape's anchor places its text, and the text spans the shape's width. To place the shape in its cell, set its container's composition.anchor; to line up its lines, set its text alignment.", params: { case: "shape-x" } });
    if (anchor.y === "stretch")
      findings.push({ code: "anchor-ignored", keys: ["anchor", "y"], message: "anchor.y stretch has no effect on a shape block: a shape's anchor places its text at the top, middle or bottom. Write top, middle or bottom, or remove it.", params: { case: "shape-stretch" } });
  }
  return findings;
}
