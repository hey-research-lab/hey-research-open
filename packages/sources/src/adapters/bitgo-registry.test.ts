import { describe, expect, it } from 'vitest';

import { hasData } from '../adapter';
import { readFixture, stubFetch, testContext } from '../testing';
import { BITGO_REGISTRY_URL, createBitgoRegistryAdapter, parseBitgoHoodethRegistry } from './bitgo-registry';

/**
 * Contract test for BitGo's Robinhood Chain token registry (2026-12-12). The fixture is BitGoJS's
 * `modules/statics/src/coins/hoodethTokens.ts` as recorded that day, cut to its head, six mainnet entries and its two
 * testnet entries (the fixture's first line says so). CI never calls GitHub (CLAUDE.md rule 16).
 */
const file = readFixture('bitgo-hoodeth-tokens.txt');

describe('BitGo hoodeth registry parser', () => {
  it('keeps the mainnet entries in file order, lower-cased, and leaves the testnet out', () => {
    const { entries } = parseBitgoHoodethRegistry(file);
    expect(entries.map((entry) => entry.id)).toEqual(['hoodeth:amd', 'hoodeth:baba', 'hoodeth:googl', 'hoodeth:amzn', 'hoodeth:aapl', 'hoodeth:apld']);
    expect(entries[0]).toEqual({ id: 'hoodeth:amd', contractAddress: '0x86923f96303d656e4aa86d9d42d1e57ad2023fdc' });
    // The testnet's AMZN and TSLA (Networks.test.hoodeth, chain 46630) are another chain.
    expect(entries.some((entry) => entry.contractAddress === '0x5884ad2f920c162cfbbacc88c9c51aa75ec09e02')).toBe(false);
  });

  it('refuses a body that is not the registry, and one with no mainnet entry: never "nothing listed"', () => {
    expect(() => parseBitgoHoodethRegistry('export const ethTokens = [];')).toThrow();
    expect(() => parseBitgoHoodethRegistry('export const hoodethTokens = [];')).toThrow();
  });

  it('names the file a reader can open', () => {
    expect(BITGO_REGISTRY_URL).toBe('https://github.com/BitGo/BitGoJS/blob/master/modules/statics/src/coins/hoodethTokens.ts');
  });
});

describe('BitGo hoodeth registry adapter', () => {
  const adapter = createBitgoRegistryAdapter();

  it('reads the file raw through GitHub’s contents API, with the token when one is given', async () => {
    const stub = stubFetch({ status: 200, body: file });
    const result = await adapter.fetch({ token: 'test-token' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]?.url).toBe('https://api.github.com/repos/BitGo/BitGoJS/contents/modules/statics/src/coins/hoodethTokens.ts');
    const headers = new Headers(stub.requests[0]?.init?.headers);
    expect(headers.get('accept')).toBe('application/vnd.github.raw+json');
    expect(headers.get('authorization')).toBe('Bearer test-token');
    expect(hasData(result)).toBe(true);
    expect(result.data?.entries).toHaveLength(6);
  });

  it('answers a body that is not the registry as INVALID_RESPONSE, so the caller keeps its rows', async () => {
    const stub = stubFetch({ status: 200, body: '<html>moved</html>' });
    const result = await adapter.fetch({}, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.status).toBe('error');
    expect(result.errorCode).toBe('INVALID_RESPONSE');
  });

  it('answers a missing file as a failure, never an empty registry', async () => {
    const stub = stubFetch({ status: 404, body: '{"message":"Not Found"}' });
    const result = await adapter.fetch({}, testContext({ fetchImpl: stub.fetchImpl }));
    expect(hasData(result)).toBe(false);
  });
});
