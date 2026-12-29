// CE-25: a small deck inside a link. The deck travels after `#`, gzip-compressed JSON in base64url (`#opf=...`), which browsers never send to
// a server: the page that opens the link unpacks it. Works in browsers, workers and Node 18 or later.
import { OPFEditorError } from "./index.js";

/** Decks whose JSON is larger than this do not go in a link: many apps cut long addresses short. */
export const MAX_LINK_BYTES = 200_000;
const PARAMETER = "opf";

const pipe = async (bytes, transform) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(transform)).arrayBuffer());

function toBase64Url(bytes) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return btoa(binary).replace(/\+/gu, "-").replace(/\//gu, "_").replace(/=+$/u, "");
}
const fromBase64Url = (text) => Uint8Array.from(atob(text.replace(/-/gu, "+").replace(/_/gu, "/")), (letter) => letter.charCodeAt(0));

/** Unpacks at most `limit` bytes, so a short link cannot unfold into gigabytes. */
async function unpack(bytes, limit) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new OPFEditorError("link-too-large", "The deck in this link is too large to open.", { limit });
    }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

const hashOf = (link) => {
  const text = String(link), at = text.indexOf("#");
  return at < 0 ? "" : text.slice(at + 1);
};

/**
 * A link to `url` that carries `presentation`, or `null` when the deck is too large for one (offer a file instead). `params` go after the
 * deck in the same fragment (`{ slide: "3" }`). A fragment `url` already has is replaced.
 */
export async function createDeckLink(presentation, url, { params, maxBytes = MAX_LINK_BYTES } = {}) {
  const bytes = new TextEncoder().encode(JSON.stringify(presentation));
  if (bytes.length > maxBytes) return null;
  const packed = toBase64Url(await pipe(bytes, new CompressionStream("gzip")));
  const rest = params ? new URLSearchParams(params).toString() : "";
  return `${String(url).split("#")[0]}#${PARAMETER}=${packed}${rest ? `&${rest}` : ""}`;
}

/** Whether a link (or a page's `location.hash`) carries a deck. */
export const hasDeckLink = (link) => new URLSearchParams(hashOf(link)).has(PARAMETER);

/**
 * The deck in a link or in a page's `location.hash`: `{ presentation, params }`, or `null` when it carries none. A damaged link throws
 * `invalid-link`. What comes out is somebody else's file: open it in a session, which checks it, like any other.
 */
export async function readDeckLink(link, { maxBytes = MAX_LINK_BYTES } = {}) {
  const params = new URLSearchParams(hashOf(link)), packed = params.get(PARAMETER);
  if (packed === null) return null;
  params.delete(PARAMETER);
  let presentation;
  try {
    presentation = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await unpack(fromBase64Url(packed), maxBytes)));
  } catch (error) {
    if (error instanceof OPFEditorError) throw error;
    throw new OPFEditorError("invalid-link", "This link is damaged or incomplete, so its deck cannot be opened. Ask for the link again, or for the file.", { cause: error });
  }
  if (presentation === null || typeof presentation !== "object" || Array.isArray(presentation)) throw new OPFEditorError("invalid-link", "This link does not hold a deck.");
  return { presentation, params: Object.fromEntries(params) };
}
