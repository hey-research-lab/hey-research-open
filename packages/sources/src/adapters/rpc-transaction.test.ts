import { describe, expect, it } from 'vitest';

import { hasData } from '../adapter';
import { readFixture, stubFetch, testContext } from '../testing';
import { createRpcTransactionAdapter } from './rpc-transaction';

/**
 * Contract test for the transaction read behind D5's receipt check on Ethereum (2026-12-01). The fixture is a recorded
 * read of chain 1 (`rpc-ethereum-deploy-receipts.json`, read-only through rpc.mevblocker.io; trimmed for size as its
 * note says): a direct creation (wstETH), a creation through the Arachnid deterministic deployer (Permit2), a creation
 * through CreateX (SEAL Safe Harbor V3's registry) and a hash chain 1 does not hold.
 */
type Fixture = {
  chainId: string;
  receipts: Record<string, unknown>;
  transactions: Record<string, unknown>;
};
const fixture = JSON.parse(readFixture('rpc-ethereum-deploy-receipts.json')) as Fixture;

const WSTETH_TX = '0xaf2c1a501d2b290ef1e84ddcfc7beb3406f8ece2c46dee14e212e8233654ff05';
const PERMIT2_TX = '0xf2f1fe96c16ee674bb7fcee166be52465a418927d124f5f1d231b36eae65d377';
const SEAL_TX = '0x8f0a154f18156a281ccac6a9dfa26c9dd1b7bb66d937852a10174ce6b86103c6';
const NOT_ON_CHAIN = `0x${'11'.repeat(32)}`;

const serve = (body: unknown) => stubFetch({ status: 200, body: JSON.stringify(body) });

describe('rpc transaction adapter (D5 receipt check on Ethereum)', () => {
  const adapter = createRpcTransactionAdapter();

  it('was recorded on chain 1', () => {
    expect(fixture.chainId).toBe('0x1');
  });

  it('reads a direct creation’s receipt with the contract it created', async () => {
    const stub = serve(fixture.receipts[WSTETH_TX]);
    const result = await adapter.fetch({ rpcUrl: 'https://rpc.example', hash: WSTETH_TX, read: 'receipt' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(hasData(result)).toBe(true);
    if (!hasData(result) || result.data.read !== 'receipt' || !result.data.found) throw new Error('no receipt');
    expect(result.data.receipt).toMatchObject({ hash: WSTETH_TX, succeeded: true, to: null, contractAddress: '0x7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0' });
    expect(JSON.parse(String(stub.requests[0]!.init?.body))).toMatchObject({ method: 'eth_getTransactionReceipt', params: [WSTETH_TX] });
  });

  it('reads a call to a CREATE2 factory as a call (no contract address) with its body', async () => {
    const receipt = await adapter.fetch({ rpcUrl: 'https://rpc.example', hash: PERMIT2_TX, read: 'receipt' }, testContext({ fetchImpl: serve(fixture.receipts[PERMIT2_TX]).fetchImpl }));
    if (!hasData(receipt) || receipt.data.read !== 'receipt' || !receipt.data.found) throw new Error('no receipt');
    expect(receipt.data.receipt.contractAddress).toBeNull();
    expect(receipt.data.receipt.to).toBe('0x4e59b44847b379578588920ca78fbf26c0b4956c');
    const stub = serve(fixture.transactions[PERMIT2_TX]);
    const body = await adapter.fetch({ rpcUrl: 'https://rpc.example', hash: PERMIT2_TX, read: 'transaction' }, testContext({ fetchImpl: stub.fetchImpl }));
    if (!hasData(body) || body.data.read !== 'transaction' || !body.data.found) throw new Error('no transaction');
    expect(body.data.transaction.to).toBe('0x4e59b44847b379578588920ca78fbf26c0b4956c');
    expect(body.data.transaction.input.length).toBeGreaterThan(66);
    expect(JSON.parse(String(stub.requests[0]!.init?.body))).toMatchObject({ method: 'eth_getTransactionByHash', params: [PERMIT2_TX] });
  });

  it('keeps every log with its emitter and topics, lower-cased', async () => {
    const result = await adapter.fetch({ rpcUrl: 'https://rpc.example', hash: SEAL_TX, read: 'receipt' }, testContext({ fetchImpl: serve(fixture.receipts[SEAL_TX]).fetchImpl }));
    if (!hasData(result) || result.data.read !== 'receipt' || !result.data.found) throw new Error('no receipt');
    expect(result.data.receipt.logs.length).toBe(8);
    expect(result.data.receipt.logs.every((log) => log.address === '0xba5ed099633d3b313e4d5f7bdc1305d3c28ba5ed')).toBe(true);
    expect(result.data.receipt.logs.some((log) => log.topics[1] === '0x000000000000000000000000326733493e143b8904716e7a64a9f4fb6a185a2c')).toBe(true);
  });

  it('reads a hash chain 1 does not hold as found: false, never an error', async () => {
    const result = await adapter.fetch({ rpcUrl: 'https://rpc.example', hash: NOT_ON_CHAIN, read: 'receipt' }, testContext({ fetchImpl: serve(fixture.receipts[NOT_ON_CHAIN]).fetchImpl }));
    expect(hasData(result)).toBe(true);
    if (!hasData(result)) return;
    expect(result.data).toEqual({ read: 'receipt', hash: NOT_ON_CHAIN, found: false });
  });

  it('treats an rpc error as an error, never as "not on chain"', async () => {
    const stub = stubFetch({ status: 200, body: JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'archive requests require a personal token' } }) });
    const result = await adapter.fetch({ rpcUrl: 'https://rpc.example', hash: WSTETH_TX, read: 'receipt' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(hasData(result)).toBe(false);
  });

  it('takes a 32-byte hash and one of the two reads only', () => {
    expect(adapter.canHandle({ rpcUrl: 'https://rpc.example', hash: WSTETH_TX, read: 'receipt' })).toBe(true);
    expect(adapter.canHandle({ rpcUrl: 'https://rpc.example', hash: '0x1234', read: 'receipt' })).toBe(false);
    expect(adapter.canHandle({ rpcUrl: '', hash: WSTETH_TX, read: 'transaction' })).toBe(false);
  });
});
