import { describe, expect, it } from 'vitest';

import { hasData } from '../adapter';
import { readFixture, stubFetch, testContext } from '../testing';
import { createErc20MetadataAdapter, decodeAbiString, decodeAbiUint8 } from './erc20';
import { decodeAbiAddress } from './multicall';

/**
 * Factory-indexed tokens are named from their own contract, so this decoder is
 * the difference between a readable project and a row labelled `0x14b51c…`.
 */
describe('decodeAbiString', () => {
  const dynamic = (value: string): string => {
    const bytes = Buffer.from(value, 'utf8');
    const padded = Buffer.alloc(Math.ceil(bytes.length / 32) * 32);
    bytes.copy(padded);
    return (
      '0x' +
      (32).toString(16).padStart(64, '0') +
      bytes.length.toString(16).padStart(64, '0') +
      padded.toString('hex')
    );
  };

  it('decodes a dynamic string return', () => {
    expect(decodeAbiString(dynamic('Ryan Cohen'))).toBe('Ryan Cohen');
  });

  it('decodes the bytes32 form some tokens return instead', () => {
    const value = Buffer.alloc(32);
    Buffer.from('RYAN', 'utf8').copy(value);
    expect(decodeAbiString('0x' + value.toString('hex'))).toBe('RYAN');
  });

  it('returns nothing for an empty result rather than an empty name', () => {
    expect(decodeAbiString('0x')).toBeUndefined();
  });

  it('rejects binary that is not really text', () => {
    const value = Buffer.alloc(32);
    Buffer.from([0x01, 0x02, 0x03]).copy(value);
    expect(decodeAbiString('0x' + value.toString('hex'))).toBeUndefined();
  });

  it('decodes decimals() as a small integer and refuses anything that is not one word', () => {
    expect(decodeAbiUint8('0x' + '0'.repeat(62) + '06')).toBe('6');
    expect(decodeAbiUint8('0x' + '0'.repeat(62) + '12')).toBe('18');
    expect(decodeAbiUint8('0x' + '0'.repeat(60) + '0100')).toBeUndefined();
    expect(decodeAbiUint8('0x06')).toBeUndefined();
  });
});

/**
 * The dark chains' token probe (2026-12-02): `owner()` and a revert read as an answer, on answers recorded read-only from
 * keyless public nodes (`fixtures/rpc-erc20-identity.json`): MOONEY on chain 1 (Juicebox v1's TicketBooth owns it),
 * Multicall3 (no such function), Binance-Peg ADA on BSC ("Cardano Token", ADA) and PancakeSwap's v2 router (no token).
 */
describe('createErc20MetadataAdapter, recorded answers', () => {
  type Answer = { result?: string; error?: { code: number; message: string } };
  const fixture = JSON.parse(readFixture('rpc-erc20-identity.json')) as Record<'ethereum' | 'bsc', { answers: Record<string, Answer> }>;
  const adapter = createErc20MetadataAdapter();
  const read = (chain: 'ethereum' | 'bsc', address: string, field: 'name' | 'symbol' | 'decimals' | 'owner', revertIsAnswer?: boolean) => {
    const answer = fixture[chain].answers[`${address}:${field}`];
    const stub = stubFetch({ status: 200, body: JSON.stringify({ jsonrpc: '2.0', id: 1, ...answer }) });
    return adapter.fetch({ rpcUrl: 'https://rpc.example', address, field, ...(revertIsAnswer ? { revertIsAnswer } : {}) }, testContext({ fetchImpl: stub.fetchImpl }));
  };
  const MOONEY = '0x20d4db1946859e2adb0e5acc2eac58047ad41395';
  const MULTICALL3 = '0xca11bde05977b3631167028862be2a173976ca11';
  const ADA = '0x3ee2200efb3400fabb9aacf31297cbdd1d435d47';
  const ROUTER = '0x10ed43c718714eb63d5aa57b78b54704e256024e';

  it('reads owner() as a lower-cased address, and a token’s name, symbol and decimals', async () => {
    const owner = await read('ethereum', MOONEY, 'owner');
    expect(hasData(owner) && owner.data.value).toBe('0xee2ebccb7cdb34a8a822b589f9e8427c24351bfc');
    const symbol = await read('ethereum', MOONEY, 'symbol');
    expect(hasData(symbol) && symbol.data.value).toBe('MOONEY');
    const name = await read('bsc', ADA, 'name');
    expect(hasData(name) && name.data.value).toBe('Cardano Token');
    const decimals = await read('bsc', ADA, 'decimals');
    expect(hasData(decimals) && decimals.data.value).toBe('18');
  });

  it('reads a revert as an answer only when asked to; any other error still fails', async () => {
    const asked = await read('ethereum', MULTICALL3, 'decimals', true);
    expect(hasData(asked) && asked.data).toEqual({ address: MULTICALL3, field: 'decimals', reverted: true });
    const bsc = await read('bsc', ROUTER, 'symbol', true);
    expect(hasData(bsc) && bsc.data.reverted).toBe(true);
    // Every earlier reader: a revert is a failure, as before.
    expect(hasData(await read('ethereum', MULTICALL3, 'owner'))).toBe(false);
    const other = stubFetch({ status: 200, body: JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'header not found' } }) });
    const failed = await adapter.fetch({ rpcUrl: 'https://rpc.example', address: MULTICALL3, field: 'decimals', revertIsAnswer: true }, testContext({ fetchImpl: other.fetchImpl }));
    expect(hasData(failed)).toBe(false);
  });

  it('decodes an address word and refuses anything else', () => {
    expect(decodeAbiAddress(`0x${'0'.repeat(24)}EE2EBCCB7CDB34A8A822B589F9E8427C24351BFC`)).toBe('0xee2ebccb7cdb34a8a822b589f9e8427c24351bfc');
    expect(decodeAbiAddress(`0x${'1'.repeat(64)}`)).toBeUndefined();
    expect(decodeAbiAddress('0x')).toBeUndefined();
  });
});
