// OPF 0.38: one end of a connector is the id of what it joins, or { id, site } to attach to a connection site.

/** The id a connector end names (the string, or the object's `id`); undefined for anything else. */
export function connectorEndId(end: unknown): string | undefined {
  if (typeof end === 'string') return end;
  return end !== null && typeof end === 'object' && !Array.isArray(end) && typeof (end as { id?: unknown }).id === 'string' ? (end as { id: string }).id : undefined;
}

/** The connection site index a connector end names, when it is written as { id, site }. */
export function connectorEndSite(end: unknown): unknown {
  return end !== null && typeof end === 'object' && !Array.isArray(end) ? (end as { site?: unknown }).site : undefined;
}

/** The end with its id replaced, keeping the form it was written in. */
export function connectorEndWithId(end: unknown, id: unknown): unknown {
  return end !== null && typeof end === 'object' && !Array.isArray(end) ? { ...(end as object), id } : id;
}
