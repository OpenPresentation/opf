// The one question the provenance and import code asks core: does this value satisfy the OPF format (the schema, and the
// checks that make a deck structurally usable)? It is core's cheap `format` category: no layout is built, so it is safe on
// every import and export path.
import {validate} from '@openpresentation/opf';
import {inFormat} from './format-form.js';
import {withoutMathSigns} from './math.js';

/** Core's `format` report for a deck or a fragment (`findings`, `valid`). */
export const checkFormat = value => validate(withoutMathSigns(value), {only: ['format']});

// FR-03: a fragment (a block, a table, a metric) or a document still being imported has not got its slides' ids yet, so a `slide:<id>` link in it
// names a slide the value does not hold. That one finding is not a fault of the value; the finished document is checked whole (checkFormat).
// The same holds for a run that cites a reference: the references belong to the document.
const DOCUMENT_RULES = new Set(['opf/slide-link-unknown', 'opf/cite-unknown-reference']);
const withoutDocumentFindings = report => {
  const findings = report.findings.filter(finding => !DOCUMENT_RULES.has(finding.ruleId));
  return findings.length === report.findings.length ? report : {...report, findings, valid: !findings.some(finding => finding.severity === 'error')};
};

/** True when the value, written as OPF writes it (format-form.js), has no `format` error (a link to a slide or a citation of a reference the value does not hold is not one). */
export const isValidFormat = value => withoutDocumentFindings(checkFormat(inFormat(value))).valid;

const withoutMarkers = (value, nativeObjects) => Array.isArray(value) ? value.map(entry => withoutMarkers(entry, nativeObjects))
  : value !== null && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([key]) => !key.startsWith('_opf') || (nativeObjects && !nativeObjects.has(value))).map(([key, entry]) => [key, withoutMarkers(entry, nativeObjects)]))
  : value;

const objectsWithin = value => {
  const objects = new WeakSet();
  const visit = entry => {
    if (entry === null || typeof entry !== 'object' || objects.has(entry)) return;
    objects.add(entry);
    for (const child of Object.values(entry)) visit(child);
  };
  visit(value);
  return objects;
};

/**
 * The `format` report of a document that is still being imported. Until the stored references are applied, its text runs carry the
 * reader's transient markers (`_opfScheme`, `_opfInherited`; run-colors.js reads and removes them). They are not part of the document,
 * and a text run takes no unknown key, so the check reads the document without them. When a candidate mixes native values
 * with stored authored values, nativeSource restricts this exception to objects from the native parser. Unknown keys in a
 * restored record still fail the ordinary schema. Neither the native values nor the candidate are changed by this view.
 */
export const checkImportedFormat = (value, nativeSource) => withoutDocumentFindings(checkFormat(inFormat(withoutMarkers(value, nativeSource === undefined ? undefined : objectsWithin(nativeSource)))));
