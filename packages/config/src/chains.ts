/**
 * The chains HEY knows (multichain WP1.1, 2026-11-11; CLAUDE.md "Multichain rules (2026-11-11)").
 *
 * Robinhood Chain is HEY's home (D1): every surface's default, and the chain `env.chain` names. The registry below holds
 * each chain's static metadata — its id, slug, name, explorer and the identifiers each market or data provider gives
 * it — and the parsed environment (`env.chains`) holds what a host configures: which chains are enabled, which are
 * public, and each chain's endpoints. `env.chain` stays the typed alias of the home chain's settings, so the readers of
 * `env.chain` are untouched.
 *
 * Phase 1 builds the shape and nothing reads another chain through it: `HEY_CHAINS_ENABLED` and `HEY_CHAINS_PUBLIC`
 * both default to the home chain, and no job, page or answer asks the registry for Base or Ethereum. Their entries are
 * here so the later packages (WP1.4's `chains` table, WP1.10's worker loop) have one place to read; their provider
 * identifiers are re-checked against the providers before a package first reads them (WP2.1). Elysium (99901) is
 * registered since 2026-12-01 (founder: "aku nak tambah elysium network sekali kita track"), tracked dark: neither tracked
 * nor public, and read by nothing until the founder turns it on.
 *
 * This module is pure data and helpers: no environment read, safe for any bundle.
 */
import { ROBINHOOD_CHAIN_ID } from './constants';

export const CHAIN_SLUGS = ['robinhood', 'base', 'ethereum', 'solana', 'elysium', 'bsc', 'algorand'] as const;
export type ChainSlug = (typeof CHAIN_SLUGS)[number];

/** The home chain's slug (D1). Never moves. */
export const HOME_CHAIN_SLUG = 'robinhood' satisfies ChainSlug;

export const BASE_CHAIN_ID = 8453;
export const ETHEREUM_CHAIN_ID = 1;

/**
 * Solana (2026-12-01, founder delegation; CLAUDE.md "Multichain rules", the Solana groundwork). Solana has no EIP-155 id,
 * so HEY keys it internally by **792703809** — the id cross-chain routers use for it, held by no EVM chain on
 * chainid.network (read 2026-11-30) and inside a Postgres `integer`. It is HEY's internal key only (advisor B5): every
 * public surface names Solana by its slug (`solana`) and its CAIP-2 id ({@link SOLANA_CAIP2}), and no v1 field ever emits
 * the integer for a Solana row. Solana is registered but neither tracked nor public, and `HEY_CHAINS_ENABLED` refuses it
 * (an EVM reader must never be handed it) until its own read lanes exist.
 */
export const SOLANA_CHAIN_ID = 792703809;
/** Solana mainnet's CAIP-2 chain id: the genesis hash's first 32 characters, case as the standard writes it. */
export const SOLANA_CAIP2 = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';

/**
 * Elysium (2026-12-01, founder: "aku nak tambah elysium network sekali kita track"; CLAUDE.md "Multichain rules", the
 * Elysium ruling): Kinetiq's Arbitrum Orbit L2 (Nitro/ArbOS, Conduit, AnyTrust), settling to HyperEVM (999), gas HYPE —
 * Robinhood Chain's own stack. Mainnet chain id 99901 (`0x1863d`, read on chain 2026-12-01). Registered for its dark
 * groundwork: neither tracked nor public, and absent from `HEY_CHAINS_ENABLED` until the founder turns it on.
 */
export const ELYSIUM_CHAIN_ID = 99901;

/**
 * BNB Smart Chain (2026-12-01, under the founder's delegation, "buat semua sekali … jangan limitkan"; CLAUDE.md
 * "Multichain rules", the BNB Smart Chain ruling): mainnet chain id **56** exactly (`0x38`, read on chain 2026-12-01) —
 * never opBNB (204), BNB Greenfield or BSC testnet (97), and never inferred from an address that also holds code on
 * another chain (CREATE2 and keyless deployments sit at one address everywhere). Registered for its dark groundwork:
 * neither tracked nor public, absent from `HEY_CHAINS_ENABLED`, every `bsc-*` cap 0, until the founder reads the ruling.
 */
export const BSC_CHAIN_ID = 56;

/**
 * Algorand (2026-12-12, founder: "Tracking Algorand daily ... buat semua sekali"; CLAUDE.md "Multichain rules", the
 * Algorand ruling). Algorand is not EVM: an account is a 58-character base32 address, its "contracts" are applications
 * keyed by an integer app id, and it has no EIP-155 id. HEY keys it internally by **4160**, the id the community chain
 * registry (ethereum-lists/chains, chainid.network, read 2026-12-12) assigns Algorand (`shortName: algo`, `slip44: 283`)
 * and no EVM chain holds — the id Nodely's public endpoints are named after (`mainnet-api.4160.nodely.dev`). It is HEY's
 * internal key only, as Solana's is (advisor B5): every public surface names Algorand by its slug (`algorand`) and its
 * CAIP-2 id ({@link ALGORAND_CAIP2}). Registered tracked dark: neither tracked nor public, every `algorand-*` cap 0, until
 * the founder flips it with `data:chain-stage`.
 */
export const ALGORAND_CHAIN_ID = 4160;
/**
 * Algorand mainnet's CAIP-2 chain id (ChainAgnostic namespaces, `algorand/caip2.md`): the genesis hash re-encoded with the
 * URL-safe base64 alphabet, its first 32 characters. Mainnet's genesis hash is `wGHE2Pwdvd7S12BL5FaOP20EGYesN73ktiC1qzkkit8=`
 * (`/v2/transactions/params` on Nodely's algod, read 2026-12-12), which holds no `+` or `/`.
 */
export const ALGORAND_CAIP2 = 'algorand:wGHE2Pwdvd7S12BL5FaOP20EGYesN73k';

/**
 * The virtual machine a chain runs: every chain before Solana is EVM; Solana is SVM (base58 addresses, programs); Algorand
 * is AVM (base32 addresses, applications keyed by an integer app id; 2026-12-12).
 */
export type ChainVm = 'evm' | 'svm' | 'avm';

/**
 * `solscan`: Solana's explorer a person is linked to (`solscan.io/account/<id>`). `page`: an explorer HEY only links a person
 * to and never reads — Elysium's (`elysium.kinetiq.xyz/explorer`) sits behind a bot checkpoint and serves no API HEY may
 * use, so no Blockscout setting is ever built from it. Every switch over this must handle each kind.
 */
export type ChainExplorerKind = 'blockscout' | 'etherscan' | 'solscan' | 'page';

export type ChainMetadata = {
  readonly id: number;
  readonly slug: ChainSlug;
  readonly name: string;
  /** The chain's virtual machine. An `svm` chain is never read by an EVM reader (`isEvmChain`). */
  readonly vm: ChainVm;
  /** The chain's CAIP-2 id: `eip155:<id>` on an EVM chain; Solana's genesis-hash form. What a public surface names. */
  readonly caip2: string;
  /** The explorer a person is linked to. Which API HEY reads it through is the explorer adapter's (`explorerApiFor`). */
  readonly explorer: { readonly kind: ChainExplorerKind; readonly url: string };
  /** DEX Screener's chain id in its URLs and API. */
  readonly dexscreenerSlug: string;
  /** GeckoTerminal's network id. */
  readonly geckoterminalNetwork: string;
  /** CoinGecko's asset platform id. */
  readonly coingeckoPlatform: string;
  /** DefiLlama's exact chain label. */
  readonly defillamaLabel: string;
  /** Bitquery's EVM network name; null where HEY does not use Bitquery (no Bitquery on a new chain, D12). */
  readonly bitqueryNetwork: string | null;
  /**
   * The market-discovery search terms (`DISCOVER_MARKET_PROJECTS`, the worker's `discoveryQueries`; WP1.10). Empty on a
   * chain whose seeds are ruled otherwise (Base: D6, no token sweep).
   */
  readonly discoveryQueries: readonly string[];
};

/**
 * Static metadata per chain. Robinhood's identifiers are the ones HEY reads today (`RH_DEXSCREENER_CHAIN_SLUG` and
 * `RH_GECKOTERMINAL_NETWORK` default to them, `BITQUERY_NETWORK`, `DEFI_LLAMA_CHAIN`, CoinGecko's `robinhood`).
 */
export const CHAIN_REGISTRY: { readonly [S in ChainSlug]: ChainMetadata & { readonly slug: S } } = {
  robinhood: {
    id: ROBINHOOD_CHAIN_ID,
    slug: 'robinhood',
    vm: 'evm',
    caip2: `eip155:${ROBINHOOD_CHAIN_ID}`,
    name: 'Robinhood Chain',
    explorer: { kind: 'blockscout', url: 'https://robinhoodchain.blockscout.com' },
    dexscreenerSlug: 'robinhood',
    geckoterminalNetwork: 'robinhood',
    coingeckoPlatform: 'robinhood',
    defillamaLabel: 'Robinhood Chain',
    bitqueryNetwork: 'robinhood',
    discoveryQueries: ['robinhood chain', 'robinhood'],
  },
  base: {
    id: BASE_CHAIN_ID,
    slug: 'base',
    vm: 'evm',
    caip2: `eip155:${BASE_CHAIN_ID}`,
    name: 'Base',
    explorer: { kind: 'blockscout', url: 'https://base.blockscout.com' },
    dexscreenerSlug: 'base',
    geckoterminalNetwork: 'base',
    coingeckoPlatform: 'base',
    defillamaLabel: 'Base',
    bitqueryNetwork: null,
    discoveryQueries: [],
  },
  ethereum: {
    id: ETHEREUM_CHAIN_ID,
    slug: 'ethereum',
    vm: 'evm',
    caip2: `eip155:${ETHEREUM_CHAIN_ID}`,
    name: 'Ethereum',
    explorer: { kind: 'blockscout', url: 'https://eth.blockscout.com' },
    dexscreenerSlug: 'ethereum',
    geckoterminalNetwork: 'eth',
    coingeckoPlatform: 'ethereum',
    defillamaLabel: 'Ethereum',
    bitqueryNetwork: null,
    discoveryQueries: [],
  },
  solana: {
    id: SOLANA_CHAIN_ID,
    slug: 'solana',
    vm: 'svm',
    caip2: SOLANA_CAIP2,
    name: 'Solana',
    explorer: { kind: 'solscan', url: 'https://solscan.io' },
    dexscreenerSlug: 'solana',
    geckoterminalNetwork: 'solana',
    coingeckoPlatform: 'solana',
    defillamaLabel: 'Solana',
    // No Bitquery on a new chain (D12), and no token sweep (D6).
    bitqueryNetwork: null,
    discoveryQueries: [],
  },
  bsc: {
    id: BSC_CHAIN_ID,
    slug: 'bsc',
    vm: 'evm',
    caip2: `eip155:${BSC_CHAIN_ID}`,
    name: 'BNB Smart Chain',
    // The link a person follows only (D12 for BSC): no BscScan or Etherscan API, label or scraped page is ever read —
    // Etherscan's BSC tiers below $299 a month are for personal and research use; the explorer role is Sourcify's (and
    // NodeReal's once the founder's key and the provider probe are in).
    explorer: { kind: 'etherscan', url: 'https://bscscan.com' },
    dexscreenerSlug: 'bsc',
    geckoterminalNetwork: 'bsc',
    coingeckoPlatform: 'binance-smart-chain',
    // DefiLlama labels BSC "Binance". Not read until DefiLlama grants written permission.
    defillamaLabel: 'Binance',
    // No Bitquery on a new chain (D12), and no token sweep or launchpad census (D6).
    bitqueryNetwork: null,
    discoveryQueries: [],
  },
  elysium: {
    id: ELYSIUM_CHAIN_ID,
    slug: 'elysium',
    vm: 'evm',
    caip2: `eip155:${ELYSIUM_CHAIN_ID}`,
    name: 'Elysium',
    // Linked for a person only: behind a Vercel bot checkpoint, never read in code (D12 for Elysium).
    explorer: { kind: 'page', url: 'https://elysium.kinetiq.xyz/explorer' },
    dexscreenerSlug: 'elysium',
    geckoterminalNetwork: 'elysium',
    // CoinGecko's `elysium` is Vulcan Forged's chain 1339; Kinetiq's is `elysium-kinetiq` (chain identifier 99901).
    coingeckoPlatform: 'elysium-kinetiq',
    // DefiLlama's protocols carry "Elysium Kinetiq" (its "Elysium Blockchain" is Vulcan Forged's). Not read until DefiLlama
    // grants written permission.
    defillamaLabel: 'Elysium Kinetiq',
    // No Bitquery on a new chain (D12), and no token sweep (D6).
    bitqueryNetwork: null,
    discoveryQueries: [],
  },
  algorand: {
    id: ALGORAND_CHAIN_ID,
    slug: 'algorand',
    vm: 'avm',
    caip2: ALGORAND_CAIP2,
    name: 'Algorand',
    // Linked for a person only (D12 for Algorand): Allo's explorer page (`allo.info/application/<id>`), never read in code.
    explorer: { kind: 'page', url: 'https://allo.info' },
    dexscreenerSlug: 'algorand',
    geckoterminalNetwork: 'algorand',
    coingeckoPlatform: 'algorand',
    // DefiLlama's protocols carry "Algorand" (57 listings on 2026-12-12), read under DefiLlama's 3 Dec answer (internal discovery).
    defillamaLabel: 'Algorand',
    // Bitquery's plan is refused for Algorand ("archive:algorand", 2026-12-12), and there is no token sweep (D6).
    bitqueryNetwork: null,
    discoveryQueries: [],
  },
};

const BY_ID: ReadonlyMap<number, ChainMetadata> = new Map(CHAIN_SLUGS.map((slug) => [CHAIN_REGISTRY[slug].id, CHAIN_REGISTRY[slug]]));

/** A chain's registry entry by its id; undefined for a chain HEY has no entry for. */
export function chainById(id: number): ChainMetadata | undefined {
  return BY_ID.get(id);
}

/**
 * Whether a chain is EVM: every registered chain but Solana, and any chain HEY has no entry for (the home chain a host
 * names with `RH_CHAIN_ID`, a testnet, is EVM). An EVM reader — `eth_*`, Blockscout, `0x` addresses — asks this first.
 */
export function isEvmChain(id: number): boolean {
  return (chainById(id)?.vm ?? 'evm') === 'evm';
}

/**
 * The non-EVM chains whose own read lanes exist, so a host may name them in `HEY_CHAINS_ENABLED` (2026-12-05, founder:
 * "pastikan solana … start track juga"): Solana alone, whose program, site, repository and evidence lanes were built dark
 * on 2026-12-02 and read it through its own adapters, never an EVM reader; and Algorand (2026-12-12, founder "buat semua
 * sekali"), whose app, site, repository and evidence lanes read it through its own Nodely and dRPC adapters
 * (`algorand-node`), never an EVM reader. Any other non-EVM chain is still refused.
 */
export const NON_EVM_CHAINS_WITH_READ_LANES: ReadonlySet<number> = new Set([SOLANA_CHAIN_ID, ALGORAND_CHAIN_ID]);

/** Whether a host may enable a chain: every EVM chain, and a non-EVM chain only once its own read lanes exist. */
export function hostCanReadChain(id: number): boolean {
  return isEvmChain(id) || NON_EVM_CHAINS_WITH_READ_LANES.has(id);
}

/**
 * The non-EVM chains a host may show on public surfaces (`HEY_CHAINS_PUBLIC`): Algorand, public on the website by the
 * founder's ruling of 2026-12-13 ("buat algorand public jugak"), and Solana, by the founder's ruling of 2026-12-14 ("okay
 * buat semua sekali"), each web only — its pages name it by slug and CAIP-2, never by its internal key, and no machine
 * surface reads it (`MACHINE_SURFACE_CHAINS`).
 */
export const NON_EVM_CHAINS_SHOWN: ReadonlySet<number> = new Set([ALGORAND_CHAIN_ID, SOLANA_CHAIN_ID]);

/** Whether a host may show a chain on public surfaces: every EVM chain, and a non-EVM chain only once a ruling shows it. */
export function hostCanShowChain(id: number): boolean {
  return isEvmChain(id) || NON_EVM_CHAINS_SHOWN.has(id);
}

/**
 * A rule asked about a chain it has no ruling for (multichain WP1.8, 2026-11-12). Every rule that decides who is a
 * builder on a chain, who is ranked against whom, or what a market measure means — the chain-evidence rule, the
 * chain-native predicate, the fingerprint markers, the Bitquery adapters — is ruled for Robinhood Chain alone until a
 * founder ruling names another chain (D5 for Base, phase 2). Asking it about another chain is a programming error, and
 * it throws this before any SQL is composed or any request is sent, so an unruled chain can never be read as "no
 * evidence" or "not measured" by accident.
 */
export class ChainNotRuledError extends Error {
  readonly rule: string;
  readonly chainId: number;

  constructor(rule: string, chainId: number) {
    super(`${rule} has no ruling for chain ${chainId}; it is ruled for Robinhood Chain (${ROBINHOOD_CHAIN_ID}) only`);
    this.name = 'ChainNotRuledError';
    this.rule = rule;
    this.chainId = chainId;
  }
}

/** Throws `ChainNotRuledError` unless `chainId` is one of the chains the rule is ruled for. */
export function assertChainRuled(rule: string, chainId: number, ruled: readonly number[] = [ROBINHOOD_CHAIN_ID]): void {
  if (!ruled.includes(chainId)) throw new ChainNotRuledError(rule, chainId);
}

/**
 * The chain a DefiLlama read is about, by the exact label it was asked for (`defillamaLabel`; WP1.7a): the DeFi rows a
 * read writes carry this id. Throws on a label no registered chain carries — a read HEY has no chain for is a
 * programming error, never a guess.
 */
export function chainIdForDefillamaLabel(label: string): number {
  for (const slug of CHAIN_SLUGS) {
    if (CHAIN_REGISTRY[slug].defillamaLabel === label) return CHAIN_REGISTRY[slug].id;
  }
  throw new Error(`no registered chain has the DefiLlama label "${label}"`);
}

/**
 * One chain's configured settings: the shape of `env.chain` (the home chain's), in the same key order, so the home
 * chain's entry and the alias are one object.
 */
export type ChainSettings = {
  chainId: number;
  dexscreenerSlug: string;
  geckoterminalNetwork: string;
  rpcUrl?: string | undefined;
  rpcFallbackUrl?: string | undefined;
  blockscoutBaseUrl?: string | undefined;
  blockscoutApiKey?: string | undefined;
};

/** What the chain helpers read of the parsed environment (`ServerEnv` satisfies it). */
export type ChainsEnv = {
  chain: ChainSettings;
  chains: {
    enabled: readonly number[];
    public: readonly number[];
    settings: { readonly [S in ChainSlug]: ChainSettings };
  };
};

/** The home chain's settings: `env.chain` (D1). */
export function homeChain(env: ChainsEnv): ChainSettings {
  return env.chain;
}

/** The chain ids this host reads, the home chain first. `HEY_CHAINS_ENABLED`, default the home chain alone. */
export function enabledChains(env: ChainsEnv): readonly number[] {
  return env.chains.enabled;
}

/** Whether a chain is shown on public surfaces. `HEY_CHAINS_PUBLIC`, default the home chain alone. */
export function isPublicChain(env: ChainsEnv, id: number): boolean {
  return env.chains.public.includes(id);
}

/**
 * One enabled chain's settings by id (WP1.10): the home chain's are `env.chain` (whatever id the host names, a testnet
 * included); another chain's are its registry slot's. Throws for a chain this host does not read
 * (`HEY_CHAINS_ENABLED`), so no worker builds a configuration for a chain it was not told to read.
 */
export function chainSettingsFor(env: ChainsEnv, chainId: number): ChainSettings {
  if (!env.chains.enabled.includes(chainId)) throw new Error(`chain ${chainId} is not enabled on this host (HEY_CHAINS_ENABLED)`);
  if (chainId === env.chain.chainId) return env.chain;
  for (const slug of CHAIN_SLUGS) {
    if (slug === HOME_CHAIN_SLUG) continue;
    if (env.chains.settings[slug].chainId === chainId) return env.chains.settings[slug];
  }
  throw new Error(`chain ${chainId} has no registry entry`);
}

/**
 * The RPC endpoint each chain's settings name, by chain id; a chain with none configured is absent. The home chain is
 * keyed only under Robinhood Chain's own id, so a host pointing `RH_CHAIN_ID` elsewhere (a testnet) never lends its node
 * to a reader that asks for 4663 or for another registered chain. A reader keeps its own default for an absent chain.
 */
export function configuredRpcUrls(env: ChainsEnv): Record<number, string> {
  const urls: Record<number, string> = {};
  for (const slug of CHAIN_SLUGS) {
    // An EVM node only: Solana's nodes are its own adapter's (`solana-rpc`), never lent to an `eth_*` reader.
    if (slug === HOME_CHAIN_SLUG || CHAIN_REGISTRY[slug].vm !== 'evm') continue;
    const settings = env.chains.settings[slug];
    if (settings.rpcUrl) urls[settings.chainId] = settings.rpcUrl;
  }
  const home = env.chain;
  if (home.chainId === ROBINHOOD_CHAIN_ID && home.rpcUrl) urls[home.chainId] = home.rpcUrl;
  return urls;
}

/*
 * ---------------------------------------------------------------------------------------------------------------------
 * Groundwork chains (Phase 2, work package D, 2026-12-21): a chain HEY has prepared to read and has no ruling for.
 *
 * Arbitrum One is the first. It is deliberately **not** in {@link CHAIN_SLUGS} or {@link CHAIN_REGISTRY}: every list,
 * switcher, sitemap, machine identity, API enum and `HEY_CHAINS_ENABLED` check reads those, so a groundwork chain is
 * absent from all of them by construction, whatever its flag says. `chainById(42161)` stays undefined and the environment
 * refuses 42161 in `HEY_CHAINS_ENABLED` and `HEY_CHAINS_PUBLIC` ("no registry entry"). Only the groundwork's own code — the
 * capability registry, the Arbitrum network check and the local importer — reads the entry below, and it reads nothing on
 * a provider unless `HEY_ARBITRUM_ENABLED` is exactly `true`. Off by default; awaiting a founder ruling (D5, D6, D8, D12 and
 * D17 for Arbitrum One) before any page, list or machine surface may show it.
 * ---------------------------------------------------------------------------------------------------------------------
 */

/**
 * Arbitrum One mainnet: EIP-155 chain id **42161** (`0xa4b1`), Offchain Labs' docs ("RPC endpoints and providers", read
 * 2026-12-21): public RPC `https://arb1.arbitrum.io/rpc` ("no uptime, latency, or rate-limit guarantees"; for development
 * and low-volume reads), explorers `arbiscan.io` and `arbitrum.blockscout.com`. Never Arbitrum Nova (42170), Arbitrum
 * Sepolia (421614) or Robinhood Chain (4663, itself an Arbitrum Orbit chain), and never inferred from an address that
 * holds code on another chain (CREATE2 and keyless deployments sit at one address everywhere).
 */
export const ARBITRUM_ONE_CHAIN_ID = 42161;
/** Arbitrum Nova (AnyTrust), a different chain: never read as Arbitrum One. */
export const ARBITRUM_NOVA_CHAIN_ID = 42170;
/** Arbitrum Sepolia, Arbitrum's testnet: never read as Arbitrum One. */
export const ARBITRUM_SEPOLIA_CHAIN_ID = 421614;

export const GROUNDWORK_CHAIN_SLUGS = ['arbitrum'] as const;
export type GroundworkChainSlug = (typeof GROUNDWORK_CHAIN_SLUGS)[number];

/** A groundwork chain's static metadata: the registry's shape, its own slug type, and the flag that opens its reads. */
export type GroundworkChainMetadata = Omit<ChainMetadata, 'slug'> & {
  readonly slug: GroundworkChainSlug;
  /** The host variable that must be exactly `true` before any of the chain's groundwork reads a provider. */
  readonly flag: string;
  /** The chain ids a reader must never take for this one (sibling chains and testnets of the same family). */
  readonly neverConfusedWith: readonly number[];
};

export const GROUNDWORK_CHAIN_REGISTRY: { readonly [S in GroundworkChainSlug]: GroundworkChainMetadata & { readonly slug: S } } = {
  arbitrum: {
    id: ARBITRUM_ONE_CHAIN_ID,
    slug: 'arbitrum',
    vm: 'evm',
    caip2: `eip155:${ARBITRUM_ONE_CHAIN_ID}`,
    name: 'Arbitrum One',
    // Blockscout's instance, named by Arbitrum's docs beside Arbiscan. Linked for a person; read only through the keyed
    // Blockscout API (`api.blockscout.com/42161/…`), never Arbiscan's API (Etherscan's free tiers are for personal use).
    explorer: { kind: 'blockscout', url: 'https://arbitrum.blockscout.com' },
    dexscreenerSlug: 'arbitrum',
    geckoterminalNetwork: 'arbitrum',
    coingeckoPlatform: 'arbitrum-one',
    defillamaLabel: 'Arbitrum',
    // No Bitquery on a new chain (D12), and no token sweep (D6).
    bitqueryNetwork: null,
    discoveryQueries: [],
    flag: 'HEY_ARBITRUM_ENABLED',
    neverConfusedWith: [ARBITRUM_NOVA_CHAIN_ID, ARBITRUM_SEPOLIA_CHAIN_ID, ROBINHOOD_CHAIN_ID],
  },
};

const GROUNDWORK_BY_ID: ReadonlyMap<number, GroundworkChainMetadata> = new Map(GROUNDWORK_CHAIN_SLUGS.map((slug) => [GROUNDWORK_CHAIN_REGISTRY[slug].id, GROUNDWORK_CHAIN_REGISTRY[slug]]));

/** A groundwork chain's entry by id; undefined for every registered chain and every chain HEY has no groundwork for. */
export function groundworkChainById(id: number): GroundworkChainMetadata | undefined {
  return GROUNDWORK_BY_ID.get(id);
}

/** A groundwork chain's entry by its slug (case-insensitive); undefined otherwise. */
export function groundworkChainBySlug(slug: string): GroundworkChainMetadata | undefined {
  const lowered = slug.trim().toLowerCase();
  return (GROUNDWORK_CHAIN_SLUGS as readonly string[]).includes(lowered) ? GROUNDWORK_CHAIN_REGISTRY[lowered as GroundworkChainSlug] : undefined;
}

/** What the groundwork reads of the parsed environment (`ServerEnv` satisfies it). */
export type GroundworkEnv = { arbitrum: { enabled: boolean } };

/** Whether a groundwork chain's reads are switched on on this host: Arbitrum One only when `HEY_ARBITRUM_ENABLED=true`. */
export function groundworkChainEnabled(env: GroundworkEnv, id: number): boolean {
  if (id === ARBITRUM_ONE_CHAIN_ID) return env.arbitrum.enabled === true;
  return false;
}

/**
 * Thrown when groundwork code is asked to read a chain whose flag is off: a programming or operator error, raised before any
 * request is composed, so a switched-off chain is never read as "none found".
 */
export class GroundworkChainOffError extends Error {
  readonly chainId: number;
  readonly flag: string;

  constructor(chainId: number) {
    const entry = groundworkChainById(chainId);
    const flag = entry?.flag ?? 'no flag';
    super(`${entry?.name ?? `chain ${chainId}`} (${chainId}) is groundwork and switched off on this host (${flag} is not "true")`);
    this.name = 'GroundworkChainOffError';
    this.chainId = chainId;
    this.flag = flag;
  }
}

/** Throws {@link GroundworkChainOffError} unless `chainId` is a groundwork chain this host has switched on. */
export function assertGroundworkChainEnabled(env: GroundworkEnv, chainId: number): void {
  if (!groundworkChainById(chainId) || !groundworkChainEnabled(env, chainId)) throw new GroundworkChainOffError(chainId);
}
