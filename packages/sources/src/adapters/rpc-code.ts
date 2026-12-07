import { z } from 'zod';

import { type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { performSourceFetch } from '../http/perform';

/**
 * Deployed runtime bytecode of several contracts in one batched `eth_getCode` request (2026-12-07, the BN254 precompile
 * reads; CLAUDE.md free-data rule 14 as amended that day).
 *
 * The code is handed to the caller, which analyses it in memory and keeps only counts and the code's hash: HEY never
 * stores bytecode. An address the node answered with an error, or did not answer, is absent from the result, so the
 * caller can tell which ones it asked about and never heard back from — never read as "no code". `0x` is a real answer
 * (the address holds no code) and comes back as `code: '0x'`.
 */
export type RpcCodeBatchInput = {
  rpcUrl: string;
  /** At most {@link RPC_CODE_BATCH} contracts; the caller chunks. */
  addresses: readonly string[];
};

export type RpcCode = {
  address: string;
  /** `0x`-prefixed lower-case hex; `0x` when the address holds no code. */
  code: string;
};

/**
 * Addresses per request. A contract is at most 24 KiB on Base and about that on Robinhood Chain (48 KiB of hex), so ten
 * stay well under the client's 5 MiB response cap; the public nodes count the calls inside a batch, and ten is half
 * the twenty the supply read asks in one request.
 */
export const RPC_CODE_BATCH = 10;

/** Code at an address does not change; an hour of cache only spares a retry. */
const CACHE_TTL_SECONDS = 3600;

const envelopeSchema = z.object({
  id: z.union([z.number(), z.string()]).nullish(),
  result: z.string().optional(),
  error: z.object({ code: z.number().optional(), message: z.string() }).optional(),
});
const batchSchema = z.array(envelopeSchema);

export function createRpcCodeBatchAdapter(): SourceAdapter<RpcCodeBatchInput, RpcCode[]> {
  return {
    name: 'rpc-contract',

    canHandle(input) {
      return (
        /^https?:\/\//.test(input.rpcUrl) &&
        input.addresses.length > 0 &&
        input.addresses.length <= RPC_CODE_BATCH &&
        input.addresses.every((address) => /^0x[a-fA-F0-9]{40}$/.test(address))
      );
    },

    fetch(input, ctx: SourceContext): Promise<SourceResult<RpcCode[]>> {
      const addresses = input.addresses.map((address) => address.toLowerCase());
      const body = JSON.stringify(addresses.map((address, index) => ({ jsonrpc: '2.0', id: index + 1, method: 'eth_getCode', params: [address, 'latest'] })));
      return performSourceFetch(
        ctx,
        { url: input.rpcUrl, method: 'POST', body, headers: { 'content-type': 'application/json' }, conditional: false },
        {
          schema: batchSchema,
          parse: (raw) => JSON.parse(raw) as unknown,
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: (rows): RpcCode[] => {
            const out: RpcCode[] = [];
            addresses.forEach((address, index) => {
              const row = rows.find((entry) => Number(entry.id) === index + 1);
              if (!row || row.error || typeof row.result !== 'string') return;
              const code = row.result.toLowerCase();
              if (!/^0x([0-9a-f]{2})*$/.test(code)) return;
              out.push({ address, code });
            });
            return out;
          },
        },
      );
    },
  };
}
