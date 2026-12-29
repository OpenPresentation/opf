// opf#250: the steps of a drawn slide while it is presented. The renderer marks what waits for a click (`toSvg` option `reveals`:
// `data-opf-reveal`, the step from 1, and `data-opf-effect`); a viewer counts the steps here and shows them one at a time.
export const REVEAL_MS = 500;

/** The steps a drawing has, in order. Each number is one click, whichever numbers the drawing uses. */
export function revealSteps(svg) {
  return [...new Set([...svg.matchAll(/<g [^<>]*\bdata-opf-reveal="(\d+)"/g)].map((match) => Number(match[1])))].sort((a, b) => a - b);
}

/** The drawing as it is after `count` clicks: what comes later is not drawn. */
export function drawingAt(svg, count) {
  const later = new Set(revealSteps(svg).slice(count));
  return later.size ? svg.replace(/<g (?=[^<>]*\bdata-opf-reveal="(\d+)")/g, (open, step) => (later.has(Number(step)) ? '<g display="none" ' : open)) : svg;
}

/** The effect of a step and the parts that arrive with it, in a drawing in the page. */
const partsOf = (root, step) => [...root.querySelectorAll(`[data-opf-reveal="${step}"]`)];

/** The box around the parts of a step that wipe in, as the browser lays them out: they arrive as one, from the reading side. */
function boxOf(parts) {
  const boxes = parts.map((part) => part.getBoundingClientRect());
  const left = Math.min(...boxes.map((box) => box.left)), right = Math.max(...boxes.map((box) => box.right));
  return { boxes, left, right, width: Math.max(1, right - left) };
}

/**
 * Show a drawing in the page as it is after `count` clicks. With `animate`, the last of them arrives with its effect; `rtl` wipes from the
 * right. Returns the parts that came with it and `finish()`, which ends the effect at once.
 */
export function showSteps(root, steps, count, { animate = false, rtl = false } = {}) {
  for (const part of root.querySelectorAll("[data-opf-reveal]")) part.style.display = steps.indexOf(Number(part.getAttribute("data-opf-reveal"))) < count ? "" : "none";
  const parts = count ? partsOf(root, steps[count - 1]) : [], animations = [];
  if (animate) {
    const fade = parts.filter((part) => part.getAttribute("data-opf-effect") === "fade"), wipe = parts.filter((part) => part.getAttribute("data-opf-effect") === "wipe");
    for (const part of fade) animations.push(part.animate([{ opacity: 0 }, { opacity: 1 }], { duration: REVEAL_MS, easing: "ease-out" }));
    if (wipe.length) {
      const { boxes, left, right, width } = boxOf(wipe);
      wipe.forEach((part, index) => {
        // Each part is uncovered while the edge that moves over the whole step passes it.
        const box = boxes[index], from = rtl ? right - box.right : box.left - left;
        animations.push(part.animate([{ clipPath: rtl ? "inset(-9px -9px -9px 100%)" : "inset(-9px 100% -9px -9px)" }, { clipPath: "inset(-9px)" }], { duration: Math.max(1, (REVEAL_MS * box.width) / width), delay: (REVEAL_MS * from) / width, fill: "backwards" }));
      });
    }
  }
  return { parts, finish() { for (const animation of animations) animation.cancel(); } };
}

/** What a step says to a reader that cannot see it: the text of its parts. */
export const wordsOf = (parts) => parts.flatMap((part) => [...part.querySelectorAll("text")].filter((text) => !text.closest('[aria-hidden="true"]')).map((text) => text.textContent.trim())).filter(Boolean).join(" ");

/** The click, from 1, that shows an element of a drawing in the page; 0 when it is there from the start. */
export const clipStep = (steps, element) => Math.max(0, ...[...ancestors(element)].map((group) => steps.indexOf(Number(group.getAttribute("data-opf-reveal"))) + 1));
function* ancestors(element) { for (let at = element.closest("[data-opf-reveal]"); at; at = at.parentElement?.closest("[data-opf-reveal]")) yield at; }
