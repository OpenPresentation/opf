// Values already walked and found frozen all the way down. Such a value can never change, so an answer about it can be kept by identity.
const known = new WeakSet();

/** Whether `value` is frozen whole: every object and array in it, with no accessors (an editor session's snapshot is). */
export function isFrozenWhole(value) {
  if (value === null || typeof value !== "object") return typeof value !== "function";
  if (known.has(value)) return true;
  if (!Object.isFrozen(value)) return false;
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!("value" in descriptor) || !isFrozenWhole(descriptor.value)) return false;
  }
  known.add(value);
  return true;
}
