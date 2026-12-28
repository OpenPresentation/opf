/** Values already walked and found frozen all the way down. Such a value can never change, so the answer holds for as long as it exists. */
const known = new WeakSet<object>();

/** Whether `value` is plain data frozen whole (every object and array in it, no accessors): an answer about it can be kept by identity. */
export function isDeepFrozen(value: unknown): boolean {
	if (value === null || typeof value !== 'object') return typeof value !== 'function';
	if (known.has(value)) return true;
	if (!Object.isFrozen(value)) return false;
	for (const key of Reflect.ownKeys(value)) {
		const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
		if (!('value' in descriptor) || !isDeepFrozen(descriptor.value)) return false;
	}
	const prototype = Object.getPrototypeOf(value) as unknown;
	if (prototype !== null && prototype !== Object.prototype && !Array.isArray(value)) return false;
	known.add(value);
	return true;
}
