import { describe, expect, it } from 'vitest';

import { hasData } from '../adapter';
import { readFixture, stubFetch, testContext } from '../testing';
import { createRpcCodeBatchAdapter, RPC_CODE_BATCH } from './rpc-code';

/**
 * Contract test for the batched bytecode read behind the BN254 precompile reads (2026-12-07). The fixture holds two
 * answers recorded from Robinhood Chain's public node and two added by hand (its note says which).
 */
type Fixture = { request: string[]; response: unknown[] };
const fixture = JSON.parse(readFixture('rpc-code-batch.json')) as Fixture;
const RPC = 'https://rpc.example/';

describe('rpc code adapter (batched eth_getCode)', () => {
  const adapter = createRpcCodeBatchAdapter();

  it('asks eth_getCode at latest for each address, in order, in one request', async () => {
    const stub = stubFetch({ status: 200, body: JSON.stringify(fixture.response) });
    await adapter.fetch({ rpcUrl: RPC, addresses: fixture.request }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests).toHaveLength(1);
    const body = JSON.parse(String(stub.requests[0]?.init?.body)) as { id: number; method: string; params: [string, string] }[];
    expect(body.map((entry) => entry.method)).toEqual(['eth_getCode', 'eth_getCode', 'eth_getCode', 'eth_getCode']);
    expect(body.map((entry) => entry.params)).toEqual(fixture.request.map((address) => [address, 'latest']));
    expect(body.map((entry) => entry.id)).toEqual([1, 2, 3, 4]);
  });

  it('returns the code of every address the node answered; a refused call is absent, never "no code"', async () => {
    const stub = stubFetch({ status: 200, body: JSON.stringify(fixture.response) });
    const result = await adapter.fetch({ rpcUrl: RPC, addresses: fixture.request }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(hasData(result)).toBe(true);
    if (!hasData(result)) return;
    expect(result.data.map((entry) => entry.address)).toEqual(fixture.request.slice(0, 3));
    expect(result.data[0]!.code).toMatch(/^0x363d3d373d3d3d363d73/);
    expect(result.data[1]!.code.length).toBe(2 + 133 * 2);
    expect(result.data[2]).toEqual({ address: '0x000000000000000000000000000000000000dead', code: '0x' });
  });

  it('matches answers by id, whatever order the node returns them in', async () => {
    const reversed = [...fixture.response].reverse();
    const stub = stubFetch({ status: 200, body: JSON.stringify(reversed) });
    const result = await adapter.fetch({ rpcUrl: RPC, addresses: fixture.request }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(hasData(result) && result.data.map((entry) => entry.address)).toEqual(fixture.request.slice(0, 3));
  });

  it('refuses a body that is not a batch, and a batch too large or with a malformed address', async () => {
    const stub = stubFetch({ status: 200, body: JSON.stringify({ jsonrpc: '2.0', id: 1, result: '0x' }) });
    const result = await adapter.fetch({ rpcUrl: RPC, addresses: fixture.request }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(hasData(result)).toBe(false);
    const many = Array.from({ length: RPC_CODE_BATCH + 1 }, (_, index) => `0x${index.toString(16).padStart(40, '0')}`);
    expect(adapter.canHandle({ rpcUrl: RPC, addresses: many })).toBe(false);
    expect(adapter.canHandle({ rpcUrl: RPC, addresses: ['0xnot'] })).toBe(false);
    expect(adapter.canHandle({ rpcUrl: RPC, addresses: fixture.request })).toBe(true);
  });

  it('drops a result that is not hex rather than guessing', async () => {
    const stub = stubFetch({ status: 200, body: JSON.stringify([{ jsonrpc: '2.0', id: 1, result: '0xzz' }]) });
    const result = await adapter.fetch({ rpcUrl: RPC, addresses: [fixture.request[0]!] }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(hasData(result) && result.data).toEqual([]);
  });
});
