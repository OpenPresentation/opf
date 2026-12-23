// FR-04: the checks `validate` makes on data sources: a credential in a `src` and data older than its data source's `refreshEvery`.
// They live apart from data-sources.ts so the browser-safe `data` entry (chart and table data) does not carry them.
// Core has no clock, so staleness is checked as of a date the caller passes.
//
// Browser-safe and synchronous: no file access, no network, no system clock.
import type { DataDiagnostic } from './chart-data.js';
import { instantParts, parseInstant } from './date-instant.js';
import { dataSourcesOf, resolveDataSource } from './data-sources.js';

export { parseInstant };

const record = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null && !Array.isArray(value);
const segment = (key: string | number): string => String(key).replaceAll('~', '~0').replaceAll('/', '~1');
const at = (base: string, ...keys: (string | number)[]): string => `${base}${keys.map(key => `/${segment(key)}`).join('')}`;

// ---------------------------------------------------------------------------------------------------------------
// Dates and durations

const DURATION = /^P(?=\d|T\d)(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?(?:T(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/;
/** The instant an ISO 8601 duration after `start` (months and years by the calendar, in UTC, a day past the end of the month clamped to its last day); undefined for text that is no duration. */
function addDuration(start: number, duration: unknown): { milliseconds: number; fractionDigits: string } | undefined {
  if (typeof duration !== 'string') return undefined;
  const match = DURATION.exec(duration.trim());
  if (!match) return undefined;
  const [, years = '0', months = '0', weeks = '0', days = '0', hours = '0', minutes = '0', seconds = '0'] = match;
  const [wholeSeconds, fractionDigits = ''] = seconds.split('.');
  const date = new Date(start);
  const total = date.getUTCFullYear() * 12 + date.getUTCMonth() + Number(years) * 12 + Number(months);
  const year = Math.floor(total / 12), month = total % 12;
  const endOfMonth = new Date(0);
  endOfMonth.setUTCFullYear(year, month + 1, 0);
  const moved = new Date(date);
  moved.setUTCFullYear(year, month, Math.min(date.getUTCDate(), endOfMonth.getUTCDate()));
  const milliseconds = moved.getTime() + ((Number(weeks) * 7 + Number(days)) * 24 * 60 * 60 + Number(hours) * 3600 + Number(minutes) * 60 + Number(wholeSeconds)) * 1000;
  return Number.isSafeInteger(milliseconds) ? { milliseconds, fractionDigits } : undefined;
}

type InstantWithFraction = { milliseconds: number; fractionDigits: string };

/** Compare within two neighboring whole seconds, keeping the fractional digits out of the epoch number. */
function isPastDeadline(asOf: InstantWithFraction, retrieved: InstantWithFraction, due: InstantWithFraction): boolean {
  const elapsedSeconds = (asOf.milliseconds - due.milliseconds) / 1000;
  if (elapsedSeconds < 0 || elapsedSeconds >= 2) return elapsedSeconds >= 2;
  const precision = Math.max(asOf.fractionDigits.length, retrieved.fractionDigits.length, due.fractionDigits.length);
  // Add from right to left. A more significant differing digit replaces the previous comparison.
  let carry = 0, order = 0;
  for (let i = precision - 1; i >= 0; i--) {
    const sum = Number(retrieved.fractionDigits[i] ?? 0) + Number(due.fractionDigits[i] ?? 0) + carry;
    carry = sum >= 10 ? 1 : 0;
    order = Number(asOf.fractionDigits[i] ?? 0) - (sum % 10) || order;
  }
  return elapsedSeconds === carry ? order > 0 : elapsedSeconds > carry;
}

// ---------------------------------------------------------------------------------------------------------------
// Credentials

// The one test for "this address carries a credential", shared by every rule that reads an address a deck stores: a data source's
// `src` (FR-04) and an embed's (FR-08). Matching is by word, not by letters: `monkey`, `design` and `author` are not secrets.
const SECRET_NAME_TOKENS = new Set(['key', 'apikey', 'token', 'secret', 'password', 'passwd', 'pwd', 'signature', 'sig', 'auth', 'authorization', 'authentication', 'oauth', 'credential', 'credentials', 'bearer', 'sas']);
// Compound words written as one (`accesstoken`, `clientsecret`): a known prefix and a secret word, never a bare ending (`monkey`).
const SECRET_COMPOUND = /^(?:api|access|secret|private|public|client|auth|refresh|session|bearer|id|app|license)(?:key|token|secret|password|signature)$/;

/** The words of a query parameter name: split on anything that is not a letter or digit and on camelCase boundaries, lowercased. */
function nameTokens(name: string): string[] {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean).map(token => token.toLowerCase());
}

/**
 * Why an address (a data source's `src`, an embed's) looks like it holds a credential, or undefined: a URL with a password in its user information
 * (`https://user:secret@host`), or a query parameter named like a key or a token (`?api_key=...`, `?access_token=...`). The reason never
 * repeats the secret. Paths and `asset:` references are never credentials.
 */
export function credentialInSrc(src: unknown): string | undefined {
  if (typeof src !== 'string') return undefined;
  const authority = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i.exec(src.trim());
  if (!authority) return undefined;
  const host = authority[1]!, userEnd = host.lastIndexOf('@');
  if (userEnd >= 0) {
    const separator = host.indexOf(':');
    if (separator >= 0 && separator < userEnd && host.slice(separator + 1, userEnd).length > 0) return 'a user and password';
  }
  const query = /\?([^#]*)/.exec(src)?.[1];
  if (query) {
    for (const pair of query.split('&')) {
      const raw = pair.split('=')[0]!;
      let name = raw;
      try { name = decodeURIComponent(raw.replaceAll('+', ' ')); } catch { /* keep the raw name */ }
      if (name && nameTokens(name).some(token => SECRET_NAME_TOKENS.has(token) || SECRET_COMPOUND.test(token))) return `a query parameter named ${JSON.stringify(name)}`;
    }
  }
  return undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// Diagnostics

export interface DataSourceCheckOptions {
  /** The date the check is made as of (an ISO 8601 date or date-time). Without one no dataset is reported stale: core has no clock. */
  asOf?: string;
}

function credentialDiagnostics(source: unknown, path: string, diagnostics: DataDiagnostic[]): void {
  if (!record(source)) return;
  const reason = credentialInSrc(source.src);
  if (reason) diagnostics.push({ code: 'datasource-credentials', severity: 'warning', path: at(path, 'src'), message: `the data source's src carries ${reason}; a data source never holds credentials, so remove it and keep the secret in the host's own store` });
}

/**
 * The checks of one dataset or one inline chart data object at `path`: an inline data source with a credential in its `src`
 * (warning `datasource-credentials`), and a `retrieved` older than the data source's `refreshEvery` as of `options.asOf` (warning
 * `dataset-stale`).
 */
export function provenanceDiagnostics(node: unknown, path: string, document: unknown, options: DataSourceCheckOptions = {}): DataDiagnostic[] {
  const diagnostics: DataDiagnostic[] = [];
  if (!record(node)) return diagnostics;
  const { datasource } = node;
  if (record(datasource)) credentialDiagnostics(datasource, at(path, 'datasource'), diagnostics);
  if (options.asOf !== undefined && typeof node.retrieved === 'string') {
    const source = resolveDataSource(datasource, document);
    const asOf = typeof options.asOf === 'string' ? instantParts(options.asOf) : undefined, retrieved = instantParts(node.retrieved);
    const due = source?.refreshEvery !== undefined && retrieved !== undefined ? addDuration(retrieved.milliseconds, source.refreshEvery) : undefined;
    if (asOf && retrieved && due && isPastDeadline(asOf, retrieved, due)) {
      diagnostics.push({ code: 'dataset-stale', severity: 'warning', path: at(path, 'retrieved'), message: `retrieved ${node.retrieved}, and its data source refreshes every ${source!.refreshEvery}, so as of ${options.asOf} the data is stale; take it from the data source again and update retrieved` });
    }
  }
  return diagnostics;
}

/** The diagnostics of the root `datasources` map itself: a credential in an entry's `src`. */
export function dataSourceDiagnostics(document: unknown): DataDiagnostic[] {
  const diagnostics: DataDiagnostic[] = [];
  for (const [id, source] of Object.entries(dataSourcesOf(document))) credentialDiagnostics(source, at('/datasources', id), diagnostics);
  return diagnostics;
}
