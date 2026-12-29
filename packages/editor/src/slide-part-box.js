// Where a part of the deck is drawn on the shown slide, for what is laid over it (collaborators, comment markers).
import { parsePointer } from "@openpresentation/opf/patch";

/**
 * The box of `path` (a JSON Pointer) on the screen: its own element, or everything drawn inside it; the slide itself (`slide`, the box of `svg`) for a
 * slide, the part around it for something without a drawing of its own, and null when nothing of it is drawn.
 */
export function partBox(svg, path, slide) {
  const tokens = parsePointer(path);
  if (tokens.length <= 2) return slide;
  const dotted = tokens.join("."), nodes = [...svg.querySelectorAll("[data-opf-path]")].filter((node) => node.dataset.opfPath === dotted || node.dataset.opfPath.startsWith(`${dotted}.`));
  const boxes = nodes.map((node) => {
    const { opfBoxX: x, opfBoxY: y, opfBoxWidth: width, opfBoxHeight: height } = node.dataset, matrix = x === undefined ? null : svg.getScreenCTM();
    return matrix ? { left: matrix.a * x + matrix.e, top: matrix.d * y + matrix.f, width: matrix.a * width, height: matrix.d * height } : node.getBoundingClientRect();
  }).filter((box) => box.width && box.height);
  if (!boxes.length) return tokens.length > 3 ? partBox(svg, path.slice(0, path.lastIndexOf("/")), slide) : null;
  const left = Math.min(...boxes.map((box) => box.left)), top = Math.min(...boxes.map((box) => box.top));
  return { left, top, width: Math.max(...boxes.map((box) => box.left + box.width)) - left, height: Math.max(...boxes.map((box) => box.top + box.height)) - top };
}
