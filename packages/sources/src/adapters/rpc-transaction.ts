import { z } from 'zod';

import { type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { performSourceFetch } from '../http/perform';

/**
 * One transaction's receipt or body, read by its hash (2026-12-01, Ethereum dark phase; CLAUDE.md "Multichain rules",
 * D5 for Ethereum, ruled 2026-11-30): the read behind D5's receipt check. A Foundry or hardhat-deploy record names the
 * transaction that deployed each contract; on Ethereum mainnet a local fork also calls itself chain 1, so a record counts
 * only when its transaction is on chain 1 and created the address (`chains/ethereum/deploy-receipt.ts` decides that).
 *
 * `eth_getTransactionReceipt` or `eth_getTransactionByHash`, one call a read, nothing kept but the fields the check
 * needs. A hash the node does not hold answers `result: null`: that is `found: false`, a reading, never an error — a
 * fork-run broadcast is exactly that. An RPC error is an error, never "not found" (unknown is never a trip wire).
 */
export type RpcTransactionInput =
  | { rpcUrl: string; hash: string; read: 'receipt' | 'transaction' }
  /** The node's own chain id (`eth_chainId`), asked once a run so a fork or another chain's node never answers for chain 1. */
  | { rpcUrl: string; read: 'chainId' }
  /**
   * A block's time (`eth_getBlockByNumber`, no transactions; 2026-12-01, the BSC groundwork, advisor A4): the receipt's
   * block dates the deployment a record names, which the record-date rule compares with when the record entered the
   * repository. A block the node does not hold answers `found: false`.
   */
  | { rpcUrl: string; read: 'block'; blockNumber: number };

const HEX = z.string().regex(/^0x[0-9a-fA-F]*$/);
const ADDRESS = z.string().regex(/^0x[0-9a-fA-F]{40}$/);

const logSchema = z.object({
  address: ADDRESS,
  topics: z.array(HEX),
  data: HEX.optional(),
});

const receiptSchema = z.object({
  transactionHash: HEX,
  blockNumber: HEX,
  status: HEX.nullish(),
  from: ADDRESS,
  to: ADDRESS.nullish(),
  contractAddress: ADDRESS.nullish(),
  logs: z.array(logSchema),
});

const transactionSchema = z.object({
  hash: HEX,
  blockNumber: HEX.nullish(),
  from: ADDRESS,
  to: ADDRESS.nullish(),
  input: HEX,
});

const envelope = (result: z.ZodTypeAny) =>
  z
    .object({
      jsonrpc: z.literal('2.0').optional(),
      id: z.union([z.number(), z.string()]).nullish(),
      result: result.nullable().optional(),
      error: z.object({ code: z.number().optional(), message: z.string() }).optional(),
    })
    .superRefine((value, context) => {
      if (value.error) context.addIssue({ code: z.ZodIssueCode.custom, message: `rpc error: ${value.error.message}` });
      else if (value.result === undefined) context.addIssue({ code: z.ZodIssueCode.custom, message: 'missing rpc result' });
    });

const receiptEnvelope = envelope(receiptSchema);
const chainIdEnvelope = envelope(HEX.refine((value) => value.length > 2, 'empty chain id')).refine((value) => value.result !== null, 'no chain id');
const transactionEnvelope = envelope(transactionSchema);
const blockSchema = z.object({ number: HEX, timestamp: HEX });
const blockEnvelope = envelope(blockSchema);

export type ChainLog = { address: string; topics: string[] };

export type ChainReceipt = {
  hash: string;
  blockNumber: number;
  /** `true` when the receipt says the transaction succeeded (post-Byzantium `status` 0x1). Null before Byzantium. */
  succeeded: boolean | null;
  from: string;
  to: string | null;
  /** The contract a creation transaction created; null for a call. Lower-cased. */
  contractAddress: string | null;
  logs: ChainLog[];
};

export type ChainTransaction = {
  hash: string;
  blockNumber: number | null;
  from: string;
  /** Null for a creation transaction. Lower-cased. */
  to: string | null;
  input: string;
};

export type RpcTransactionRead =
  | { read: 'receipt'; hash: string; found: false }
  | { read: 'receipt'; hash: string; found: true; receipt: ChainReceipt }
  | { read: 'transaction'; hash: string; found: false }
  | { read: 'transaction'; hash: string; found: true; transaction: ChainTransaction }
  | { read: 'chainId'; chainId: number }
  | { read: 'block'; blockNumber: number; found: false }
  | { read: 'block'; blockNumber: number; found: true; timestamp: number };

const lower = (value: string | null | undefined): string | null => (value ? value.toLowerCase() : null);

const CACHE_TTL_SECONDS = 3600;

export function createRpcTransactionAdapter(): SourceAdapter<RpcTransactionInput, RpcTransactionRead> {
  return {
    name: 'rpc-transaction',

    canHandle(input) {
      if (!input.rpcUrl) return false;
      if (input.read === 'chainId') return true;
      if (input.read === 'block') return Number.isSafeInteger(input.blockNumber) && input.blockNumber >= 0;
      return /^0x[0-9a-fA-F]{64}$/.test(input.hash) && (input.read === 'receipt' || input.read === 'transaction');
    },

    fetch(input, ctx: SourceContext): Promise<SourceResult<RpcTransactionRead>> {
      if (input.read === 'chainId') {
        const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] });
        return performSourceFetch(
          ctx,
          { url: input.rpcUrl, method: 'POST' as const, body, headers: { 'content-type': 'application/json' }, conditional: false },
          {
            schema: chainIdEnvelope,
            parse: (raw) => JSON.parse(raw) as unknown,
            cacheTtlSeconds: 0,
            normalize: (raw): RpcTransactionRead => ({ read: 'chainId', chainId: Number.parseInt(raw.result as string, 16) }),
          },
        );
      }
      if (input.read === 'block') {
        const blockNumber = input.blockNumber;
        const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getBlockByNumber', params: [`0x${blockNumber.toString(16)}`, false] });
        return performSourceFetch(
          ctx,
          { url: input.rpcUrl, method: 'POST' as const, body, headers: { 'content-type': 'application/json' }, conditional: false },
          {
            schema: blockEnvelope,
            parse: (raw) => JSON.parse(raw) as unknown,
            cacheTtlSeconds: CACHE_TTL_SECONDS,
            normalize: (raw): RpcTransactionRead => {
              const result = raw.result as z.infer<typeof blockSchema> | null | undefined;
              if (!result || Number.parseInt(result.number, 16) !== blockNumber) return { read: 'block', blockNumber, found: false };
              return { read: 'block', blockNumber, found: true, timestamp: Number.parseInt(result.timestamp, 16) };
            },
          },
        );
      }
      const method = input.read === 'receipt' ? 'eth_getTransactionReceipt' : 'eth_getTransactionByHash';
      const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: [input.hash] });
      const request = { url: input.rpcUrl, method: 'POST' as const, body, headers: { 'content-type': 'application/json' }, conditional: false };
      const hash = input.hash.toLowerCase();
      if (input.read === 'receipt') {
        return performSourceFetch(ctx, request, {
          schema: receiptEnvelope,
          parse: (raw) => JSON.parse(raw) as unknown,
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: (raw): RpcTransactionRead => {
            const result = raw.result as z.infer<typeof receiptSchema> | null | undefined;
            if (!result) return { read: 'receipt', hash, found: false };
            return {
              read: 'receipt',
              hash,
              found: true,
              receipt: {
                hash: result.transactionHash.toLowerCase(),
                blockNumber: Number.parseInt(result.blockNumber, 16),
                succeeded: result.status === null || result.status === undefined ? null : Number.parseInt(result.status, 16) === 1,
                from: result.from.toLowerCase(),
                to: lower(result.to),
                contractAddress: lower(result.contractAddress),
                logs: result.logs.map((log) => ({ address: log.address.toLowerCase(), topics: log.topics.map((topic) => topic.toLowerCase()) })),
              },
            };
          },
        });
      }
      return performSourceFetch(ctx, request, {
        schema: transactionEnvelope,
        parse: (raw) => JSON.parse(raw) as unknown,
        cacheTtlSeconds: CACHE_TTL_SECONDS,
        normalize: (raw): RpcTransactionRead => {
          const result = raw.result as z.infer<typeof transactionSchema> | null | undefined;
          if (!result) return { read: 'transaction', hash, found: false };
          return {
            read: 'transaction',
            hash,
            found: true,
            transaction: {
              hash: result.hash.toLowerCase(),
              blockNumber: result.blockNumber ? Number.parseInt(result.blockNumber, 16) : null,
              from: result.from.toLowerCase(),
              to: lower(result.to),
              input: result.input.toLowerCase(),
            },
          };
        },
      });
    },
  };
}
