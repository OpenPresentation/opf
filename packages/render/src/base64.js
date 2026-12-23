// Base64 of bytes, the same text in Node, in a browser and in a Worker: the runtime's own encoder where there is one (Uint8Array's
// toBase64, Node's Buffer), else btoa over blocks of a size String.fromCharCode takes.
export function base64(bytes) {
  if (typeof bytes.toBase64 === "function") return bytes.toBase64();
  const { Buffer } = globalThis;
  if (typeof Buffer?.from === "function") return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  const parts = [];
  // A multiple of three, so each block encodes on its own without padding.
  for (let index = 0; index < bytes.length; index += 0x6000) parts.push(btoa(String.fromCharCode(...bytes.subarray(index, index + 0x6000))));
  return parts.join("");
}

/** The length of `base64(bytes)`. */
export const base64Length = bytes => Math.ceil(bytes.length / 3) * 4;
