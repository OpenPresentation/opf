// RR-114: Node face-level preparation. The complete allowed metadata decides selection; only selected bytes are read.
import { ENGINE_DEFAULT_FONT_SCHEME } from '@openpresentation/opf/composition';
import { BUNDLED_FONT_MANIFEST } from './font-manifest.js';
import { FONT_SELECTION_METADATA } from './font-selection-metadata.js';
import { createFontRegistry, pickFace, OPFFontError } from './font-registry.js';
import { createFontAnalysis } from './lazy-fonts.js';
import { scriptFontAliases } from './script-fonts.js';
import { scriptFontNotInstalledMessage } from './script-font-message.js';
import {
  analyzePresentationScripts,
  createScriptAnalysis,
  nextFallbackPackage,
  scriptFontPackages,
  scriptSelectionOf,
  uncoveredCjkCharacters,
} from './script-font-pack.js';

/**
 * DD-29: the packages of a font pack. The base pack is Roboto and Roboto Mono plus the vendored faces of the engine default font
 * scheme (`ENGINE_DEFAULT_FONT_SCHEME`: Figtree since DD-07b), so a deck that names no font scheme draws its own faces with
 * `loadFonts()` under every substitution policy. A proprietary default (Aptos) has no vendored face and adds nothing. The office
 * pack holds those faces through the open pack.
 */
export function packPackages(pack) {
  const own = BUNDLED_FONT_MANIFEST.packages.filter((pkg) => pkg.pack === pack);
  if (pack !== 'base') return own;
  const families = new Set([ENGINE_DEFAULT_FONT_SCHEME.major, ENGINE_DEFAULT_FONT_SCHEME.minor].filter((family) => typeof family === 'string').map((family) => family.toLowerCase()));
  return [...own, ...BUNDLED_FONT_MANIFEST.packages.filter((pkg) => pkg.vendored && pkg.pack === 'open' && pkg.faces.some((face) => families.has(face.family.toLowerCase())))];
}

// Font loading, script fallback packages and real-metrics passes each take a round; a deck settles in a few.
const MAX_ENSURE_ROUNDS = 64;
const key = (face) =>
  String(face.family).toLowerCase() + '\0' + face.weight + '\0' + !!face.italic;
const packageKey = (pkg, face) => pkg.name + '\0' + face.file;
const groups = new Map(
  FONT_SELECTION_METADATA.map((face) => [
    face.package + '\0' + face.file,
    face,
  ]),
);
function candidate(pkg, face, fallbackOnly = false) {
  const group = groups.get(packageKey(pkg, face));
  if (group && group.sha256 !== face.sha256)
    throw new OPFFontError(
      'font-selection-metadata-mismatch',
      'Regenerate selection metadata for the reviewed font manifest.',
      { package: pkg.name, file: face.file },
    );
  return {
    ...face,
    familyGroup: group?.familyGroup ?? face.family,
    package: pkg.name,
    pkg,
    id: packageKey(pkg, face),
    file: pkg.vendored ? pkg.vendored + '/' + face.file : face.file,
    sourceFile: face.file,
    license: pkg.license,
    ...(pkg.scripts ? { scripts: [...pkg.scripts] } : {}),
    ...(fallbackOnly ? { fallbackOnly: true } : {}),
  };
}
const publicFace = (face) => ({
  package: face.package,
  family: face.family,
  weight: face.weight,
  italic: face.italic,
  file: face.file,
  sha256: face.sha256,
  license: face.license,
});

export async function createNodeDemand(
  pack,
  options,
  { loadPackages, callerFaces, renamedAliases },
) {
  const registryOptions =
    pack === 'office'
      ? {
          substitutionPolicy: 'metric',
          ...options,
          ...(options.includeOpenFonts === false
            ? {}
            : { aliases: { ...renamedAliases(), ...options.aliases } }),
        }
      : options;
  const own = await callerFaces(options.faces),
    controls = {};
  const registry = createFontRegistry(own.entries, registryOptions, {
    allowEmpty: true,
    controls,
  });
  const loaded = {
    fontFiles: [...own.fontFiles],
    packages: [],
    selection: undefined,
  };
  registry.fontFiles = loaded.fontFiles;
  const callerFaceKeys = new Set(registry.describeFaces().map(key));
  const ownedMeasurement = registry.textMeasurement;
  // The registry's own metrics, before the preparation guard below wraps them: the analysis measures held faces with them (RR-105).
  const ownedMetrics = { measure: ownedMeasurement.measure, outlineBounds: ownedMeasurement.outlineBounds };
  let ownedMeasure = ownedMeasurement.measure, prepareCoverage;
  const coverage = (text,size,style) => {
    // A caller replacement/accessor keeps its original full measurement and this binding.
    const holder=Object.getOwnPropertyDescriptor(registry,'textMeasurement');
    const measurement=registry.textMeasurement;
    const descriptor=measurement===ownedMeasurement ? Object.getOwnPropertyDescriptor(measurement,'measure') : undefined;
    if (holder && Object.hasOwn(holder,'value') && holder.value===ownedMeasurement && descriptor && Object.hasOwn(descriptor,'value') && descriptor.value===ownedMeasure && controls.canProbeGlyphs()) {
      prepareCoverage?.(style);
      controls.probeGlyphs(text,size,style);
    } else measurement.measure(text,size,style);
  };

  const analysis = createFontAnalysis(),
    scriptMemory = createScriptAnalysis({ fonts: analysis }),
    fallbacks = new Set();
  const skipped = new Set(),
    diagnosed = new Set(),
    order = new Map();
  const remember = (faces) => {
    for (const face of faces)
      if (!order.has(key(face))) order.set(key(face), order.size);
  };
  remember(registry.describeFaces());
  let generation = 0,
    metadata;
  const selections = new Map();
  const pickMetadata = (style) => {
    const requested = style?.fontFamily,
      weight = style?.fontWeight ?? 400;
    if (
      typeof requested !== 'string' ||
      !requested.trim() ||
      /[\u0000-\u001f"'\\<>;]/.test(requested)
    )
      throw new OPFFontError(
        'invalid-font-family',
        'Font family must be a nonempty plain name.',
      );
    if (!Number.isFinite(weight) || weight < 1 || weight > 1000)
      throw new OPFFontError(
        'invalid-font-weight',
        'Font weight must be between 1 and 1000.',
      );
    const theme = {
      '+mj-lt': 'majorLatin',
      '+mn-lt': 'minorLatin',
      '+mj-ea': 'majorEastAsia',
      '+mn-ea': 'minorEastAsia',
      '+mj-cs': 'majorComplexScript',
      '+mn-cs': 'minorComplexScript',
    }[requested.toLowerCase()];
    if (requested.startsWith('+') && !theme)
      throw new OPFFontError(
        'unresolved-theme-font',
        "Unknown theme font '" + requested + "'.",
        { path: style.path },
      );
    const family = theme ? registryOptions.themeFonts?.[theme] : requested;
    if (!family || family.startsWith('+'))
      throw new OPFFontError(
        'unresolved-theme-font',
        "Supply a concrete theme family for '" + requested + "'.",
        { path: style.path },
      );
    const id = key({ family, weight, italic: !!style.italic });
    let selected = selections.get(id);
    if (!selected) {
      selected = pickFace(metadata.faces, family, style, {
        policy: registryOptions.substitutionPolicy ?? 'none',
        aliases: metadata.aliases,
        fallbackFamily: registryOptions.fallbackFamily,
      });
      if (selections.size >= 512) selections.clear();
      selections.set(id, selected);
    }
    return selected;
  };
  // Role names need selection metadata, not physical glyphs. Actual drawing always keeps the real byte-backed measurement.
  Object.defineProperty(registry, 'fontNames', {
    value: {
      resolveStyle(style) {
        try {
          const { face } = pickMetadata(style);
          const resolved = {
            ...style,
            fontFamily: face.family,
            fontWeight: face.weight,
            italic: face.italic,
          };
          delete resolved.fontFace;
          return resolved;
        } catch (error) {
          if (
            ![
              'font-unavailable',
              'font-style-unavailable',
              'font-encoding-required',
            ].includes(error.code)
          )
            throw error;
          return { ...style };
        }
      },
      resolveFont(style) {
        try {
          const { face, via } = pickMetadata(style);
          return {
            requestedFamily: style.fontFamily,
            resolvedFamily: face.family,
            substitute: via !== 'family',
          };
        } catch (error) {
          if (
            ![
              'font-unavailable',
              'font-style-unavailable',
              'font-encoding-required',
            ].includes(error.code)
          )
            throw error;
          return {
            requestedFamily: style.fontFamily,
            resolvedFamily: style.fontFamily,
            substitute: false,
          };
        }
      },
    },
  });
  function context(presentation, renderOptions, initial = false, mapFamily, preserveChosenFamilies = false, measurementRequests = []) {
    const empty =
      Array.isArray(presentation.slides) && presentation.slides.length === 0;
    const scriptAnalysis = empty
      ? { profile: {}, detected: [], design: [], cjk: new Set() }
      : analyzePresentationScripts(
          presentation,
          undefined,
          renderOptions,
          scriptMemory,
        );
    const mode = initial ? options.scripts : 'auto';
    const selection =
      mode === 'auto'
        ? scriptSelectionOf(scriptAnalysis)
        : { detected: [], scripts: [], unavailable: [] };
    const scripts =
      mode === 'auto'
        ? scriptFontPackages(selection.scripts)
        : mode === undefined
          ? []
          : scriptFontPackages(mode);
    const required = new Set(scripts.map((pkg) => pkg.name));
    const packs =
      pack === 'office'
        ? [
            'office',
            ...(options.includeOpenFonts === false ? [] : ['open']),
            ...(options.includeBaseFonts === false ? [] : ['base']),
          ]
        : pack === 'base'
          ? ['base']
          : [];
    const packages = packs.flatMap((name) => packPackages(name));
    if (pack === 'office')
      packages.push(
        ...scriptFontPackages(['Latn']).filter(
          (pkg) => !required.has(pkg.name),
        ),
      );
    packages.push(
      ...scripts,
      ...BUNDLED_FONT_MANIFEST.packages.filter((pkg) =>
        fallbacks.has(pkg.name),
      ),
    );
    const seen = new Set(),
      universe = [];
    for (const pkg of packages) {
      if (seen.has(pkg.name)) continue;
      seen.add(pkg.name);
      for (const face of pkg.faces)
        universe.push(
          candidate(
            pkg,
            face,
            pack === 'office' &&
              pkg.name === '@expo-google-fonts/noto-sans' &&
              !required.has(pkg.name),
          ),
        );
    }
    const held = registry.describeFaces({ selection: true }),
      heldKeys = new Set(held.map(key));
    const faces = [
      ...held,
      ...universe.filter(
        (face) => !heldKeys.has(key(face)) && !skipped.has(face.package),
      ),
    ];
    const aliases = new Map(
      Object.entries({
        ...scriptFontAliases(
          new Set(
            faces
              .filter((face) => face.scripts && !face.fallbackOnly)
              .map((face) => face.family),
          ),
        ),
        ...registryOptions.aliases,
      }).map(([from, to]) => [from.toLowerCase(), to]),
    );
    const drawn =
      Array.isArray(presentation.slides) && presentation.slides.length === 0
        ? []
        : analysis.faces(presentation, renderOptions, {
            faces,
            policy: registryOptions.substitutionPolicy ?? 'none',
            aliases,
            fallbackFamily: registryOptions.fallbackFamily,
            coverageKey: generation,
            mapFamily,
            preserveChosenFamilies,
            // RR-105: the real-metrics pass, so every face a real-width branch measures is prepared (see lazy-fonts.js).
            metrics: { ...ownedMetrics, held },
            coverage(text, size, style) {
              if (
                heldKeys.has(
                  key({
                    family: style.fontFamily,
                    weight: style.fontWeight ?? 400,
                    italic: !!style.italic,
                  }),
                )
              )
                coverage(text, size, style);
              else if (
                !faces.some(
                  (face) =>
                    key(face) ===
                    key({
                      family: style.fontFamily,
                      weight: style.fontWeight ?? 400,
                      italic: !!style.italic,
                    }),
                )
              )
                throw new OPFFontError(
                  'font-unavailable',
                  'No allowed candidate for this coverage probe.',
                  { path: style.path, fontFamily: style.fontFamily },
                );
            },
          });
    // Exporters may measure undrawn text (native wrap slack). Keep those explicit requests out of the SVG analysis/cache.
    const measured = measurementRequests.filter(request => request.text !== '').map(request => {
      const style = request.style;
      const selected = pickFace(faces, style.fontFamily, style, {
        policy: registryOptions.substitutionPolicy ?? 'none', aliases,
        fallbackFamily: registryOptions.fallbackFamily,
      }).face;
      return {request, selected};
    });
    const wanted = new Set([...drawn, ...measured.map(({selected}) => selected)].map(key)), rasterRequired = new Set();
    // A selected manifest color face also needs its effective monochrome raster face.
    // This is a dependency of the drawn face, not another script/pack or a caller-face substitution.
    for (const face of universe) {
      if (!wanted.has(key(face)) || callerFaceKeys.has(key(face)) || !face.pkg.color?.rasterFamily) continue;
      const companion = pickFace(universe, face.pkg.color.rasterFamily, {fontWeight: face.weight, italic: face.italic}).face;
      wanted.add(key(companion));
      rasterRequired.add(companion.id);
    }
    return {
      scriptAnalysis,
      measured,
      selection,
      mode,
      required,
      orderedPackages: packages,
      metadata: { faces, aliases },
      universe,
      rasterRequired,
      needed: universe.filter(
        (face) =>
          wanted.has(key(face)) &&
          !heldKeys.has(key(face)) &&
          (!skipped.has(face.package) || rasterRequired.has(face.id)),
      ),
    };
  }
  function notify(code, details, message, diagnostic) {
    const id = code + '\0' + (details.package ?? details.script);
    if (diagnosed.has(id)) return;
    diagnosed.add(id);
    diagnostic?.({ code, ...details, message });
  }
  async function ensure(
    presentation,
    {
      onDiagnostic = options.onDiagnostic,
      renderOptions = options.renderOptions,
      initial = false,
      mapFamily,
      preserveChosenFamilies = false,
      measurementRequests = [],
    } = {},
  ) {
    if (presentation === null || typeof presentation !== 'object')
      throw new OPFFontError(
        'invalid-font-scripts',
        'ensure needs the presentation whose text decides its fonts.',
      );
    if (!Array.isArray(measurementRequests) || measurementRequests.some(request =>
      !request || typeof request.text !== 'string' || !Number.isFinite(request.size) || request.size <= 0 ||
      !request.style || typeof request.style.fontFamily !== 'string' || !request.style.fontFamily.trim() ||
      !Number.isFinite(request.style.fontWeight ?? 400) || (request.style.fontWeight ?? 400) < 1 || (request.style.fontWeight ?? 400) > 1000))
      throw new OPFFontError('invalid-font-measurement-request', 'Measurement requests need text, a positive finite size, and a concrete font style.');
    const added = [],
      addedPackages = new Set();
    for (let round = 0; ; round++) {
      const plan = context(presentation, renderOptions, initial, mapFamily, preserveChosenFamilies, measurementRequests);
      // Preserve the historical whole-pack CSS order, independently of which styles an edit happens to add first.
      for (const pkg of plan.orderedPackages) remember(pkg.faces);
      if (plan.mode === 'auto') {
        const selection = (loaded.selection ??= {
          detected: [],
          scripts: [],
          unavailable: [],
          packages: [],
          notInstalled: [],
        });
        registry.scriptSelection = selection;
        for (const name of ['detected', 'scripts', 'unavailable'])
          for (const value of plan.selection[name])
            if (!selection[name].includes(value)) selection[name].push(value);
        for (const script of plan.selection.unavailable)
          notify(
            'script-font-unavailable',
            { script },
            "No pinned open font serves script '" +
              script +
              "'; that text uses the design font.",
            onDiagnostic,
          );
      }
      if (
        controls.activateScriptFamilies?.(
          plan.universe
            .filter((face) => face.scripts && !face.fallbackOnly)
            .map((face) => face.family),
        )
      ) {
        generation++;
        continue;
      }
      metadata = plan.metadata;
      selections.clear();
      if (plan.needed.length && round >= MAX_ENSURE_ROUNDS)
        throw new OPFFontError(
          'font-preparation-unsettled',
          'Preparing the fonts of this presentation did not settle: each pass measured faces the one before had not prepared.',
          { faces: plan.needed.map(publicFace) },
        );
      if (plan.needed.length) {
        const selected = [];
        for (const face of plan.needed) {
          let pkg = selected.find((pkg) => pkg.name === face.package);
          if (!pkg) selected.push((pkg = { ...face.pkg, faces: [] }));
          pkg.faces.push({ ...face, file: face.sourceFile });
        }
        const missing = [],
          required = (pkg) => plan.mode !== 'auto' || !pkg.scripts || pkg.faces.some((face) => plan.rasterRequired.has(face.id)),
          mandatory = selected.filter(required),
          optional = selected.filter((pkg) => !required(pkg));
        const batches = await Promise.all([
          loadPackages(mandatory, undefined, {
            what: 'This presentation',
          }),
          loadPackages(optional, missing),
        ]);
        const successfulPackages = new Set(batches.flatMap((batch) => batch.packages).filter((name) => !missing.some((item) => item.package === name)));
        const extra = {
          entries: batches.flatMap((batch) => batch.entries),
          fontFiles: batches.flatMap((batch) => batch.fontFiles),
          packages: selected.map((pkg) => pkg.name).filter((name) => successfulPackages.has(name)), // Actual successes, in declared selection order.
        };
        if (extra.entries.length) {
          registry.addFaces(
            extra.entries.map((entry) =>
              entry.scripts ? { ...entry, embed: 'used' } : entry,
            ),
          );
          loaded.fontFiles.push(...extra.fontFiles);
          generation++;
        }
        for (const pkg of extra.packages) {
          if (
            !missing.some((item) => item.package === pkg) &&
            !loaded.packages.includes(pkg)
          ) {
            loaded.packages.push(pkg);
            if (selected.find((item) => item.name === pkg)?.scripts)
              addedPackages.add(pkg);
          }
        }
        for (const face of plan.needed)
          if (!missing.some((item) => item.package === face.package)) {
            if (plan.rasterRequired.has(face.id)) {
              skipped.delete(face.package);
              if (loaded.selection) loaded.selection.notInstalled = loaded.selection.notInstalled.filter((name) => name !== face.package);
            }
            added.push(publicFace(face));
          }
        for (const item of missing) {
          skipped.add(item.package);
          if (
            loaded.selection &&
            !loaded.selection.notInstalled.includes(item.package)
          )
            loaded.selection.notInstalled.push(item.package);
          notify(
            'script-font-not-installed',
            { package: item.package, version: item.version, scripts: item.scripts },
            scriptFontNotInstalledMessage(
              'Install ' + item.package + '@' + item.version + ' to preview ' + item.scripts.join(', ') + ' text with its designated open font.',
              item.package,
              item.version,
            ),
            onDiagnostic,
          );
        }
        continue;
      }
      if (plan.mode === 'auto') {
        const covers = (character) => registry.scriptFacesCover(character),
          seen = new Set([...loaded.packages, ...skipped, ...fallbacks]);
        const next = nextFallbackPackage(plan.scriptAnalysis, {
          covers,
          loaded: seen,
        });
        if (next) {
          fallbacks.add(next.name);
          generation++;
          continue;
        }
        const uncovered = uncoveredCjkCharacters(plan.scriptAnalysis, {
          covers,
          limit: 8,
        });
        if (uncovered.length || Object.hasOwn(loaded.selection, 'uncovered'))
          loaded.selection.uncovered = uncovered;
        if (uncovered.length)
          notify(
            'script-glyph-uncovered',
            { script: uncovered.join(''), characters: uncovered },
            'No loaded script face covers some drawn characters; the renderer reports missing-glyph for them.',
            onDiagnostic,
          );
        // Physical reads can complete across several coverage passes. Report this ensure batch
        // in the declared package order while retaining the already-reported prior-ensure prefix.
        for (const {name} of plan.orderedPackages)
          if (
            loaded.packages.includes(name) &&
            (plan.required.has(name) || fallbacks.has(name)) &&
            !loaded.selection.packages.includes(name)
          )
            loaded.selection.packages.push(name);
      }
      for (const {request, selected} of plan.measured)
        coverage(request.text, request.size, {...request.style, fontFamily: selected.family, fontWeight: selected.weight, italic: selected.italic});
      return {
        scripts: [...addedPackages],
        lazy: added,
        uncovered: [...(loaded.selection?.uncovered ?? [])],
      };
    }
  }
  function pending(presentation, renderOptions = options.renderOptions) {
    const plan = context(presentation, renderOptions);
    if (plan.needed.length)
      return [
        ...new Set(
          plan.needed.map((face) => face.package + '/' + face.sourceFile),
        ),
      ];
    const next = nextFallbackPackage(plan.scriptAnalysis, {
      covers: (character) => registry.scriptFacesCover(character),
      loaded: new Set([...loaded.packages, ...skipped, ...fallbacks]),
    });
    return next ? [next.name] : [];
  }
  await ensure(options.presentation, { initial: true });
  // Style lookup is metadata-only. Never silently substitute a held weight when the full pack would select an unprepared face.
  const real = { ...registry.textMeasurement },
    realFont = registry.resolveFont;
  let heldKeys = new Set(registry.describeFaces().map(key));
  const add = registry.addFaces;
  registry.addFaces = (entries) => {
    const result = add(entries);
    heldKeys = new Set(registry.describeFaces().map(key));
    return result;
  };
  const prepared = (style) => {
    let selected;
    try {
      selected = pickMetadata(style);
    } catch (error) {
      if (
        error.code !== 'font-unavailable' &&
        error.code !== 'font-style-unavailable'
      )
        throw error;
      return undefined;
    }
    if (!heldKeys.has(key(selected.face)))
      throw new OPFFontError(
        'font-unavailable',
        'The selected face is not prepared; await fonts.ensure(presentation) before measuring this style.',
        {
          path: style.path,
          fontFamily: style.fontFamily,
          fontWeight: selected.face.weight,
          italic: selected.face.italic,
        },
      );
    return selected;
  };
  registry.textMeasurement.resolveStyle = (style) => {
    let selected;
    try {
      selected = pickMetadata(style);
    } catch (error) {
      return real.resolveStyle(style);
    }
    return heldKeys.has(key(selected.face))
      ? real.resolveStyle(style)
      : registry.fontNames.resolveStyle(style);
  };
  registry.textMeasurement.measure = (text, size, style) => {
    prepared(style);
    return real.measure(text, size, style);
  };
  ownedMeasure = registry.textMeasurement.measure;
  prepareCoverage = prepared;
  registry.textMeasurement.outlineBounds = (text, size, style) => {
    prepared(style);
    return real.outlineBounds(text, size, style);
  };
  const resolveFont = (style) => {
    let selected;
    try {
      selected = pickMetadata(style);
    } catch (error) {
      return realFont(style);
    }
    if (heldKeys.has(key(selected.face))) return realFont(style);
    return {
      ...registry.fontNames.resolveFont(style),
      sourceFamily: style.fontFamily,
      requestedWeight: style.fontWeight ?? 400,
      resolvedWeight: selected.face.weight,
      italic: selected.face.italic,
      compatibility: selected.compatibility,
      ...(style.path ? { path: style.path } : {}),
    };
  };
  registry.textMeasurement.resolveFont = resolveFont;
  registry.resolveFont = resolveFont;

  return {
    registry,
    loaded,
    acceptOwnedShaper: () => controls.acceptOwnedShaper(),
    ensure,
    pending,
    orderFaces: (faces) =>
      faces.sort(
        (a, b) =>
          (order.get(key(a)) ?? Infinity) - (order.get(key(b)) ?? Infinity),
      ),
  };
}
