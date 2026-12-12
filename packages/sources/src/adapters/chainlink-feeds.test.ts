import { describe, expect, it } from 'vitest';

import { hasData } from '../adapter';
import { readFixture, stubFetch, testContext } from '../testing';
import { chainlinkStockTicker, CHAINLINK_FEEDS_ROBINHOOD_URL, createChainlinkFeedsAdapter } from './chainlink-feeds';

/**
 * Contract test for Chainlink's published feed list for Robinhood Chain (2026-12-12). The fixture is eight entries of
 * https://reference-data-directory.vercel.app/feeds-robinhood-mainnet.json as recorded that day, verbatim (the list held
 * 63). CI never calls the provider (CLAUDE.md rule 16).
 */
const json = { 'content-type': 'application/json' };

describe('Chainlink feed names', () => {
  it('reads the Stock Token ticker a feed’s own name carries', () => {
    expect(chainlinkStockTicker('Robinhood NVDA / USD')).toBe('NVDA');
    expect(chainlinkStockTicker('Robinhood TSLA (24/7)')).toBe('TSLA');
    expect(chainlinkStockTicker('Robinhood SGOV-USD')).toBe('SGOV');
    expect(chainlinkStockTicker('Robinhood BRK.B / USD')).toBe('BRK.B');
  });

  it('names no ticker for a feed whose name does not say Robinhood, or says it of something else', () => {
    expect(chainlinkStockTicker('GLD / USD')).toBeUndefined();
    expect(chainlinkStockTicker('ETH / USD')).toBeUndefined();
    expect(chainlinkStockTicker('Robinhood Markets Inc')).toBeUndefined();
  });
});

describe('Chainlink feeds adapter', () => {
  const adapter = createChainlinkFeedsAdapter();

  it('reads Chainlink’s list for Robinhood Chain and keeps each feed’s name, path, proxy and ticker — never a price', async () => {
    const stub = stubFetch({ status: 200, body: readFixture('chainlink-feeds-robinhood-mainnet.json'), headers: json });
    const result = await adapter.fetch({}, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]?.url).toBe(CHAINLINK_FEEDS_ROBINHOOD_URL);
    expect(hasData(result)).toBe(true);
    const feeds = result.data ?? [];
    expect(feeds).toHaveLength(8);
    expect(feeds.find((feed) => feed.name === 'Robinhood NVDA / USD')).toEqual({
      name: 'Robinhood NVDA / USD',
      path: 'robinhood-nvda-usd-shared-svr',
      proxyAddress: '0x379ec4f7c378f34a1b47e4f3cbebcbac3e8e9f15',
      stockTicker: 'NVDA',
    });
    expect(feeds.find((feed) => feed.name === 'GLD / USD')?.stockTicker).toBeUndefined();
    expect(feeds.filter((feed) => feed.stockTicker === 'NVDA')).toHaveLength(2);
    for (const feed of feeds) expect(Object.keys(feed).sort()).toEqual(expect.arrayContaining(['name', 'path', 'proxyAddress']));
    expect(JSON.stringify(feeds)).not.toMatch(/answer|latestRound|price/i);
  });

  it('refuses an empty list and a body that is not one: never "no feed"', async () => {
    for (const body of ['[]', '{"feeds":[]}', 'not json']) {
      const stub = stubFetch({ status: 200, body, headers: json });
      const result = await adapter.fetch({}, testContext({ fetchImpl: stub.fetchImpl }));
      expect(result.status, body).toBe('error');
      expect(result.errorCode, body).toBe('INVALID_RESPONSE');
    }
  });

  it('leaves out an entry with no usable proxy address', async () => {
    const body = JSON.stringify([
      { name: 'Robinhood AMD / USD', path: 'x', proxyAddress: null },
      { name: 'Robinhood AMD / USD', path: 'y', proxyAddress: '0x943A29E7ae51A4798823ca9eEd2ed533B2A22C72' },
    ]);
    const stub = stubFetch({ status: 200, body, headers: json });
    const result = await adapter.fetch({}, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.data?.map((feed) => feed.path)).toEqual(['y']);
  });
});
