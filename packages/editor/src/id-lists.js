// Following the slides and blocks of two versions of a document by `id`.
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

export const idOf = (value) => (isObject(value) && typeof value.id === "string" && value.id ? value.id : undefined);

/** Whether the entries of a list can be followed by id: each has one and no two share one. */
export function followedById(list) {
  if (!Array.isArray(list)) return false;
  const ids = list.map(idOf);
  return ids.every(Boolean) && new Set(ids).size === ids.length;
}

/** The ids of `next` that moved relative to `before`: all but the longest run that kept its order. */
export function movedIds(before, next) {
  const place = new Map(before.map((id, index) => [id, index]));
  const kept = next.filter((id) => place.has(id));
  const best = [], from = [];
  kept.forEach((id, at) => {
    const value = place.get(id);
    let low = 0, high = best.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (place.get(kept[best[middle]]) < value) low = middle + 1;
      else high = middle;
    }
    from[at] = low ? best[low - 1] : -1;
    best[low] = at;
  });
  const still = new Set();
  for (let at = best.length ? best.at(-1) : -1; at >= 0; at = from[at]) still.add(kept[at]);
  return new Set(kept.filter((id) => !still.has(id)));
}
