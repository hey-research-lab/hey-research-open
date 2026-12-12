import { z } from 'zod';

import { type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { performSourceFetch } from '../http/perform';
import { algorandAppIdOf } from '../algorand/app-links';
import { isAlgorandAddress } from '../algorand/address';

/**
 * Algorand application reads (2026-12-12, the Algorand groundwork; D12 for Algorand). Two keyless readers on two
 * providers, verified live on 2026-12-12, and both asked for every decision the chain must confirm:
 *
 *  - **Nodely's indexer** (`https://mainnet-idx.4160.nodely.dev`, `algorand-indexer`): `GET /v2/applications/{id}
 *    ?include-all=true` answers an app that exists or once existed, whether it is deleted, the round it was created at,
 *    and its creator; 404 for an id that was never an app.
 *  - **dRPC's public algod** (`https://algorand.drpc.org`, `algorand-algod`, dRPC's free tier): `GET /v2/applications/{id}`
 *    answers a live app and its creator; 404 ("application does not exist") for a deleted app or an id that is none.
 *
 * Nodely's algod (`https://mainnet-api.4160.nodely.dev`) answers too, but it is the indexer's own provider, so it is no
 * second reader. Bitquery's plan is refused for Algorand, Blockscout serves EVM chains only and CoinGecko is prices only.
 *
 * The creator is an account: returned in memory only, for the caller to keep as a kind (`ACCOUNT`) and to compare the two
 * readers' answers — never stored, logged or returned beyond the caller (product rule 1; machine rule 12). The approval
 * and clear programs are dropped here. A 404 is `missing` (the HTTP layer's own reading), never an app of nothing.
 */
export const ALGORAND_NODELY_INDEXER_URL = 'https://mainnet-idx.4160.nodely.dev';
export const ALGORAND_NODELY_ALGOD_URL = 'https://mainnet-api.4160.nodely.dev';
export const ALGORAND_DRPC_ALGOD_URL = 'https://algorand.drpc.org';

export type AlgorandNodeInput = { read: 'indexerApplication'; baseUrl: string; appId: string } | { read: 'algodApplication'; baseUrl: string; appId: string };

export type AlgorandApplicationReading = {
  read: 'indexerApplication' | 'algodApplication';
  appId: string;
  /** Whether the app is deleted (the indexer says so; algod answers only a live app, so its reading is always `false`). */
  deleted: boolean;
  /** The round it was created at (the indexer only; algod does not say). */
  createdAtRound: number | null;
  /** The indexer's current round when it answered; null for algod. */
  currentRound: number | null;
  /** The creator account, in memory only: never stored (product rule 1). Null when the reader gave none. */
  creator: string | null;
};

const appId = z.union([z.number().int().positive(), z.string().regex(/^[1-9][0-9]{0,19}$/)]);
const address = z.string().refine((value) => isAlgorandAddress(value), 'not an Algorand address');

const paramsSchema = z.object({ creator: address.nullish() }).passthrough();

const indexerSchema = z.object({
  application: z
    .object({
      id: appId,
      deleted: z.boolean().optional(),
      'created-at-round': z.number().int().nonnegative().nullish(),
      params: paramsSchema,
    })
    .passthrough(),
  'current-round': z.number().int().nonnegative(),
});

const algodSchema = z.object({ id: appId, params: paramsSchema }).passthrough();

/** An app's reading is cheap and changes rarely: an hour. */
const CACHE_TTL_SECONDS = 3_600;

export function createAlgorandNodeAdapter(): SourceAdapter<AlgorandNodeInput, AlgorandApplicationReading> {
  return {
    name: 'algorand-node',

    canHandle(input) {
      return input.baseUrl.startsWith('https://') && algorandAppIdOf(input.appId) === input.appId;
    },

    async fetch(input, ctx: SourceContext): Promise<SourceResult<AlgorandApplicationReading>> {
      const base = input.baseUrl.replace(/\/+$/, '');
      const id = input.appId;
      if (input.read === 'indexerApplication') {
        return performSourceFetch(
          ctx,
          { url: `${base}/v2/applications/${id}?include-all=true`, conditional: false },
          {
            schema: indexerSchema,
            parse: (raw) => JSON.parse(raw) as unknown,
            cacheTtlSeconds: CACHE_TTL_SECONDS,
            normalize: (raw): AlgorandApplicationReading => {
              const app = raw.application;
              if (String(app.id) !== id) throw new Error(`asked for app ${id}, the indexer answered app ${String(app.id)}`);
              return {
                read: 'indexerApplication',
                appId: id,
                deleted: app.deleted === true,
                createdAtRound: app['created-at-round'] ?? null,
                currentRound: raw['current-round'],
                creator: app.params.creator ?? null,
              };
            },
          },
        );
      }
      return performSourceFetch(
        ctx,
        { url: `${base}/v2/applications/${id}`, conditional: false },
        {
          schema: algodSchema,
          parse: (raw) => JSON.parse(raw) as unknown,
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: (raw): AlgorandApplicationReading => {
            if (String(raw.id) !== id) throw new Error(`asked for app ${id}, algod answered app ${String(raw.id)}`);
            return { read: 'algodApplication', appId: id, deleted: false, createdAtRound: null, currentRound: null, creator: raw.params.creator ?? null };
          },
        },
      );
    },
  };
}
