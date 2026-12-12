import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { hasData } from '../adapter';
import { ALGORAND_DRPC_ALGOD_URL, ALGORAND_NODELY_INDEXER_URL, createAlgorandNodeAdapter } from '../adapters/algorand-node';
import { extractHtmlMetadata } from '../html';
import { readFixture, stubFetch, testContext } from '../testing';
import { decodeAlgorandAddress, isAlgorandAddress } from './address';
import { algorandAppIdOf, algorandAppIdStatementsIn, algorandAppLink } from './app-links';

/** The Algorand groundwork (2026-12-12): addresses, app links, app-id statements and the indexer/algod adapter. */
type Fixture = { indexerLive: unknown; indexerDeleted: unknown; indexerMissing: unknown; algodLive: unknown; algodMissing: unknown };
const fixture = JSON.parse(readFixture('algorand-node-mainnet.json')) as Fixture;

// The ARC-62 singleton's creator as ARC-62 itself publishes it (algorandfoundation/ARCs, arc-0062.md): a Foundation account.
const ARC62_CREATOR = 'XODGWLOMKUPTGL3ZV53H3GZZWMCTJVQ5B2BZICFD3STSLA2LPSH6V6RW3I';

describe('Algorand addresses', () => {
  it('decodes a valid address to its 32-byte key and refuses a wrong checksum, case or length', () => {
    const key = decodeAlgorandAddress(ARC62_CREATOR);
    expect(key?.length).toBe(32);
    expect(Buffer.from(createHash('sha512-256').update(key!).digest().subarray(28)).length).toBe(4);
    expect(isAlgorandAddress(ARC62_CREATOR.toLowerCase())).toBe(false);
    expect(isAlgorandAddress(`${ARC62_CREATOR.slice(0, 57)}A`)).toBe(false);
    expect(isAlgorandAddress(ARC62_CREATOR.slice(1))).toBe(false);
    expect(isAlgorandAddress('0xabcdef0000000000000000000000000000000001')).toBe(false);
  });
});

describe('Algorand app links and statements', () => {
  it('reads mainnet application pages on Allo, Lora and Pera into the canonical Allo page', () => {
    expect(algorandAppLink('https://allo.info/application/3569556034')).toEqual({ url: 'https://allo.info/application/3569556034', appId: '3569556034' });
    expect(algorandAppLink('https://lora.algokit.io/mainnet/application/760937186/')).toEqual({ url: 'https://allo.info/application/760937186', appId: '760937186' });
    expect(algorandAppLink('https://explorer.perawallet.app/application/1002541853/')?.appId).toBe('1002541853');
    expect(algorandAppLink('https://www.allo.info/application/2714516089?tab=state')?.appId).toBe('2714516089');
  });

  it('names nothing for a testnet, another path, a leading zero, a tiny id or another host', () => {
    expect(algorandAppLink('https://lora.algokit.io/testnet/application/760937186')).toBeUndefined();
    expect(algorandAppLink('https://testnet.allo.info/application/760937186')).toBeUndefined();
    expect(algorandAppLink('https://testnet.explorer.perawallet.app/application/760937186')).toBeUndefined();
    expect(algorandAppLink('https://allo.info/asset/31566704')).toBeUndefined();
    expect(algorandAppLink('https://allo.info/application/0123456')).toBeUndefined();
    expect(algorandAppLink('https://allo.info/application/12')).toBeUndefined();
    expect(algorandAppLink('https://algoexplorer.io/application/1002541853')).toBeUndefined();
    expect(algorandAppIdOf('18446744073709551616')).toBeUndefined();
    expect(algorandAppIdOf(1_002_541_853)).toBe('1002541853');
  });

  it('reads app-id statements in prose, once each, and stops one past the limit', () => {
    expect(algorandAppIdStatementsIn('Our App ID: 3757715482. The application id is 760937186; appId = 3757715482')).toEqual(['3757715482', '760937186']);
    expect(algorandAppIdStatementsIn('Application ID #2714516089')).toEqual(['2714516089']);
    expect(algorandAppIdStatementsIn('We have 3 apps, 1002541853 users')).toEqual([]);
    expect(algorandAppIdStatementsIn(Array.from({ length: 20 }, (_, i) => `App ID: ${10_000 + i}`).join(' '), 11)).toHaveLength(11);
  });

  it('collects them from a page beside every other kind, and leaves both fields absent on a page naming none', () => {
    const page = `<html><body><a href="https://allo.info/application/3569556034">DAO</a>
      <a href="https://lora.algokit.io/mainnet/application/3569556034">same app</a>
      <p>Registry App ID: 760937186</p><script>var x = { appId: 99999999 }</script></body></html>`;
    const meta = extractHtmlMetadata(page, 'https://akita.community/');
    expect(meta.algorandAppUrls).toEqual(['https://allo.info/application/3569556034']);
    expect(meta.algorandAppIdStatements).toEqual(['760937186']);
    const none = extractHtmlMetadata('<html><body><a href="https://github.com/a/b">code</a></body></html>', 'https://example.org/');
    expect(none.algorandAppUrls).toBeUndefined();
    expect(none.algorandAppIdStatements).toBeUndefined();
  });
});

describe('algorand node adapter', () => {
  const adapter = createAlgorandNodeAdapter();
  const serve = (status: number, body: unknown) => stubFetch({ status, body: JSON.stringify(body) });

  it('reads a live app on the indexer: not deleted, its creation round and creator (in memory)', async () => {
    const stub = serve(200, fixture.indexerLive);
    const result = await adapter.fetch({ read: 'indexerApplication', baseUrl: ALGORAND_NODELY_INDEXER_URL, appId: '2449590623' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(hasData(result)).toBe(true);
    expect(result.data).toMatchObject({ read: 'indexerApplication', appId: '2449590623', deleted: false, createdAtRound: 44098985 });
    expect(isAlgorandAddress(result.data!.creator!)).toBe(true);
    expect(stub.requests[0]!.url).toBe('https://mainnet-idx.4160.nodely.dev/v2/applications/2449590623?include-all=true');
  });

  it('reads a deleted app on the indexer as deleted, and an id that was never an app as missing', async () => {
    const deleted = await adapter.fetch({ read: 'indexerApplication', baseUrl: ALGORAND_NODELY_INDEXER_URL, appId: '88283937' }, testContext({ fetchImpl: serve(200, fixture.indexerDeleted).fetchImpl }));
    expect(deleted.data).toMatchObject({ deleted: true, createdAtRound: 10881174 });
    const missing = await adapter.fetch({ read: 'indexerApplication', baseUrl: ALGORAND_NODELY_INDEXER_URL, appId: '1000' }, testContext({ fetchImpl: serve(404, fixture.indexerMissing).fetchImpl }));
    expect(missing.status).toBe('missing');
  });

  it('reads a live app on dRPC’s algod, and a deleted one as missing', async () => {
    const live = await adapter.fetch({ read: 'algodApplication', baseUrl: ALGORAND_DRPC_ALGOD_URL, appId: '2449590623' }, testContext({ fetchImpl: serve(200, fixture.algodLive).fetchImpl }));
    expect(live.data).toMatchObject({ read: 'algodApplication', appId: '2449590623', deleted: false, createdAtRound: null });
    const gone = await adapter.fetch({ read: 'algodApplication', baseUrl: ALGORAND_DRPC_ALGOD_URL, appId: '88283937' }, testContext({ fetchImpl: serve(404, fixture.algodMissing).fetchImpl }));
    expect(gone.status).toBe('missing');
  });

  it('refuses an answer about another app, and a request it cannot handle', async () => {
    const other = await adapter.fetch({ read: 'algodApplication', baseUrl: ALGORAND_DRPC_ALGOD_URL, appId: '1002541853' }, testContext({ fetchImpl: serve(200, fixture.algodLive).fetchImpl }));
    expect(hasData(other)).toBe(false);
    expect(adapter.canHandle({ read: 'algodApplication', baseUrl: 'http://insecure.example', appId: '2449590623' })).toBe(false);
    expect(adapter.canHandle({ read: 'algodApplication', baseUrl: ALGORAND_DRPC_ALGOD_URL, appId: '007' })).toBe(false);
  });
});
