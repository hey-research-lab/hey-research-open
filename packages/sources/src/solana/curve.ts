/**
 * Whether 32 bytes are a point on the ed25519 curve (2026-12-02, Solana's read lanes, S1): Solana's own `is_on_curve`
 * test, which tells a key (an on-curve address, someone's signer) from a program-derived address (off the curve, an
 * address a program controls, such as a Squads vault). HEY keeps an upgrade authority only as that kind — `KEY` or `PDA`
 * — never the address (product rule 1); this is how it learns the kind without asking anyone what else the address does.
 *
 * The compressed Edwards point: the low 255 bits are y, little-endian (taken mod p, as curve25519-dalek's field element
 * does); the top bit is x's sign. The point decompresses — is on the curve — exactly when x² = (y² − 1) / (d·y² + 1) has a
 * square root mod p, which Euler's criterion answers. Pure: no dependency, no network.
 */
const P = 2n ** 255n - 19n;

const mod = (value: bigint): bigint => {
  const r = value % P;
  return r < 0n ? r + P : r;
};

function power(base: bigint, exponent: bigint): bigint {
  let result = 1n;
  let b = mod(base);
  let e = exponent;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % P;
    b = (b * b) % P;
    e >>= 1n;
  }
  return result;
}

const inverse = (value: bigint): bigint => power(value, P - 2n);

/** ed25519's d: −121665 / 121666 mod p. */
const D = mod(-121665n * inverse(121666n));

/** Whether `bytes` (32 of them) name a point on the ed25519 curve; false for any other length. */
export function isOnEd25519Curve(bytes: Uint8Array): boolean {
  if (bytes.length !== 32) return false;
  let y = 0n;
  for (let index = 31; index >= 0; index -= 1) y = (y << 8n) | BigInt(bytes[index]!);
  y = mod(y & ((1n << 255n) - 1n));
  const yy = (y * y) % P;
  const u = mod(yy - 1n);
  const v = mod(D * yy + 1n);
  if (v === 0n) return false;
  const xx = (u * inverse(v)) % P;
  if (xx === 0n) return true;
  return power(xx, (P - 1n) / 2n) === 1n;
}
