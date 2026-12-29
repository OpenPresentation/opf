// Byte helpers without a Node module.

/** Base64 text of `bytes`. */
export function toBase64(bytes: Uint8Array): string {
	const native = (bytes as { toBase64?: () => string }).toBase64;
	if (typeof native === "function") return native.call(bytes);
	// Read from the global object, so a bundler adds no copy of it to a browser bundle.
	const buffer = (globalThis as { Buffer?: { from(data: ArrayBufferLike, offset: number, length: number): { toString(encoding: string): string } } }).Buffer;
	if (buffer) return buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
	const parts: string[] = [];
	// As many characters as one call takes safely.
	for (let start = 0; start < bytes.length; start += 0x8000) parts.push(String.fromCharCode(...bytes.subarray(start, start + 0x8000)));
	return btoa(parts.join(""));
}

let table: Uint32Array | undefined;
/** The CRC-32 a ZIP entry carries. */
export function crc32(bytes: Uint8Array): number {
	if (!table) {
		table = new Uint32Array(256);
		for (let index = 0; index < 256; index++) {
			let value = index;
			for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
			table[index] = value >>> 0;
		}
	}
	let crc = 0xffffffff;
	for (let index = 0; index < bytes.length; index++) crc = (table[(crc ^ (bytes[index] as number)) & 0xff] as number) ^ (crc >>> 8);
	return (crc ^ 0xffffffff) >>> 0;
}

/** The chunks as one array. */
export function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
	const joined = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
	let offset = 0;
	for (const chunk of chunks) {
		joined.set(chunk, offset);
		offset += chunk.length;
	}
	return joined;
}
