import { describe, expect, it } from 'vitest';

import { hasData } from '../adapter';
import { readFixture, stubFetch, testContext } from '../testing';
import { createSolanaRpcAdapter, heliusRpcUrl, SOLANA_ACCOUNTS_PER_CALL, SOLANA_PUBLICNODE_RPC_URL } from './solana-rpc';

/**
 * Contract test for the Solana RPC adapter (2026-12-01, the Solana groundwork). The fixture is a recorded read of
 * Solana mainnet through solana-rpc.publicnode.com (`solana-rpc-mainnet.json`, its note says what each part holds).
 */
type Fixture = {
  requested: string[];
  programDataRequested: string[];
  accounts: unknown;
  programData: unknown;
  blockTime: { slot: number; response: unknown };
  signatures: { address: string; response: unknown };
};
const fixture = JSON.parse(readFixture('solana-rpc-mainnet.json')) as Fixture;
const serve = (body: unknown) => stubFetch({ status: 200, body: JSON.stringify(body) });

describe('solana rpc adapter', () => {
  const adapter = createSolanaRpcAdapter();

  it('reads each account into what it is: mints, upgradeable programs, a v2 program, a native one and none', async () => {
    const stub = serve(fixture.accounts);
    const result = await adapter.fetch({ rpcUrl: SOLANA_PUBLICNODE_RPC_URL, read: 'accounts', ids: fixture.requested }, testContext({ fetchImpl: stub.fetchImpl }));
    if (!hasData(result) || result.data.read !== 'accounts') throw new Error('no accounts');
    const [usdc, pyusd, jup, phoenix, jupiterV6, listed, memo, system, missing] = result.data.accounts;
    expect(usdc).toEqual({ id: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', kind: 'mint', tokenProgram: 'spl_token', decimals: 6, hasMintAuthority: true });
    expect(pyusd).toMatchObject({ kind: 'mint', tokenProgram: 'token_2022', decimals: 6, hasMintAuthority: true });
    expect(jup).toMatchObject({ kind: 'mint', decimals: 6, hasMintAuthority: false });
    expect(phoenix).toEqual({ id: 'PhoeNiXZ8ByJGLkxNfZRnkUfjvmuYqLR89jjFHGqdXY', kind: 'upgradeable_program', executable: true, programDataAddress: fixture.programDataRequested[0] });
    expect(jupiterV6).toMatchObject({ kind: 'upgradeable_program', programDataAddress: fixture.programDataRequested[1] });
    expect(listed).toMatchObject({ kind: 'upgradeable_program', programDataAddress: fixture.programDataRequested[2] });
    expect(memo).toEqual({ id: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', kind: 'program', executable: true, loader: 'BPFLoader2111111111111111111111111111111111' });
    expect(system).toMatchObject({ kind: 'program', loader: 'NativeLoader1111111111111111111111111111111' });
    expect(missing).toEqual({ id: 'CuaNsHNbKcLvFC4Pz8BbXNgP9ECWr8dskGJBhq8fd3xr', kind: 'missing' });
    expect(JSON.parse(String(stub.requests[0]!.init?.body))).toMatchObject({
      method: 'getMultipleAccounts',
      params: [fixture.requested, { encoding: 'base64', dataSlice: { offset: 0, length: 82 } }],
    });
  });

  it('reads a program-data header: the last deploy slot and the upgrade authority, in memory', async () => {
    const result = await adapter.fetch({ rpcUrl: SOLANA_PUBLICNODE_RPC_URL, read: 'accounts', ids: fixture.programDataRequested }, testContext({ fetchImpl: serve(fixture.programData).fetchImpl }));
    if (!hasData(result) || result.data.read !== 'accounts') throw new Error('no accounts');
    const [phoenix, jupiter] = result.data.accounts;
    expect(phoenix).toMatchObject({ kind: 'program_data', lastDeploySlot: 231_433_470 });
    expect(jupiter).toMatchObject({ kind: 'program_data', lastDeploySlot: 475_802_870 });
    for (const account of result.data.accounts) {
      if (account.kind !== 'program_data') throw new Error('not program data');
      expect(account.upgradeAuthority).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
    }
  });

  it('dates a slot and walks one page of a program-data address’s signatures', async () => {
    const time = await adapter.fetch({ rpcUrl: SOLANA_PUBLICNODE_RPC_URL, read: 'blockTime', slot: fixture.blockTime.slot }, testContext({ fetchImpl: serve(fixture.blockTime.response).fetchImpl }));
    expect(hasData(time) && time.data).toEqual({ read: 'blockTime', slot: 475_802_870, blockTime: 1_796_050_457 });
    const stub = serve(fixture.signatures.response);
    const sigs = await adapter.fetch({ rpcUrl: SOLANA_PUBLICNODE_RPC_URL, read: 'signatures', programDataAddress: fixture.signatures.address, limit: 3 }, testContext({ fetchImpl: stub.fetchImpl }));
    if (!hasData(sigs) || sigs.data.read !== 'signatures') throw new Error('no signatures');
    expect(sigs.data.signatures).toHaveLength(3);
    expect(sigs.data.signatures[0]).toMatchObject({ slot: 475_872_437, failed: true });
    expect(JSON.parse(String(stub.requests[0]!.init?.body))).toMatchObject({ method: 'getSignaturesForAddress', params: [fixture.signatures.address, { limit: 3 }] });
  });

  it('reads a node error as an error, never as "no time" (unknown is never a trip wire)', async () => {
    const pruned = { jsonrpc: '2.0', error: { code: -32001, message: 'Block 231433470 cleaned up, does not exist on node.' }, id: 1 };
    const result = await adapter.fetch({ rpcUrl: SOLANA_PUBLICNODE_RPC_URL, read: 'blockTime', slot: 231_433_470 }, testContext({ fetchImpl: serve(pruned).fetchImpl }));
    expect(result.status).toBe('error');
    expect(hasData(result)).toBe(false);
  });

  it('never returns or reports the Helius key', async () => {
    const key = 'helius-test-key-0000';
    const url = heliusRpcUrl(key);
    const ok = await adapter.fetch({ rpcUrl: url, read: 'blockTime', slot: 1 }, testContext({ fetchImpl: serve(fixture.blockTime.response).fetchImpl }));
    expect(JSON.stringify(ok)).not.toContain(key);
    // A Helius call is booked in credits (advisor B9); a publicnode call costs none.
    expect(ok.meteredUnits).toBe(1);
    const free = await adapter.fetch({ rpcUrl: SOLANA_PUBLICNODE_RPC_URL, read: 'blockTime', slot: 1 }, testContext({ fetchImpl: serve(fixture.blockTime.response).fetchImpl }));
    expect(free.meteredUnits).toBeUndefined();
    const failed = await adapter.fetch({ rpcUrl: url, read: 'blockTime', slot: 1 }, testContext({ fetchImpl: stubFetch({ status: 500, body: 'oops' }).fetchImpl }));
    expect(failed.status).toBe('error');
    expect(JSON.stringify(failed)).not.toContain(key);
  });

  it('refuses a request it should never send: too many ids, a non-base58 id, an EVM address, http', () => {
    const ids = fixture.requested;
    expect(adapter.canHandle({ rpcUrl: SOLANA_PUBLICNODE_RPC_URL, read: 'accounts', ids })).toBe(true);
    expect(adapter.canHandle({ rpcUrl: SOLANA_PUBLICNODE_RPC_URL, read: 'accounts', ids: Array.from({ length: SOLANA_ACCOUNTS_PER_CALL + 1 }, () => ids[0]!) })).toBe(false);
    expect(adapter.canHandle({ rpcUrl: SOLANA_PUBLICNODE_RPC_URL, read: 'accounts', ids: ['0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'] })).toBe(false);
    expect(adapter.canHandle({ rpcUrl: SOLANA_PUBLICNODE_RPC_URL, read: 'accounts', ids: [] })).toBe(false);
    expect(adapter.canHandle({ rpcUrl: 'http://solana-rpc.publicnode.com', read: 'blockTime', slot: 1 })).toBe(false);
    expect(adapter.canHandle({ rpcUrl: SOLANA_PUBLICNODE_RPC_URL, read: 'signatures', programDataAddress: 'nope' })).toBe(false);
  });
});
