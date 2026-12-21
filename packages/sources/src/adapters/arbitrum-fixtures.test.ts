import { describe, expect, it } from 'vitest';

import { hasData } from '../adapter';
import { readFixture, stubFetch, testContext } from '../testing';
import { createExplorerContractAdapter } from './blockscout-contract';
import { parseFoundryBroadcast } from './deploy-records';
import { createRpcTransactionAdapter } from './rpc-transaction';

/**
 * Contract tests for the adapter paths Arbitrum One's groundwork reads (2026-12-21): the existing JSON-RPC and Blockscout
 * adapters, asked about chain 42161, on saved fixtures shaped like a Nitro node's and Blockscout's answers. No new adapter:
 * these hold the existing ones to the shapes the importer relies on.
 */
const RECEIPTS = JSON.parse(readFixture('rpc-arbitrum-deploy-receipts.json')) as { chainId: string; novaChainId: string; receipts: Record<string, unknown> };
const VAULT = '0xa4b1c0ffee000000000000000000000000000001';
const VAULT_TX = `0x${'a1'.repeat(32)}`;

describe('Arbitrum One through the existing adapters', () => {
  it('reads a Nitro receipt (gasUsedForL1, l1BlockNumber) as a creation of the address', async () => {
    const adapter = createRpcTransactionAdapter();
    const result = await adapter.fetch({ rpcUrl: 'https://arb1.arbitrum.io/rpc', hash: VAULT_TX, read: 'receipt' }, testContext({ fetchImpl: stubFetch({ body: JSON.stringify(RECEIPTS.receipts[VAULT_TX]) }).fetchImpl }));
    expect(hasData(result)).toBe(true);
    expect(result.data).toMatchObject({ read: 'receipt', found: true, receipt: { contractAddress: VAULT, blockNumber: 300_000_000, succeeded: true } });
  });

  it('reads the node’s chain id: 0xa4b1 is 42161, Nova’s 0xa4ba is 42170', async () => {
    const adapter = createRpcTransactionAdapter();
    for (const [answer, id] of [[RECEIPTS.chainId, 42161], [RECEIPTS.novaChainId, 42170]] as const) {
      const result = await adapter.fetch({ rpcUrl: 'https://arb1.arbitrum.io/rpc', read: 'chainId' }, testContext({ fetchImpl: stubFetch({ body: JSON.stringify({ jsonrpc: '2.0', id: 1, result: answer }) }).fetchImpl }));
      expect(result.data).toEqual({ read: 'chainId', chainId: id });
    }
  });

  it('asks Blockscout’s keyed API with 42161 in the path and reads the verified record', async () => {
    const stub = stubFetch({ body: readFixture('blockscout-arbitrum-smart-contract.json'), headers: { 'content-type': 'application/json' } });
    const result = await createExplorerContractAdapter().fetch({ baseUrl: 'https://api.blockscout.com', apiKey: 'k', chainId: 42161, chainInPath: true, address: VAULT }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]!.url).toBe(`https://api.blockscout.com/42161/api/v2/smart-contracts/${VAULT}?apikey=k`);
    expect(result.data).toMatchObject({ address: VAULT, verified: true, name: 'HarborVault', verification: { method: 'SOURCE_PUBLISHED', match: 'FULL' } });
    expect(result.sourceUrl).not.toContain('apikey=k');
  });

  it('parses the broadcast for 42161 and refuses it for any other chain', () => {
    const text = readFixture('foundry-broadcast-arbitrum.json');
    expect(parseFoundryBroadcast(text, 42161)?.map((contract) => contract.address)).toEqual([VAULT, '0xa4b1c0ffee000000000000000000000000000002', '0xa4b1c0ffee000000000000000000000000000003']);
    for (const other of [42170, 421614, 4663, 8453]) expect(parseFoundryBroadcast(text, other), String(other)).toBeNull();
  });
});
