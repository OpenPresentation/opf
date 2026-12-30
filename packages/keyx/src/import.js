// fromKeyx: a Keynote Interchange Format file (.keyx, as Keynote exports it) to OPF.
// read.js reads the package and assemble.js makes a deck of what it read. Pure JS on a Uint8Array: no file system, network,
// Keynote or Node-only API.
import { deckFrom } from './assemble.js';
import { OPFKeyxError } from './errors.js';
import { readKeyx } from './read.js';

/**
 * Imports a Keynote Interchange Format file as an OPF document.
 *
 * @param {Uint8Array | ArrayBuffer} input The package's bytes.
 * @param {{ onDiagnostic?: (diagnostic: { code: string, message: string, slide?: number, path?: string }) => void }} [options]
 * @returns {Promise<object>} A valid OPF document.
 */
export async function fromKeyx(input, options = {}) {
  if (options.onDiagnostic !== undefined && typeof options.onDiagnostic !== 'function') {
    throw new OPFKeyxError('invalid-options', 'fromKeyx onDiagnostic must be a function.');
  }
  const read = readKeyx(input);
  for (const diagnostic of read.diagnostics) options.onDiagnostic?.(diagnostic);
  return deckFrom(read, { format: 'keyx', onDiagnostic: options.onDiagnostic, fail: (code, message, details) => { throw new OPFKeyxError(code, message, details); } });
}
