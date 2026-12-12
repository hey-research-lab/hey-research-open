import { z } from 'zod';

import { type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { performSourceFetch } from '../http/perform';
import { keepToProviderHost } from './provider-host';

/**
 * Chainlink's published price-feed list for Robinhood Chain (2026-12-12, founder "buat terus"; CLAUDE.md free-data rule
 * 15 as amended that day). Chainlink's documentation draws its feed addresses for a network from one JSON file in its
 * reference data directory; docs.chain.link/data-feeds/price-feeds/addresses?network=robinhood reads
 *
 *   https://reference-data-directory.vercel.app/feeds-robinhood-mainnet.json
 *
 * — one entry per feed, with its name ("Robinhood NVDA / USD", "Robinhood TSLA (24/7)"), its path and the proxy address
 * a consumer reads. HEY reads the list once a day from the worker (`chainlink-feeds` budget, keyless) and keeps only
 * which Stock Tokens a feed is named for, and its proxy address. **Never the price**: no answer, round or value is
 * asked for or kept, and the schema lists no such field.
 *
 * A feed is named for a Stock Token only by its own name: `Robinhood <TICKER>` followed by `/ USD`, `-USD` or a
 * `(24/7)` qualifier (`chainlinkStockTicker`). A feed whose name does not say "Robinhood" (`GLD / USD`, `ETH / USD`) is
 * never read as a Stock Token's, even when its base asset carries the same letters. An empty or malformed list is
 * refused, never "no feed".
 */
export const CHAINLINK_FEEDS_ROBINHOOD_URL = 'https://reference-data-directory.vercel.app/feeds-robinhood-mainnet.json';
/** Chainlink's own page for the same list, for a reader. */
export const CHAINLINK_FEEDS_ROBINHOOD_DOCS_URL = 'https://docs.chain.link/data-feeds/price-feeds/addresses?network=robinhood';

/** The list was 92 KB on 2026-12-12 (63 feeds). */
const MAX_BYTES = 2 * 1024 * 1024;
const CACHE_TTL_SECONDS = 6 * 3_600;
const MAX_FEEDS = 5_000;

const feedSchema = z.object({
  name: z.string(),
  path: z.string().nullish(),
  proxyAddress: z.string().nullish(),
});
const listSchema = z.array(feedSchema).min(1).max(MAX_FEEDS);

export type ChainlinkFeed = {
  /** As Chainlink names it: "Robinhood NVDA / USD". */
  name: string;
  /** Chainlink's own path for the feed, e.g. `robinhood-nvda-usd-shared-svr`; null when it gives none. */
  path: string | null;
  /** Lower-cased 20-byte proxy address. */
  proxyAddress: string;
  /** The Stock Token ticker the feed's name carries; absent when the name names none. */
  stockTicker?: string;
};

const ROBINHOOD_TICKER = /^Robinhood\s+([A-Z][A-Z0-9.]{0,11})(?=\s*(?:\/\s*USD\b|-USD\b|\(24\/7\)|$))/;

/** Pure: the Stock Token ticker a Chainlink feed's name carries ("Robinhood NVDA / USD" → "NVDA"), else undefined. */
export function chainlinkStockTicker(name: string): string | undefined {
  return ROBINHOOD_TICKER.exec(name.trim())?.[1];
}

export type ChainlinkFeedsInput = { url?: string };

export function createChainlinkFeedsAdapter(): SourceAdapter<ChainlinkFeedsInput, ChainlinkFeed[]> {
  return {
    name: 'chainlink-feeds',
    canHandle(input) {
      return input.url === undefined || /^https:\/\//.test(input.url);
    },
    async fetch(input, ctx: SourceContext): Promise<SourceResult<ChainlinkFeed[]>> {
      const url = input.url ?? CHAINLINK_FEEDS_ROBINHOOD_URL;
      // The answer must come from the host HEY asked: a redirect elsewhere is refused, never stored as Chainlink's list.
      const result = await performSourceFetch(
        ctx,
        { url, headers: { accept: 'application/json' }, maxBytes: MAX_BYTES },
        {
          schema: listSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: (raw): ChainlinkFeed[] => {
            const feeds: ChainlinkFeed[] = [];
            const seen = new Set<string>();
            for (const entry of raw) {
              const proxy = entry.proxyAddress?.trim().toLowerCase();
              if (!proxy || !/^0x[0-9a-f]{40}$/.test(proxy) || seen.has(proxy)) continue;
              seen.add(proxy);
              const name = entry.name.trim();
              const ticker = chainlinkStockTicker(name);
              feeds.push({ name, path: entry.path?.trim() || null, proxyAddress: proxy, ...(ticker ? { stockTicker: ticker } : {}) });
            }
            return feeds;
          },
        },
      );
      return keepToProviderHost(result, url);
    },
  };
}
