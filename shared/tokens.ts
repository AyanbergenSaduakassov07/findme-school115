// Crockford base32: no I, L, O, U — easy to read aloud and type on a phone.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function randomBase32(chars: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(chars));
  // 256 % 32 === 0, so masking keeps the distribution uniform.
  return Array.from(bytes, (b) => ALPHABET[b & 31]).join('');
}

/** 20 chars × 5 bits = 100 bits. Format XXXXX-XXXXX-XXXXX-XXXXX. */
export function newTrackingToken(): string {
  return randomBase32(20).match(/.{5}/g)!.join('-');
}

export function newTagId(): string {
  return randomBase32(10);
}

/** Uppercase, map look-alikes, drop separators. Returns null when not a plausible token. */
export function normalizeToken(input: string, expectedLength = 20): string | null {
  const cleaned = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0');
  if (cleaned.length !== expectedLength) return null;
  for (const ch of cleaned) if (!ALPHABET.includes(ch)) return null;
  return cleaned;
}

/** Groups a token as XXXXX-XXXXX-…; idempotent, so already-grouped tokens are not re-split. */
export function formatToken(token: string): string {
  const bare = token.replace(/[\s-]/g, '');
  return bare.match(/.{1,5}/g)?.join('-') ?? bare;
}

const toHex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(value: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
}

export async function hmacHex(key: string, message: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(message)));
}

/** 10-char pickup code derived from the claimant's tracking token; deterministic per (token, nonce). */
export async function derivePickupCode(trackingToken: string, nonce: string): Promise<string> {
  const hex = await hmacHex(trackingToken, `pickup:${nonce}`);
  let out = '';
  for (let i = 0; i < 10; i++) out += ALPHABET[parseInt(hex.slice(i * 2, i * 2 + 2), 16) & 31];
  return out;
}

export const PICKUP_QR_PREFIX = 'FINDME-PICKUP:';
