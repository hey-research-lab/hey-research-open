import { z } from 'zod';

import { type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { performSourceFetch } from '../http/perform';
import { GITHUB_DEFAULT_BASE_URL } from './github';

/**
 * BitGo's public token registry for Robinhood Chain (2026-12-12, founder "buat terus"; CLAUDE.md free-data rule 15 as
 * amended that day). BitGo publishes the tokens its software supports in its open-source BitGoJS repository; Robinhood
 * Chain's ("hoodeth") list is one TypeScript file:
 *
 *   github.com/BitGo/BitGoJS  modules/statics/src/coins/hoodethTokens.ts
 *
 * Each entry is an `erc20Token(id, 'hoodeth:<ticker>', name, decimals, '<contract>', asset, Networks.main.hoodeth, …)`
 * call; `Networks.main.hoodeth` is BitGo's Robinhood Chain mainnet (chain id 4663 in BitGo's own `networks.ts`), and
 * `Networks.test.hoodeth` its testnet (46630), which HEY leaves out. HEY reads the file through GitHub's contents API on
 * its own `github-contents` budget, from the worker only, once a day.
 *
 * What it says, and no more: BitGo's software lists the contract. It is never read as a statement that BitGo holds any
 * token for anyone, and it decides nothing on HEY (display only, on /stock-tokens and the token's address page).
 *
 * The file is code, not data, so it is parsed conservatively: a body that does not look like this registry — no
 * `hoodethTokens` export, or no mainnet entry HEY can read — is refused as `INVALID_RESPONSE`, never "nothing listed".
 * Each entry HEY keeps passes a Zod schema (a `hoodeth:` id, a 20-byte contract).
 */
export const BITGO_REGISTRY_REPO = { owner: 'BitGo', repo: 'BitGoJS', path: 'modules/statics/src/coins/hoodethTokens.ts' } as const;
/** Where a reader opens the file HEY reads. */
export const BITGO_REGISTRY_URL = `https://github.com/${BITGO_REGISTRY_REPO.owner}/${BITGO_REGISTRY_REPO.repo}/blob/master/${BITGO_REGISTRY_REPO.path}`;

/** The file was 88 KB on 2026-12-12 (307 mainnet entries); 1 MB leaves room for growth and refuses anything absurd. */
const MAX_BYTES = 1024 * 1024;
const CACHE_TTL_SECONDS = 6 * 3_600;
/** One registry is never this long; a body past it is not the file HEY knows. */
const MAX_ENTRIES = 5_000;

const entrySchema = z.object({
  /** BitGo's coin id, `hoodeth:<ticker>`, lower-cased. */
  id: z.string().regex(/^hoodeth:[a-z0-9._-]{1,32}$/),
  /** Lower-cased 20-byte contract. */
  contractAddress: z.string().regex(/^0x[0-9a-f]{40}$/),
});
const registrySchema = z.object({ entries: z.array(entrySchema).min(1).max(MAX_ENTRIES) });

export type BitgoRegistryEntry = z.infer<typeof entrySchema>;
export type BitgoRegistry = { entries: BitgoRegistryEntry[] };

const CALL_PATTERN = /\berc20Token\s*\(/g;
const ID_PATTERN = /'(t?hoodeth:[A-Za-z0-9._-]{1,32})'/;
const ADDRESS_PATTERN = /'(0x[0-9a-fA-F]{40})'/;

/**
 * Pure: the mainnet entries of BitGo's `hoodethTokens.ts`, in file order, one per contract. Throws when the text is not
 * that registry, so the adapter answers `INVALID_RESPONSE` and the caller keeps every row it had.
 */
export function parseBitgoHoodethRegistry(text: string): { entries: { id: string; contractAddress: string }[] } {
  if (!/export\s+const\s+hoodethTokens\b/.test(text)) throw new Error('not BitGo’s hoodeth token registry');
  const starts = [...text.matchAll(CALL_PATTERN)].map((match) => match.index ?? 0);
  const entries: { id: string; contractAddress: string }[] = [];
  const seen = new Set<string>();
  starts.forEach((start, index) => {
    const block = text.slice(start, starts[index + 1] ?? text.length);
    // Mainnet only: a testnet entry (`Networks.test.hoodeth`, `thoodeth:`) is another chain.
    if (!/\bNetworks\.main\.hoodeth\b/.test(block)) return;
    const id = ID_PATTERN.exec(block)?.[1]?.toLowerCase();
    const address = ADDRESS_PATTERN.exec(block)?.[1]?.toLowerCase();
    if (!id || !id.startsWith('hoodeth:') || !address || seen.has(address)) return;
    seen.add(address);
    entries.push({ id, contractAddress: address });
  });
  if (entries.length === 0) throw new Error('no mainnet entry read');
  return { entries };
}

export type BitgoRegistryInput = { token?: string; baseUrl?: string };

export function createBitgoRegistryAdapter(): SourceAdapter<BitgoRegistryInput, BitgoRegistry> {
  return {
    name: 'github-contents',
    canHandle() {
      return true;
    },
    fetch(input, ctx: SourceContext): Promise<SourceResult<BitgoRegistry>> {
      const base = (input.baseUrl ?? GITHUB_DEFAULT_BASE_URL).replace(/\/$/, '');
      const { owner, repo, path } = BITGO_REGISTRY_REPO;
      return performSourceFetch(
        ctx,
        {
          url: `${base}/repos/${owner}/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`,
          headers: {
            accept: 'application/vnd.github.raw+json',
            'x-github-api-version': '2022-11-28',
            ...(input.token ? { authorization: `Bearer ${input.token}` } : {}),
          },
          maxBytes: MAX_BYTES,
        },
        {
          // Raw media type: the body is the file. `parse` reads its entries and throws on anything else.
          schema: registrySchema,
          parse: (body) => parseBitgoHoodethRegistry(body),
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: (raw): BitgoRegistry => ({ entries: raw.entries }),
        },
      );
    },
  };
}
