import { describe, expect, it } from 'vitest';

import { CHAIN_REGISTRY, CHAIN_SLUGS, chainById, chainIdForDefillamaLabel, chainSettingsFor, configuredRpcUrls, enabledChains, homeChain, hostCanReadChain, hostCanShowChain, isEvmChain, isPublicChain, NON_EVM_CHAINS_SHOWN, NON_EVM_CHAINS_WITH_READ_LANES } from './chains';
import { ROBINHOOD_CHAIN_ID } from './constants';
import { homeChainIdFromRawEnv, parseServerEnv, safeParseServerEnv } from './env';

/** The chain registry and per-chain settings (multichain WP1.1, 2026-11-11). */
const MINIMAL = { DATABASE_URL: 'postgresql://hey:hey@localhost:5432/hey_research' };

describe('the chain registry', () => {
  it('holds Robinhood Chain as home, and Base, Ethereum, Solana, Elysium, BSC, Algorand and Arbitrum One, each under its own id and slug', () => {
    expect(CHAIN_SLUGS).toEqual(['robinhood', 'base', 'ethereum', 'solana', 'elysium', 'bsc', 'algorand', 'arbitrum']);
    expect(CHAIN_SLUGS.map((slug) => [slug, CHAIN_REGISTRY[slug].id, CHAIN_REGISTRY[slug].slug])).toEqual([
      ['robinhood', ROBINHOOD_CHAIN_ID, 'robinhood'],
      ['base', 8453, 'base'],
      ['ethereum', 1, 'ethereum'],
      ['solana', 792703809, 'solana'],
      ['elysium', 99901, 'elysium'],
      ['bsc', 56, 'bsc'],
      ['algorand', 4160, 'algorand'],
      ['arbitrum', 42161, 'arbitrum'],
    ]);
    // Chain 56 exactly: never opBNB (204) or the BSC testnet (97).
    expect(chainById(56)?.name).toBe('BNB Smart Chain');
    expect(chainById(204)).toBeUndefined();
    expect(chainById(97)).toBeUndefined();
    expect(chainById(4663)?.slug).toBe('robinhood');
    expect(chainById(8453)?.name).toBe('Base');
    expect(chainById(99901)?.name).toBe('Elysium');
    expect(chainById(999_999)).toBeUndefined();
  });

  it('names Robinhood Chain with the identifiers HEY reads today, and no Bitquery network on a new chain (D12)', () => {
    const home = CHAIN_REGISTRY.robinhood;
    expect([home.dexscreenerSlug, home.geckoterminalNetwork, home.coingeckoPlatform, home.defillamaLabel, home.bitqueryNetwork]).toEqual([
      'robinhood',
      'robinhood',
      'robinhood',
      'Robinhood Chain',
      'robinhood',
    ]);
    expect(CHAIN_REGISTRY.base.bitqueryNetwork).toBeNull();
    expect(CHAIN_REGISTRY.ethereum.bitqueryNetwork).toBeNull();
  });

  it('names the chain a DefiLlama read is about by its exact label, and refuses any other (WP1.7a)', () => {
    expect(chainIdForDefillamaLabel('Robinhood Chain')).toBe(ROBINHOOD_CHAIN_ID);
    expect(chainIdForDefillamaLabel('Base')).toBe(8453);
    expect(chainIdForDefillamaLabel('Ethereum')).toBe(1);
    expect(() => chainIdForDefillamaLabel('robinhood chain')).toThrow(/no registered chain/);
    expect(() => chainIdForDefillamaLabel('Elysium')).toThrow(/no registered chain/);
    expect(chainIdForDefillamaLabel('Algorand')).toBe(4160);
  });

  it('registers Algorand as an AVM chain under its internal key 4160, named publicly by slug and CAIP-2 (2026-12-12)', () => {
    expect(CHAIN_REGISTRY.algorand).toMatchObject({
      id: 4160,
      vm: 'avm',
      caip2: 'algorand:wGHE2Pwdvd7S12BL5FaOP20EGYesN73k',
      name: 'Algorand',
      defillamaLabel: 'Algorand',
      bitqueryNetwork: null,
      explorer: { kind: 'page', url: 'https://allo.info' },
    });
    // CAIP-2's Algorand namespace: the genesis hash, URL-safe base64, its first 32 characters.
    const genesis = 'wGHE2Pwdvd7S12BL5FaOP20EGYesN73ktiC1qzkkit8=';
    expect(`algorand:${Buffer.from(genesis, 'base64').toString('base64url').slice(0, 32)}`).toBe(CHAIN_REGISTRY.algorand.caip2);
    expect(isEvmChain(4160)).toBe(false);
    // The key is no other registered chain's.
    expect(CHAIN_SLUGS.filter((slug) => CHAIN_REGISTRY[slug].id === 4160)).toEqual(['algorand']);
  });
});

describe('env.chains', () => {
  it('with no new variable set, enables and shows the home chain alone', () => {
    const env = parseServerEnv(MINIMAL);
    expect(enabledChains(env)).toEqual([4663]);
    expect(env.chains.public).toEqual([4663]);
    expect(isPublicChain(env, 4663)).toBe(true);
    expect(isPublicChain(env, 8453)).toBe(false);
  });

  it('keeps env.chain as the home alias: the same object as the home chain settings', () => {
    const env = parseServerEnv({ ...MINIMAL, RH_RPC_URL: 'https://rpc.example' });
    expect(env.chains.settings.robinhood).toBe(env.chain);
    expect(homeChain(env)).toBe(env.chain);
  });

  it('gives other chains their registry id and identifiers, their own nodes and the one shared Blockscout key', () => {
    const env = parseServerEnv({ ...MINIMAL, BASE_RPC_URL: 'https://base.example', ETH_RPC_FALLBACK_URL: 'https://eth.example', RH_BLOCKSCOUT_API_KEY: 'proapi_k' });
    expect(env.chains.settings.base).toEqual({
      chainId: 8453,
      dexscreenerSlug: 'base',
      geckoterminalNetwork: 'base',
      rpcUrl: 'https://base.example',
      rpcFallbackUrl: undefined,
      blockscoutBaseUrl: 'https://base.blockscout.com',
      blockscoutApiKey: 'proapi_k',
    });
    expect(env.chains.settings.ethereum.rpcFallbackUrl).toBe('https://eth.example');
    expect(env.chains.settings.ethereum.geckoterminalNetwork).toBe('eth');
  });

  it('gives Elysium its registry identifiers, its own nodes and no Blockscout setting or key (its explorer is never read)', () => {
    const env = parseServerEnv({ ...MINIMAL, ELYSIUM_RPC_URL: 'https://ely.example', RH_BLOCKSCOUT_API_KEY: 'proapi_k' });
    expect(env.chains.settings.elysium).toEqual({
      chainId: 99901,
      dexscreenerSlug: 'elysium',
      geckoterminalNetwork: 'elysium',
      rpcUrl: 'https://ely.example',
      rpcFallbackUrl: undefined,
      blockscoutBaseUrl: undefined,
      blockscoutApiKey: undefined,
    });
    expect(CHAIN_REGISTRY.elysium).toMatchObject({ vm: 'evm', caip2: 'eip155:99901', coingeckoPlatform: 'elysium-kinetiq', defillamaLabel: 'Elysium Kinetiq', bitqueryNetwork: null, explorer: { kind: 'page' } });
    // Dark: never enabled or public by default.
    expect(env.chains.enabled).toEqual([4663]);
    expect(env.chains.public).toEqual([4663]);
  });

  it('gives BSC its registry identifiers, its own nodes and no Blockscout setting or key (BscScan is a link, never read)', () => {
    const env = parseServerEnv({ ...MINIMAL, BSC_RPC_URL: 'https://bsc.example', RH_BLOCKSCOUT_API_KEY: 'proapi_k', HEY_NODEREAL_API_KEY: 'nodereal-test' });
    expect(env.chains.settings.bsc).toEqual({
      chainId: 56,
      dexscreenerSlug: 'bsc',
      geckoterminalNetwork: 'bsc',
      rpcUrl: 'https://bsc.example',
      rpcFallbackUrl: undefined,
      blockscoutBaseUrl: undefined,
      blockscoutApiKey: undefined,
    });
    expect(env.nodereal.apiKey).toBe('nodereal-test');
    expect(CHAIN_REGISTRY.bsc).toMatchObject({ vm: 'evm', caip2: 'eip155:56', coingeckoPlatform: 'binance-smart-chain', defillamaLabel: 'Binance', bitqueryNetwork: null, explorer: { kind: 'etherscan', url: 'https://bscscan.com' } });
    // Dark: never enabled or public by default.
    expect(env.chains.enabled).toEqual([4663]);
    expect(env.chains.public).toEqual([4663]);
  });

  it('gives Solana its registry identifiers and no node: no EVM RPC or Blockscout setting, and never an RPC URL lent', () => {
    const env = parseServerEnv({ ...MINIMAL, HEY_HELIUS_API_KEY: 'helius-test' });
    expect(env.chains.settings.solana).toEqual({
      chainId: 792703809,
      dexscreenerSlug: 'solana',
      geckoterminalNetwork: 'solana',
      rpcUrl: undefined,
      rpcFallbackUrl: undefined,
      blockscoutBaseUrl: undefined,
      blockscoutApiKey: undefined,
    });
    expect(env.solana.heliusApiKey).toBe('helius-test');
    expect(configuredRpcUrls(env)[792703809]).toBeUndefined();
  });

  it('gives Algorand its registry identifiers and no node, and a host may enable it hidden (2026-12-12)', () => {
    const env = parseServerEnv({ ...MINIMAL, HEY_CHAINS_ENABLED: '4663,4160' });
    expect(env.chains.settings.algorand).toEqual({
      chainId: 4160,
      dexscreenerSlug: 'algorand',
      geckoterminalNetwork: 'algorand',
      rpcUrl: undefined,
      rpcFallbackUrl: undefined,
      blockscoutBaseUrl: undefined,
      blockscoutApiKey: undefined,
    });
    expect(env.chains.enabled).toEqual([4663, 4160]);
    expect(env.chains.public).toEqual([4663]);
    expect(chainSettingsFor(env, 4160)).toEqual(env.chains.settings.algorand);
    expect(configuredRpcUrls(env)[4160]).toBeUndefined();
  });

  it('enables Solana, hidden, since 2026-12-05: its own read lanes exist, its node is its own adapter’s, never an EVM URL', () => {
    const env = parseServerEnv({ ...MINIMAL, HEY_CHAINS_ENABLED: '4663,792703809', HEY_HELIUS_API_KEY: 'helius-test' });
    expect(env.chains.enabled).toEqual([4663, 792703809]);
    expect(env.chains.public).toEqual([4663]);
    expect(chainSettingsFor(env, 792703809)).toEqual(env.chains.settings.solana);
    expect(configuredRpcUrls(env)[792703809]).toBeUndefined();
    // Every chain beside it at once, as the host will name them.
    expect(parseServerEnv({ ...MINIMAL, HEY_CHAINS_ENABLED: '4663,8453,1,56,99901,792703809', HEY_CHAINS_PUBLIC: '4663,8453' }).chains.enabled).toEqual([4663, 8453, 1, 56, 99901, 792703809]);
  });

  it('lets a host read a non-EVM chain only once its own read lanes exist: Solana and Algorand yes, any other no', () => {
    expect([...NON_EVM_CHAINS_WITH_READ_LANES]).toEqual([792703809, 4160]);
    expect(hostCanReadChain(792703809)).toBe(true);
    expect(hostCanReadChain(4160)).toBe(true);
    for (const id of [4663, 8453, 1, 56, 99901]) expect(hostCanReadChain(id), String(id)).toBe(true);
    // Every registered non-EVM chain is either Solana or refused: a new one needs its own lanes and an entry above.
    for (const slug of CHAIN_SLUGS) {
      const id = CHAIN_REGISTRY[slug].id;
      if (!isEvmChain(id)) expect(hostCanReadChain(id), slug).toBe(NON_EVM_CHAINS_WITH_READ_LANES.has(id));
    }
  });

  it('lets a host show Algorand (founder 2026-12-13) and Solana (founder 2026-12-14), each web only, and no other non-EVM chain', () => {
    expect([...NON_EVM_CHAINS_SHOWN]).toEqual([4160, 792703809]);
    expect(hostCanShowChain(4160)).toBe(true);
    expect(hostCanShowChain(792703809)).toBe(true);
    for (const id of [4663, 8453, 1, 56, 99901]) expect(hostCanShowChain(id), String(id)).toBe(true);
    // Every registered non-EVM chain a host may show is one a ruling named: a new one needs its own web ruling.
    for (const slug of CHAIN_SLUGS) {
      const id = CHAIN_REGISTRY[slug].id;
      if (!isEvmChain(id)) expect(hostCanShowChain(id), slug).toBe(NON_EVM_CHAINS_SHOWN.has(id));
    }
    const env = parseServerEnv({ ...MINIMAL, HEY_CHAINS_ENABLED: '4663,8453,1,56,99901,792703809,4160', HEY_CHAINS_PUBLIC: '4663,8453,1,56,99901,4160,792703809' });
    expect(env.chains.public).toEqual([4663, 8453, 1, 56, 99901, 4160, 792703809]);
    expect(isPublicChain(env, 4160)).toBe(true);
    expect(isPublicChain(env, 792703809)).toBe(true);
    const algorandOnly = parseServerEnv({ ...MINIMAL, HEY_CHAINS_ENABLED: '4663,792703809,4160', HEY_CHAINS_PUBLIC: '4663,4160' });
    expect(isPublicChain(algorandOnly, 792703809)).toBe(false);
  });

  it('accepts a list with spaces and duplicates, home first', () => {
    const env = parseServerEnv({ ...MINIMAL, HEY_CHAINS_ENABLED: ' 8453 , 4663,8453', HEY_CHAINS_PUBLIC: '4663' });
    expect(env.chains.enabled).toEqual([4663, 8453]);
    expect(env.chains.public).toEqual([4663]);
  });

  it('defaults to the home chain a host names with RH_CHAIN_ID', () => {
    const env = parseServerEnv({ ...MINIMAL, RH_CHAIN_ID: '46630' });
    expect(env.chains.enabled).toEqual([46630]);
    expect(env.chain.chainId).toBe(46630);
  });

  it.each([
    [{ HEY_CHAINS_ENABLED: '4663,999999' }, 'HEY_CHAINS_ENABLED'],
    [{ ELYSIUM_RPC_URL: 'not a url' }, 'ELYSIUM_RPC_URL'],
    [{ HEY_CHAINS_ENABLED: 'base' }, 'HEY_CHAINS_ENABLED'],
    [{ HEY_CHAINS_ENABLED: '4663,' }, 'HEY_CHAINS_ENABLED'],
    [{ HEY_CHAINS_PUBLIC: '4663,8453' }, 'HEY_CHAINS_PUBLIC'],
    [{ HEY_CHAINS_ENABLED: '4663,8453', HEY_CHAINS_PUBLIC: '8453' }, 'HEY_CHAINS_PUBLIC'],
    [{ BASE_RPC_URL: 'not a url' }, 'BASE_RPC_URL'],
    [{ ETH_RPC_URL: 'not a url' }, 'ETH_RPC_URL'],
    // Solana is shown on the website since 2026-12-14, but only once enabled.
    [{ HEY_CHAINS_ENABLED: '4663', HEY_CHAINS_PUBLIC: '4663,792703809' }, 'HEY_CHAINS_PUBLIC'],
    // Algorand is shown on the website since 2026-12-13, but only once enabled.
    [{ HEY_CHAINS_ENABLED: '4663', HEY_CHAINS_PUBLIC: '4663,4160' }, 'HEY_CHAINS_PUBLIC'],
  ])('refuses %o at boot, naming %s', (raw, variable) => {
    const result = safeParseServerEnv({ ...MINIMAL, ...raw });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.variables).toEqual([variable]);
  });

  it('refuses a list that leaves the home chain out, and the home chain shown but not read', () => {
    const result = safeParseServerEnv({ ...MINIMAL, HEY_CHAINS_ENABLED: '8453' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.variables).toEqual(['HEY_CHAINS_ENABLED', 'HEY_CHAINS_PUBLIC']);
      expect(result.issues[0]).toContain('must include the home chain (4663)');
    }
  });
});

describe('homeChainIdFromRawEnv', () => {
  it('reads RH_CHAIN_ID by the parser rule, Robinhood Chain when unset, empty or unreadable', () => {
    expect(homeChainIdFromRawEnv({})).toBe(4663);
    expect(homeChainIdFromRawEnv({ RH_CHAIN_ID: '' })).toBe(4663);
    expect(homeChainIdFromRawEnv({ RH_CHAIN_ID: '46630' })).toBe(46630);
    expect(homeChainIdFromRawEnv({ RH_CHAIN_ID: 'abc' })).toBe(4663);
    expect(homeChainIdFromRawEnv({ RH_CHAIN_ID: ' 4663 ' })).toBe(parseServerEnv({ ...MINIMAL, RH_CHAIN_ID: ' 4663 ' }).chain.chainId);
  });
});

describe('configuredRpcUrls', () => {
  it('names no node for a chain with none configured, so each reader keeps its own default', () => {
    expect(configuredRpcUrls(parseServerEnv(MINIMAL))).toEqual({});
  });

  it('keys the home node under 4663 only, and the other chains under their own ids', () => {
    const env = parseServerEnv({ ...MINIMAL, RH_RPC_URL: 'https://rh.example', BASE_RPC_URL: 'https://base.example', ETH_RPC_URL: 'https://eth.example' });
    expect(configuredRpcUrls(env)).toEqual({ 4663: 'https://rh.example', 8453: 'https://base.example', 1: 'https://eth.example' });
    // A host pointed at another chain (a testnet) never lends its node to a 4663 reader, as before.
    expect(configuredRpcUrls(parseServerEnv({ ...MINIMAL, RH_CHAIN_ID: '46630', RH_RPC_URL: 'https://rh.example' }))).toEqual({});
  });
});
