import { z } from 'zod';

import { type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { performSourceFetch } from '../http/perform';
import { opt } from '../optional';
import { decodeAbiAddress } from './multicall';

/**
 * Canonical ERC-20 metadata, read from the contract itself.
 *
 * A factory log gives an address and nothing else, so a token indexed that way
 * would be displayed as `0x14b51c...` -- accurate but useless, and it makes a
 * real launch look like a broken record. The contract already holds its name
 * and symbol; two `eth_call`s are cheaper than asking an aggregator, and the
 * answer is canonical rather than an aggregator's copy of it (PRD V4 s17).
 */
export type Erc20Input = {
  rpcUrl: string;
  address: string;
  /**
   * `name()`, `symbol()` or `decimals()` (returned as a decimal string, e.g. `6`); since 2026-12-02 `owner()` (Ownable,
   * returned as a lower-cased address; the zero address, a renounced owner, reads as no value), read by the other chains' contract lane to tell a launch template's token.
   */
  field: 'name' | 'symbol' | 'decimals' | 'owner' | 'asset' | 'token0' | 'underlying';
  /**
   * Whether the node's `execution reverted` is an answer — the contract has no such function — rather than a failure
   * (2026-12-02, the dark chains' token probe). Off by default, so every earlier reader keeps reading a revert as a
   * failure. Only a revert is an answer: any other provider error still fails the read.
   */
  revertIsAnswer?: boolean;
};

export type Erc20Value = {
  address: string;
  field: string;
  value?: string;
  /** The call reverted (only with `revertIsAnswer`): the contract answers no such function. */
  reverted?: true;
};

/** `asset()` (ERC-4626), `token0()` (a pool) and `underlying()` (a wrapper or lending receipt) answer an address, as `owner()` does. */
const SELECTORS = {
  name: '0x06fdde03',
  symbol: '0x95d89b41',
  decimals: '0x313ce567',
  owner: '0x8da5cb5b',
  asset: '0x38d52e0f',
  token0: '0x0dfe1681',
  underlying: '0x6f307dc3',
} as const;
const ADDRESS_FIELDS: ReadonlySet<string> = new Set(['owner', 'asset', 'token0', 'underlying']);

/**
 * A node's answer to a call that reverted: EIP-1474's code 3, or the words clients use for a call the contract refused —
 * a revert, an invalid opcode or jump (a missing function on an old contract with no fallback). A node's own trouble (a
 * timeout, a missing trie node, a rate limit) is none of these and stays a failure.
 */
export const isRevertError = (error: { code?: number | undefined; message: string } | undefined): boolean =>
  error !== undefined && (error.code === 3 || /revert|invalid opcode|invalid jump/i.test(error.message));


const envelopeSchema = z.object({
  result: z.string().optional(),
  error: z.object({ code: z.number().optional(), message: z.string() }).optional(),
});

const CACHE_TTL_SECONDS = 86_400;

/** Printable text only: control bytes mean this was never really a string. */
const isPrintable = (value: string): boolean =>
  value.length > 0 &&
  ![...value].some((ch) => ch.charCodeAt(0) < 0x20 || ch.charCodeAt(0) === 0x7f);

/**
 * Decode a Solidity `string` return value.
 *
 * Some tokens return a fixed `bytes32` rather than a dynamic string, which is
 * why the short form is handled instead of rejected.
 */
export function decodeAbiString(hex: string): string | undefined {
  const body = hex.startsWith('0x') ? hex.slice(2) : hex;
  if (body.length === 0) return undefined;

  const clean = (value: string): string | undefined => {
    const trimmed = value.replace(/\0+$/g, '').trim();
    return isPrintable(trimmed) ? trimmed : undefined;
  };

  if (body.length === 64) {
    // bytes32: trailing zero padding, not a length prefix.
    return clean(Buffer.from(body, 'hex').toString('utf8'));
  }

  try {
    const bytes = Buffer.from(body, 'hex');
    const length = Number(BigInt(`0x${body.slice(64, 128)}`));
    if (!Number.isFinite(length) || length <= 0 || length > 1024) return undefined;
    return clean(bytes.subarray(64, 64 + length).toString('utf8'));
  } catch {
    return undefined;
  }
}

/** Decode a Solidity `uint8` return value (one 32-byte word) as a decimal string. */
export function decodeAbiUint8(hex: string): string | undefined {
  const body = hex.startsWith('0x') ? hex.slice(2) : hex;
  if (body.length !== 64 || !/^[0-9a-fA-F]+$/.test(body)) return undefined;
  const value = BigInt(`0x${body}`);
  return value <= 255n ? value.toString() : undefined;
}

export function createErc20MetadataAdapter(): SourceAdapter<Erc20Input, Erc20Value> {
  return {
    name: 'erc20-metadata',

    canHandle(input) {
      return Boolean(input.rpcUrl) && /^0x[a-fA-F0-9]{40}$/.test(input.address);
    },

    fetch(input, ctx: SourceContext): Promise<SourceResult<Erc20Value>> {
      const body = JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_call',
        params: [{ to: input.address, data: SELECTORS[input.field] }, 'latest'],
      });

      return performSourceFetch(
        ctx,
        {
          url: input.rpcUrl,
          method: 'POST',
          body,
          headers: { 'content-type': 'application/json' },
          conditional: false,
        },
        {
          schema: envelopeSchema.superRefine((value, context) => {
            // A provider error is not evidence that the token has no name; a revert is, when the caller says so.
            if (value.error && !(input.revertIsAnswer && isRevertError(value.error))) {
              context.addIssue({
                code: z.ZodIssueCode.custom,
                message: `rpc error: ${value.error.message}`,
              });
            }
          }),
          parse: (raw) => JSON.parse(raw) as unknown,
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: (raw): Erc20Value =>
            raw.error
              ? { address: input.address, field: input.field, reverted: true }
              : {
                  address: input.address,
                  field: input.field,
                  ...opt(
                    'value',
                    raw.result
                      ? input.field === 'decimals'
                        ? decodeAbiUint8(raw.result)
                        : ADDRESS_FIELDS.has(input.field)
                          ? decodeAbiAddress(raw.result)
                          : decodeAbiString(raw.result)
                      : undefined,
                  ),
                },
        },
      );
    },
  };
}
