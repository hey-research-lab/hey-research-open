import { createHash } from 'node:crypto';

/**
 * Algorand addresses (2026-12-12, the Algorand groundwork; CLAUDE.md "Multichain rules", the Algorand ruling).
 *
 * An Algorand account address is 58 characters of RFC 4648 base32 without padding (upper case `A`–`Z`, `2`–`7`): the
 * 32-byte public key followed by a 4-byte checksum, the last four bytes of SHA-512/256 of the key. Case is part of the
 * encoding, so an address is never lower-cased (an EVM reader's `lower()` or `citext` would break it, as it would base58).
 * HEY keeps no Algorand account (product rule 1): an app's creator is read in memory and stored only as a kind, so this
 * decoder serves the shape tests and the readers that must tell an address from an app id. Pure: no network.
 */
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const ADDRESS_PATTERN = /^[A-Z2-7]{58}$/;

/** The 32-byte public key an Algorand address encodes, or undefined when the text is not a valid address. */
export function decodeAlgorandAddress(address: string): Uint8Array | undefined {
  if (!ADDRESS_PATTERN.test(address)) return undefined;
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of address) {
    value = (value << 5) | BASE32_ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  // 58 characters carry 290 bits: 36 bytes and 2 padding bits, which must be zero.
  if (bytes.length !== 36 || (value & ((1 << bits) - 1)) !== 0) return undefined;
  const key = Uint8Array.from(bytes.slice(0, 32));
  const checksum = createHash('sha512-256').update(key).digest().subarray(28, 32);
  for (let i = 0; i < 4; i += 1) if (bytes[32 + i] !== checksum[i]) return undefined;
  return key;
}

/** Whether a text is a valid Algorand account address (base32, 58 characters, checksum good). */
export const isAlgorandAddress = (address: string): boolean => decodeAlgorandAddress(address) !== undefined;
