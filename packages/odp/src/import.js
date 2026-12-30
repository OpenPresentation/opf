// fromOdp: an OpenDocument presentation (.odp, as LibreOffice Impress and others save it) to OPF.
// read.js reads the package (adapted from officeParser, MIT; see DEPENDENCY-NOTES.md) and assemble.js makes a deck of what it
// read. Pure JS on a Uint8Array: no file system, network, LibreOffice or Node-only API.
import { deckFrom, PRESETS } from './assemble.js';
import { OPFOdpError } from './errors.js';
import { readOdp } from './read.js';
import { applyReveals } from './reveals.js';

/**
 * Imports an OpenDocument presentation (.odp, or an .otp template) as an OPF document.
 *
 * @param {Uint8Array | ArrayBuffer} input The package's bytes.
 * @param {{ onDiagnostic?: (diagnostic: { code: string, message: string, slide?: number, path?: string }) => void }} [options]
 * @returns {Promise<object>} A valid OPF document.
 */
export async function fromOdp(input, options = {}) {
  if (options.onDiagnostic !== undefined && typeof options.onDiagnostic !== 'function') {
    throw new OPFOdpError('invalid-options', 'fromOdp onDiagnostic must be a function.');
  }
  const read = readOdp(input, { presets: PRESETS });
  for (const diagnostic of read.diagnostics) options.onDiagnostic?.(diagnostic);
  return deckFrom(read, { format: 'odp', applyReveals, onDiagnostic: options.onDiagnostic, fail: (code, message, details) => { throw new OPFOdpError(code, message, details); } });
}
