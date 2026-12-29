// CE-23: where the look of a slide comes from. Each setting is written in one of four places, the nearest first: the slide, its layout, the
// deck, the deck's theme. This says which one supplied the value a slide is drawn with, from the same resolution the engines draw with.
import { resolveSlideContext } from "@openpresentation/opf";
import { composeSlide } from "@openpresentation/opf/composition";
import { OPFEditorError, getValueAtPath, opfPathToJsonPointer } from "./index.js";
import { catalogRecordLabel, mergeCatalogs } from "./catalogs.js";

/** Composition's short names for keys a design writes inside an object. */
const WRITTEN_AT = { imageFit: "image.fit", imageRadius: "image.radius", listBullet: "list.bullet", listStyle: "list.style" };
const SOURCES = { slide: "This slide", layout: "Layout", deck: "Deck", theme: "Theme", default: "Default" };

/**
 * Every design setting that applies to slide `slideIndex`: `[{ key, value, source, sourceLabel, path?, record? }]`.
 *
 * `key` is the setting as a design writes it (`title.fontSize`, `theme`), `source` is `slide`, `layout`, `deck`, `theme` or `default`, and
 * `sourceLabel` names it for a person (`Theme: Aurora`). `path` is the JSON Pointer to go to for changing it: the value itself, or the
 * reference that chose the layout or theme. `record` is that layout or theme: `{ kind, id, group, origin }`.
 */
export function valueOrigins(presentation, slideIndex, options = {}) {
  if (!Number.isInteger(slideIndex) || !presentation?.slides?.[slideIndex]) throw new OPFEditorError("slide-index-out-of-range", "Slide index is out of range.");
  const slide = presentation.slides[slideIndex], own = slide.design ?? {}, deck = presentation.design ?? {};
  const context = resolveSlideContext(presentation, slideIndex, { catalogs: mergeCatalogs(options.catalogs) });
  const { theme, layout, provenance, layoutVariant } = context.resolved;
  const onSlide = (key) => `/slides/${slideIndex}/${key}`;
  const records = { layout: provenance.layout, theme: provenance.theme };
  const bodies = { layout, theme };
  const reference = { layout: onSlide("layout"), theme: own.theme !== undefined ? onSlide("design/theme") : "/design/theme" };

  const entry = (key, value, source, path) => {
    const record = records[source];
    const at = path ?? reference[source];
    return {
      key, value, source,
      sourceLabel: record ? `${SOURCES[source]}: ${catalogRecordLabel(bodies[source], record.id)}` : SOURCES[source],
      ...(at !== undefined && source !== "default" ? { path: at } : {}),
      ...(record ? { record: { kind: record.kind, id: record.id, group: record.group, origin: record.origin } } : {}),
    };
  };
  const written = (key, inTheme) => {
    if (own[key] !== undefined) return entry(key, own[key], "slide", onSlide(`design/${key}`));
    if (deck[key] !== undefined) return entry(key, deck[key], "deck", `/design/${key}`);
    return inTheme !== undefined ? entry(key, inTheme, "theme") : entry(key, undefined, "default");
  };

  const list = [
    slide.layout !== undefined ? entry("layout", slide.layout, "slide", onSlide("layout")) : entry("layout", undefined, "default"),
    written("theme"), written("colorScheme", theme.colorScheme), written("fontScheme", theme.fontScheme), written("dimensions", theme.dimensions),
  ];
  // A layout can bring its own color variant, which outranks the deck's background and the theme's (not the slide's).
  if (layoutVariant && own.background === undefined && own.variant === undefined) list.push(entry("variant", layoutVariant, "layout"));
  else list.push(written("variant", theme.variant), written("background", theme.background));

  const design = composeSlide(context.slide, context.options).design ?? {};
  for (const [name, source] of Object.entries(design.sources ?? {})) list.push(entry(WRITTEN_AT[name] ?? name, getValueAtPath(design, name), source, opfPathToJsonPointer(design.paths[name])));
  return list;
}

/** Where one setting comes from (see {@link valueOrigins}); a setting nobody made answers with `source: "default"`. */
export function valueOrigin(presentation, slideIndex, key, options = {}) {
  return valueOrigins(presentation, slideIndex, options).find((entry) => entry.key === key) ?? { key, value: undefined, source: "default", sourceLabel: SOURCES.default };
}
