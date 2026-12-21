import { describe, expect, it } from 'vitest';

import {
  ARBITRUM_NOVA_CHAIN_ID,
  ARBITRUM_ONE_CHAIN_ID,
  ARBITRUM_SEPOLIA_CHAIN_ID,
  assertGroundworkChainEnabled,
  CHAIN_REGISTRY,
  CHAIN_SLUGS,
  chainById,
  GROUNDWORK_CHAIN_REGISTRY,
  GroundworkChainOffError,
  groundworkChainById,
  groundworkChainBySlug,
  groundworkChainEnabled,
} from './chains';
import { ROBINHOOD_CHAIN_ID } from './constants';
import { parseServerEnv } from './env';

/**
 * Arbitrum One's groundwork (Phase 2, work package D, 2026-12-21): registered beside the chain registry, never in it, and
 * off unless the host says exactly "true".
 */
const BASE_ENV = { DATABASE_URL: 'postgresql://hey:hey@localhost:5432/hey_research' };

describe('Arbitrum One is groundwork, not a registered chain', () => {
  it('is chain 42161 (0xa4b1), eip155:42161, with Blockscout as the explorer a person is linked to', () => {
    const entry = GROUNDWORK_CHAIN_REGISTRY.arbitrum;
    expect(entry.id).toBe(42161);
    expect(`0x${entry.id.toString(16)}`).toBe('0xa4b1');
    expect(entry.caip2).toBe('eip155:42161');
    expect(entry.vm).toBe('evm');
    expect(entry.name).toBe('Arbitrum One');
    expect(entry.explorer).toEqual({ kind: 'blockscout', url: 'https://arbitrum.blockscout.com' });
    expect(entry.bitqueryNetwork).toBeNull();
    expect(entry.discoveryQueries).toEqual([]);
    expect(entry.flag).toBe('HEY_ARBITRUM_ENABLED');
  });

  it('keeps 42161 distinct from Robinhood Chain, Arbitrum Nova and Arbitrum Sepolia', () => {
    expect(new Set([ARBITRUM_ONE_CHAIN_ID, ARBITRUM_NOVA_CHAIN_ID, ARBITRUM_SEPOLIA_CHAIN_ID, ROBINHOOD_CHAIN_ID]).size).toBe(4);
    expect([ARBITRUM_NOVA_CHAIN_ID, ARBITRUM_SEPOLIA_CHAIN_ID]).toEqual([42170, 421614]);
    expect(GROUNDWORK_CHAIN_REGISTRY.arbitrum.neverConfusedWith).toEqual([42170, 421614, 4663]);
    expect(groundworkChainById(42161)?.slug).toBe('arbitrum');
    for (const id of [42170, 421614, 4663, 8453, 1]) expect(groundworkChainById(id), String(id)).toBeUndefined();
    expect(groundworkChainBySlug('Arbitrum')?.id).toBe(42161);
    expect(groundworkChainBySlug('arbitrum-nova')).toBeUndefined();
  });

  it('is in no list every surface reads: CHAIN_SLUGS, CHAIN_REGISTRY, chainById', () => {
    expect(CHAIN_SLUGS as readonly string[]).not.toContain('arbitrum');
    expect(Object.keys(CHAIN_REGISTRY)).not.toContain('arbitrum');
    expect(Object.values(CHAIN_REGISTRY).map((chain) => chain.id)).not.toContain(42161);
    expect(chainById(42161)).toBeUndefined();
  });
});

describe('HEY_ARBITRUM_ENABLED', () => {
  it('is off by default, and on only for exactly "true"', () => {
    expect(parseServerEnv(BASE_ENV).arbitrum.enabled).toBe(false);
    for (const value of ['', 'TRUE', '1', 'on', 'yes', 'false']) expect(parseServerEnv({ ...BASE_ENV, HEY_ARBITRUM_ENABLED: value }).arbitrum.enabled, value).toBe(false);
    expect(parseServerEnv({ ...BASE_ENV, HEY_ARBITRUM_ENABLED: 'true' }).arbitrum.enabled).toBe(true);
  });

  it('opens only the groundwork read: the env still refuses 42161 in HEY_CHAINS_ENABLED and HEY_CHAINS_PUBLIC, flag on or off', () => {
    for (const flag of [undefined, 'true']) {
      const extra = flag ? { HEY_ARBITRUM_ENABLED: flag } : {};
      expect(() => parseServerEnv({ ...BASE_ENV, ...extra, HEY_CHAINS_ENABLED: '4663,42161' })).toThrow(/no registry entry for: 42161/);
      expect(() => parseServerEnv({ ...BASE_ENV, ...extra, HEY_CHAINS_ENABLED: '4663', HEY_CHAINS_PUBLIC: '4663,42161' })).toThrow(/42161/);
    }
  });

  it('gates the groundwork read: off throws before anything is composed, on passes, and only for 42161', () => {
    const off = parseServerEnv(BASE_ENV);
    const on = parseServerEnv({ ...BASE_ENV, HEY_ARBITRUM_ENABLED: 'true', ARBITRUM_RPC_URL: 'https://arbitrum.example.test/rpc' });
    expect(groundworkChainEnabled(off, 42161)).toBe(false);
    expect(groundworkChainEnabled(on, 42161)).toBe(true);
    expect(on.arbitrum.rpcUrl).toBe('https://arbitrum.example.test/rpc');
    expect(() => assertGroundworkChainEnabled(off, 42161)).toThrow(GroundworkChainOffError);
    expect(() => assertGroundworkChainEnabled(off, 42161)).toThrow(/HEY_ARBITRUM_ENABLED/);
    expect(() => assertGroundworkChainEnabled(on, 42161)).not.toThrow();
    for (const id of [42170, 421614, 4663]) {
      expect(groundworkChainEnabled(on, id), String(id)).toBe(false);
      expect(() => assertGroundworkChainEnabled(on, id), String(id)).toThrow(GroundworkChainOffError);
    }
  });
});
