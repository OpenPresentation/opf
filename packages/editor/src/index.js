import { slideTitle } from "./rich-text.js";
import { commitCatalogControl } from "./catalog-control.js";
import { paginateSlide } from "@openpresentation/opf/pagination";
import { OPFPatchError, applyPatch as applyCorePatch, applyPatchWithInverse, formatPointer, invertPatch, jsonEqual, parsePointer, readPointer } from "@openpresentation/opf/patch";
import { OPFIdError, assignIds, documentHash, toIdPatch } from "@openpresentation/opf/ids";
import { assetIdMaker, collectReservedPresentationIds, useRandomIds } from "./presentation-ids.js";
import { diff } from "@openpresentation/opf/diff";
import { composeSlide } from "@openpresentation/opf/composition";
import { EMBEDDED_DATA_LIMIT, catalogKinds, checkLocks, embeddedData, hasLocks, lockAt, lockRefusal, moveToAssetsPatch, resolveSlideContext, stats } from "@openpresentation/opf";
import { checkFormat, errorFindings } from "./checks.js";
import { forkEditedRecords, forkNotice, listCatalogRecords, mergeCatalogs } from "./catalogs.js";
import { recordSessionSnapshot } from "./session-snapshots.js";
import { createEditRule } from "./edit-rule.js";
import { commentIdPatch, commentsAfter } from "./comments.js";
import { createHistoryStacks } from "./session-history.js";

export {
  REFERENCE_FINDING_CODES,
  applyCatalogUpdate,
  catalogRecordAt,
  catalogRecordLabel,
  catalogsFor,
  checkCatalogUpdates,
  editedCatalogRecords,
  FORKED_RECORD_KINDS,
  forkEditedRecords,
  forkNotice,
  listCatalogRecords,
  mergeCatalogs,
  moveToCustom,
  prepareMoveToCustom,
  prepareSave,
  referenceFindings,
  saveDocument,
} from "./catalogs.js";

// The options `composeSlide` and `paginateSlide` take for one slide of the open deck. Core's `resolveSlideContext` resolves the
// slide's canvas, layout, theme, color scheme and font families the one way every engine does (slide design, deck design,
// theme, engine default), with the session's registered catalogs, so the editor measures and composes what the renderer draws
// and the exporter writes. `options.fonts` is the renderer's fonts handle (its `textMeasurement` measures); `options.catalogs`
// adds catalogs for this call; `options.onDiagnostic` hears each diagnostic (`unresolved-reference`);
// any other option overrides the resolved one (`layout`, ...). FA-31: `slide` is the slide to compose and draw, with `{{slide.number}}`,
// `{{slide.section}}` and `{{deck.slideCount}}` substituted for `slideNumber` and `slideCount` (default: its place in the open deck and the
// deck's length), the same numbers the options carry. Pagination takes the source slide instead and substitutes while it measures.
// `date` (the host's current date for `date: true` header and footer fields) goes into the resolution too, as the renderer passes it:
// LH-164 decides a message slide's accent surface by composing the slide, which a date field without a date fails.
function slideContext(presentation, slideIndex, catalogs, { fonts, catalogs: _extra, onDiagnostic, ...overrides } = {}) {
  if (!Number.isInteger(slideIndex) || !presentation.slides?.[slideIndex]) throw new OPFEditorError("slide-index-out-of-range", "Slide index is out of range.");
  const { slide, options, diagnostics } = resolveSlideContext(presentation, slideIndex, { fonts, catalogs, slideNumber: overrides.slideNumber, slideCount: overrides.slideCount, ...(overrides.date !== undefined ? { date: overrides.date } : {}) });
  for (const diagnostic of diagnostics) onDiagnostic?.(diagnostic);
  return { slide, options: { ...options, ...overrides } };
}

export const packageName = "@openpresentation/opf-editor";

export const releaseLane = Object.freeze({
  githubRepository: "OpenPresentation/opf",
  directory: "packages/editor",
  npmPackage: "@openpresentation/opf-editor",
  compatibilityPackage: "@openpresentation/opf",
  rendererPackage: "@openpresentation/opf-render"
});

export const runtimePolicy = Object.freeze({
  hostedServiceInCriticalPath: false,
  telemetry: false,
  commercialSdkInCriticalPath: false,
  requiredNetworkCalls: false,
  deterministicLocalExecution: true
});

const DATA_OPF_PATH = "data-opf-path";
const COMPONENT_ATTR = "data-opf-component";
const SELECT_EVENT = "opfselect";

export class OPFEditorError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "OPFEditorError";
    this.code = code;
    this.details = details;
    if (details.path) this.path = details.path;
    if (details.issues) this.issues = details.issues;
  }
}

export function splitOpfPath(path) {
  if (Array.isArray(path)) return path.map((segment) => String(segment));
  if (typeof path !== "string") {
    throw new OPFEditorError("invalid-path", "OPF path must be a string or segment array.", { path });
  }
  if (path === "") return [];
  if (path.startsWith("/")) return parseJsonPointer(path);
  return path.split(".").filter(Boolean);
}

export function opfPathToJsonPointer(path) {
  return formatPointer(splitOpfPath(path));
}

export function jsonPointerToOpfPath(pointer) {
  return parseJsonPointer(pointer).join(".");
}

export function getValueAtPath(presentation, path, fallback) {
  const found = readPointer(presentation, splitOpfPath(path));
  return found.found ? found.value : fallback;
}

export function hasValueAtPath(presentation, path) {
  return readPointer(presentation, splitOpfPath(path)).found;
}

export function createValuePatch(presentation, path, value) {
  const pointer = normalizePatchPath(path);
  return [
    {
      op: hasValueAtPath(presentation, pointer) ? "replace" : "add",
      path: pointer,
      value: clone(value)
    }
  ];
}

// Patch semantics (RFC 6902, pointers, inverse patches) live in core's
// "@openpresentation/opf/patch"; the editor adds its path spellings (dotted OPF
// paths), its error type and its clone policy on top.
export function applyJsonPatch(presentation, operations) {
  assertPatchOperations(operations);
  const patch = operations.map(normalizeOperation);
  try {
    return applyCorePatch(presentation, patch);
  } catch (error) {
    throw editorPatchError(error);
  }
}

export function invertJsonPatch(presentation, operations) {
  assertPatchOperations(operations);
  const patch = operations.map(normalizeOperation);
  try {
    return invertPatch(presentation, patch);
  } catch (error) {
    throw editorPatchError(error);
  }
}

/**
 * Facts about the open presentation, from core's `stats`: slide, layout and section counts, payload kinds, words and notes coverage,
 * images and their alt text, charts, tables, citations, fonts and an estimated speaking time (`options`: `perSlide`, `values`,
 * `wordsPerMinute`). They are facts, never findings: no severities and no judgment about whether a number is too high, so a deck-info
 * view can show them next to the Review panel. It reads the JSON only, so it also works on a document that fails validation.
 */
export function deckStats(editor, options) {
  assertEditorSession(editor);
  return stats(editor.presentation, options);
}

// The places of files the patches wrote as data and the document did not hold before. The document is searched only when a patch carries data.
function newEmbeddedData(before, next, patches) {
  const carries = (value) => typeof value === "string" ? value.length > EMBEDDED_DATA_LIMIT && value.startsWith("data:") : value !== null && typeof value === "object" && Object.values(value).some(carries);
  if (!patches.some((patch) => patch.op !== "test" && carries(patch.value) && !patch.path.startsWith("/assets"))) return [];
  const at = (document, path) => readPointer(document, parsePointer(path)).value;
  const known = new Set(embeddedData(before).map(({ path }) => at(before, path)));
  return embeddedData(next).map(({ path }) => path).filter((path) => !known.has(at(next, path)));
}

// The one key of the deck, a slide or a block that is its lock.
const LOCK_PATH = /^(?:\/slides\/\d+(?:\/blocks\/\d+)*)?\/locked$/u;
const lockList = (document) => { const of = (part) => [part?.locked, ...(part?.blocks ?? []).map(of)]; return [document?.locked, ...(document?.slides ?? []).map(of)]; };

export function createEditorSession(input, options = {}) {
  let presentation = parseInput(input);
  // The host's registered catalogs (FA-23): one list, handed to every core call, the renderer and the exporter.
  let catalogs = mergeCatalogs(options.catalogs);
  const check = (document) => checkFormat(document, { catalogs });
  let validation = check(presentation);
  const steps = createHistoryStacks();
  const listeners = new Set();
  const rejectInvalid = Boolean(options.rejectInvalid);
  // CE-04: with `idPaths`, every event and change also carries the same patches addressed by id (`/slides/@intro/title`), which stay
  // true when slides and blocks move, for hosts that sync or comment by id. Each is written against the document it applies to.
  // It costs one walk of each patch over a copy of the document, so it is off by default.
  const idPaths = Boolean(options.idPaths);
  if (options.randomIds) useRandomIds();
  const idForms = (fields) => {
    if (!idPaths) return {};
    const out = {};
    if (fields.patches) out.idPatches = toIdPatch(fields.patches[0], fields.patches[1]);
    if (fields.inversePatches) out.idInversePatches = toIdPatch(fields.inversePatches[0], fields.inversePatches[1]);
    if (fields.redoPatches) out.idRedoPatches = toIdPatch(fields.redoPatches[0], fields.redoPatches[1]);
    return out;
  };
  let snapshotCache;
  // CE-10: the host's rule for which parts may be edited (`options.canEdit`). Every edit goes through it, whichever control made it.
  let rule = createEditRule(options.canEdit);
  // CE-07: the open `transact`, or undefined. Its edits change the document at once; checking, the undo step and the event wait for its end.
  let group;
  const currentValidation = () => (validation ??= check(presentation));
  const refuseInGroup = (what) => {
    if (group) throw new OPFEditorError("in-transaction", `${what} is not possible inside transact.`);
  };
  const assertAllowed = (before, next, meta) => {
    const refused = meta?.unrestricted === true ? null : rule.refusal(before, next);
    if (refused) throw new OPFEditorError("edit-not-allowed", refused.reason, refused);
  };
  // The deck's own locks (docs/locks.md) hold for every edit, whichever control made it, except for a step that does nothing but change locks
  // (`setLock`), a fill, which only gives the variables their values, and another deck opened in the place of this one.
  const assertUnlocked = (before, edit, patches, meta) => {
    if (meta?.unrestricted === true || meta?.locks === false || (meta?.replaceDocument === true && meta.source !== "history") || patches.every((patch) => patch.op === "test" || LOCK_PATH.test(patch.path) && patch.op !== "move")) return;
    const refused = checkLocks(before, edit);
    if (refused) throw new OPFEditorError("edit-not-allowed", refused.message, { path: refused.path, reason: refused.message, lock: refused.lock, lockedBy: refused.lockedBy });
  };
  // Undo and redo go back over the person's own steps, which the locks of that moment allowed. A lock that someone else set since holds for them too.
  let locksFromElsewhere = false;

  function emit(event) {
    snapshotCache = undefined;
    const snapshot = editor.snapshot();
    for (const listener of listeners) listener({ ...event, snapshot });
  }

  /**
   * `validated`: a report the caller already computed for the document the patches produce (`{ document, validation, catalogs }`, see `applyPatch`).
   * It stands in for `check(next)` only when it is for exactly this document and the session's current catalogs; otherwise the session checks itself.
   */
  const validationFor = (validated, document) =>
    validated && validated.validation && validated.catalogs === catalogs && jsonEqual(validated.document, document) ? validated.validation : check(document);

  let followOpeningTitle = options.nameFromOpeningTitle === true;

  /**
   * An edit made by someone else (`meta.origin: "remote"`): the document changes and one `patch` event says so, but it is no undo step, the
   * person's own undo and redo steps stay, and nothing is added to it (it was checked, forked and tidied where it was made).
   */
  function commitRemote(operations, meta, applyOptions) {
    refuseInGroup("Taking in an edit from elsewhere");
    const patches = operations.map(normalizeOperation);
    const before = presentation;
    let next, inversePatches;
    try {
      ({ presentation: next, inverse: inversePatches } = applyPatchWithInverse(before, patches, applyOptions?.expectHash === undefined ? {} : { expectHash: applyOptions.expectHash }));
    } catch (error) {
      throw editorPatchError(error);
    }
    const nextValidation = validationFor(applyOptions?.validated, next);
    if (meta.rejectInvalid === true && !nextValidation.valid)
      throw new OPFEditorError("invalid-opf-edit", "The edit from elsewhere produced an invalid document.", { issues: errorFindings(nextValidation), patches });
    const ids = idForms({ patches: [before, patches], inversePatches: [next, inversePatches] });
    const change = () => ({ patches: clonePatchOperations(patches), inversePatches: clonePatchOperations(inversePatches), ...ids, validation });
    if (patches.some((patch) => patch.op !== "test")) {
      locksFromElsewhere ||= hasLocks(next) && !jsonEqual(lockList(before), lockList(next));
      if (next?.name !== before?.name) followOpeningTitle = false;
      presentation = next;
      validation = nextValidation;
      steps.outside(before);
      emit({ type: "patch", ...change(), meta });
    }
    return { presentation: clone(presentation), ...change() };
  }

  /** One undo (`direction` "undo") or redo. Steps made before an edit from elsewhere are fitted to the document as it is now, and skipped when nothing of them is left to take back. */
  function moveInHistory(direction, meta) {
    const found = steps.find(direction, presentation, (document) => check(document).valid);
    if (!found) return null;
    const { entry } = found;
    if (!entry) {
      found.take();
      emit({ type: direction, patches: [], ...(direction === "undo" ? { redoPatches: [] } : { inversePatches: [] }), ...(idPaths ? { idPatches: [] } : {}), validation, meta });
      return null;
    }
    const [forth, back, backName] = direction === "undo" ? [entry.inversePatches, entry.patches, "redoPatches"] : [entry.patches, entry.inversePatches, "inversePatches"];
    const next = applyJsonPatch(presentation, forth);
    assertAllowed(presentation, next, entry.meta?.unrestricted ? entry.meta : meta);
    if (locksFromElsewhere) assertUnlocked(presentation, next, forth, entry.meta);
    const nextValidation = check(next);
    const ids = idForms({ patches: [presentation, forth], [backName]: [next, back] });
    presentation = next;
    validation = nextValidation;
    found.take();
    const change = () => ({ patches: clonePatchOperations(forth), [backName]: clonePatchOperations(back), ...ids, validation });
    emit({ type: direction, ...change(), meta });
    return { presentation: clone(presentation), ...change() };
  }

  function commitPatch(operations, meta = {}, applyOptions = {}) {
    assertPatchOperations(operations);
    if (meta.origin === "remote") return commitRemote(operations, meta, applyOptions);
    let patches = operations.map(normalizeOperation);
    const before = presentation;
    let next, inversePatches;
    try {
      // `expectHash` (CE-04) is the precondition of this edit: the session's document must still be the one the caller hashed.
      ({ presentation: next, inverse: inversePatches } = applyPatchWithInverse(before, patches, applyOptions?.expectHash === undefined ? {} : { expectHash: applyOptions.expectHash }));
    } catch (error) {
      throw editorPatchError(error);
    }
    // What the person changed is asked about; what follows from it below (a forked record, a file moved to `assets`) is not.
    assertAllowed(before, next, meta);
    assertUnlocked(before, patches, patches, meta);
    // Owner rule (FA-23): an edit of a record under catalogs.default or a named group forks it into catalogs.custom (every reference
    // follows, the original is dropped), in this same undo step. Catalog updates and moves change catalog records on purpose.
    let forks = [];
    if (meta.catalogRecordEdit !== "in-place") {
      const forked = forkEditedRecords(before, next, { catalogs, forkIds: meta.forkIds });
      if (forked.forks.length) {
        forks = forked.forks;
        for (const key of new Set([...Object.keys(next), ...Object.keys(forked.document)]))
          if (!jsonEqual(next[key], forked.document[key])) patches = [...patches, forked.document[key] === undefined ? { op: "remove", path: formatPointer([key]) } : { op: Object.hasOwn(next, key) ? "replace" : "add", path: formatPointer([key]), value: clone(forked.document[key]) }];
        try {
          ({ presentation: next, inverse: inversePatches } = applyPatchWithInverse(before, patches));
        } catch (error) {
          throw editorPatchError(error);
        }
        meta = { ...meta, forked: forks, notice: forks.map(forkNotice).join(" ") };
      }
    }
    // The untitled starter follows its opening title until a separate rename or document replacement.
    // Append the name to the same transaction so Undo restores both fields together.
    const replaced = patches.some(patch => patch.op !== "test" && patch.path === "");
    const ownsName = followOpeningTitle && (patches.some(patch => patch.op !== "test" && (patch.path === "/name" || (patch.op === "move" && patch.from === "/name"))) ||
      (replaced && (meta.source !== "source-pane" || next?.name !== before?.name || next?.slides?.[0]?.id !== before?.slides?.[0]?.id)));
    if (followOpeningTitle && !ownsName && !replaced) {
      const opening = before.slides?.[0];
      const updated = next.slides?.[0];
      if (opening?.id === updated?.id && !jsonEqual(opening?.title, updated?.title)) {
        const name = slideTitle(updated).replace(/\s+/gu, " ").trim();
        if (name && name !== next.name && (meta.unrestricted === true || rule.allows(next, "/name").allowed && !lockRefusal(next, "/name"))) {
          const rename = { op: "add", path: "/name", value: name };
          const renamed = applyPatchWithInverse(next, [rename]);
          next = renamed.presentation;
          patches.push(rename);
          inversePatches.unshift(...renamed.inverse);
        }
      }
    }
    // OPF 0.39: a file this edit writes into the document goes to `assets`, once, whichever control brought it. Typed source is the author's.
    if (!replaced && meta.source !== "source-pane") {
      const paths = newEmbeddedData(before, next, patches);
      if (paths.length) {
        const move = moveToAssetsPatch(next, { only: paths, keepOrder: true, newId: assetIdMaker() });
        const moved = applyPatchWithInverse(next, move);
        next = moved.presentation;
        patches = [...patches, ...move];
        inversePatches = [...moved.inverse, ...inversePatches];
      }
    }
    // A comment stays on something that exists: that of a removed block moves to its slide, and those of a removed slide go with it.
    if (!group && !replaced && meta.source !== "source-pane") {
      const move = commentsAfter(before, next);
      if (move.length) {
        const moved = applyPatchWithInverse(next, move);
        next = moved.presentation;
        patches = [...patches, ...move];
        inversePatches = [...moved.inverse, ...inversePatches];
      }
    }
    if (group) {
      const changed = patches.some((patch) => patch.op !== "test");
      if (changed) {
        group.patches.push(...patches);
        group.inversePatches.unshift(...inversePatches);
        group.forks.push(...forks);
        group.rejectInvalid ||= meta.rejectInvalid === true;
        if (ownsName) followOpeningTitle = false;
        presentation = next;
        validation = undefined;
        snapshotCache = undefined;
      }
      return {
        get presentation() { return clone(next); },
        patches: clonePatchOperations(patches),
        inversePatches: changed ? clonePatchOperations(inversePatches) : [],
        get validation() { return next === presentation ? currentValidation() : check(next); },
        ...(forks.length ? { forked: forks, notice: meta.notice } : {})
      };
    }
    const nextValidation = validationFor(applyOptions?.validated, next);

    if ((meta.rejectInvalid ?? rejectInvalid) && !nextValidation.valid) {
      throw new OPFEditorError("invalid-opf-edit", "OPF edit produced an invalid document.", {
        issues: errorFindings(nextValidation),
        patches
      });
    }

    if (patches.every(patch => patch.op === "test")) return {
      presentation: clone(presentation), patches: clonePatchOperations(patches), inversePatches: [], validation: nextValidation
    };
    // Everything that can throw comes before the first change of state: a failed edit leaves the session, and its cached snapshot, as they were.
    const ids = idForms({ patches: [before, patches], inversePatches: [next, inversePatches] });
    const entry = { patches: clonePatchOperations(patches), inversePatches, meta };
    if (ownsName) followOpeningTitle = false;
    presentation = next;
    validation = nextValidation;
    steps.add(entry);
    emit({
      type: "patch",
      patches: clonePatchOperations(patches),
      inversePatches: clonePatchOperations(inversePatches),
      ...ids,
      validation,
      meta
    });

    return {
      presentation: clone(presentation),
      patches: clonePatchOperations(patches),
      inversePatches: clonePatchOperations(inversePatches),
      ...ids,
      validation,
      ...(forks.length ? { forked: forks, notice: meta.notice } : {})
    };
  }

  /**
   * CE-07: several edits as one: one undo step and one event, checked once at the end, so edits that are only valid together can be made.
   * See `transact` in index.d.ts.
   */
  function transact(run, meta = {}) {
    if (typeof run !== "function") throw new OPFEditorError("invalid-transaction", "transact needs a function that makes the edits.");
    if (group) {
      // Inside another transact the edits simply join it.
      group.rejectInvalid ||= meta.rejectInvalid === true;
      assertSynchronous(run(editor));
      return null;
    }
    const before = { presentation, validation, followOpeningTitle, snapshotCache };
    group = { patches: [], inversePatches: [], forks: [], rejectInvalid: false };
    let patches, inversePatches, ids, forks;
    try {
      assertSynchronous(run(editor));
      ({ patches, inversePatches, forks } = group);
      if (!patches.length || jsonEqual(before.presentation, presentation)) {
        ({ presentation, validation, followOpeningTitle, snapshotCache } = before);
        return null;
      }
      if (!patches.some((patch) => patch.op !== "test" && patch.path === "")) {
        const move = commentsAfter(before.presentation, presentation);
        if (move.length) {
          const moved = applyPatchWithInverse(presentation, move);
          presentation = moved.presentation;
          validation = snapshotCache = undefined;
          patches.push(...move);
          inversePatches.unshift(...moved.inverse);
        }
      }
      const checked = currentValidation();
      if ((group.rejectInvalid || (meta.rejectInvalid ?? rejectInvalid)) && !checked.valid) {
        throw new OPFEditorError("invalid-opf-edit", "OPF edit produced an invalid document.", { issues: errorFindings(checked), patches });
      }
      ids = idForms({ patches: [before.presentation, patches], inversePatches: [presentation, inversePatches] });
    } catch (error) {
      ({ presentation, validation, followOpeningTitle, snapshotCache } = before);
      throw error;
    } finally {
      group = undefined;
    }
    if (forks.length) meta = { ...meta, forked: forks, notice: forks.map(forkNotice).join(" ") };
    steps.add({ patches: clonePatchOperations(patches), inversePatches, meta });
    const change = () => ({ patches: clonePatchOperations(patches), inversePatches: clonePatchOperations(inversePatches), ...ids, validation });
    emit({ type: "patch", ...change(), meta });
    return { presentation: clone(presentation), ...change(), ...(forks.length ? { forked: forks, notice: meta.notice } : {}) };
  }

  const editor = {
    get presentation() {
      return clone(presentation);
    },
    get validation() {
      return currentValidation();
    },
    /** The catalogs the host registered (`Catalog[]`, frozen): the first is the host default. */
    get catalogs() {
      return catalogs;
    },
    /**
     * Replace the registered catalogs (for example after the host loads a company catalog). The document is not changed; it is
     * re-validated against the new list (reference findings depend on it) and one `catalogs` event tells every view to redraw.
     */
    setCatalogs(next, meta = {}) {
      refuseInGroup("Changing the catalogs");
      catalogs = mergeCatalogs(next);
      validation = check(presentation);
      emit({ type: "catalogs", patches: [], ...(idPaths ? { idPatches: [] } : {}), validation, meta });
      return catalogs;
    },
    get canUndo() {
      return steps.depth("undo") > 0;
    },
    get canRedo() {
      return steps.depth("redo") > 0;
    },
    transact,
    /**
     * Whether the host's rule and the deck's locks let a person edit the part at `path`: `{ allowed, reason?, lock?, lockedBy? }`. Controls ask
     * this to switch themselves off; an edit that is refused throws `edit-not-allowed` whichever way it is made. `change` says what the
     * control does: "change" (default), "remove", "move" or "copy" the part, or "add" to the list at `path`.
     */
    canEdit(path, { change = "change" } = {}) {
      const pointer = normalizePatchPath(path), answer = rule.allows(presentation, pointer);
      const refused = answer.allowed && change !== "copy" ? lockRefusal(presentation, pointer, change) : undefined;
      return refused ? { allowed: false, reason: refused.message, lock: refused.lock, lockedBy: refused.lockedBy } : answer;
    },
    /** The lock that holds at `path` (`""` is the deck): `{ lock, lockedBy }`, or undefined for an open part. */
    lockAt(path) {
      return lockAt(presentation, normalizePatchPath(path));
    },
    /**
     * Lock or unlock the deck (`""`), a slide or a block as one undoable step: `true`, `"design"`, `false` (open inside a locked part) or
     * `undefined` (no setting of its own). The host's rule is asked about the part's `locked`. Returns the change, or null when it was so already.
     */
    setLock(path, lock, meta = {}) {
      const pointer = normalizePatchPath(path), at = `${pointer}/locked`;
      if (!LOCK_PATH.test(at) || !readPointer(presentation, parsePointer(pointer)).found) throw new OPFEditorError("not-lockable", "Only the deck, a slide or a block has a lock.", { path: pointer });
      if (![true, "design", false, undefined].includes(lock)) throw new OPFEditorError("invalid-lock", 'A lock is true, "design", false or undefined.');
      const had = readPointer(presentation, parsePointer(at));
      if (had.value === lock) return null;
      return commitPatch([lock === undefined ? { op: "remove", path: at } : { op: had.found ? "replace" : "add", path: at, value: lock }], { source: "lock", ...meta });
    },
    /** Replace the host's rule (for example when the person's role changes; `null` allows everything). Emits one `permissions` event. */
    setEditRule(canEdit, meta = {}) {
      refuseInGroup("Changing the edit rule");
      rule = createEditRule(canEdit);
      emit({ type: "permissions", patches: [], ...(idPaths ? { idPatches: [] } : {}), validation, meta });
    },
    snapshot() {
      if (snapshotCache) return snapshotCache;
      snapshotCache = freezeSnapshot({
        presentation: clone(presentation),
        validation: clone(currentValidation()),
        canUndo: steps.depth("undo") > 0,
        canRedo: steps.depth("redo") > 0,
        undoDepth: steps.depth("undo"),
        redoDepth: steps.depth("redo")
      });
      recordSessionSnapshot(snapshotCache.presentation);
      return snapshotCache;
    },
    subscribe(listener) {
      if (typeof listener !== "function") {
        throw new OPFEditorError("invalid-listener", "Editor listener must be a function.");
      }
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get(path, fallback) {
      const found = readPointer(presentation, splitOpfPath(path));
      return found.found ? clone(found.value) : fallback;
    },
    set(path, value, meta = {}) {
      return commitPatch(createValuePatch(presentation, path, value), {
        ...meta,
        path: normalizePatchPath(path)
      });
    },
    composeSlide(slideIndex, options = {}) {
      const { slide, options: resolved } = slideContext(presentation, slideIndex, mergeCatalogs(catalogs, options.catalogs), options);
      return composeSlide(slide, resolved);
    },
    paginateSlide(slideIndex, options = {}, meta = {}) {
      const list = mergeCatalogs(catalogs, options.catalogs);
      // Core pagination reads the measurement from `fonts`, so the resolved context hands it over that way.
      const { textMeasurement, ...resolved } = slideContext(presentation, slideIndex, list, options).options;
      const pagination = paginateSlide(presentation.slides[slideIndex], {
        ...resolved,
        catalogs: list,
        fonts: options.fonts ?? (textMeasurement ? { textMeasurement } : undefined),
        reservedIds: collectReservedPresentationIds(presentation),
      });
      // Pagination can persist a readability policy without adding a page. Commit
      // that change too, so preview/export use the same minimum that was evaluated.
      if (pagination.slides.length === 1 && jsonEqual(pagination.slides[0], presentation.slides[slideIndex])) return { change: null, pagination };
      const slides = [...presentation.slides];
      slides.splice(slideIndex, 1, ...pagination.slides);
      const change = editor.set('slides', slides, { ...meta, rejectInvalid: true, pagination: pagination.pages });
      return { change, pagination };
    },
    setComposition(slideIndex, composition, meta = {}) {
      if (!Number.isInteger(slideIndex) || !presentation.slides?.[slideIndex]) throw new OPFEditorError("slide-index-out-of-range", "Slide index is out of range.");
      return editor.set(`slides.${slideIndex}.composition`, composition, { ...meta, rejectInvalid: true });
    },
    setGroupComposition(path, composition, meta = {}) {
      const pointer = normalizePatchPath(path);
      const group = editor.get(pointer);
      if (!pointer.startsWith("/slides/") || !group || !Array.isArray(group.blocks) || /^\/slides\/[^/]+$/.test(pointer)) throw new OPFEditorError("not-a-content-group", "Select a content group containing blocks.");
      return editor.set(`${pointer}/composition`, composition, { ...meta, rejectInvalid: true });
    },
    setCatalog(path, catalogKind, id, meta = {}) {
      return setCatalogId(editor, path, catalogKind, id, meta);
    },
    applyPatch: commitPatch,
    /**
     * The content hash of the open document (core's `documentHash`): pass it as `applyPatch(ops, meta, { expectHash })` to apply an edit
     * only while the document is still the one the hash was taken from. Reads the session's document without copying it.
     */
    documentHash() {
      return documentHash(presentation);
    },
    /**
     * Give every slide and block (core's `assignIds`), comment and reply without an `id` one as ONE undoable edit, and return the change, or
     * `null` when all have an id. `options` are core's (`generate`); `meta.source` defaults to `"assign-ids"`.
     */
    assignIds(assignOptions = {}, meta = {}) {
      let result;
      try {
        result = assignIds(presentation, assignOptions);
      } catch (error) {
        throw error instanceof OPFIdError ? new OPFEditorError(error.code, error.message, { path: error.path }) : error;
      }
      const patch = [...result.patch, ...commentIdPatch(presentation)];
      if (!patch.length) return null;
      return commitPatch(patch, { ...meta, source: meta.source ?? "assign-ids" });
    },
    /**
     * Open a different document in the session (a host's example menu, File > Open, "start over"): the whole document is replaced as ONE
     * undoable change (Undo restores the previous document, Redo the new one). Unlike an `applyPatch` that replaces the root, this is
     * never read as the user editing the catalog records the two documents share: records under `catalogs.default` or a named group
     * keep the ids and content the new document carries, and nothing is forked into `catalogs.custom`. `input` is a parsed document,
     * JSON text or bytes. The document is validated like any edit (`meta.rejectInvalid` or the session option refuses an invalid one
     * and changes nothing). It always records its one change, also when the new document equals the open one (Undo then returns to the
     * same document, as for any other replace). With `meta.origin: "remote"` the document comes from a server: only what differs is
     * changed, as an edit from elsewhere, with no undo step. `meta.source` defaults to `"replace-document"`; the event is a `patch` whose `meta.replaceDocument` is true.
     */
    replaceDocument(input, meta = {}) {
      if (meta.origin === "remote") return commitRemote(diff(presentation, parseInput(input)).patch, { ...meta, source: meta.source ?? "replace-document" }, {});
      return commitPatch([{ op: "replace", path: "", value: parseInput(input) }], {
        ...meta,
        source: meta.source ?? "replace-document",
        replaceDocument: true,
        catalogRecordEdit: "in-place"
      });
    },
    /**
     * The undo and redo stacks as plain data (oldest entry first): `{ undo: [{ patches, inversePatches, meta }], redo: [...] }`.
     * Together with `presentation` this is everything `restoreState` needs to bring a session back, for hosts that persist work.
     */
    exportHistory() {
      const entry = (item) => ({ patches: clonePatchOperations(item.patches), inversePatches: clonePatchOperations(item.inversePatches), meta: clone(item.meta ?? {}) });
      // Steps older than an edit from elsewhere are fitted to the document first, so the exported history always replays.
      if (steps.settle(presentation, (document) => check(document).valid)) snapshotCache = undefined;
      const { undo, redo } = steps.all();
      return { undo: undo.map(entry), redo: redo.map(entry) };
    },
    /**
     * Replace the document, and optionally the undo and redo history, in one step (a session that was persisted and is being restored).
     * The document is validated like any edit; the history is checked by replaying it (the inverse patches of the undo stack must walk
     * back from the document, the redo stack must walk forward), and a history that does not fit is refused with `invalid-history`
     * before anything changes, so a stale or damaged copy never corrupts the session. Emits one `restore` event.
     */
    restoreState(state, meta = {}) {
      refuseInGroup("Restoring a session");
      if (!state || typeof state !== "object") throw new OPFEditorError("invalid-state", "restoreState needs { presentation, undo?, redo? }.");
      const next = parseInput(state.presentation);
      const nextValidation = check(next);
      if ((meta.rejectInvalid ?? rejectInvalid) && !nextValidation.valid) {
        throw new OPFEditorError("invalid-opf-edit", "The restored document is not valid OPF.", { issues: errorFindings(nextValidation) });
      }
      const undo = state.undo ?? [], redo = state.redo ?? [];
      const wellFormed = (entries) => Array.isArray(entries) && entries.every((item) => item && Array.isArray(item.patches) && Array.isArray(item.inversePatches));
      if (!wellFormed(undo) || !wellFormed(redo)) throw new OPFEditorError("invalid-history", "The undo history is not in the exported shape.");
      try {
        // The undo stack must walk back from the document and forward again to exactly the document; the redo stack must walk forward and
        // back again. Inverse patches alone would apply to any document, so the round trip is what ties the history to this one.
        let base = next;
        for (let at = undo.length - 1; at >= 0; at -= 1) base = applyJsonPatch(base, undo[at].inversePatches.map(normalizeOperation));
        let forward = base;
        for (let at = 0; at < undo.length; at += 1) forward = applyJsonPatch(forward, undo[at].patches.map(normalizeOperation));
        if (canonicalJson(forward) !== canonicalJson(next)) throw new Error("the undo history does not reproduce the document");
        let ahead = next;
        for (let at = redo.length - 1; at >= 0; at -= 1) ahead = applyJsonPatch(ahead, redo[at].patches.map(normalizeOperation));
        let back = ahead;
        for (let at = 0; at < redo.length; at += 1) back = applyJsonPatch(back, redo[at].inversePatches.map(normalizeOperation));
        if (canonicalJson(back) !== canonicalJson(next)) throw new Error("the redo history does not return to the document");
      } catch (error) {
        throw new OPFEditorError("invalid-history", "The undo history does not belong to this document.", { cause: error instanceof Error ? error.message : String(error) });
      }
      const entry = (item) => ({ patches: item.patches.map(normalizeOperation), inversePatches: item.inversePatches.map(normalizeOperation), meta: clone(item.meta ?? {}) });
      presentation = next;
      validation = nextValidation;
      steps.replace(undo.map(entry), redo.map(entry));
      emit({ type: "restore", patches: [], ...(idPaths ? { idPatches: [] } : {}), validation, meta });
      return { presentation: clone(presentation), patches: [], validation };
    },
    undo(meta = {}) {
      refuseInGroup("Undo");
      return moveInHistory("undo", meta);
    },
    redo(meta = {}) {
      refuseInGroup("Redo");
      return moveInHistory("redo", meta);
    }
  };

  return editor;
}

function assertSynchronous(value) {
  if (typeof value?.then === "function") throw new OPFEditorError("async-transaction", "The function given to transact must make its edits before it returns; do the waiting first.");
}

export function createSvgTraceBinding(root, editor, options = {}) {
  assertElementRoot(root);
  assertEditorSession(editor);

  const selector = options.selector ?? `[${DATA_OPF_PATH}]`;
  const elements = traceElements(root, selector);
  const listeners = [];

  function select(element, sourceEvent) {
    const path = opfPathForElement(element);
    const detail = {
      path,
      pointer: opfPathToJsonPointer(path),
      value: editor.get(path),
      element,
      editor,
      sourceEvent
    };

    options.onSelect?.(detail);
    dispatchOpfEvent(element, SELECT_EVENT, detail);
    return detail;
  }

  function commit(elementOrPath, value, meta = {}) {
    const path = typeof elementOrPath === "string" ? elementOrPath : opfPathForElement(elementOrPath);
    return editor.set(path, value, {
      ...meta,
      source: meta.source ?? "svg-trace"
    });
  }

  for (const element of elements) {
    element.setAttribute?.("data-opf-bound", "true");
    if (options.interactive !== false) {
      ensureInteractiveTraceElement(element);

      const onClick = (event) => { event.stopPropagation?.(); select(element, event); };
      const onKeydown = (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault?.();
          event.stopPropagation?.();
          select(element, event);
        }
      };

      element.addEventListener?.("click", onClick);
      element.addEventListener?.("keydown", onKeydown);
      listeners.push([element, "click", onClick], [element, "keydown", onKeydown]);
    }
  }

  return {
    elements,
    getPath: opfPathForElement,
    getValue(elementOrPath, fallback) {
      return editor.get(typeof elementOrPath === "string" ? elementOrPath : opfPathForElement(elementOrPath), fallback);
    },
    select,
    commit,
    destroy() {
      for (const [element, type, listener] of listeners) {
        element.removeEventListener?.(type, listener);
      }
      listeners.length = 0;
      for (const element of elements) element.removeAttribute?.("data-opf-bound");
    }
  };
}

/**
 * The records a catalog control can offer for `catalogKind`, from core's `catalogRecords`: the document's embedded records,
 * then the registered catalogs' (`options.catalogs`, merged with `options.editor`'s). Each is the record itself.
 */
export function getCatalogRecords(catalogKind, options = {}) {
  return getCatalogOptions(catalogKind, options).map((option) => option.record);
}

/**
 * Picker options for `catalogKind`: `{ id, reference, label, record, group, source, origin }`, where `id` (= `reference`) is the
 * reference to write, `id` or `name:id`. `options.presentation` is the document (default: `options.editor`'s), `options.catalogs`
 * the host catalogs (merged after the session's registered ones).
 */
export function getCatalogOptions(catalogKind, options = {}) {
  assertCatalogKind(catalogKind);
  const presentation = options.presentation ?? options.editor?.presentation ?? {};
  return listCatalogRecords(presentation, catalogKind, { catalogs: mergeCatalogs(options.editor?.catalogs, options.catalogs) });
}

export function assertCatalogId(catalogKind, id, options = {}) {
  assertCatalogKind(catalogKind);
  if (typeof id !== "string" || id.length === 0) {
    throw new OPFEditorError("invalid-catalog-id", "Catalog control values must be non-empty catalog references.", {
      catalogKind,
      id
    });
  }

  const optionsById = new Set(getCatalogOptions(catalogKind, options).map((option) => option.id));
  if (!optionsById.has(id)) {
    throw new OPFEditorError("unknown-catalog-id", `Unknown ${catalogKind} catalog reference: ${id}.`, {
      catalogKind,
      id
    });
  }

  return id;
}

/** Write the catalog reference `id` at `path` (an object reference keeps its overrides and takes the new `id`). */
export function setCatalogId(editor, path, catalogKind, id, meta = {}) {
  assertEditorSession(editor);
  const catalogId = assertCatalogId(catalogKind, id, {
    presentation: meta.presentation ?? editor.presentation,
    catalogs: mergeCatalogs(editor.catalogs, meta.catalogs)
  });
  const current = editor.get(path);
  const value = catalogReferenceValue(current, catalogId);
  const { catalogs: _catalogs, presentation: _presentation, ...commitMeta } = meta;
  // Only documented design references may initialize their optional design parent.
  // Ordinary set/applyPatch retain RFC 6902's existing-parent requirement.
  const segments = splitOpfPath(path);
  const designField = { themes: "theme", colorSchemes: "colorScheme", fontSchemes: "fontScheme" }[catalogKind];
  const deckDesign = segments.length === 2 && segments[0] === "design";
  const slideDesign = segments.length === 4 && segments[0] === "slides" && /^(0|[1-9][0-9]*)$/.test(segments[1]) && segments[2] === "design" && editor.get(segments.slice(0, 2));
  const parent = segments.slice(0, -1);
  const patches = designField === segments.at(-1) && (deckDesign || slideDesign) && !hasValueAtPath(editor.presentation, parent)
    ? [{ op: "add", path: opfPathToJsonPointer(parent), value: { [designField]: value } }]
    : createValuePatch(editor.presentation, path, value);
  return editor.applyPatch(patches, {
    ...commitMeta,
    rejectInvalid: true,
    catalogKind,
    catalogId,
    source: commitMeta.source ?? "catalog-control"
  });
}

export function createTextInput(editor, options) {
  assertEditorSession(editor);
  const documentRef = resolveDomDocument(options?.document);
  const input = documentRef.createElement(options?.multiline ? "textarea" : "input");
  const path = options?.path;
  if (!path) throw new OPFEditorError("missing-path", "Text input requires an OPF path.");

  input.setAttribute(COMPONENT_ATTR, "text-input");
  input.setAttribute(DATA_OPF_PATH, path);
  if (!options?.multiline) input.setAttribute("type", options?.type ?? "text");
  if (options?.label) input.setAttribute("aria-label", options.label);

  const updateValue = () => {
    const nextValue = editor.get(path, "");
    input.value = nextValue === undefined || nextValue === null ? "" : String(nextValue);
  };
  const onInput = () => {
    editor.set(path, input.value, { source: "text-input" });
  };
  const unsubscribe = editor.subscribe(updateValue);

  input.addEventListener?.("input", onInput);
  input.destroy = () => {
    input.removeEventListener?.("input", onInput);
    unsubscribe();
  };
  updateValue();
  return input;
}

export function createCatalogSelect(editor, options) {
  assertEditorSession(editor);
  const documentRef = resolveDomDocument(options?.document);
  const select = documentRef.createElement("select");
  const path = options?.path;
  const catalogKind = options?.catalogKind;
  if (!path) throw new OPFEditorError("missing-path", "Catalog select requires an OPF path.");
  assertCatalogKind(catalogKind);

  select.setAttribute(COMPONENT_ATTR, "catalog-select");
  select.setAttribute(DATA_OPF_PATH, path);
  select.setAttribute("data-opf-catalog-kind", catalogKind);
  if (options?.label) select.setAttribute("aria-label", options.label);

  for (const option of getCatalogOptions(catalogKind, {
    catalogs: mergeCatalogs(editor.catalogs, options?.catalogs),
    presentation: options?.presentation ?? editor.presentation
  })) {
    const optionElement = documentRef.createElement("option");
    optionElement.value = option.id;
    optionElement.textContent = option.label;
    select.appendChild(optionElement);
  }

  const updateValue = () => {
    const current = editor.get(path);
    select.value = typeof current === "object" && current ? current.id : current ?? "";
  };
  const onChange = () => commitCatalogControl(select, options?.onError, updateValue, () => {
    return setCatalogId(editor, path, catalogKind, select.value, {
      catalogs: options?.catalogs,
      presentation: options?.presentation,
      source: "catalog-select"
    });
  });
  const unsubscribe = editor.subscribe(updateValue);

  select.addEventListener?.("change", onChange);
  select.destroy = () => {
    select.removeEventListener?.("change", onChange);
    unsubscribe();
  };
  updateValue();
  return select;
}

function parseInput(input) {
  if (typeof input === "string") {
    try {
      return JSON.parse(input);
    } catch (error) {
      throw new OPFEditorError("invalid-json", "OPF input is not valid JSON.", {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }

  if (input instanceof Uint8Array) {
    return parseInput(new TextDecoder().decode(input));
  }

  if (input && typeof input === "object") return clone(input);

  throw new OPFEditorError("invalid-input", "OPF input must be a parsed object, JSON string, or Uint8Array.");
}

/**
 * A copy of a document or a part of one, as `JSON.parse(JSON.stringify(value))` gives it, without writing the text: a string cannot change,
 * so the copy shares it. An embedded picture is one string of many megabytes, and each read of `presentation` is a copy (#1914).
 */
function clone(value) {
  if (value === undefined) return undefined;
  if (typeof value === "string") return value;
  try {
    return copyJson(value);
  } catch (error) {
    // A cycle (or a tree deeper than the stack): JSON's own answer.
    if (error instanceof RangeError) return JSON.parse(JSON.stringify(value));
    throw error;
  }
}

const PLAIN_JSON = new Set([Object.prototype, null]);

function copyJson(value) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value + 0 : null;
  if (typeof value !== "object" || typeof value.toJSON === "function") return toJsonValue(value);
  if (Array.isArray(value)) return Array.from(value, (item) => { const next = copyJson(item); return next === undefined ? null : next; });
  if (!PLAIN_JSON.has(Object.getPrototypeOf(value))) return toJsonValue(value);
  const out = {};
  for (const key of Object.keys(value)) {
    const next = copyJson(value[key]);
    if (next === undefined) continue;
    // JSON.parse makes `__proto__` a key of its own; an assignment would set the prototype.
    if (key === "__proto__") Object.defineProperty(out, key, { value: next, writable: true, enumerable: true, configurable: true });
    else out[key] = next;
  }
  return out;
}

/** What JSON makes of a value that is no plain JSON: a date's text, nothing for a function, an error for a bigint. */
function toJsonValue(value) {
  const text = JSON.stringify(value);
  return text === undefined ? undefined : JSON.parse(text);
}

/** JSON with object keys sorted, so two documents compare equal whatever order their keys were written in. */
function canonicalJson(value) {
  return JSON.stringify(value, (key, item) => (item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.keys(item).sort().map((name) => [name, item[name]])) : item));
}

function clonePatchOperations(operations) {
  return operations.map((operation) => clone(operation));
}

function parseJsonPointer(pointer) {
  try {
    return parsePointer(pointer);
  } catch (error) {
    throw editorPatchError(error);
  }
}

function normalizePatchPath(path) {
  return typeof path === "string" && path.startsWith("/") ? path : opfPathToJsonPointer(path);
}

const PATCH_OPERATIONS = ["add", "replace", "remove", "move", "copy", "test"];

function normalizeOperation(operation) {
  if (!operation || typeof operation !== "object") {
    throw new OPFEditorError("invalid-patch-operation", "JSON Patch operation must be an object.", { operation });
  }
  if (!PATCH_OPERATIONS.includes(operation.op)) {
    throw new OPFEditorError("unsupported-patch-operation", `Unsupported JSON Patch operation: ${operation.op}.`, {
      operation
    });
  }
  if (operation.op === "test" && !Object.prototype.hasOwnProperty.call(operation, "value"))
    throw new OPFEditorError("invalid-patch-operation", "A test operation requires a value.");
  const normalized = { op: operation.op };
  if (operation.op === "move" || operation.op === "copy") {
    if (operation.from === undefined) throw new OPFEditorError("invalid-patch-operation", `A ${operation.op} operation requires from.`, { operation });
    normalized.from = normalizePatchPath(operation.from);
  }
  normalized.path = normalizePatchPath(operation.path);
  if (operation.op === "add" || operation.op === "replace" || operation.op === "test") normalized.value = clone(operation.value);
  return normalized;
}

// Core patch errors keep their stable codes; the editor reports them as OPFEditorError.
function editorPatchError(error) {
  if (!(error instanceof OPFPatchError)) return error;
  const details = {};
  if (error.path !== undefined) details.path = error.path;
  if (error.operation !== undefined) details.operation = error.operation;
  if (error.index !== undefined) details.index = error.index;
  if (error.validation) details.issues = errorFindings(error.validation);
  if (error.code === "patch-hash-mismatch") Object.assign(details, { expected: error.expected, actual: error.actual });
  return new OPFEditorError(error.code, error.message, details);
}

function assertPatchOperations(operations) {
  if (!Array.isArray(operations)) {
    throw new OPFEditorError("invalid-patch", "JSON Patch must be an array of operations.", { operations });
  }
}

function assertElementRoot(root) {
  if (!root || typeof root !== "object" || typeof root.querySelectorAll !== "function") {
    throw new OPFEditorError("invalid-root", "SVG trace binding requires a root element with querySelectorAll.");
  }
}

function assertEditorSession(editor) {
  if (!editor || typeof editor.get !== "function" || typeof editor.set !== "function" || typeof editor.subscribe !== "function") {
    throw new OPFEditorError("invalid-editor", "Expected an editor session created by createEditorSession.");
  }
}

function traceElements(root, selector) {
  const elements = Array.from(root.querySelectorAll(selector));
  if (typeof root.matches === "function" && root.matches(selector)) elements.unshift(root);
  return elements;
}

function opfPathForElement(element) {
  const path = element?.getAttribute?.(DATA_OPF_PATH);
  if (!path) throw new OPFEditorError("missing-opf-path", "Element does not have a data-opf-path attribute.");
  return path;
}

function ensureInteractiveTraceElement(element) {
  if (!element.hasAttribute?.("tabindex")) element.setAttribute?.("tabindex", "0");
  if (!element.hasAttribute?.("role")) element.setAttribute?.("role", "button");
}

function dispatchOpfEvent(element, type, detail) {
  if (typeof element.dispatchEvent !== "function" || typeof globalThis.CustomEvent !== "function") return;
  element.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }));
}

function assertCatalogKind(catalogKind) {
  if (!catalogKinds.includes(catalogKind)) {
    throw new OPFEditorError("unknown-catalog-kind", `Unknown OPF catalog kind: ${catalogKind}.`, {
      catalogKind
    });
  }
}

function catalogReferenceValue(current, id) {
  if (current && typeof current === "object" && !Array.isArray(current)) {
    return { ...current, id };
  }
  return id;
}

function resolveDomDocument(documentRef) {
  const resolved = documentRef ?? globalThis.document;
  if (!resolved || typeof resolved.createElement !== "function") {
    throw new OPFEditorError("missing-document", "DOM components require a document-like object.");
  }
  return resolved;
}

function freezeSnapshot(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeSnapshot);
    Object.freeze(value);
  }
  return value;
}
