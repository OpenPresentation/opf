const INSTANT = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/i;

/** Read calendar fields in UTC first, then apply the declared zone. Keep fractional seconds separately for ordering. */
export function instantParts(text: string): { milliseconds: number; fraction: number; fractionDigits: string } | undefined {
  const match = INSTANT.exec(text.trim());
  if (!match) return undefined;
  const [, year, month, day, hour = '0', minute = '0', second = '0', fraction = '0', zone] = match;
  const yyyy = Number(year), mm = Number(month), dd = Number(day);
  const h = Number(hour), m = Number(minute), s = Number(second);
  if (h > 23 || m > 59 || s > 59) return undefined;
  const date = new Date(0);
  date.setUTCFullYear(yyyy, mm - 1, dd);
  date.setUTCHours(h, m, s);
  if (date.getUTCFullYear() !== yyyy || date.getUTCMonth() !== mm - 1 || date.getUTCDate() !== dd) return undefined;
  let offset = 0;
  if (zone && zone.toUpperCase() !== 'Z') {
    const hours = Number(zone.slice(1, 3)), minutes = Number(zone.slice(4));
    if (hours > 23 || minutes > 59) return undefined;
    offset = (zone.startsWith('-') ? -1 : 1) * (hours * 60 + minutes);
  }
  return { milliseconds: date.getTime() - offset * 60_000, fraction: Number(fraction), fractionDigits: fraction.slice(1) };
}

/** Milliseconds since the epoch. A missing time or zone is read in UTC. */
export function parseInstant(text: unknown): number | undefined {
  const parts = typeof text === 'string' ? instantParts(text) : undefined;
  return parts ? parts.milliseconds + parts.fraction * 1000 : undefined;
}
