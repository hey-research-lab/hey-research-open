import { describe, expect, it } from 'vitest';

import {
  ARBITRUM_NEVER_CONFUSED_WITH,
  ARBITRUM_NOVA_CHAIN_ID,
  ARBITRUM_ONE_CHAIN_ID,
  ARBITRUM_SEPOLIA_CHAIN_ID,
  ArbitrumOffError,
  arbitrumEnabled,
  assertArbitrumEnabled,
  CHAIN_REGISTRY,
  CHAIN_SLUGS,
  chainById,
  configuredRpcUrls,
} from './chains';
import { ROBINHOOD_CHAIN_ID } from './constants';
import { parseServerEnv } from './env';

/**
 * Arbitrum One (2026-12-22, the founder's ruling "buat semua", delegated; MCX.A106): registered in the chain registry, off
 * unless the host sets `HEY_ARBITRUM_ENABLED=true` and names 42161 in `HEY_CHAINS_ENABLED` — never one without the other.
 */
const BASE_ENV = { DATABASE_URL: 'postgresql://hey:hey@localhost:5432/hey_research' };

describe('Arbitrum One is a registered chain', () => {
  it('is chain 42161 (0xa4b1), eip155:42161, with Blockscout as its explorer', () => {
    const entry = CHAIN_REGISTRY.arbitrum;
    expect(entry.id).toBe(42161);
    expect(`0x${entry.id.toString(16)}`).toBe('0xa4b1');
    expect(entry.caip2).toBe('eip155:42161');
    expect(entry.vm).toBe('evm');
    expect(entry.name).toBe('Arbitrum One');
    expect(entry.explorer).toEqual({ kind: 'blockscout', url: 'https://arbitrum.blockscout.com' });
    expect(entry.bitqueryNetwork).toBeNull();
    expect(entry.discoveryQueries).toEqual([]);
    expect(CHAIN_SLUGS).toContain('arbitrum');
    expect(chainById(42161)?.slug).toBe('arbitrum');
  });

  it('keeps 42161 distinct from Robinhood Chain, Arbitrum Nova and Arbitrum Sepolia', () => {
    expect(new Set([ARBITRUM_ONE_CHAIN_ID, ARBITRUM_NOVA_CHAIN_ID, ARBITRUM_SEPOLIA_CHAIN_ID, ROBINHOOD_CHAIN_ID]).size).toBe(4);
    expect(ARBITRUM_NEVER_CONFUSED_WITH).toEqual([42170, 421614, 4663]);
    for (const id of [42170, 421614]) expect(chainById(id), String(id)).toBeUndefined();
  });
});

describe('HEY_ARBITRUM_ENABLED and the chain lists', () => {
  it('is off by default, and on only for exactly "true"', () => {
    expect(parseServerEnv(BASE_ENV).arbitrum.enabled).toBe(false);
    for (const value of ['', 'TRUE', '1', 'on', 'yes', 'false']) expect(parseServerEnv({ ...BASE_ENV, HEY_ARBITRUM_ENABLED: value }).arbitrum.enabled, value).toBe(false);
    expect(parseServerEnv({ ...BASE_ENV, HEY_ARBITRUM_ENABLED: 'true', HEY_CHAINS_ENABLED: '4663,42161' }).arbitrum.enabled).toBe(true);
  });

  it('refuses a half configuration: the flag without 42161 enabled, or 42161 listed with the flag off', () => {
    expect(() => parseServerEnv({ ...BASE_ENV, HEY_ARBITRUM_ENABLED: 'true' })).toThrow(/needs 42161 in HEY_CHAINS_ENABLED/);
    expect(() => parseServerEnv({ ...BASE_ENV, HEY_CHAINS_ENABLED: '4663,42161' })).toThrow(/HEY_ARBITRUM_ENABLED is not "true"/);
    expect(() => parseServerEnv({ ...BASE_ENV, HEY_ARBITRUM_ENABLED: 'false', HEY_CHAINS_ENABLED: '4663,42161', HEY_CHAINS_PUBLIC: '4663,42161' })).toThrow(/42161/);
    // Public still needs enabled, as on every chain.
    expect(() => parseServerEnv({ ...BASE_ENV, HEY_ARBITRUM_ENABLED: 'true', HEY_CHAINS_ENABLED: '4663,42161', HEY_CHAINS_PUBLIC: '4663,42161' })).not.toThrow();
    expect(() => parseServerEnv({ ...BASE_ENV, HEY_ARBITRUM_ENABLED: 'true', HEY_CHAINS_ENABLED: '4663', HEY_CHAINS_PUBLIC: '4663,42161' })).toThrow(/42161/);
  });

  it('off: 42161 is in neither list; on: enabled (tracked hidden) or public, with its own nodes and the shared Blockscout key', () => {
    const off = parseServerEnv(BASE_ENV);
    expect(off.chains.enabled).not.toContain(42161);
    expect(off.chains.public).not.toContain(42161);
    expect(arbitrumEnabled(off)).toBe(false);
    expect(() => assertArbitrumEnabled(off)).toThrow(ArbitrumOffError);

    const on = parseServerEnv({
      ...BASE_ENV,
      HEY_ARBITRUM_ENABLED: 'true',
      HEY_CHAINS_ENABLED: '4663,42161',
      ARBITRUM_RPC_URL: 'https://arbitrum.example.test/rpc',
      RH_BLOCKSCOUT_API_KEY: 'test-key',
    });
    expect(on.chains.enabled).toEqual([4663, 42161]);
    expect(on.chains.public).toEqual([4663]);
    expect(() => assertArbitrumEnabled(on)).not.toThrow();
    expect(on.chains.settings.arbitrum).toMatchObject({ chainId: 42161, rpcUrl: 'https://arbitrum.example.test/rpc', blockscoutBaseUrl: 'https://arbitrum.blockscout.com' });
    expect(configuredRpcUrls(on)[42161]).toBe('https://arbitrum.example.test/rpc');
  });
});
