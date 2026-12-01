import { z } from 'zod';

import { type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { performSourceFetch } from '../http/perform';
import { decodeSolanaAddress } from '../solana/base58';

/**
 * OtterSec's verified-builds registry (https://verify.osec.io; 2026-12-01, the Solana groundwork; D5 and D6 for Solana as
 * the advisor amended them). Built and tested on recorded fixtures, and **off**: OtterSec's API has no published terms and
 * its repository no licence, so no job reads it until OtterSec answers the founder's note (advisor B10).
 *
 *  - `statusAll`: `/status-all/<program>`, every verification record anyone wrote for the program. **`/status` alone is
 *    never read** (advisor B1): it answers one record, and anyone can write a record — Phoenix's program holds 14, by 14
 *    signers, one the placeholder `1111…` and one with none. Only a record whose signer equals the program's upgrade
 *    authority (read on chain in the same run, compared in memory, never stored) can count, and only with a full commit;
 *    the domain decides that (`chains/solana/verified-build.ts`). The signer is returned for that comparison only.
 *  - `verifiedPrograms`: one page of `/verified-programs` (20 ids a page): a seed list a person may download once while
 *    the note is unanswered, never evidence.
 */
export const OTTERSEC_VERIFY_BASE_URL = 'https://verify.osec.io';

export type OtterSecInput = { read: 'statusAll'; programId: string } | { read: 'verifiedPrograms'; page: number };

/** One verification record as OtterSec answers it. `signer` is for an in-memory comparison only. */
export type OtterSecRecord = {
  signer: string | null;
  isVerified: boolean;
  onChainHash: string;
  executableHash: string;
  repoUrl: string;
  /** As written: a 40-character hash, a short one, or "None". */
  commit: string;
  lastVerifiedAt: string;
  isFrozen: boolean;
  isClosed: boolean;
};

export type OtterSecRead =
  | { read: 'statusAll'; programId: string; records: OtterSecRecord[] }
  | { read: 'verifiedPrograms'; page: number; totalPages: number; total: number; programIds: string[] };

const BASE58 = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);

const recordSchema = z.object({
  signer: BASE58.nullable(),
  is_verified: z.boolean(),
  on_chain_hash: z.string(),
  executable_hash: z.string(),
  repo_url: z.string(),
  commit: z.string(),
  last_verified_at: z.string(),
  is_frozen: z.boolean(),
  is_closed: z.boolean(),
});

const listSchema = z.object({
  meta: z.object({ total: z.number().int().nonnegative(), page: z.number().int().positive(), total_pages: z.number().int().nonnegative() }),
  verified_programs: z.array(BASE58),
});

export function createOtterSecVerifyAdapter(baseUrl: string = OTTERSEC_VERIFY_BASE_URL): SourceAdapter<OtterSecInput, OtterSecRead> {
  return {
    name: 'ottersec-verify',

    canHandle(input) {
      return input.read === 'statusAll' ? decodeSolanaAddress(input.programId) !== undefined : Number.isSafeInteger(input.page) && input.page >= 1 && input.page <= 1000;
    },

    fetch(input, ctx: SourceContext): Promise<SourceResult<OtterSecRead>> {
      if (input.read === 'statusAll') {
        const programId = input.programId;
        return performSourceFetch(
          ctx,
          { url: `${baseUrl}/status-all/${programId}`, method: 'GET', headers: { accept: 'application/json' }, conditional: false },
          {
            schema: z.array(recordSchema),
            parse: (raw) => JSON.parse(raw) as unknown,
            cacheTtlSeconds: 3_600,
            normalize: (rows): OtterSecRead => ({
              read: 'statusAll',
              programId,
              records: rows.map((row) => ({
                signer: row.signer,
                isVerified: row.is_verified,
                onChainHash: row.on_chain_hash,
                executableHash: row.executable_hash,
                repoUrl: row.repo_url,
                commit: row.commit,
                lastVerifiedAt: row.last_verified_at,
                isFrozen: row.is_frozen,
                isClosed: row.is_closed,
              })),
            }),
          },
        );
      }
      const page = input.page;
      return performSourceFetch(
        ctx,
        { url: `${baseUrl}/verified-programs/${page}`, method: 'GET', headers: { accept: 'application/json' }, conditional: false },
        {
          schema: listSchema,
          parse: (raw) => JSON.parse(raw) as unknown,
          cacheTtlSeconds: 86_400,
          normalize: (raw): OtterSecRead => ({ read: 'verifiedPrograms', page: raw.meta.page, totalPages: raw.meta.total_pages, total: raw.meta.total, programIds: raw.verified_programs }),
        },
      );
    },
  };
}
