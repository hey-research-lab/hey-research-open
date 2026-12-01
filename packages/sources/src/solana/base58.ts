/**
 * Base58 as Solana writes addresses (2026-12-01, the Solana groundwork): Bitcoin's alphabet, case-sensitive, no 0, O, I
 * or l. A Solana address is 32 bytes; its text is 32 to 44 characters. `So111…` and `so111…` are different strings and,
 * where both decode, different accounts — so a Solana address is never lower-cased, never put through
 * `normalizeContractAddress`, never compared with `citext` or `lower()` (advisor B4, B14).
 *
 * Pure: no dependency, no network.
 */
export const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** The text shape of a Solana address: a shape test only — decode it before trusting it (`decodeSolanaAddress`). */
export const SOLANA_ADDRESS_SHAPE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const INDEX = new Map<string, number>([...BASE58_ALPHABET].map((char, index) => [char, index]));

/** Decodes base58 text to bytes; undefined for a character outside the alphabet. */
export function decodeBase58(text: string): Uint8Array | undefined {
  let value = 0n;
  for (const char of text) {
    const digit = INDEX.get(char);
    if (digit === undefined) return undefined;
    value = value * 58n + BigInt(digit);
  }
  const bytes: number[] = [];
  while (value > 0n) {
    bytes.unshift(Number(value & 0xffn));
    value >>= 8n;
  }
  for (const char of text) {
    if (char !== '1') break;
    bytes.unshift(0);
  }
  return Uint8Array.from(bytes);
}

/** Encodes bytes as base58 text. */
export function encodeBase58(bytes: Uint8Array): string {
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) + BigInt(byte);
  let text = '';
  while (value > 0n) {
    text = BASE58_ALPHABET[Number(value % 58n)]! + text;
    value /= 58n;
  }
  for (const byte of bytes) {
    if (byte !== 0) break;
    text = `1${text}`;
  }
  return text;
}

/**
 * The 32 bytes a Solana address names, or undefined when the text is not one: the wrong shape, a character outside the
 * alphabet, or a value that is not exactly 32 bytes. Case is meaning: nothing here folds it.
 */
export function decodeSolanaAddress(text: string): Uint8Array | undefined {
  if (!SOLANA_ADDRESS_SHAPE.test(text)) return undefined;
  const bytes = decodeBase58(text);
  return bytes && bytes.length === 32 ? bytes : undefined;
}

/** Whether the text is a Solana address: base58 that decodes to exactly 32 bytes, case kept. */
export function isSolanaAddress(text: string): boolean {
  return decodeSolanaAddress(text) !== undefined;
}

/** A Solana address read from 32 bytes of an account's data. */
export function solanaAddressFromBytes(bytes: Uint8Array): string {
  if (bytes.length !== 32) throw new Error(`a Solana address is 32 bytes, not ${bytes.length}`);
  return encodeBase58(bytes);
}
