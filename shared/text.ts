/*
 * Small text helpers that the client and the server must share, because both
 * sides have to give the same answer.
 */

/**
 * Only the letters and digits. For comparing two texts whose spaces, hyphens
 * and quotation marks may differ.
 */
export function lettersOnly(text: string): string {
  return text.normalize("NFKC").replace(/[^\p{L}\p{N}]/gu, "");
}

/**
 * A tiny, synchronous, deterministic string hash (32-bit FNV-1a), as 8 hex
 * characters. For stable orders and mock ids, NOT for security.
 */
export function fnv1a(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
