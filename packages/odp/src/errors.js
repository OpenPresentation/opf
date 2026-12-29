/** Every error this package throws: a stable `code`, a message for people and `details` (also as own keys where they are common). */
export class OPFOdpError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'OPFOdpError';
    this.code = code;
    this.details = details;
    if (details.findings) this.findings = details.findings;
    if (details.path) this.path = details.path;
  }
}
