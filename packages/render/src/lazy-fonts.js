import { fontCoverageProbe } from './script-fonts.js';
import { fontPolicyFor } from "@openpresentation/opf/font-policy";
import { pickFace, OPFFontError } from "./font-registry.js";
import { toSvg } from "./svg.js";
import { deckInternals } from "./svg-internals.js";
import { isFrozenWhole } from "./frozen-whole.js";
export { lazyFontEntries, lazyFontList } from "./lazy-font-list.js";

/**
 * FF-31: the vendored faces (the open families and Intos) are not in a registry's eager list. Browser hosts load them
 * on demand, from separate hash-pinned files, when a document draws them. This module holds the pure parts (which faces
 * exist, which a presentation needs); fonts-browser.js does the fetching.
 *
 * FF-41: the analysis is face level. `presentationFaces` lists the {family, weight, italic} the renderer draws (resolved as a
 * registry resolves them, on request), `lazyFacesNeeded` picks the vendored faces among them a registry lacks, and
 * `lazyFontsFor` selects the vendored faces a list of face requests resolves to; none of them loads whole families.
 */

const lc = value => String(value).trim().toLowerCase();

/**
 * Render options that decide how a document resolves (catalogs, validate, date, ...) are forwarded from the host's
 * `toSvg` options. The analysis supplies its own measurement and reports nothing: callbacks, the host's fonts handle
 * (measurement and embedded fonts), asset resolution and tracing are dropped.
 */
const NOT_RESOLVE_OPTIONS = new Set(["fonts", "onDiagnostic", "trace", "glyphFallback", "imageResolver", "strictAssets", "signal"]);
function resolveOptionsOf(options) {
  return Object.fromEntries(Object.entries(options ?? {}).filter(([key]) => !NOT_RESOLVE_OPTIONS.has(key)));
}

/**
 * The font families a presentation's slides resolve (heading, body and code roles of every slide, including per-slide
 * design overrides), as `toSvg` resolves them with the same `options` (`catalogs`, ...). This is the role families,
 * not what is drawn: use `presentationFaces` for that.
 *
 * A document that does not resolve throws the error `toSvg` throws for it (an OPFRenderError such as
 * `catalog-resolution-failed` for a layout id no catalog has, or `invalid-opf`), never an empty set: a document whose layout comes only from
 * `options.catalogs` needs those catalogs here too.
 */
export function presentationFamilies(presentation, options = {}) {
  return createFontAnalysis().families(presentation, options);
}

// A measurement that costs nothing to overflow: text is measured as very narrow, so layout never fails on text that
// only the real faces would fit. Only the styles it is asked about matter.
const RECORDED_EM = 0.01;

/** The registry's view with faces added: what a registry holding `faces` resolves families to (`pickFace`, its own selection). */
function registryView({ faces, policy = "none", aliases = new Map(), fallbackFamily, mapFamily }) {
  const pool = [...faces].map(face => ({ ...face, familyGroup: face.familyGroup ?? face.family }));
  // Fitting asks about the same styles many times. This view owns one fixed pool
  // and selection policy: keep only successful choices, never full styles or
  // failures (their paths belong to the current request), for this call only.
  const selected = new Map();
  let selections = 0;
  return (style, preserveChosen = false) => {
    if(mapFamily&&typeof style?.fontFamily==="string")style={...style,fontFamily:mapFamily(style.fontFamily)};
    // FR-13: an author's weight (`requestedWeight`) can resolve where the same weight without it cannot (pickFace), so it is its own slot.
    const family = style?.fontFamily, weight = style?.fontWeight ?? 400, italic = !!style?.italic, slot = style?.requestedWeight !== undefined ? `${weight}*` : weight;
    let weights = selected.get(family), variants = weights?.get(slot), choice = variants?.get(italic);
    if (choice === undefined) {
      choice = pickFace(pool, family, style, { policy, aliases, fallbackFamily });
      // Bound memory even for a host with hundreds of distinct requested styles.
      if (selections >= 512) { selected.clear(); selections = 0; weights = undefined; variants = undefined; }
      if (!weights) selected.set(family, weights = new Map());
      if (!variants) weights.set(slot, variants = new Map());
      variants.set(italic, choice);
      selections++;
    }
    if (preserveChosen && choice.via !== "family") {
      const chosen = { ...style };
      delete chosen.fontFace;
      return chosen;
    }
    const { face } = choice;
    // FR-13: an alternate of the policy row keeps the named family for runs at an author's weight, as the registry does (resolveStyle).
    return { ...style, fontFamily: face.family, fontWeight: face.weight, italic: face.italic, ...(choice.via === "replacement" && choice.rule?.substituteIndex > 0 || choice.via === "weight-face" ? { sourceFontFamily: family } : {}) };
  };
}

/**
 * The faces a preview of the presentation draws, as `[{family, weight, italic}]`, sorted by family, style and weight. It is
 * the renderer's own layout and painting run with a recording measurement, so it follows exactly what `toSvg` measures
 * and draws: the heading and body roles of every slide that draws them, bold and italic runs of rich text, table and cell
 * styles, header and footer furniture, chart labels, metrics, quotes and timelines, the code role only where code is
 * drawn, per-slide design overrides, font scheme and theme resolution, and script slots (a script run is requested in its
 * slot's family). A role the document does not draw is not requested.
 *
 * Without `registry` the faces are the styles as the document names them: the family a role resolves to, with the weight
 * a use asks for (700 for headings and bold runs, 400 for body, 500 to 800 where a design asks).
 *
 * With `registry` (`{faces, policy, aliases, fallbackFamily}`: the faces a registry holds or could hold, `{family, weight,
 * italic}`, and its substitution options) every style resolves as that registry resolves it (`pickFace`, the registry's own
 * selection: the family or its alias or policy replacement, italic before weight, the nearest weight, ties to the
 * lighter), in the two steps drawing takes: a role's family resolves first, then each use's weight resolves within the
 * family found. The result is the faces the registry paints, for example `Intos 700` for a 600-weight label of an Aptos
 * deck. A style the registry cannot resolve is left as named (drawing reports it).
 *
 * `options` are the `toSvg` options the document resolves with (`catalogs`, `date`, `validate`, ...). A document that
 * does not resolve throws what `toSvg` throws for it.
 * @param {unknown} presentation
 * @param {object} [options]
 * @param {{faces: Iterable<{family: string, weight: number, italic: boolean}>, policy?: "none"|"metric"|"visual", aliases?: ReadonlyMap<string, string>, fallbackFamily?: string}} [registry]
 * @returns {{family: string, weight: number, italic: boolean}[]}
 */
export function presentationFaces(presentation, options = {}, registry) {
  return createFontAnalysis().faces(presentation, options, registry);
}

const faceKey = (family, weight, italic) => `${lc(family)}\u0000${weight}\u0000${italic}`;
const byFace = (a, b) => a.family < b.family ? -1 : a.family > b.family ? 1 : Number(a.italic) - Number(b.italic) || a.weight - b.weight;

/**
 * The measurement `presentationFaces` draws with: it records every style it is asked to measure (resolved through `settle`) into
 * the map `record.into` holds (switch it to file what follows elsewhere).
 */
function recordingMeasurement(settle, into, coverage) {
  const record = { into };
  record.textMeasurement = {
    measure(text, size, style) {
      if (text !== "") {
        const settled = settle(style), family = settled?.fontFamily;
        if (typeof family === "string" && family.trim() && !family.startsWith("+")) {
          const weight = Number.isFinite(settled.fontWeight) ? settled.fontWeight : 400, italic = settled.italic === true;
          const key = faceKey(family, weight, italic);
          if (!record.into.has(key)) record.into.set(key, { family, weight, italic });
        }
        // Demand loaders know coverage only after selected bytes are verified. Unknown faces are optimistic for one round.
        try { coverage?.(String(text), size, settled); }
        catch(error) { if(!['missing-glyph','font-unavailable','font-style-unavailable'].includes(error?.code))throw error; }
        // Recording must finish on unresolved styles or uncovered glyphs: ensure still runs its bounded optional fallback chain.
        // Actual rendering has no recording hook and retains its original missing-glyph refusal.
      }
      return String(text).length * size * RECORDED_EM;
    },
    resolveStyle: settle,
    ...(coverage ? { [fontCoverageProbe](text,size,style) { coverage(String(text),size,settle(style)); } } : {}),
  };
  return record;
}

/**
 * The measurement of the real-metrics pass (RR-105): it records like `recordingMeasurement`, and a style that resolves to a
 * face in `held` measures with `metrics` (the registry's own measurement, as export measures it). Any other style measures
 * as the narrow pass does and has no outline, so a branch that a held face's real width takes is taken and the faces it asks
 * for are recorded.
 */
function metricMeasurement(settle, into, coverage, metrics, held, encoded) {
  const record = recordingMeasurement(settle, into, coverage), recording = record.textMeasurement, estimate = recording.measure;
  const soft = new Set(["missing-glyph", "font-unavailable", "font-style-unavailable"]);
  const physical = (text, style) => {
    if (text === "") return undefined;
    const settled = settle(style);
    return held.has(faceKey(settled?.fontFamily, Number.isFinite(settled?.fontWeight) ? settled.fontWeight : 400, settled?.italic === true)) ? settled : undefined;
  };
  record.textMeasurement = {
    ...recording,
    measure(text, size, style) {
      const width = estimate(text, size, style), settled = physical(String(text), style);
      if (!settled) return width;
      try { return metrics.measure(text, size, settled); }
      catch (error) { if (soft.has(error?.code)) return width; throw error; }
    },
    outlineBounds(text, size, style) {
      estimate(text, size, style);
      const settled = physical(String(text), style);
      if (!settled || typeof metrics.outlineBounds !== "function") return null;
      try { return metrics.outlineBounds(text, size, settled); }
      catch (error) { if (soft.has(error?.code)) return null; throw error; }
    },
    // The style as the registry resolves it for the drawing (its face's linking name included), where that is the same
    // held face: the slide's composition here is then the one the drawing asks for, which core keeps (composition-cache.ts). A family
    // with a symbol encoding keeps the analysis's own answer: which symbol faces it asks for depends on it. `encoded` hears of it.
    ...(typeof metrics.resolveStyle === "function" ? { resolveStyle(style) {
      const settled = physical("resolve", style);
      if (settled) try {
        const drawn = metrics.resolveStyle(style);
        if (drawn.symbolEncoding) encoded?.();
        else if (faceKey(drawn.fontFamily, drawn.fontWeight, drawn.italic) === faceKey(settled.fontFamily, settled.fontWeight ?? 400, settled.italic === true)) return drawn;
      } catch { /* the analysis's own answer, below */ }
      return settle(style);
    } } : {}),
  };
  return record;
}

// Stable short tokens for option values: objects by identity (a host passes the same catalog objects on every call; the editor
// freezes its catalog list), plain values and small plain objects by content.
const objectTokens = new WeakMap();
let nextObjectToken = 0;
// A function option (the exporter's `mapFamily`) is keyed by identity: a host that passes a fresh closure on every call gets a cold cache each time, so the option docs ask for one stable function.
function optionToken(value) {
  if (value === null || typeof value !== "object" && typeof value !== "function") return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(optionToken).join(",")}]`;
  let token = objectTokens.get(value);
  if (token === undefined) { token = `#${nextObjectToken++}`; objectTokens.set(value, token); }
  return token;
}
// The options a deck resolves with, as a key. `variables` is left out where it cannot change the deck (the editor's views pass `variables:
// false` or nothing for the same plain deck, which must not analyze it twice).
function optionsKey(options, presentation) {
  return Object.keys(options).sort().filter(key => key !== "variables" || !deckInternals.variablesIdle(presentation, options.variables))
    .map(key => `${JSON.stringify(key)}:${optionToken(options[key])}`).join(",");
}

/**
 * What a slide's place in the deck can change about the faces it draws: being first or last, and how many digits its number and the slide
 * count print. The number itself does not: every digit is drawn in the same face, so adding a slide leaves the ones after it as they were.
 */
const place = (index, count) => `${index === 0 ? "first" : ""}${index === count - 1 ? "last" : ""}${String(index + 1).length}/${String(count).length}`;

/**
 * Content keys of a deck for the per-slide caches: `context` is everything a slide's drawing reads besides the slide itself (the deck
 * without its slides, and the sections, which furniture can show on other slides), `slides[i]` the slide with the section it is in and
 * its place (`place`; the exact number and slide count where a token prints them). Keys are taken from the content on every call, and from object
 * identity only for a document frozen whole, so a host that changes a deck in place is analyzed right. Undefined for input that is not a plain deck object (JSON
 * text, bytes, a deck without a slide list or one JSON cannot write): such input is analyzed whole, as `toSvg` draws it.
 */
export function deckKeys(presentation) {
  if (presentation === null || typeof presentation !== "object" || ArrayBuffer.isView(presentation) || !Array.isArray(presentation.slides)) return undefined;
  const known = frozenKeys.get(presentation);
  if (known) return known;
  const keys = contentKeys(presentation);
  if (keys && isFrozenWhole(presentation)) frozenKeys.set(presentation, keys);
  return keys;
}
// The keys of documents that cannot change (an editor's snapshots), which a page asks about many times.
const frozenKeys = new WeakMap();
function contentKeys(presentation) {
  try {
    const { slides, ...metadata } = presentation;
    const count = slides.length, sections = slides.map(slide => slide?.section ?? null);
    const exact = JSON.stringify(metadata).includes("{{");
    let section = null;
    return {
      // The sections in order, each named once however many slides it has.
      context: JSON.stringify([metadata, sections.filter((name, index) => name !== null && name !== sections[index - 1])]),
      slides: slides.map((slide, index) => {
        section = sections[index] ?? section;
        const text = JSON.stringify(slide) ?? "";
        return `${exact || text.includes("{{") ? `${index}/${count}` : place(index, count)}/${JSON.stringify(section)}/${text}`;
      }),
    };
  } catch { return undefined; }
}

/**
 * Per-slide results kept between calls: a few contexts (least recently used first out) and, in each, the slides most recently asked
 * for, up to twice the deck's slides (a host that alternates a document and a draft of it keeps both).
 */
function slideMemory(contexts = 8) {
  const byContext = new Map();
  const memory = (context, slides) => {
    let entries = byContext.get(context);
    if (entries) byContext.delete(context);
    else entries = new Map();
    byContext.set(context, entries);
    while (byContext.size > contexts) byContext.delete(byContext.keys().next().value);
    // A question about one slide of a long deck (`pending` with `slide`) must not make room by forgetting the others.
    const limit = entries.limit = Math.max(entries.limit ?? 0, 2 * slides + 16);
    return {
      get(key) {
        const value = entries.get(key);
        if (value !== undefined) { entries.delete(key); entries.set(key, value); }
        return value;
      },
      set(key, value) {
        entries.set(key, value);
        while (entries.size > limit) entries.delete(entries.keys().next().value);
      },
    };
  };
  return memory;
}

/**
 * `presentationFaces` and `presentationFamilies` with memory, for a fonts handle that is asked again and again (FF-41; the 0.28.0
 * startup regression). Each slide's result is kept by the slide's content, and a call analyzes only the slides whose content,
 * number or slide count changed: `faces` composes and draws just those slides with the recording measurement, `families` resolves
 * just their designs. Everything else a slide's result depends on (the rest of the deck, every slide's section, the render
 * options and, for faces, the registry view) is the cache's context: a change there analyzes every slide again. The results are
 * the ones `presentationFaces` and `presentationFamilies` give, errors included: a deck not checked before is opened (resolved and
 * checked) even when every slide is known, and a slide that fails throws what `toSvg` throws for it (only slides that succeed are
 * kept).
 *
 * `stats` counts the work, for tests and benchmarks: `decks` (decks opened), `slides` (slides composed and drawn for faces),
 * `metricSlides` (slides composed and drawn again with real metrics, RR-105) and
 * `designs` (slide designs resolved for families).
 */
export function createFontAnalysis() {
  const memory = slideMemory(16), stats = { decks: 0, slides: 0, metricSlides: 0, designs: 0 }, checked = new Set();
  // The deck opened last, for the next pass or call that asks about the same object with the same content and options: one question about a
  // changed deck runs up to three passes (names, real metrics, families), and each opening checks the whole deck. The object is compared
  // besides its content because an opened deck reads the object it was opened from, which a host may change in place.
  let last;
  // The deck behind `keys`, opened (resolved and checked as `toSvg` does) when work is needed or this exact deck was never checked.
  const opener = (presentation, resolveOptions, keys, optionsToken) => {
    const whole = `${optionsToken}\u0001${keys.whole ??= `${keys.context}\u0001${keys.slides.join("\u0001")}`}`;
    let deck;
    const open = () => {
      if (!deck && last?.presentation === presentation && last.whole === whole) deck = last.deck;
      if (!deck) {
        deck = deckInternals.openDeck(presentation, resolveOptions);
        last = { presentation, whole, deck };
        stats.decks++;
        checked.delete(whole);
        checked.add(whole);
        while (checked.size > 8) checked.delete(checked.keys().next().value);
      }
      return deck;
    };
    return { open, check: () => { if (!checked.has(whole)) open(); } };
  };

  // `only` (an index) analyzes that one slide and answers for the slides known so far: `prepare` works through a long deck with it.
  function faces(presentation, options = {}, registry, only) {
    const resolveOptions = resolveOptionsOf(options);
    if (registry) registry = { ...registry, faces: [...registry.faces] };
    const view = registry ? registryView(registry.preserveChosenFamilies ? {...registry, mapFamily: undefined} : registry) : undefined;
    const settle = style => {
      if (!view) return { ...style };
      try { return view(style); } catch { return { ...style }; }
    };
    // Native keeps chosen roles outside its raw script planner. Its inner resolver must still expose physical Emoji/script faces.
    const inputBinding = registry?.preserveChosenFamilies && view ? {
      mapInputFamily: registry.mapFamily,
      resolveInputStyle: style => { try { return view(style, true); } catch { return { ...style }; } },
    } : undefined;
    const keys = deckKeys(presentation);
    const optionsToken = keys && optionsKey(resolveOptions, presentation);
    const contextOf = tag => `faces${tag}${optionsToken}${registry ? registryKey(registry) : ""}${keys.context}`;
    // One recording pass over the deck: every slide composed, then drawn, with the measurement `recorder(into)` makes. `tag`
    // separates the per-slide memory of passes that measure differently. `stop` (asked with the faces of each slide as it is made)
    // ends the pass, which then answers undefined and keeps nothing.
    const recordPass = (recorder, tag, counter = "slides", binding = inputBinding, stop = () => false) => {
      if (!keys) {
        // Not a deck object: one whole-deck pass, kept nowhere.
        const seen = new Map();
        const measurement = recorder(seen).textMeasurement;
        if (binding) {
          const opened = deckInternals.openDeck(presentation, resolveOptions);
          for (let index = 0; index < opened.presentation.slides.length; index++) opened.bind(index, measurement, binding);
          for (let index = 0; index < opened.presentation.slides.length; index++) if (resolveOptions.skipHidden !== true || !opened.presentation.slides[index].hidden) opened.render(index);
        } else toSvg(presentation, { ...resolveOptions, fonts: { textMeasurement: measurement } });
        stats.decks++;
        return seen;
      }
      const slides = memory(contextOf(tag), keys.slides.length);
      const deck = opener(presentation, resolveOptions, keys, optionsToken);
      const entries = keys.slides.map(slides.get);
      const missing = entries.flatMap((entry, index) => entry === undefined && (only === undefined || index === only) ? [index] : []);
      if (missing.length) {
        // Composition of the slides, then their drawing, as `toSvg` runs them.
        const opened = deck.open();
        const made = new Map(missing.map(index => [index, { composed: new Map(), drawn: new Map() }]));
        const recorders = new Map(missing.map(index => [index, recorder(made.get(index).composed)]));
        for (const [done, index] of missing.entries()) {
          opened.bind(index, recorders.get(index).textMeasurement, binding);
          if (stop(made.get(index).composed)) { opened.release(); stats[counter] += done + 1; return undefined; }
        }
        // A slide is drawn with the measurement it was composed with; what it measures from here on is its drawing. `skipHidden`
        // leaves hidden slides undrawn (they are still composed), as in `toSvg`.
        for (const index of missing) {
          if (resolveOptions.skipHidden === true && opened.presentation.slides[index]?.hidden === true) continue;
          recorders.get(index).into = made.get(index).drawn;
          opened.render(index);
          if (stop(made.get(index).drawn)) { opened.release(); stats[counter] += missing.length; return undefined; }
        }
        opened.release();
        for (const [index, entry] of made) { slides.set(keys.slides[index], entry); entries[index] = entry; }
        stats[counter] += missing.length;
      } else deck.check();
      // In the order one `toSvg` records them: every slide's composition, then every slide's drawing.
      const seen = new Map();
      for (const phase of ["composed", "drawn"]) for (const entry of entries) if (entry) for (const [key, face] of entry[phase]) if (!seen.has(key)) seen.set(key, face);
      return seen;
    };
    const sorted = seen => [...seen.values()].sort(byFace).map(face => ({ ...face }));
    // RR-105, the preparation invariant: the faces a handle prepares for a deck cover every face the deck's real-metrics
    // composition and drawing measure. The narrow pass measures every string as almost nothing, so it never takes a
    // branch that only real widths take (a title that wraps and splits at its colon, text that overflows into another
    // arrangement, a continuation slide), and such a branch can measure a face the narrow pass never asked for. With
    // `registry.metrics` (the registry's own measurement and the faces it holds) a second pass composes and draws the deck
    // with the real metrics of every held face, once every face the narrow pass found is held; a face it is not holding
    // measures as in the narrow pass and is recorded. A loader that loads what this returns and asks again reaches the
    // fixpoint: a call that returns only held faces means the real pass measured nothing else (`ensure` bounds the rounds).
    const metrics = registry?.metrics;
    const keyOf = face => faceKey(face.family, face.weight ?? 400, face.italic === true);
    const pool = metrics && new Set(registry.faces.map(keyOf)), held = metrics && new Set([...metrics.held].map(keyOf));
    // A face outside the pool cannot be prepared (drawing reports it); every other face must be held.
    const settled = seen => ![...seen.keys()].some(key => pool.has(key) && !held.has(key));
    const metricTag = metrics && `metrics${[...held].sort().join("")}`;
    // The exporter keeps the registry's own answer for a family it draws itself (its face's linking name included), so its slide's
    // composition is this one too.
    let symbols = false;
    const realBinding = inputBinding && typeof metrics?.resolveStyle === "function" ? { ...inputBinding, resolveInputStyle(style) {
      const chosen = inputBinding.resolveInputStyle(style);
      try {
        const face = view(style), key = faceKey(face.fontFamily, face.fontWeight, face.italic === true);
        if (!held.has(key) || key !== faceKey(chosen.fontFamily, chosen.fontWeight ?? 400, chosen.italic === true)) return chosen;
        const drawn = metrics.resolveStyle(style);
        if (drawn.symbolEncoding) symbols = true;
        return !drawn.symbolEncoding && faceKey(drawn.fontFamily, drawn.fontWeight, drawn.italic) === key ? drawn : chosen;
      } catch { return chosen; }
    } } : inputBinding;
    const realPass = (coverage = registry.coverage, stop) => recordPass(into => metricMeasurement(settle, into, coverage, metrics, held, () => { symbols = true; }), metricTag, "metricSlides", realBinding, stop);
    // A registry that holds faces: an edit, the next deck of a shared handle, or the round after its faces were loaded. The real pass
    // measures what drawing the deck measures, so when it needs only held faces the answer is complete and the narrow pass, a second
    // composition of every slide, has nothing to add. It ends at the first slide that needs another face, usually the first slide of a
    // deck whose fonts are not loaded yet, or that names a symbol family, whose faces the narrow pass finds. A registry that holds none starts with the narrow pass, which finds the same.
    if (metrics && keys && held.size) {
      // A slide that does not compose fails as it does in a new analysis: the passes below run in their order and throw the first
      // one's error, whose diagnostics are the ones of the estimated widths.
      // An error of the coverage probe (a host's own measurement) is thrown at once: both passes probe, so the narrow pass would only
      // call the host again to fail the same way.
      let real, probeError;
      const probe = registry.coverage && ((...args) => { try { return registry.coverage(...args); } catch (error) { probeError = error; throw error; } });
      try { real = realPass(probe, seen => symbols || !settled(seen)); } catch (error) { if (probeError !== undefined && error === probeError) throw error; }
      if (real && settled(real)) return sorted(real);
    }
    const seen = recordPass(into => recordingMeasurement(settle, into, registry?.coverage), "narrow");
    if (metrics && settled(seen)) for (const [key, face] of realPass()) if (!seen.has(key)) seen.set(key, face);
    return sorted(seen);
  }

  // `only` as for `faces`: that one slide is worked out, and the answer covers the slides known so far.
  function families(presentation, options = {}, only) {
    const resolveOptions = resolveOptionsOf(options);
    const familiesOf = design => Object.values(design?.fonts ?? {}).filter(family => typeof family === "string" && family);
    const keys = deckKeys(presentation);
    let entries;
    if (!keys) {
      const opened = deckInternals.openDeck(presentation, resolveOptions);
      stats.decks++;
      entries = opened.presentation.slides.map((_, index) => familiesOf(opened.design(index)));
      stats.designs += entries.length;
    } else {
      const optionsToken = optionsKey(resolveOptions, presentation);
      const slides = memory(`families\u0001${optionsToken}\u0001${keys.context}`, keys.slides.length);
      const deck = opener(presentation, resolveOptions, keys, optionsToken);
      entries = keys.slides.map(slides.get);
      const missing = entries.flatMap((entry, index) => entry === undefined && (only === undefined || index === only) ? [index] : []);
      if (missing.length) {
        const opened = deck.open();
        // The design as drawing binds it, without composing the slide (composing every slide with the default measurement made
        // this the slowest step of a browser font check in 0.28.0).
        for (const index of missing) { entries[index] = familiesOf(opened.design(index)); slides.set(keys.slides[index], entries[index]); }
        stats.designs += missing.length;
      } else deck.check();
    }
    return new Set(entries.flatMap((entry) => entry ?? []));
  }

  return { faces, families, stats };
}

function registryKey({ faces, policy = "none", aliases = new Map(), fallbackFamily, coverageKey, mapFamily, preserveChosenFamilies }) {
  // Every field `pickFace` reads, as it reads them (`italic` is compared with ===, `fallbackOnly` and `scripts` by truth).
  return JSON.stringify([faces.map(face => [face.family, face.familyGroup ?? face.family, face.weight ?? null, face.italic ?? null, !!face.fallbackOnly, !!face.scripts]), policy, [...aliases], fallbackFamily ?? null, coverageKey ?? null, optionToken(mapFamily), !!preserveChosenFamilies]);
}

/** Validate extra measurements without changing the caller's requests. */
export function fontMeasurementRequests(requests = []) {
  if (!Array.isArray(requests) || requests.some(request =>
    !request || typeof request.text !== 'string' || !Number.isFinite(request.size) || request.size <= 0 ||
    !request.style || typeof request.style.fontFamily !== 'string' || !request.style.fontFamily.trim() ||
    !Number.isFinite(request.style.fontWeight ?? 400) || (request.style.fontWeight ?? 400) < 1 || (request.style.fontWeight ?? 400) > 1000))
    throw new OPFFontError('invalid-font-measurement-request', 'Measurement requests need text, a positive finite size, and a concrete font style.');
  return requests;
}

// Nominal names only: an exporter can resolve an undrawn role without loading
// it. Actual measurement still requires the registry's verified physical face.
// `generation` (optional) returns a number that changes whenever the registry's faces change (registry.facesGeneration): the pool is then
// rebuilt only on a change, and a call costs a map lookup. Without it every call describes the faces and compares them.
export function lazyFontNames({lazy, describeFaces, generation, policy = 'none', aliases = new Map(), fallbackFamily}) {
  let signature, stamp, pool, selected = new Map();
  const unavailable=error=>['font-unavailable','font-style-unavailable','font-encoding-required'].includes(error?.code);
  const pick = style => {
    if(typeof style?.fontFamily!=='string'||!style.fontFamily.trim()||/[\u0000-\u001f"'\\<>;]/.test(style.fontFamily))
      throw new OPFFontError('invalid-font-family','Font family must be a nonempty plain name.');
    if(!Number.isFinite(style.fontWeight??400)||(style.fontWeight??400)<1||(style.fontWeight??400)>1000)
      throw new OPFFontError('invalid-font-weight','Font weight must be between 1 and 1000.');
    const now = generation?.();
    // With a generation the faces are described only when it changed; without one, on every call, to compare them.
    const held = now !== undefined && now === stamp ? undefined : describeFaces({selection: true});
    const current = held && now === undefined ? JSON.stringify(held) : undefined;
    if (held && (now !== undefined || current !== signature)) {
      signature = current;
      stamp = now;
      const keys = new Set(held.map(faceKeyOf));
      pool = [...held, ...lazy.filter(face => !keys.has(faceKeyOf(face)))].map(face => ({...face, familyGroup: face.familyGroup ?? face.family}));
      selected = new Map();
    }
    const key = JSON.stringify([style.fontFamily, style.fontWeight ?? 400, !!style.italic, style.requestedWeight !== undefined]);
    let result = selected.get(key);
    if (!result) {
      result = pickFace(pool, style.fontFamily, style, {policy, aliases, fallbackFamily});
      if (selected.size >= 512) selected.clear();
      selected.set(key, result);
    }
    return result;
  };
  return {
    resolveStyle(style) {
      try {
        const {face} = pick(style), result = {...style, fontFamily: face.family, fontWeight: face.weight, italic: !!face.italic};
        delete result.fontFace;
        return result;
      } catch(error) { if(!unavailable(error))throw error;return {...style}; }
    },
    resolveFont(style) {
      try {
        const {face, via, compatibility} = pick(style);
        return {requestedFamily: style.fontFamily, sourceFamily: style.fontFamily, resolvedFamily: face.family,
          requestedWeight: style.fontWeight ?? 400, resolvedWeight: face.weight, italic: !!face.italic, substitute: via !== 'family', compatibility};
      } catch(error) { if(!unavailable(error))throw error;return {requestedFamily: style.fontFamily, resolvedFamily: style.fontFamily, substitute: false}; }
    },
  };
}

/**
 * The vendored faces (of `lazy`) a presentation draws that the registry does not hold: what a registry loads before it can
 * paint the document as Node paints it with every vendored face loaded. `held` lists the registry's faces
 * (`registry.describeFaces()`), `loaded` the lazy files already loaded; `policy`, `aliases` and `fallbackFamily` are the
 * registry's. `renderOptions` are the `toSvg` options the document resolves with (`catalogs`, ...), and a document that
 * does not resolve throws what `toSvg` throws for it. Face level: a bold or italic run added by an edit adds just that face.
 * Pass `analysis` (`createFontAnalysis()`) to keep each slide's faces between calls: then only slides that changed are analyzed.
 * Pass `metrics` (the registry's `textMeasurement`) to include the faces a real-metrics composition measures (RR-105).
 */
export function lazyFacesNeeded(presentation, renderOptions, { lazy, held, loaded = new Set(), policy = "none", aliases = new Map(), fallbackFamily, analysis, metrics, mapFamily, preserveChosenFamilies, measurementRequests = [], only }) {
  const heldFaces = [...held], heldKeys = new Set(heldFaces.map(faceKeyOf));
  const missing = lazy.filter(face => !heldKeys.has(faceKeyOf(face)) && !loaded.has(face.file));
  const pool = [...heldFaces, ...missing].map(face => ({...face, familyGroup: face.familyGroup ?? face.family}));
  // `analysis` (from `createFontAnalysis`) keeps each slide's faces between calls, so a fonts handle redoes only changed slides.
  const drawn = new Set((analysis ?? createFontAnalysis()).faces(presentation, renderOptions, { faces: pool, policy, aliases, fallbackFamily, mapFamily, preserveChosenFamilies,
    // RR-105: with the registry's measurement, the faces real widths ask for too (see `faces`).
    ...(metrics ? { metrics: { measure: metrics.measure, outlineBounds: metrics.outlineBounds, resolveStyle: metrics.resolveStyle, held: heldFaces } } : {}) }, only).map(faceKeyOf));
  // Requests already use the exporter's chosen/safe family. Keep them separate
  // from SVG analysis and its cache identity; only actual measurement adds a face.
  for (const request of fontMeasurementRequests(measurementRequests)) if (request.text !== '')
    drawn.add(faceKeyOf(pickFace(pool, request.style.fontFamily, request.style, {policy, aliases, fallbackFamily}).face));
  return missing.filter(face => drawn.has(faceKeyOf(face)));
}
function faceKeyOf(face) { return `${lc(face.family)}\u0000${face.weight}\u0000${!!face.italic}`; }

/**
 * The vendored faces a document needs that the registry does not hold, following the registry's own order and substitution
 * policy: the family itself, an alias target, then (unless the policy is "none") the declared replacement and, under
 * "visual", its alternates.
 *
 * Entries are face requests `{family, weight, italic}` (from `presentationFaces`) or family names. A face request is
 * resolved exactly as the registry resolves it with every vendored face loaded (`pickFace`, the registry's own selection,
 * over the faces it holds plus the vendored ones): the vendored face it lands on is needed if the registry does not hold
 * it, so a partially loaded family still loads its missing faces, and a face is never fetched for a weight or style the
 * document does not draw. A family name means every face of the family the route resolves to (the whole family, as
 * before FF-41). Nothing is downloaded for a family the policy would not resolve.
 * @param {Iterable<string | {family: string, weight?: number, italic?: boolean}>} entries
 * @param {{lazy: readonly object[], held?: Iterable<{family: string, weight: number, italic: boolean}>, hasFamily?: (family: string) => boolean, loaded?: ReadonlySet<string>, policy?: "none"|"metric"|"visual", aliases?: ReadonlyMap<string, string>, fallbackFamily?: string}} context
 * `held` lists the registry's faces (`registry.describeFaces()`); it is what makes the check face level. Without it a face
 * request falls back to family level with `hasFamily` (a held family needs nothing).
 */
export function lazyFontsFor(entries, { lazy, held, hasFamily, loaded = new Set(), policy = "visual", aliases = new Map(), fallbackFamily }) {
  const byFamily = new Map();
  for (const face of lazy) { const list = byFamily.get(lc(face.family)) ?? []; list.push(face); byFamily.set(lc(face.family), list); }
  const heldFaces = held === undefined ? undefined : [...held];
  const faceKey = face => `${lc(face.family)}\u0000${face.weight}\u0000${!!face.italic}`;
  const heldKeys = new Set((heldFaces ?? []).map(faceKey));
  const has = hasFamily ?? (family => (heldFaces ?? []).some(face => lc(face.family) === lc(family)));
  const needed = new Set(), neededFiles = new Set();
  // Whole families (a family name, or a face request without a face-level registry view).
  const addFamily = family => {
    // A family the registry holds only in part still needs its other vendored faces (face level, when the registry's faces are known).
    if (has(family)) { if (heldFaces && byFamily.has(lc(family))) needed.add(lc(family)); return; }
    if (byFamily.has(lc(family))) { needed.add(lc(family)); return; }
    const target = aliases.get(lc(family));
    if (target && (has(target) || byFamily.has(lc(target)))) { if (byFamily.has(lc(target)) && (!has(target) || heldFaces)) needed.add(lc(target)); return; }
    if (policy === "none") return;
    const row = fontPolicyFor(family), replacement = row?.replacement;
    const route = [];
    // Metric mode uses a metric replacement, or a visual one its policy row keeps as a metric-mode fallback; alternates are visual only.
    if (replacement && (policy === "visual" || replacement.compatibility === "metric" || replacement.metricModeFallback)) route.push(replacement.family);
    if (policy === "visual") route.push(...(row?.alternates ?? []));
    for (const candidate of route) {
      if (has(candidate)) { if (heldFaces && byFamily.has(lc(candidate))) needed.add(lc(candidate)); break; }
      if (byFamily.has(lc(candidate))) { needed.add(lc(candidate)); break; }
    }
  };
  // The registry's view with every vendored face added: what Node draws with everything loaded.
  let pool;
  const universe = () => pool ??= [
    ...heldFaces.map(face => ({ ...face, familyGroup: face.familyGroup ?? face.family })),
    ...lazy.filter(face => !heldKeys.has(faceKey(face)) && !loaded.has(face.file)).map(face => ({ family: face.family, familyGroup: face.familyGroup ?? face.family, weight: face.weight, italic: !!face.italic, lazy: face })),
  ];
  for (const entry of entries) {
    if (typeof entry === "string") { addFamily(entry); continue; }
    if (heldFaces === undefined) { addFamily(entry.family); continue; }
    let picked;
    try { picked = pickFace(universe(), entry.family, { fontFamily: entry.family, fontWeight: entry.weight ?? 400, italic: entry.italic === true }, { policy, aliases, fallbackFamily }); }
    // A face the registry cannot resolve even with every vendored face (unknown family, symbol font, ...) needs nothing here: drawing reports it.
    catch { continue; }
    if (picked.face.lazy) neededFiles.add(picked.face.lazy.file);
  }
  const all = [...needed].flatMap(family => byFamily.get(family) ?? []);
  for (const face of lazy) if (neededFiles.has(face.file)) all.push(face);
  return [...new Set(all)].filter(face => !loaded.has(face.file) && !heldKeys.has(faceKey(face)));
}
