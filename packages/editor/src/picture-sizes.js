// opf#1777: the sizes of the pictures the host's `imageResolver` returns, for core's `pictureSizes`: every part of the editor that draws, measures
// or composes a slide places a picture at a file path as the exports place it, and as the same picture embedded in the deck is placed.
import { pictureSizesFrom } from "@openpresentation/opf/composition";

const made = new WeakMap();
/** The `pictureSizes` function of `imageResolver`: one per resolver, so a cache can compare it. It asks the resolver each time, so new pictures count at once. */
function sizesOf(imageResolver) {
  let sizes = made.get(imageResolver);
  if (!sizes) made.set(imageResolver, (sizes = pictureSizesFrom(imageResolver)));
  return sizes;
}

/** `renderOptions` with `pictureSizes` when it has an `imageResolver` and no `pictureSizes` of the host's. */
export function withPictureSizes(renderOptions = {}) {
  return typeof renderOptions.imageResolver !== "function" || renderOptions.pictureSizes !== undefined ? renderOptions : { ...renderOptions, pictureSizes: sizesOf(renderOptions.imageResolver) };
}
