import { describe, expect, it } from 'vitest';

import { ChainNotRuledError } from '@hey/config/chains';

import { hasData } from '../adapter';
import { readFixture, stubFetch, testContext } from '../testing';
import { BITQUERY_POINTS } from './bitquery';
import {
  BITQUERY_RECENT_CREATIONS_BATCH,
  BITQUERY_RECENT_CREATIONS_QUERY,
  BITQUERY_RECENT_CREATIONS_ROW_LIMIT,
  bitqueryRecentCreationsQuery,
  createBitqueryRecentCreationsAdapter,
  normalizeBitqueryRecentCreations,
} from './bitquery-creations-recent';

/*
 * The follow-up trigger's read (2026-10-16). The fixture is hand-built from the
 * adapter's own schema and the row shape `HeyDeployment` returned live on
 * 2026-09-15 (`Block { Number Time }`, `Transaction { Hash From }`,
 * `Call { To }`); Bitquery is keyed and metered, so nothing here calls it.
 */
const DEPLOYER = '0xfdfbcae9ed23dc88757a48b2c0cc3910e6c1afa6';
const OTHER = '0x9999999999999999999999999999999999999999';
const since = new Date('2026-10-16T08:45:00Z');
const json = { 'content-type': 'application/json' };

describe('bitquery recent contract creations (2026-10-16)', () => {
  it('returns each creation by an asked deployer once, lower-cased and oldest first, and drops everyone else', async () => {
    const stub = stubFetch({ status: 200, body: readFixture('bitquery-recent-creations.json'), headers: json });
    const result = await createBitqueryRecentCreationsAdapter().fetch({ senders: [DEPLOYER], since, apiKey: 'k' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(hasData(result)).toBe(true);
    if (!hasData(result)) return;
    expect(result.data).toEqual({
      rows: 6,
      truncated: false,
      creations: [
        {
          address: '0xcb199e9bbd4a3e52331eb1e90d17e6d3746b5fc6',
          sender: DEPLOYER,
          txHash: '0x7c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d',
          blockNumber: 61_204_417,
          createdAt: new Date('2026-10-16T09:12:04Z'),
        },
        {
          address: '0x00000000000000000000000000000000000c0de2',
          sender: DEPLOYER,
          txHash: '0x' + '11'.repeat(32),
          blockNumber: 61_204_990,
          createdAt: new Date('2026-10-16T09:21:37Z'),
        },
      ],
    });
    // The account nobody asked about, a row with no block and a row with no usable hash are not in the answer.
    expect(JSON.stringify(result.data)).not.toContain(OTHER.slice(2));
    expect(JSON.stringify(result.data)).not.toContain('c0de4');
    expect(JSON.stringify(result.data)).not.toContain('c0de5');
  });

  it('books five points for the one realtime cube, whatever comes back', async () => {
    const stub = stubFetch({ status: 200, body: JSON.stringify({ data: { EVM: { Calls: [] } } }), headers: json });
    const result = await createBitqueryRecentCreationsAdapter().fetch({ senders: [DEPLOYER], since, apiKey: 'k' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.meteredUnits).toBe(BITQUERY_POINTS.perRealtimeCube);
    expect(hasData(result) && result.data).toEqual({ creations: [], rows: 0, truncated: false });
  });

  it('sends the window and the deployers lower-cased, and refuses a batch it cannot ask for', async () => {
    const stub = stubFetch({ status: 200, body: readFixture('bitquery-recent-creations.json'), headers: json });
    await createBitqueryRecentCreationsAdapter().fetch({ senders: [DEPLOYER.toUpperCase().replace('0X', '0x')], since, apiKey: 'k' }, testContext({ fetchImpl: stub.fetchImpl }));
    const body = JSON.parse(String(stub.requests[0]?.init?.body)) as { query: string; variables: { senders: string[]; since: string } };
    expect(body.variables).toEqual({ senders: [DEPLOYER], since: since.toISOString() });
    expect(body.query).toBe(BITQUERY_RECENT_CREATIONS_QUERY);
    const adapter = createBitqueryRecentCreationsAdapter();
    expect(adapter.canHandle({ senders: [], since, apiKey: 'k' })).toBe(false);
    expect(adapter.canHandle({ senders: ['0xnot'], since, apiKey: 'k' })).toBe(false);
    expect(adapter.canHandle({ senders: [DEPLOYER], since: new Date('nope'), apiKey: 'k' })).toBe(false);
    expect(adapter.canHandle({ senders: [DEPLOYER], since, apiKey: '' })).toBe(false);
    expect(adapter.canHandle({ senders: Array.from({ length: BITQUERY_RECENT_CREATIONS_BATCH + 1 }, (_, i) => `0x${i.toString(16).padStart(40, '0')}`), since, apiKey: 'k' })).toBe(false);
    expect(adapter.canHandle({ senders: Array.from({ length: BITQUERY_RECENT_CREATIONS_BATCH }, (_, i) => `0x${i.toString(16).padStart(40, '0')}`), since, apiKey: 'k' })).toBe(true);
  });

  it('refuses a whole answer that reaches the row limit: nothing in it is returned', () => {
    const row = (i: number) => ({
      Block: { Number: String(61_000_000 + i), Time: '2026-10-16T09:00:00Z' },
      Transaction: { Hash: `0x${i.toString(16).padStart(64, '0')}`, From: DEPLOYER },
      Call: { To: `0x${(i + 1).toString(16).padStart(40, '0')}` },
    });
    const full = normalizeBitqueryRecentCreations(Array.from({ length: BITQUERY_RECENT_CREATIONS_ROW_LIMIT }, (_, i) => row(i)), [DEPLOYER]);
    expect(full).toEqual({ creations: [], rows: BITQUERY_RECENT_CREATIONS_ROW_LIMIT, truncated: true });
    const under = normalizeBitqueryRecentCreations(Array.from({ length: BITQUERY_RECENT_CREATIONS_ROW_LIMIT - 1 }, (_, i) => row(i)), [DEPLOYER]);
    expect(under.truncated).toBe(false);
    expect(under.creations).toHaveLength(BITQUERY_RECENT_CREATIONS_ROW_LIMIT - 1);
  });

  it('turns a spent allowance into a rate limit and a malformed envelope into an invalid response', async () => {
    const spent = stubFetch({ status: 200, body: JSON.stringify({ errors: [{ message: 'points limit exceeded' }] }), headers: json });
    const limited = await createBitqueryRecentCreationsAdapter().fetch({ senders: [DEPLOYER], since, apiKey: 'k' }, testContext({ fetchImpl: spent.fetchImpl }));
    expect(hasData(limited)).toBe(false);
    expect(limited.errorCode).toBe('RATE_LIMITED');
    const odd = stubFetch({ status: 200, body: JSON.stringify({ data: { EVM: { Calls: 'nope' } } }), headers: json });
    const invalid = await createBitqueryRecentCreationsAdapter().fetch({ senders: [DEPLOYER], since, apiKey: 'k' }, testContext({ fetchImpl: odd.fetchImpl }));
    expect(hasData(invalid)).toBe(false);
    expect(invalid.errorCode).toBe('INVALID_RESPONSE');
  });

  it('reads realtime, the Calls cube only, creations by the asked senders only, and no other account', () => {
    expect(BITQUERY_RECENT_CREATIONS_QUERY).toContain('dataset: realtime');
    expect(BITQUERY_RECENT_CREATIONS_QUERY).toContain('Create: true');
    expect(BITQUERY_RECENT_CREATIONS_QUERY).toContain('Transaction: { From: { in: $senders } }');
    expect([...BITQUERY_RECENT_CREATIONS_QUERY.matchAll(/\b(DEXTradeByTokens|DEXTrades|Transfers|Transactions|Calls|Events|DEXPoolEvents|DEXPoolSlippages|Holders|BalanceUpdates)\s*\(/g)].map((m) => m[1])).toEqual(['Calls']);
    // The executing account (a factory's address on an indirect creation) and any count are never asked for.
    expect(BITQUERY_RECENT_CREATIONS_QUERY).toMatch(/Call \{ To \}/);
    expect(BITQUERY_RECENT_CREATIONS_QUERY).not.toMatch(/Call \{[^}]*From/);
    expect(BITQUERY_RECENT_CREATIONS_QUERY).not.toMatch(/\w+:\s*count\b|count\(|sum\(/);
  });
});

/*
 * Base and BNB Smart Chain (2026-12-22, founder "buat semua", delegated): the same document on Bitquery's `base` and `bsc`
 * networks, for the follow-up deployment lane (`chains/deployer-followups.ts`). Hand-built fixtures in the shape above;
 * nothing here calls Bitquery.
 */
describe('bitquery recent contract creations on Base and BNB Smart Chain (2026-12-22)', () => {
  const BASE_DEPLOYER = '0x5b38da6a701c568545dcfcb03fcb875f56beddc4';
  const BSC_DEPLOYER = '0xab8483f64d9c6d1ecf9b849ae677dd3315835cb2';
  const at = new Date('2026-12-21T08:45:00Z');

  it('asks Base on the base network and keeps only the asked deployer, lower-cased', async () => {
    const stub = stubFetch({ status: 200, body: readFixture('bitquery-recent-creations-base.json'), headers: json });
    const result = await createBitqueryRecentCreationsAdapter().fetch({ chainId: 8453, senders: [BASE_DEPLOYER], since: at, apiKey: 'k' }, testContext({ fetchImpl: stub.fetchImpl }));
    const body = JSON.parse(String(stub.requests[0]?.init?.body)) as { query: string };
    expect(body.query).toBe(bitqueryRecentCreationsQuery('base', { caller: true }));
    expect(body.query).toContain('EVM(network: base, dataset: realtime)');
    // The follow-up networks also ask who made the creating call.
    expect(body.query).toContain('Call { To From }');
    expect(result.meteredUnits).toBe(BITQUERY_POINTS.perRealtimeCube);
    expect(hasData(result) && result.data).toEqual({
      rows: 3,
      truncated: false,
      creations: [
        {
          address: '0xd9145cce52d386f254917e481eb44e9943f39138',
          sender: BASE_DEPLOYER,
          txHash: '0xa1b2c3d4e5f60718293a4b5c6d7e8f9001122334455667788990aabbccddeeff',
          blockNumber: 39_871_204,
          createdAt: new Date('2026-12-21T09:12:05Z'),
          caller: BASE_DEPLOYER,
        },
        {
          // Made inside the deployer's own transaction by Bankr's Base factory: kept here, with its caller, for the lane to judge.
          address: '0x1111111111111111111111111111111111111b0b',
          sender: BASE_DEPLOYER,
          txHash: '0x5555555555555555555555555555555555555555555555555555555555555555',
          blockNumber: 39_871_288,
          createdAt: new Date('2026-12-21T09:14:53Z'),
          caller: '0x8cde4edb9a51909eef93f102f5ce1b950769792e',
        },
      ],
    });
  });

  it('asks BNB Smart Chain on the bsc network', async () => {
    const stub = stubFetch({ status: 200, body: readFixture('bitquery-recent-creations-bsc.json'), headers: json });
    const result = await createBitqueryRecentCreationsAdapter().fetch({ chainId: 56, senders: [BSC_DEPLOYER], since: at, apiKey: 'k' }, testContext({ fetchImpl: stub.fetchImpl }));
    const body = JSON.parse(String(stub.requests[0]?.init?.body)) as { query: string };
    expect(body.query).toBe(bitqueryRecentCreationsQuery('bsc', { caller: true }));
    expect(hasData(result) && result.data.creations.map((creation) => [creation.address, creation.blockNumber, creation.caller])).toEqual([
      ['0x0000000000000000000000000000000000000b5c', 71_388_012, BSC_DEPLOYER],
    ]);
  });

  it('Robinhood Chain reads the document it always read, named or not', async () => {
    expect(BITQUERY_RECENT_CREATIONS_QUERY).toBe(bitqueryRecentCreationsQuery('robinhood'));
    expect(BITQUERY_RECENT_CREATIONS_QUERY).toContain('Call { To }');
    const stub = stubFetch({ status: 200, body: JSON.stringify({ data: { EVM: { Calls: [] } } }), headers: json });
    await createBitqueryRecentCreationsAdapter().fetch({ chainId: 4663, senders: [DEPLOYER], since, apiKey: 'k' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect((JSON.parse(String(stub.requests[0]?.init?.body)) as { query: string }).query).toBe(BITQUERY_RECENT_CREATIONS_QUERY);
  });

  it('refuses every other chain before a request: Ethereum, Elysium, Arbitrum One, Solana', async () => {
    const adapter = createBitqueryRecentCreationsAdapter();
    const stub = stubFetch({ status: 200, body: '{}', headers: json });
    for (const chainId of [1, 99901, 42161, 792703809]) {
      expect(adapter.canHandle({ chainId, senders: [DEPLOYER], since, apiKey: 'k' })).toBe(false);
      await expect(adapter.fetch({ chainId, senders: [DEPLOYER], since, apiKey: 'k' }, testContext({ fetchImpl: stub.fetchImpl }))).rejects.toBeInstanceOf(ChainNotRuledError);
    }
    expect(stub.requests).toHaveLength(0);
    expect(adapter.canHandle({ chainId: 8453, senders: [DEPLOYER], since, apiKey: 'k' })).toBe(true);
    expect(adapter.canHandle({ chainId: 56, senders: [DEPLOYER], since, apiKey: 'k' })).toBe(true);
  });
});
