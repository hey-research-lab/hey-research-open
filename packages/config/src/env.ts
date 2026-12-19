import { z } from 'zod';

import { CHAIN_REGISTRY, chainById, hostCanReadChain, hostCanShowChain, type ChainSettings } from './chains';
import { ROBINHOOD_CHAIN_ID } from './constants';
import { isNearMainnetAccountId } from './near-account';
import { isUrl, URL_MESSAGE, zod3Issues, ZOD_MESSAGES } from './zod-messages';

const DEFAULT_APP_URL = 'http://localhost:3000';
const DEFAULT_DEXSCREENER_BASE_URL = 'https://api.dexscreener.com';
const DEFAULT_GECKOTERMINAL_BASE_URL = 'https://api.geckoterminal.com/api/v2';
const DEFAULT_WORKER_HEARTBEAT_MS = 60_000;
const DEFAULT_WORKER_POLL_INTERVAL_MS = 5_000;
/**
 * Jobs run at once, and jobs claimed per tick (2026-09-06).
 *
 * Sequential execution capped the runner at its claim size over the poll
 * interval — sixty jobs a minute — and production sat exactly there with 401
 * due. Six lanes against a pool of ten; see `DEFAULT_JOB_CONCURRENCY`.
 */
const DEFAULT_JOB_CONCURRENCY = 6;
const DEFAULT_JOB_CLAIM_LIMIT = 24;
/** PRD V4 section 35: new market discovery every 5-10 minutes. */
const DEFAULT_DISCOVERY_INTERVAL_MS = 10 * 60_000;
/** M13: opening price of one research request, in whole HEY. */
const DEFAULT_REQUEST_RESEARCH_HEY = 1000;

/**
 * Raw `.env` values arrive as strings or `undefined`, and an empty string means
 * "not set". Every field schema below therefore accepts a raw value and coerces
 * inside the schema, so `safeParse` reports all problems at once with paths.
 */
const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value === '' ? undefined : value));

/** An unset variable read as null, the value a nullable setting defaults to. */
const nullWhenAbsent = (value: string | undefined): string | null => value ?? null;

const optionalUrl = optionalString.pipe(z.string().refine(isUrl, URL_MESSAGE).optional());

const requiredUrlWithDefault = (fallback: string) =>
  optionalString.transform((value) => value ?? fallback).pipe(z.string().refine(isUrl, URL_MESSAGE));

const numberWithDefault = (fallback: number) =>
  optionalString
    .transform((value) => (value === undefined ? fallback : Number(value)))
    .pipe(z.number().finite());

/** A comma-separated list of chain ids (`4663` or `4663,8453`); undefined when unset, so the home chain is the default. */
const chainIdList = optionalString.pipe(
  z
    .string()
    .regex(/^\s*\d+\s*(,\s*\d+\s*)*$/, 'must be comma-separated chain ids, e.g. 4663 or 4663,8453')
    .transform((value) => [...new Set(value.split(',').map((id) => Number(id.trim())))])
    .optional(),
);

/** The model providers HEY can call (2026-09-27): `disabled`, or the one wired adapter. */
export const AI_PROVIDERS = ['disabled', 'anthropic', 'raeto'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

/** Resend issues API keys prefixed `re_`; anything else is a paste of the wrong secret. */
const RESEND_KEY_PATTERN = /^re_[A-Za-z0-9_-]{8,}$/;
/** A Bot API token: the bot's numeric id, a colon, and its key (docs/TELEGRAM.md). */
const TELEGRAM_BOT_TOKEN_PATTERN = /^\d{6,}:[A-Za-z0-9_-]{20,}$/;
/** Telegram accepts 1-256 of these characters as `secret_token`; HEY asks for at least 16. */
const TELEGRAM_WEBHOOK_SECRET_PATTERN = /^[A-Za-z0-9_-]{16,256}$/;
/** A bot username: 5-32 characters, ending in "bot". */
const TELEGRAM_BOT_USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{1,28}[Bb][Oo][Tt]$/;
/** The Mini App's short name, as BotFather's /newapp asks for it (2026-10-06): Latin letters, digits and underscores, 3-30 characters. */
const TELEGRAM_MINIAPP_SHORT_NAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;
/** A channel's chat id as Telegram numbers it (`-100…` for a channel or supergroup); never a `@username`, which the bot's client does not address. */
const TELEGRAM_CHANNEL_ID_PATTERN = /^-?\d{1,20}$/;

/**
 * `Name <local@domain>` — the display name is required, so no message ever
 * arrives as a bare address with no idea who sent it.
 */
const MAIL_FROM_PATTERN = /^[^<>@]{1,64}<[^\s<>@]{1,64}@[^\s<>@.]+(?:\.[^\s<>@.]+)+>$/;

/** A checksummed or lowercase 20-byte EVM address; anything else is refused. */
const evmAddress = z
  .string()
  .regex(/^0x[a-fA-F0-9]{40}$/, 'expected a 0x-prefixed 20-byte address');

/**
 * Server-side environment contract.
 *
 * Rules encoded here:
 * - no paid API key is required for local development (PRD V4 section 54);
 * - AI is disabled by default and must never be required (CLAUDE.md cost rules 13-15);
 * - Redis is intentionally absent from the schema (architecture rule 11).
 */
const PEM_BLOCK = /^-----BEGIN (?:RSA )?PRIVATE KEY-----\n[A-Za-z0-9+/=\n]+\n-----END (?:RSA )?PRIVATE KEY-----\n?$/;

/**
 * The GitHub App's private key as one PEM block (2026-10-05). An env file
 * holds one line, so the key may arrive as the PEM with its newlines escaped
 * (`\n`), or as the whole PEM base64-encoded — what HEY's setup page prints.
 * Anything that is not a private-key PEM after either reading is refused.
 */
export function normaliseGithubAppPrivateKey(raw: string): string | undefined {
  const trimmed = raw.trim();
  const candidates = [trimmed.replace(/\\n/g, '\n').replace(/\r\n/g, '\n')];
  if (/^[A-Za-z0-9+/=]+$/.test(trimmed)) {
    try {
      candidates.push(atob(trimmed).replace(/\r\n/g, '\n').trim());
    } catch {
      // Not base64: the PEM reading above is the only one.
    }
  }
  for (const candidate of candidates) {
    const pem = `${candidate.trim()}\n`;
    if (PEM_BLOCK.test(pem)) return pem;
  }
  return undefined;
}

/** `RH_CHAIN_ID`: the home chain's id, Robinhood Chain unless a host names another (a testnet). */
const homeChainIdSchema = numberWithDefault(ROBINHOOD_CHAIN_ID).pipe(z.number().int().positive());

/** Signing secrets shorter than this are refused in production; `openssl rand -hex 32` gives 64. */
export const MIN_SESSION_SECRET_LENGTH = 32;

/**
 * A Base builder code as Base documents it (docs.base.org/specifications/builder-codes/for-app-developers, read
 * 2026-11-16): Base Dashboard gives `bc_` and a random string, its one example `bc_b7k3p9da`. ASCII with no comma, so
 * it is one ERC-8021 schema-0 code. Never tidied: the suffix carries its exact bytes.
 */
export const BASE_BUILDER_CODE_PATTERN = /^bc_[a-z0-9]{8}$/;

export const serverEnvSchema = z
  .object({
    nodeEnv: optionalString.pipe(
      z.enum(['development', 'test', 'production']).prefault('development'),
    ),
    appUrl: requiredUrlWithDefault(DEFAULT_APP_URL),
    /**
     * Where the published part of HEY's source lives (2026-09-11). Optional:
     * the developers page shows the clone URL when it is set and says the
     * repository is on its way when it is not.
     */
    publicRepoUrl: optionalUrl,
    /**
     * The legal entity behind HEY, as `/about` states it (outsider audit,
     * 2026-10-02). Free text the founder sets ("<name>, registered in
     * <place>"); null means not stated, and `/about` then omits the line
     * entirely — never a placeholder. No person is ever named on the site.
     */
    legalEntity: optionalString.transform((value) => value ?? null),
    // Roles (MODERATOR, ADMIN) live on the users table and are granted with
    // `pnpm data:grant-role`; there is no email allowlist (removed 2026-09-04).
    /**
     * Git commit the running image was built from, set by the image build
     * (`HEY_BUILD_SHA`). Reported by `/api/health` so a deploy can be verified
     * from outside; absent in local development.
     */
    buildSha: optionalString.transform((value) =>
      value && /^[0-9a-f]{7,40}$/i.test(value) ? value.toLowerCase() : undefined,
    ),

    databaseUrl: optionalString.pipe(
      z
        .string({
          error: (issue) =>
            issue.input === undefined
              ? 'DATABASE_URL is required. Copy .env.example to .env and run `pnpm db:up`.'
              : undefined,
        })
        .min(1),
    ),
    /**
     * Per-process `statement_timeout` for the shared pool, in milliseconds
     * (audit fix, 2026-09-10). Nothing cancelled a runaway query before: the
     * web sets a short one, the worker a long one for the nightly sweeps. Zero
     * or unset means no timeout, which is what a migration or a one-off script
     * should run with.
     */
    databaseStatementTimeoutMs: numberWithDefault(0).pipe(z.number().int().min(0)),
    /**
     * How long a request waits for a connection from the shared pool, in
     * milliseconds (2026-10-22, performance PERF-5). Zero or unset waits for
     * ever, which the worker's long jobs and a script want. The web sets one:
     * with ten connections and an unbounded queue, a burst behind slow reads
     * left requests waiting with no deadline, so the container looked hung to
     * the proxy instead of answering. Past it the read fails with
     * node-postgres's "timeout exceeded when trying to connect", which every
     * route handler answers as a 503 with Retry-After (`isTransientDatabaseError`).
     */
    databasePoolAcquireTimeoutMs: numberWithDefault(0).pipe(z.number().int().min(0)),

    chain: z.object({
      chainId: homeChainIdSchema,
      /**
       * Provider-specific slugs for the same chain; configuration, not hardcoded.
       * Both DEX Screener and GeckoTerminal identify Robinhood Chain as `robinhood`,
       * verified against their live network listings.
       */
      dexscreenerSlug: optionalString.transform((value) => value ?? 'robinhood').pipe(z.string()),
      geckoterminalNetwork: optionalString
        .transform((value) => value ?? 'robinhood')
        .pipe(z.string()),
      rpcUrl: optionalUrl,
      rpcFallbackUrl: optionalUrl,
      blockscoutBaseUrl: optionalUrl,
      /**
       * A Blockscout PRO API key (2026-09-12). When set, explorer reads go to
       * api.blockscout.com with `chain_id` and `apikey`; the instance URL above
       * keeps serving explorer links. The instance's own API sits behind a bot
       * challenge for non-browser clients, so without a key those reads degrade.
       */
      blockscoutApiKey: optionalString,
    }),

    /**
     * The chains this host knows (multichain WP1.1, 2026-11-11; `chains.ts`). Parsed here from the raw variables; the
     * schema's last step fills in the defaults and each chain's settings (`withChainSettings`), with Robinhood's being
     * `chain` above — the same object, so `env.chain` stays the home alias.
     *
     *  - HEY_CHAINS_ENABLED: comma-separated chain ids this host reads. Default: the home chain alone.
     *  - HEY_CHAINS_PUBLIC: comma-separated chain ids public surfaces show; each must be enabled. Default: the home chain.
     *  - BASE_RPC_URL, BASE_RPC_FALLBACK_URL, ETH_RPC_URL, ETH_RPC_FALLBACK_URL: those chains' nodes. Unset, each reader
     *    keeps its own default (the ERC-8004 reads keep their public nodes). Blockscout is one shared key.
     *  - ELYSIUM_RPC_URL, ELYSIUM_RPC_FALLBACK_URL (2026-12-01, the Elysium groundwork): Elysium's two nodes. Unset, its
     *    reads keep their keyless defaults (dRPC's public endpoint first, Kinetiq's public RPC second). Production names
     *    Alchemy first (its key in the URL's path, printed as the host only) and dRPC second: the D15 choice, recorded
     *    2026-12-03 (authority `elysium_alchemy_rpc`), read under the same keys and pace window. No Blockscout
     *    setting: no Blockscout serves 99901, and Elysium's explorer is never read.
     *  - BSC_RPC_URL, BSC_RPC_FALLBACK_URL (2026-12-01, the BNB Smart Chain groundwork): BSC's two nodes. Unset, its reads
     *    keep their keyless defaults (BNB Chain's own `bsc-dataseed.bnbchain.org` first, `bsc-dataseed1.defibit.io`
     *    second). A NodeReal URL named here is passed over by BSC's readers (`bscRpcUrls`) until NodeReal's own adapter
     *    meters it in compute units (advisor A1, A2).
     *    No Blockscout setting: Blockscout does not serve chain 56, and BscScan is a link a person follows, never read.
     */
    chains: z.object({
      enabled: chainIdList,
      public: chainIdList,
      base: z.object({ rpcUrl: optionalUrl, rpcFallbackUrl: optionalUrl }),
      ethereum: z.object({ rpcUrl: optionalUrl, rpcFallbackUrl: optionalUrl }),
      elysium: z.object({ rpcUrl: optionalUrl, rpcFallbackUrl: optionalUrl }),
      bsc: z.object({ rpcUrl: optionalUrl, rpcFallbackUrl: optionalUrl }),
    }),

    /**
     * Base's provider caps a host may set (2026-11-24, founder "2. naikkan"; D14: chain-prefixed keys only).
     *
     *  - HEY_BASE_WEBSITE_DAILY_READS: `base-website`'s daily cap — a Base page's own site and up to two of its own docs
     *    pages. Unset, the code's figure (`BASE_WEBSITE_DAILY_READS` in `@hey/domain`: 2,000 since 27 Nov 2026, 600 from 25 Nov;
     *    revisit after the first beta week). A whole number from 0 to 5,000; 0 reads no Base site. Never touches
     *    Robinhood Chain's `website` budget. Worker only.
     */
    baseBudgets: z.object({
      websiteDailyReads: optionalString
        .transform((value) => (value === undefined ? undefined : Number(value)))
        .pipe(z.number().int('HEY_BASE_WEBSITE_DAILY_READS is a whole number').min(0).max(5_000).optional()),
    }),

    /**
     * HEY_BASE_SITE_TOKENS (2026-12-06, Base's site-token writer, `chains/base/site-tokens.ts`): exactly `write` lets the
     * hourly READ_CHAIN_CONTRACTS job record and withdraw Base tokens and keep its person list; anything else, or unset,
     * and the job only probes, decides and logs counts (it ships off). A person reads `pnpm data:base-tokens` on
     * production before it is set. Worker only.
     */
    baseSiteTokens: z.object({
      write: optionalString.transform((value) => value === 'write'),
    }),

    market: z.object({
      dexscreenerBaseUrl: requiredUrlWithDefault(DEFAULT_DEXSCREENER_BASE_URL),
      geckoterminalBaseUrl: requiredUrlWithDefault(DEFAULT_GECKOTERMINAL_BASE_URL),
      /** CoinGecko demo API key (2026-09-12): raises the keyless limits; sent as a header. */
      coingeckoApiKey: optionalString,
      /**
       * Bitquery API token (Market Lens, 2026-09-12). When set, the worker reads
       * DEX and launchpad trades for tokens no aggregator lists a pool for;
       * without it that job never runs. Worker only; a page never sees it.
       */
      bitqueryApiKey: optionalString,
      /**
       * Lowers the daily request ceiling of the function-level contract
       * collection (founder decision F9, 2026-09-27). Absent means the cap,
       * which keeps the collection under five per cent of the plan's points;
       * zero turns it off. A higher figure is clamped to the cap by the worker.
       */
      bitqueryMethodDailyRequests: optionalString
        .transform((value) => (value === undefined ? undefined : Number(value)))
        .pipe(z.number().finite().nonnegative().optional()),
      /**
       * The Bitquery trigger stream (2026-10-16): one always-on subscription to the Pons V2 factory's
       * logs, the v4 PoolManager's Initialize, HoodLock's logs and Upgraded on watched proxies, used only
       * to re-read them over RPC sooner.
       * Off unless exactly "true"; it also needs BITQUERY_API_KEY. Worker only.
       */
      bitqueryStreamEnabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
    }),

    /*
     * The Uniswap integration (2026-09-30, docs/UNISWAP_INTEGRATION.md). All
     * three default off. "View on Uniswap" is a plain link and needs none of
     * them; these govern the one thing that calls Uniswap — the indicative
     * quote a Terminal reader asks for — and the swap-form handoff after it.
     *
     *  - UNISWAP_ENABLED: the quote may be asked at all (a kill switch that
     *    leaves the key in place).
     *  - UNISWAP_API_KEY: the Trading API key from the Uniswap Developer
     *    Platform. Server only; never sent to a browser, never logged.
     *  - UNISWAP_SWAP_ENABLED: after a quote, offer "Continue on Uniswap" to
     *    Uniswap's own swap form with the reader's amount. HEY builds no
     *    transaction and embeds no swap either way.
     */
    uniswap: z.object({
      enabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
      swapEnabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
      apiKey: optionalString,
    }),

    /*
     * Proof of Ship (2026-10-24, founder ruling; CLAUDE.md "Proof of Ship"; docs/PUBLIC_API.md). HEY signs, as
     * EIP-712, how many of a project's ships it counts as building in a window, for the open-source ShipEscrow
     * contract to release a bounty on. Off unless the key is set; web only.
     *
     *  - HEY_SHIP_ATTESTER_KEY: the attester's private key, 0x and 64 hex characters. Secret: never logged, never
     *    returned, never sent to a browser; a malformed value is refused at boot without quoting it.
     *  - HEY_SHIP_ESCROW_ADDRESSES: the escrow contracts HEY signs for, comma-separated (the EIP-712 domain's
     *    verifyingContract). An escrow not listed is refused, so a signature never verifies on a contract HEY did not name.
     *  - HEY_SHIP_NEAR_ESCROWS (2026-11-03, founder "ok buat idea tu", NEAR HACKATHON): the NEAR mainnet escrow accounts
     *    HEY signs for (`escrow=near:<account id>`), comma-separated, each a NEAR account id as NEAR's rules write it
     *    (`isNearMainnetAccountId`: lower-case, never a testnet account). Empty means none. Never lower-cased for the
     *    operator: the EIP-712 domain's salt hashes the account id's exact bytes, so a misspelt entry is refused at boot.
     */
    proofOfShip: z.object({
      attesterKey: optionalString.pipe(
        z
          .string()
          .regex(/^0x[0-9a-fA-F]{64}$/, 'HEY_SHIP_ATTESTER_KEY must be 0x followed by 64 hex characters')
          .optional(),
      ),
      escrowAddresses: optionalString
        .transform((value) =>
          (value ?? '')
            .split(',')
            .map((entry) => entry.trim().toLowerCase())
            .filter(Boolean),
        )
        .refine((list) => list.every((entry) => /^0x[0-9a-f]{40}$/.test(entry)), 'HEY_SHIP_ESCROW_ADDRESSES is a comma-separated list of 0x addresses (40 hex characters each)'),
      nearEscrows: optionalString
        .transform((value) =>
          (value ?? '')
            .split(',')
            .map((entry) => entry.trim())
            .filter(Boolean),
        )
        .refine((list) => list.every(isNearMainnetAccountId), 'HEY_SHIP_NEAR_ESCROWS is a comma-separated list of NEAR mainnet account ids (lower-case, as NEAR writes them; no near: prefix, no testnet account)'),
    }),

    /*
     * HEY as an ERC-8004 validator (2026-11-02, founder approval; CLAUDE.md growth rule 10, amended). HEY answers
     * `hey-ship-claim` validation requests on Robinhood Chain and Base from its counted ships. Off by default:
     *
     *  - HEY_ERC8004_VALIDATOR_ADDRESS: the validator's public address (both chains). With it the worker reads the
     *    requests naming it and /developers/agents prints it; without it nothing is read.
     *  - HEY_ERC8004_VALIDATOR_ENABLED: exactly "true" lets the worker send responses (a kill switch that leaves the key).
     *  - HEY_ERC8004_VALIDATOR_KEY: the validator's private key, 0x and 64 hex characters. Worker only. Secret: never
     *    logged, never returned, never in a fixture; a malformed value is refused at boot without quoting it. The worker
     *    refuses to send unless the address it derives equals HEY_ERC8004_VALIDATOR_ADDRESS.
     *  - HEY_ERC8004_VALIDATOR_DAILY_RESPONSES: responses a chain may send in one UTC day (default 10, 0 sends none).
     *  - HEY_ERC8004_VALIDATOR_MAX_GAS_GWEI_ROBINHOOD / _BASE: the highest maxFeePerGas HEY pays, in gwei (default 0.2
     *    each; about ten times what both chains charged on 2026-11-02). Above it the run declines and carries the rest.
     *  - HEY_BASE_BUILDER_CODE (2026-11-16, founder "buat 1"): HEY's Base builder code from Base Dashboard (`bc_` and
     *    eight lower-case letters or digits, as Base documents it: `bc_b7k3p9da`). When set, every response the
     *    validator sends on Base (chain 8453) carries its ERC-8021 data suffix; never on Robinhood Chain or any other
     *    chain, never on a read. Unset (the default) is today's behaviour. Attribution only: it decides nothing. Taken as
     *    given, never tidied: the suffix carries the exact bytes, so a code in another shape is refused at boot.
     */
    erc8004Validator: z.object({
      enabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
      key: optionalString.pipe(
        z
          .string()
          .regex(/^0x[0-9a-fA-F]{64}$/, 'HEY_ERC8004_VALIDATOR_KEY must be 0x followed by 64 hex characters')
          .optional(),
      ),
      address: optionalString
        .transform((value) => value?.toLowerCase())
        .pipe(
          z
            .string()
            .regex(/^0x(?!0{40}$)[0-9a-f]{40}$/, 'HEY_ERC8004_VALIDATOR_ADDRESS must be 0x followed by 40 hex characters (not the zero address)')
            .optional(),
        ),
      dailyResponses: optionalString
        .transform((value) => (value === undefined ? 10 : Number(value)))
        .pipe(z.number().int('HEY_ERC8004_VALIDATOR_DAILY_RESPONSES is a whole number').min(0).max(500)),
      maxGasGweiRobinhood: optionalString
        .transform((value) => (value === undefined ? 0.2 : Number(value)))
        .pipe(z.number().finite().positive('HEY_ERC8004_VALIDATOR_MAX_GAS_GWEI_ROBINHOOD is a positive number of gwei').max(1000)),
      maxGasGweiBase: optionalString
        .transform((value) => (value === undefined ? 0.2 : Number(value)))
        .pipe(z.number().finite().positive('HEY_ERC8004_VALIDATOR_MAX_GAS_GWEI_BASE is a positive number of gwei').max(1000)),
      baseBuilderCode: optionalString.pipe(
        z
          .string()
          .regex(BASE_BUILDER_CODE_PATTERN, 'HEY_BASE_BUILDER_CODE must be bc_ followed by 8 lower-case letters or digits, exactly as Base Dashboard gives it (e.g. bc_b7k3p9da)')
          .optional(),
      ),
    }),

    /*
     * Security review attestations (2026-11-16, founder "ok setuju buat"; CLAUDE.md "Security review attestations").
     * HEY signs, as EIP-712, the state of one x402fi listing endpoint's security review — findings_sent, reviewed or
     * withdrawn —
     * from an admin's command line (`pnpm data:review-attest`). Off unless the key and the address are set:
     *
     *  - HEY_REVIEW_ATTESTER_ADDRESS: the signer's public address (web + worker). `/api/v1/security-review/signer` and the
     *    machine identity print it; the command refuses to sign unless the key derives exactly this address.
     *  - HEY_REVIEW_ATTESTER_KEY: the signer's private key, 0x and 64 hex characters, its own key — never the Proof of
     *    Ship or the validator key. Worker only. Secret: never logged, never returned, never in a fixture; a malformed
     *    value is refused at boot without quoting it.
     *  - HEY_REVIEW_PARTNER_X402FI_URL: overrides where a signed state for x402fi is POSTed (`--deliver x402fi`); empty
     *    means x402fi's own https://x402fi.dev/api/reviews/hey. Every attempt passes the webhook destination guard; a
     *    redirect is a failure.
     *  - HEY_REVIEW_PARTNER_X402FI_TOKEN: x402fi's bearer token for its request feed (`pnpm data:review-requests`).
     *    Worker only; never logged or printed. Empty means the read is off.
     */
    securityReview: z.object({
      attesterKey: optionalString.pipe(
        z
          .string()
          .regex(/^0x[0-9a-fA-F]{64}$/, 'HEY_REVIEW_ATTESTER_KEY must be 0x followed by 64 hex characters')
          .optional(),
      ),
      attesterAddress: optionalString
        .transform((value) => value?.toLowerCase())
        .pipe(
          z
            .string()
            .regex(/^0x(?!0{40}$)[0-9a-f]{40}$/, 'HEY_REVIEW_ATTESTER_ADDRESS must be 0x followed by 40 hex characters (not the zero address)')
            .optional(),
        ),
      partnerX402fiUrl: optionalString.pipe(z.string().url('HEY_REVIEW_PARTNER_X402FI_URL must be an absolute URL').optional()),
      partnerX402fiToken: optionalString,
    }),

    /*
     * HEY Pay (2026-12-10, founder; CLAUDE.md "HEY Pay"): HEY's own x402 paywall and facilitator. Off by default, and
     * off unless every part is set — no money can move until the founder configures it:
     *
     *  - HEY_PAY_ENABLED: exactly "true" turns the paid routes on (a kill switch that leaves everything else in place).
     *    Unset, every paid route answers 503 `not_configured` and the worker settles nothing.
     *  - HEY_PAY_SECRET (web + worker): at least 32 characters. Seals a signed payment authorization while it waits for
     *    settlement (cleared once settled or failed) and keys the digest that makes one authorization one payment. Never
     *    logged, never returned.
     *  - HEY_PAY_GAS_KEY: the gas wallet's private key, 0x and 64 hex characters, its own key — never the Proof of Ship,
     *    validator or review key. Worker only. It holds only gas; it never receives a payment. Secret: never logged,
     *    never returned, never in a fixture; a malformed value is refused at boot without quoting it.
     *  - HEY_PAY_RECEIVER_BASE / HEY_PAY_RECEIVER_ROBINHOOD (web + worker): HEY's receiver on each chain (one HEY address for now, a 2-of-3 Safe later: PAY.A04), where every
     *    payment settles. A chain with no receiver is not offered; with neither, pay does not start.
     */
    pay: z.object({
      enabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
      secret: optionalString.pipe(z.string().min(MIN_SESSION_SECRET_LENGTH, `HEY_PAY_SECRET must be at least ${MIN_SESSION_SECRET_LENGTH} characters`).optional()),
      gasKey: optionalString.pipe(
        z
          .string()
          .regex(/^0x[0-9a-fA-F]{64}$/, 'HEY_PAY_GAS_KEY must be 0x followed by 64 hex characters')
          .optional(),
      ),
      receiverBase: optionalString
        .transform((value) => value?.toLowerCase())
        .pipe(
          z
            .string()
            .regex(/^0x(?!0{40}$)[0-9a-f]{40}$/, 'HEY_PAY_RECEIVER_BASE must be 0x followed by 40 hex characters (not the zero address)')
            .optional(),
        ),
      receiverRobinhood: optionalString
        .transform((value) => value?.toLowerCase())
        .pipe(
          z
            .string()
            .regex(/^0x(?!0{40}$)[0-9a-f]{40}$/, 'HEY_PAY_RECEIVER_ROBINHOOD must be 0x followed by 40 hex characters (not the zero address)')
            .optional(),
        ),
      /*
       * Agent Check through Raeto Pay (2026-12-17, rule PAY.A07):
       *  - HEY_RAETO_PAY_TO (web + worker, public): HEY's Raeto account address, the payee a 402 names. Unset: the Raeto
       *    route answers 503.
       *  - HEY_RAETO_PAY_KEY (worker only, a secret): the Raeto key that checks, captures and releases receipts. Its own
       *    key, never the AI layer's; never logged, never returned, a malformed value refused at boot without quoting it.
       */
      raetoPayTo: optionalString
        .transform((value) => value?.toLowerCase())
        .pipe(z.string().regex(/^0x(?!0{40}$)[0-9a-f]{40}$/, 'HEY_RAETO_PAY_TO must be 0x followed by 40 hex characters (not the zero address)').optional()),
      raetoKey: optionalString.pipe(z.string().regex(/^sk-raeto-[A-Za-z0-9_-]{16,256}$/, 'HEY_RAETO_PAY_KEY must be a Raeto API key (sk-raeto-…)').optional()),
    }),

    /*
     * The metered read of projects' OFFICIAL X accounts (2026-10-18, founder: "ok buat"; CLAUDE.md cost rule 7,
     * amended) — their state and their newest own posts, as identity context and discovery leads — through TweetAPI
     * since 2026-12-19 (COST-7.A15). Off unless both are set:
     *
     *  - TWEETAPI_ENABLED: exactly "true" (a kill switch that leaves the key in place);
     *  - TWEETAPI_KEY: the provider's API key. Worker only; never logged, never sent to a browser.
     *  - TWEETAPI_DAILY_CREDITS: optional, lowers the day's credit ceiling (115,000 HEY X credits, a hundred-thousandth
     *    of a dollar each: 2,300 TweetAPI calls, since the Pro plan on 2026-12-19); empty means the ceiling, 0 turns the reads off, a higher figure is
     *    clamped to it.
     *
     * twitterapis (TWITTERAPIS_ENABLED, TWITTERAPIS_KEY, TWITTERAPIS_DAILY_CREDITS; the provider from 2026-12-19 until it
     * could not answer for capacity the same day) is still parsed and its adapters kept, but no job reads it: it is off.
     */
    /*
     * Solana's node (2026-12-01, the Solana groundwork; D12 for Solana as amended by the advisor review). Helius's free
     * plan is "for prototyping", so the adapter is built and off: no job reads Solana until its dark phase opens.
     *
     *  - HEY_HELIUS_API_KEY: Helius's key, the primary Solana node once a ruling opens Solana. Worker only; never logged,
     *    never sent to a browser. Unset, nothing reads Helius. The second reader is solana-rpc.publicnode.com (keyless).
     *  - HEY_SOLANA_SEED_OWNER_TIE (2026-12-06, founder "ok buat nombor 1"; `chains/solana/seed-owner-tie.ts`): Solana's
     *    second tie, a program a seeded GitHub owner's own repository declares. It ships off. Exactly `on`: the hourly
     *    lane reads and judges it and the evidence answer counts it. Exactly `read`: the lane reads and judges it on
     *    Solana's own keys and the answer does not count it (so `pnpm data:solana-seed-tie` shows real numbers first).
     *    Anything else, or unset: off — the lane reads nothing for it and nothing counts. Worker only.
     */
    solana: z.object({
      heliusApiKey: optionalString,
      seedOwnerTie: optionalString.transform((value): 'off' | 'read' | 'on' => (value === 'on' ? 'on' : value === 'read' ? 'read' : 'off')),
    }),

    /*
     * BNB Smart Chain's keyed provider (2026-12-01, the BSC groundwork; D12 for BSC as the advisor amended it, A1 and A2).
     *
     *  - HEY_NODEREAL_API_KEY: NodeReal MegaNode's key (the founder's sign-up, Free plan). Worker only; never logged, never
     *    printed, never sent to a browser. Unset, nothing reads NodeReal. Set, only `pnpm data:bsc-provider-probe` reads it
     *    until the probe's hit rate is ruled; every NodeReal call is metered in compute units on `bsc-nodereal-cu`.
     */
    nodereal: z.object({
      apiKey: optionalString,
    }),

    tweetapi: z.object({
      enabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
      apiKey: optionalString,
      dailyCredits: optionalString
        .transform((value) => (value === undefined ? undefined : Number(value)))
        .pipe(z.number().finite().nonnegative().optional()),
    }),

    twitterapis: z.object({
      enabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
      apiKey: optionalString,
      dailyCredits: optionalString
        .transform((value) => (value === undefined ? undefined : Number(value)))
        .pipe(z.number().finite().nonnegative().optional()),
    }),

    /*
     * Bounded X research (2026-10-20, founder; CLAUDE.md cost rule 7, the "bounded X research" amendment;
     * docs/X_RESEARCH.md). Four switches, each exactly "true" to turn on, all off by default; production enables
     * none until the founder's rollout. Switching one off leaves every earlier X path as it was.
     *
     *  - X_ANNOUNCEMENTS_ENABLED: derive announcements from confirmed official posts already stored (no provider
     *    call) and label them on the project page's "Posted on X";
     *  - X_ECOSYSTEM_WATCH_ENABLED: read the operator-verified ecosystem accounts (needs TweetAPI on and keyed);
     *  - X_OPPORTUNITIES_ENABLED: build the admin review queue (no provider call) and, with TweetAPI on and
     *    keyed, read the replies, quotes and thread of a shortlisted item;
     *  - X_POST_RECHECK_ENABLED: re-read kept posts by id and withdraw the ones not returned (needs TweetAPI).
     */
    xResearch: z.object({
      announcements: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
      ecosystemWatch: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
      opportunities: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
      postRecheck: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
    }),

    /** Signs builder session cookies. Required only for write flows. */
    sessionSecret: optionalString,

    github: z.object({
      clientId: optionalString,
      clientSecret: optionalString,
      publicApiToken: optionalString,
    }),

    /*
     * The HEY GitHub App (2026-10-05, docs/GITHUB_APP.md). Off unless all four
     * are set: with any missing, the install paths are hidden, the webhook
     * answers 404 and the worker reads with the plain token as before.
     *
     *  - GITHUB_APP_ID: the app's numeric id (the JWT issuer).
     *  - GITHUB_APP_SLUG: the app's URL name, for `github.com/apps/<slug>`.
     *  - GITHUB_APP_PRIVATE_KEY: the app's private key, as the PEM GitHub
     *    gives or that PEM base64-encoded on one line. Worker only in use;
     *    never logged, never stored, never sent to a browser.
     *  - GITHUB_APP_WEBHOOK_SECRET: the HMAC secret GitHub signs deliveries
     *    with. At least 20 characters.
     *  - HEY_GITHUB_APP_BADGE_PR_ENABLED: the opt-in README badge pull
     *    request. Off by default; it also needs the app's contents and pull
     *    request write permissions, which the default manifest does not ask for.
     */
    githubApp: z.object({
      appId: optionalString.pipe(z.string().regex(/^\d{1,12}$/, 'GITHUB_APP_ID must be the app’s numeric id.').optional()),
      slug: optionalString.pipe(z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/, 'GITHUB_APP_SLUG must be the app’s URL name (lowercase letters, digits, dashes).').optional()),
      privateKey: optionalString.transform((value, ctx) => {
        if (value === undefined) return undefined;
        const pem = normaliseGithubAppPrivateKey(value);
        if (!pem) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'GITHUB_APP_PRIVATE_KEY must be the app’s PEM private key, or that PEM base64-encoded on one line.', continue: true });
          return z.NEVER;
        }
        return pem;
      }),
      webhookSecret: optionalString.pipe(z.string().min(20, 'GITHUB_APP_WEBHOOK_SECRET must be at least 20 characters.').optional()),
      badgePrEnabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
    }),

    /**
     * Object storage (S3_*). Declared and read by no code (multichain WP1.11, 2026-11-11, marked unused rather than
     * removed so the parsed environment keeps its shape): setting these changes nothing until a reader exists.
     */
    storage: z.object({
      endpoint: optionalUrl,
      bucket: optionalString,
      accessKeyId: optionalString,
      secretAccessKey: optionalString,
    }),

    ai: z.object({
      /*
       * Wired providers only (2026-09-27). `openai` used to be accepted here and
       * then did nothing: no adapter existed, so a deployment that set it
       * believed it had a model layer and had none. A provider HEY cannot call
       * is a configuration error, said at boot. Raeto joined Anthropic on
       * 2026-10-29 (OpenAI-compatible, api.raeto.cc).
       */
      provider: optionalString.pipe(
        z
          .enum(AI_PROVIDERS, {
            error: () => ({ message: `AI_PROVIDER must be one of ${AI_PROVIDERS.join(', ')}. Only the Anthropic and Raeto adapters are wired; any other provider would silently do nothing (docs/AI_RESEARCH.md).` }),
          })
          .prefault('disabled'),
      ),
      apiKey: optionalString,
      dailyBudgetUsd: numberWithDefault(0).pipe(z.number().nonnegative()),
      /**
       * The model Ask HEY composes with when AI is on (2026-09-24). Unset, it is the provider's own default
       * (2026-10-29): `claude-sonnet-5` on Anthropic, `raeto/auto` on Raeto, which routes each request itself.
       */
      model: optionalString,
      /**
       * Per-model prices in USD per million tokens, overriding or extending the
       * built-in table (`ai-research/pricing.ts`), as JSON:
       * `{"claude-sonnet-5":{"inputPerMTok":2,"outputPerMTok":10}}`.
       */
      modelPrices: optionalString
        .transform((value, ctx) => {
          if (value === undefined) return undefined;
          try {
            return JSON.parse(value) as unknown;
          } catch {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'AI_MODEL_PRICES must be JSON: {"model":{"inputPerMTok":n,"outputPerMTok":n}}.', continue: true });
            return z.NEVER;
          }
        })
        .pipe(
          z
            .record(z.string().min(1).max(80), z.object({ inputPerMTok: z.number().nonnegative().max(1000), outputPerMTok: z.number().nonnegative().max(1000) }).strict())
            .optional(),
        ),
    })
      .transform((ai) => ({ ...ai, model: ai.model ?? (ai.provider === 'raeto' ? 'raeto/auto' : 'claude-sonnet-5') })),

    /**
     * Canonical `$HEY` token configuration (M13). The one place the token's
     * identity lives: every token-aware code path reads it from here, and the
     * official contract address is never written into source.
     *
     * Before launch: `status = prelaunch`, `tokenAddress = null`. A placeholder
     * address is refused outright. After the founder's launch and on-chain
     * verification, `status = live` with the verified address.
     */
    hey: z
      .object({
        chainId: numberWithDefault(ROBINHOOD_CHAIN_ID).pipe(z.number().int().positive()),
        status: optionalString.pipe(z.enum(['prelaunch', 'live']).prefault('prelaunch')),
        tokenAddress: optionalString.transform(nullWhenAbsent).pipe(evmAddress.nullable()),
        treasuryAddress: optionalString.transform(nullWhenAbsent).pipe(evmAddress.nullable()),
        // V2 since 2026-09-09 (founder): bonding curve into a locked Uniswap v4 position.
        ponsVersion: optionalString.pipe(z.enum(['v1', 'v2']).prefault('v2')),
        ponsFactory: optionalString.transform(nullWhenAbsent).pipe(evmAddress.nullable()),
        /**
         * The creator tax $HEY will launch with, in basis points (Pons V2 allows
         * 0 to 1000). Null until the founder decides (2026-09-09): the token page
         * says so, and verification records the on-chain value without enforcing one.
         */
        creatorTaxBps: optionalString.transform(nullWhenAbsent).pipe(
          z.coerce.number<string | null>().int().min(0).max(1000).nullable(),
        ),
        ponsLaunchConfigId: optionalString
          .transform((value) => (value === undefined ? null : Number(value)))
          .pipe(z.number().int().nonnegative().nullable()),
        ponsDexConfigId: optionalString
          .transform((value) => (value === undefined ? null : Number(value)))
          .pipe(z.number().int().nonnegative().nullable()),
        /** First utility. Off until the token is live and the integration is verified. */
        requestResearchEnabled: optionalString
          .transform((value) => value === 'true')
          .pipe(z.boolean()),
        /**
         * WalletConnect Cloud project id — a public identifier shipped to the
         * browser, not a secret. Without it no wallet UI is rendered at all.
         */
        walletConnectProjectId: optionalString,
        /**
         * Prelaunch preview of the wallet flow: connect and network switching are
         * live on the research card, payment is disabled and says why. Allowed
         * while prelaunch precisely so the flow is tested before real funds move.
         */
        walletPreviewEnabled: optionalString
          .transform((value) => value === 'true')
          .pipe(z.boolean()),
        /*
         * Later utilities, one flag per phase so each is switched on on its own.
         * A flag alone opens nothing: bounties, the vote, early access, API keys
         * and bonds are each read through their `is*Open` helper below, which
         * also requires a live token (and a treasury, where money is held).
         * The domain layer's `earlyAccessFor` repeats the same live-token check.
         */
        /** Research bounties (M13-B). */
        bountiesEnabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
        /** The monthly research-funding vote (M13-D). */
        holderVoteEnabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
        /** Early access to approved research notes for tiers that carry it (M13-F). */
        earlyAccessEnabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
        /**
         * The Research Terminal, phase 01 (2026-09-21). Off by default and read on
         * the server: the route reads real project data, so it must not resolve at
         * all until the beta gate exists. Hiding a link is not access control.
         */
        terminalBetaEnabled: optionalString
          .transform((value) => value === 'true')
          .pipe(z.boolean()),
        /**
         * Market Integrity exposure (2026-09-25), fail closed. The worker always
         * evaluates and stores it; this decides who sees it. Unset or anything
         * unrecognised is `internal` (the admin review only); `terminal` adds the
         * Terminal beta; `public` adds the project page, the API and the MCP
         * server. The rollout order the founder set: internal, admin, Terminal,
         * then public once the false-positive rate is known.
         */
        marketIntegrityExposure: optionalString.transform((value): 'internal' | 'terminal' | 'public' =>
          value === 'terminal' || value === 'public' ? value : 'internal',
        ),
        /**
         * Whether an exit-pattern classification is named outside the admin
         * review (2026-09-25). Off unless exactly "true": no page labels an exit
         * pattern until the evidence model has been audited.
         */
        marketIntegrityExitLabels: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
        /**
         * Exit-pattern labels in the Research Terminal only (2026-11-22, founder delegation): off unless
         * exactly "true", and only beside Market Integrity reaching the Terminal. It never names an exit
         * pattern on a public surface, an alert, a webhook, Telegram or a dataset — no flag does since that
         * ruling; `HEY_MARKET_INTEGRITY_EXIT_LABELS` is retired and opens nothing.
         */
        marketIntegrityExitLabelsTerminal: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
        /**
         * Kill switches for three reader features (2026-09-24): Ask HEY, the
         * comparison, and the watchlist. On unless set to exactly "false", so a
         * missing value never switches a shipped feature off; off answers 404
         * on the pages and the API rather than hiding a link.
         */
        askEnabled: optionalString.transform((value) => value !== 'false').pipe(z.boolean()),
        compareEnabled: optionalString.transform((value) => value !== 'false').pipe(z.boolean()),
        watchlistEnabled: optionalString.transform((value) => value !== 'false').pipe(z.boolean()),
        /** Alerts (2026-09-28): rules over the change ledger, the inbox and alert mail. On unless "false"; off answers 404 and hides the entry points. */
        alertsEnabled: optionalString.transform((value) => value !== 'false').pipe(z.boolean()),
        /** Research boards (2026-09-28): saved, private arrangements of projects and panels in the Terminal. On unless "false"; off answers 404. */
        boardsEnabled: optionalString.transform((value) => value !== 'false').pipe(z.boolean()),
        /** Research Desks (2026-09-30): the public view of a board its owner published, at /desk/{slug}. On unless "false"; off answers 404 and hides publishing. */
        desksEnabled: optionalString.transform((value) => value !== 'false').pipe(z.boolean()),
        /** Bonds behind claims (M13-C): Scout claim, owner update, project submission. */
        bondsEnabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
        /** Blocks a receipt must be buried under before a payment counts (M13-B). */
        paymentConfirmations: optionalString.pipe(
          z.coerce.number<string | undefined>().int().min(0).max(10_000).prefault('30'),
        ),
        /**
         * Reserved, refusal-only (2026-10-24 full audit, frontend-17): Scout staking and evidence challenges are
         * designed, not built (M13 economy §22). No code reads these two; they exist so that setting either to
         * "true" fails validation below instead of being silently ignored, and the $HEY profile names the second
         * as what keeps challenges off. Remove them only together with that refusal.
         */
        scoutStakingEnabled: optionalString
          .transform((value) => value === 'true')
          .pipe(z.boolean()),
        evidenceChallengesEnabled: optionalString
          .transform((value) => value === 'true')
          .pipe(z.boolean()),
        apiCreditsEnabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
        /** Price of one research request in whole HEY; adjustable, never on-chain. */
        requestResearchHeyAmount: numberWithDefault(DEFAULT_REQUEST_RESEARCH_HEY).pipe(
          z.number().positive(),
        ),
      })
      .superRefine((hey, context) => {
        // A live token without an address, or an address without a live token,
        // is a half-configured launch; refuse to start rather than guess.
        if (hey.status === 'live' && hey.tokenAddress === null) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['tokenAddress'],
            message: 'HEY_TOKEN_STATUS=live requires the verified HEY_TOKEN_ADDRESS',
          });
        }
        if (hey.status === 'prelaunch' && hey.tokenAddress !== null) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['tokenAddress'],
            message: 'HEY_TOKEN_ADDRESS must stay empty while HEY_TOKEN_STATUS=prelaunch',
          });
        }
        if (hey.requestResearchEnabled && hey.status !== 'live') {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['requestResearchEnabled'],
            message: 'HEY_REQUEST_RESEARCH_ENABLED needs HEY_TOKEN_STATUS=live',
          });
        }
        if (hey.requestResearchEnabled && hey.treasuryAddress === null) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['treasuryAddress'],
            message:
              'HEY_REQUEST_RESEARCH_ENABLED needs HEY_TREASURY_ADDRESS (the payment recipient)',
          });
        }
        // Bounties (M13-B) move real money: only with a live token and a treasury.
        if (hey.bountiesEnabled && (hey.status !== 'live' || hey.treasuryAddress === null)) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['bountiesEnabled'],
            message: 'HEY_BOUNTIES_ENABLED needs HEY_TOKEN_STATUS=live and HEY_TREASURY_ADDRESS',
          });
        }
        if (hey.holderVoteEnabled && hey.status !== 'live') {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['holderVoteEnabled'],
            message: 'HEY_HOLDER_VOTE_ENABLED needs HEY_TOKEN_STATUS=live',
          });
        }
        if (hey.earlyAccessEnabled && hey.status !== 'live') {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['earlyAccessEnabled'],
            message: 'HEY_EARLY_ACCESS_ENABLED needs HEY_TOKEN_STATUS=live',
          });
        }
        if (hey.apiCreditsEnabled && hey.status !== 'live') {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['apiCreditsEnabled'],
            message: 'HEY_API_CREDITS_ENABLED needs HEY_TOKEN_STATUS=live',
          });
        }
        if (hey.bondsEnabled && (hey.status !== 'live' || hey.treasuryAddress === null)) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['bondsEnabled'],
            message: 'HEY_BONDS_ENABLED needs HEY_TOKEN_STATUS=live and HEY_TREASURY_ADDRESS',
          });
        }
        for (const [flag, path, key] of [
          [hey.scoutStakingEnabled, 'scoutStakingEnabled', 'HEY_SCOUT_STAKING_ENABLED'],
          [
            hey.evidenceChallengesEnabled,
            'evidenceChallengesEnabled',
            'HEY_EVIDENCE_CHALLENGES_ENABLED',
          ],
        ] as const) {
          // Designed, not built (M13 economy §22). A flag that is on with nothing
          // behind it would advertise a utility that does not exist.
          if (flag) {
            // The path is the flag's own (2026-09-15). It read `bountiesEnabled`
            // for both, so the issue named a variable the operator had not set.
            context.addIssue({
              code: z.ZodIssueCode.custom,
              path: [path],
              message: `${key} has no implementation in this release and must stay false`,
            });
          }
        }
      }),

    /**
     * Outbound email (2026-09-05).
     *
     * HEY had no mail provider for its first year and promised none. Resend is
     * now configured, so the promise becomes a contract instead: three messages,
     * every one of them the consequence of something the reader did, and one
     * switch that turns the whole layer off.
     *
     * `enabled` defaults to false, so a developer checkout, CI and any
     * deployment that forgets the block send nothing at all rather than
     * accidentally mailing real people from a test database. When it is on the
     * two other values must be real: a Resend key (`re_…`) and a From address
     * that parses as `Name <local@domain>`, because a malformed From is
     * accepted by the API and then silently rejected by every receiver.
     */
    mail: z
      .object({
        enabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
        apiKey: optionalString,
        from: optionalString,
      })
      .superRefine((mail, context) => {
        if (!mail.enabled) return;
        if (!mail.apiKey) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['apiKey'],
            message: 'HEY_MAIL_ENABLED=true requires RESEND_API_KEY',
          });
        } else if (!RESEND_KEY_PATTERN.test(mail.apiKey)) {
          // Never echo the value: the message says the shape, not the secret.
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['apiKey'],
            message: 'RESEND_API_KEY does not look like a Resend key (it starts with `re_`)',
          });
        }
        if (!mail.from) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['from'],
            message: 'HEY_MAIL_ENABLED=true requires HEY_MAIL_FROM',
          });
        } else if (!MAIL_FROM_PATTERN.test(mail.from)) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['from'],
            message: 'HEY_MAIL_FROM must read `Name <local@domain>`',
          });
        }
      }),

    /**
     * Ops alerts to a Telegram chat (2026-09-11). Both values or neither: a
     * token without a chat, or a chat without a token, is a deployment mistake
     * and is refused at boot rather than silently never alerting.
     */
    alerts: z
      .object({
        telegramBotToken: optionalString,
        telegramChatId: optionalString,
      })
      .superRefine((alerts, context) => {
        if (Boolean(alerts.telegramBotToken) !== Boolean(alerts.telegramChatId)) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['telegramChatId'],
            message: 'HEY_TELEGRAM_BOT_TOKEN and HEY_TELEGRAM_CHAT_ID must be set together',
          });
        }
        if (
          alerts.telegramBotToken &&
          !/^\d{6,}:[A-Za-z0-9_-]{20,}$/.test(alerts.telegramBotToken)
        ) {
          // Never echo the value: the message says the shape, not the secret.
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['telegramBotToken'],
            message: 'HEY_TELEGRAM_BOT_TOKEN does not look like a bot token (`<digits>:<key>`)',
          });
        }
      }),

    /**
     * The HEY Telegram bot (2026-09-30, docs/TELEGRAM.md): a reader's alert
     * channel and a read-only lookup in chats and groups. Separate from the ops
     * alerts above, which post to one founder chat with their own bot.
     *
     * Off unless `HEY_TELEGRAM_BOT_ENABLED=true` and all three values are set:
     * the token (from @BotFather), the webhook secret Telegram echoes in
     * `X-Telegram-Bot-Api-Secret-Token` (1-256 of A-Z a-z 0-9 _ -), and the
     * bot's username, which the account page links to. Turning the flag on
     * without one of them is refused at boot. The values are never echoed.
     */
    telegram: z
      .object({
        enabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
        botToken: optionalString,
        webhookSecret: optionalString,
        botUsername: optionalString,
        /**
         * The Mini App's short name (2026-10-06, docs/TELEGRAM.md "The Mini App"): set
         * only after the founder registered it in BotFather (`/newapp`). Unset, the bot
         * links no Mini App and `telegram:bot setup` leaves the menu button alone.
         */
        miniAppShortName: optionalString,
        /**
         * The secret the admin-only Telegram actor key is derived from (2026-10-11, docs/TELEGRAM.md
         * "Analytics"): HMAC(secret, 'telegram-actor-v1'), then HMAC of the Telegram user id. Optional;
         * unset, the session secret is used. Rotating it re-keys every actor the next time they use
         * the bot (their rows move to the new key); an actor who never returns keeps the old key until
         * it is pruned 90 days after it was last seen. At least 32 characters when set.
         */
        actorSecret: optionalString,
        /**
         * HEY's own public channel (2026-10-14, docs/TELEGRAM.md "The HEY channel"): the chat id
         * `POST_CHANNEL_DIGEST` posts the daily builder digest to, set only after the founder
         * created the channel and made the bot an admin of it. Unset, the job is a no-op that says
         * "channel not configured". Numeric only (`-100…`), never a username.
         */
        channelId: optionalString,
      })
      .superRefine((telegram, context) => {
        if (telegram.channelId && !TELEGRAM_CHANNEL_ID_PATTERN.test(telegram.channelId)) {
          context.addIssue({ code: z.ZodIssueCode.custom, path: ['channelId'], message: 'HEY_TELEGRAM_CHANNEL_ID is the channel’s numeric chat id (for example -1001234567890), not a @username' });
        }
        if (telegram.actorSecret && telegram.actorSecret.length < MIN_SESSION_SECRET_LENGTH) {
          context.addIssue({ code: z.ZodIssueCode.custom, path: ['actorSecret'], message: `TELEGRAM_ACTOR_SECRET must be at least ${MIN_SESSION_SECRET_LENGTH} characters` });
        }
        if (telegram.botToken && !TELEGRAM_BOT_TOKEN_PATTERN.test(telegram.botToken)) {
          context.addIssue({ code: z.ZodIssueCode.custom, path: ['botToken'], message: 'TELEGRAM_BOT_TOKEN does not look like a bot token (`<digits>:<key>`)' });
        }
        if (telegram.webhookSecret && !TELEGRAM_WEBHOOK_SECRET_PATTERN.test(telegram.webhookSecret)) {
          context.addIssue({ code: z.ZodIssueCode.custom, path: ['webhookSecret'], message: 'TELEGRAM_WEBHOOK_SECRET is 16-256 characters of A-Z, a-z, 0-9, _ and -' });
        }
        if (telegram.botUsername && !TELEGRAM_BOT_USERNAME_PATTERN.test(telegram.botUsername)) {
          context.addIssue({ code: z.ZodIssueCode.custom, path: ['botUsername'], message: 'TELEGRAM_BOT_USERNAME is the bot\'s username without @, ending in "bot"' });
        }
        if (telegram.miniAppShortName && !TELEGRAM_MINIAPP_SHORT_NAME_PATTERN.test(telegram.miniAppShortName)) {
          context.addIssue({ code: z.ZodIssueCode.custom, path: ['miniAppShortName'], message: 'TELEGRAM_MINIAPP_SHORT_NAME is the Mini App short name from BotFather /newapp: 3-30 of A-Z, a-z, 0-9 and _' });
        }
        if (!telegram.enabled) return;
        for (const [key, name] of [
          ['botToken', 'TELEGRAM_BOT_TOKEN'],
          ['webhookSecret', 'TELEGRAM_WEBHOOK_SECRET'],
          ['botUsername', 'TELEGRAM_BOT_USERNAME'],
        ] as const) {
          if (!telegram[key]) context.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: `HEY_TELEGRAM_BOT_ENABLED=true requires ${name}` });
        }
      }),

    /**
     * Google Search Console (2026-09-18, docs/ANALYTICS.md). Both optional:
     * without them the `GSC_SYNC` job records "not configured" and the console
     * shows its own coverage views. `credentialsJson` is the service-account
     * key file as one value; it is parsed by the client, never here, so a
     * malformed key surfaces as a job error and not as a boot failure.
     */
    searchConsole: z.object({
      credentialsJson: optionalString,
      site: optionalString,
    }),

    /**
     * IndexNow (2026-10-14, growth plan G-5): the key HEY serves at
     * `/<key>.txt` and sends with each batch of changed page URLs. Optional:
     * unset means the hourly `INDEXNOW_PING` job does nothing and says
     * nothing. The job accepts 32–128 lower-case hex (`openssl rand -hex 32`),
     * so the key route can never shadow `llms.txt` or `robots.txt`; a value of
     * another shape is logged by the job and ignored, never a boot failure
     * for an optional setting.
     */
    indexNow: z.object({
      key: optionalString,
    }),

    /**
     * Software Heritage "Save code now" (2026-12-14, founder "okay proceed": the record survives deletion): the worker asks
     * the public code archive to save each published project's own GitHub repository HEY has read. Anonymous, no key.
     * Off unless `HEY_SOFTWARE_HERITAGE_ENABLED` is exactly "true".
     */
    softwareHeritage: z.object({
      enabled: optionalString.transform((value) => value === 'true').pipe(z.boolean()),
    }),

    /**
     * The public dataset snapshot's volume (2026-10-14, growth plan A3,
     * docs/DATASETS.md): written by the worker, read by the `/data` route and
     * page. Unset means the compose default, `/var/lib/hey/datasets`.
     */
    datasets: z.object({
      dir: optionalString,
    }),

    /**
     * Webhook delivery (2026-09-26, docs/WEBHOOKS.md). `masterKey` derives
     * every subscription's signing secret, which is never stored; without it
     * no subscription can be made and nothing is sent. Web (to show a secret
     * once) and worker (to sign) both need it. `denyAddresses` are addresses a
     * callback may never resolve to — the origin behind the CDN — on top of
     * HEY's own hostnames, which are always refused.
     */
    webhooks: z.object({
      masterKey: optionalString,
      denyAddresses: optionalString.transform((value) =>
        (value ?? '')
          .split(',')
          .map((entry) => entry.trim())
          .filter(Boolean),
      ),
    }),

    worker: z.object({
      heartbeatMs: numberWithDefault(DEFAULT_WORKER_HEARTBEAT_MS).pipe(z.number().int().positive()),
      /** How often the worker polls the job table. */
      pollIntervalMs: numberWithDefault(DEFAULT_WORKER_POLL_INTERVAL_MS).pipe(
        z.number().int().positive(),
      ),
      /**
       * How many claimed jobs run at once. Capped at the connection pool: more
       * lanes than connections trades a job queue for a connection queue.
       */
      jobConcurrency: numberWithDefault(DEFAULT_JOB_CONCURRENCY).pipe(
        z.number().int().positive().max(10),
      ),
      /** How many jobs a tick claims, enough to keep the lanes fed. */
      jobClaimLimit: numberWithDefault(DEFAULT_JOB_CLAIM_LIMIT).pipe(z.number().int().positive()),
      /** How often scheduled discovery is enqueued (PRD V4 section 35). */
      discoveryIntervalMs: numberWithDefault(DEFAULT_DISCOVERY_INTERVAL_MS).pipe(
        z.number().int().positive(),
      ),
      /** Set false to run the worker without the discovery scheduler. */
      discoveryEnabled: optionalString.transform((value) => value !== 'false').pipe(z.boolean()),
      /**
       * Robinhood Stock Token API prices for tokenized equities (2026-09-04).
       * Implemented and tested, off until the founder decides whether tokenized
       * stocks are a HEY surface at all (docs/SOURCE_REGISTRY.md).
       */
      stockTokenPricesEnabled: optionalString
        .transform((value) => value === 'true')
        .pipe(z.boolean()),
    }),
  })
  .superRefine((env, context) => {
    // A short signing secret in production is a deployment mistake, not a choice (audit M10, 2026-09-11).
    if (
      env.nodeEnv === 'production' &&
      env.sessionSecret !== undefined &&
      env.sessionSecret.length < MIN_SESSION_SECRET_LENGTH
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sessionSecret'],
        message: `SESSION_SECRET must be at least ${MIN_SESSION_SECRET_LENGTH} characters in production; generate one with: openssl rand -hex 32`,
      });
    }
    // A short webhook master key would make every subscriber's secret guessable; refused anywhere it is set (2026-09-26).
    if (env.webhooks.masterKey !== undefined && env.webhooks.masterKey.length < MIN_SESSION_SECRET_LENGTH) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['webhooks', 'masterKey'],
        message: `WEBHOOK_MASTER_KEY must be at least ${MIN_SESSION_SECRET_LENGTH} characters; generate one with: openssl rand -hex 32`,
      });
    }
    // The chain lists (multichain WP1.1): every id known, the home chain always in both, public only where enabled.
    // Zod runs this check even when a field failed its own parse, so a list it could not read is left to that issue.
    const home = env.chain.chainId;
    const enabled = env.chains.enabled ?? [home];
    const shown = env.chains.public ?? [home];
    if (!Array.isArray(enabled) || !Array.isArray(shown) || typeof home !== 'number') return;
    const known = (id: number) => id === home || chainById(id) !== undefined;
    for (const [list, key, name] of [[enabled, 'enabled', 'HEY_CHAINS_ENABLED'], [shown, 'public', 'HEY_CHAINS_PUBLIC']] as const) {
      const unknown = list.filter((id) => !known(id));
      if (unknown.length > 0) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['chains', key], message: `${name} names a chain HEY has no registry entry for: ${unknown.join(', ')}` });
      }
      if (!list.includes(home)) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['chains', key], message: `${name} must include the home chain (${home}); another chain is added beside it, never in its place` });
      }
    }
    // A non-EVM chain is refused until its own read lanes exist (2026-12-01). Solana's were built dark on 2026-12-02, and
    // the founder ordered it tracked, hidden, on 2026-12-05; Algorand's were built dark on 2026-12-12
    // (`NON_EVM_CHAINS_WITH_READ_LANES`); any other is still refused.
    const notReadable = enabled.filter((id) => id !== home && !hostCanReadChain(id));
    if (notReadable.length > 0) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['chains', 'enabled'], message: `HEY_CHAINS_ENABLED names a chain HEY cannot read yet (not EVM): ${notReadable.join(', ')}` });
    }
    // Shown is a separate ruling (2026-12-05): a non-EVM chain may be named in HEY_CHAINS_PUBLIC only once a ruling shows it
    // (`NON_EVM_CHAINS_SHOWN`: Algorand on the website since 2026-12-13, Solana since 2026-12-14).
    const notEvmShown = shown.filter((id) => id !== home && !hostCanShowChain(id));
    if (notEvmShown.length > 0) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['chains', 'public'], message: `HEY_CHAINS_PUBLIC names a non-EVM chain no ruling shows yet: ${notEvmShown.join(', ')}` });
    }
    const hidden = shown.filter((id) => !enabled.includes(id));
    if (hidden.length > 0) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['chains', 'public'], message: `HEY_CHAINS_PUBLIC names a chain that is not enabled in HEY_CHAINS_ENABLED: ${hidden.join(', ')}` });
    }
  })
  .transform(withChainSettings);

/**
 * The schema's last step (multichain WP1.1): the chain lists with their defaults, the home chain first, and each
 * chain's settings. Robinhood's settings are `env.chain` itself, so the alias and the registry's home entry are one
 * object; the other chains take their fixed id and provider identifiers from the registry, their nodes from their own
 * variables and the one shared Blockscout key.
 */
function withChainSettings<
  E extends {
    chain: ChainSettings & { blockscoutApiKey?: string | undefined };
    chains: {
      enabled?: number[] | undefined;
      public?: number[] | undefined;
      base: { rpcUrl?: string | undefined; rpcFallbackUrl?: string | undefined };
      ethereum: { rpcUrl?: string | undefined; rpcFallbackUrl?: string | undefined };
      elysium: { rpcUrl?: string | undefined; rpcFallbackUrl?: string | undefined };
      bsc: { rpcUrl?: string | undefined; rpcFallbackUrl?: string | undefined };
    };
  },
>(env: E) {
  const home = env.chain.chainId;
  const homeFirst = (ids: readonly number[] | undefined): number[] => [home, ...(ids ?? []).filter((id) => id !== home)];
  const other = (slug: 'base' | 'ethereum' | 'elysium' | 'bsc'): ChainSettings => {
    const meta = CHAIN_REGISTRY[slug];
    return {
      chainId: meta.id,
      dexscreenerSlug: meta.dexscreenerSlug,
      geckoterminalNetwork: meta.geckoterminalNetwork,
      rpcUrl: env.chains[slug].rpcUrl,
      rpcFallbackUrl: env.chains[slug].rpcFallbackUrl,
      blockscoutBaseUrl: meta.explorer.kind === 'blockscout' ? meta.explorer.url : undefined,
      // The one shared Blockscout key, only for a chain HEY reads through Blockscout (never Elysium's `page` explorer).
      blockscoutApiKey: meta.explorer.kind === 'blockscout' ? env.chain.blockscoutApiKey : undefined,
    };
  };
  // Solana's settings carry its registry identifiers and no node: its reads go through its own adapter (`solana-rpc`,
  // Helius by `HEY_HELIUS_API_KEY`, then publicnode), never the EVM RPC or Blockscout settings (enabled since 2026-12-05).
  const solana: ChainSettings = {
    chainId: CHAIN_REGISTRY.solana.id,
    dexscreenerSlug: CHAIN_REGISTRY.solana.dexscreenerSlug,
    geckoterminalNetwork: CHAIN_REGISTRY.solana.geckoterminalNetwork,
    rpcUrl: undefined,
    rpcFallbackUrl: undefined,
    blockscoutBaseUrl: undefined,
    blockscoutApiKey: undefined,
  };
  // Algorand's settings (2026-12-12): its registry identifiers and no EVM node; its reads go through its own adapter
  // (`algorand-node`: Nodely's indexer and dRPC's algod), never the EVM RPC or Blockscout settings.
  const algorand: ChainSettings = {
    chainId: CHAIN_REGISTRY.algorand.id,
    dexscreenerSlug: CHAIN_REGISTRY.algorand.dexscreenerSlug,
    geckoterminalNetwork: CHAIN_REGISTRY.algorand.geckoterminalNetwork,
    rpcUrl: undefined,
    rpcFallbackUrl: undefined,
    blockscoutBaseUrl: undefined,
    blockscoutApiKey: undefined,
  };
  const chains = {
    enabled: homeFirst(env.chains.enabled),
    public: homeFirst(env.chains.public),
    // Elysium's explorer is a `page` kind: `other` builds no Blockscout setting for it.
    // BSC's explorer is an `etherscan` kind HEY never reads (2026-12-01): `other` builds no Blockscout setting for it.
    settings: { robinhood: env.chain, base: other('base'), ethereum: other('ethereum'), solana, elysium: other('elysium'), bsc: other('bsc'), algorand },
  };
  return { ...env, chains };
}

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export type RawEnv = Record<string, string | undefined>;

/** Map flat `process.env` keys onto the nested schema shape. No validation here. */
function shapeEnv(raw: RawEnv) {
  return {
    nodeEnv: raw.NODE_ENV,
    appUrl: raw.APP_URL,
    publicRepoUrl: raw.HEY_PUBLIC_REPO_URL,
    legalEntity: raw.HEY_LEGAL_ENTITY,
    buildSha: raw.HEY_BUILD_SHA,
    databaseUrl: raw.DATABASE_URL,
    databaseStatementTimeoutMs: raw.DATABASE_STATEMENT_TIMEOUT_MS,
    databasePoolAcquireTimeoutMs: raw.DATABASE_POOL_ACQUIRE_TIMEOUT_MS,
    sessionSecret: raw.SESSION_SECRET,
    chain: {
      chainId: raw.RH_CHAIN_ID,
      dexscreenerSlug: raw.RH_DEXSCREENER_CHAIN_SLUG,
      geckoterminalNetwork: raw.RH_GECKOTERMINAL_NETWORK,
      rpcUrl: raw.RH_RPC_URL,
      rpcFallbackUrl: raw.RH_RPC_FALLBACK_URL,
      blockscoutBaseUrl: raw.RH_BLOCKSCOUT_BASE_URL,
      blockscoutApiKey: raw.RH_BLOCKSCOUT_API_KEY,
    },
    chains: {
      enabled: raw.HEY_CHAINS_ENABLED,
      public: raw.HEY_CHAINS_PUBLIC,
      base: { rpcUrl: raw.BASE_RPC_URL, rpcFallbackUrl: raw.BASE_RPC_FALLBACK_URL },
      ethereum: { rpcUrl: raw.ETH_RPC_URL, rpcFallbackUrl: raw.ETH_RPC_FALLBACK_URL },
      elysium: { rpcUrl: raw.ELYSIUM_RPC_URL, rpcFallbackUrl: raw.ELYSIUM_RPC_FALLBACK_URL },
      bsc: { rpcUrl: raw.BSC_RPC_URL, rpcFallbackUrl: raw.BSC_RPC_FALLBACK_URL },
    },
    baseBudgets: { websiteDailyReads: raw.HEY_BASE_WEBSITE_DAILY_READS },
    baseSiteTokens: { write: raw.HEY_BASE_SITE_TOKENS },
    market: {
      dexscreenerBaseUrl: raw.DEXSCREENER_BASE_URL,
      coingeckoApiKey: raw.COINGECKO_API_KEY,
      bitqueryApiKey: raw.BITQUERY_API_KEY,
      bitqueryMethodDailyRequests: raw.BITQUERY_METHOD_DAYS_DAILY_REQUESTS,
      bitqueryStreamEnabled: raw.BITQUERY_STREAM_ENABLED,
      geckoterminalBaseUrl: raw.GECKOTERMINAL_BASE_URL,
    },
    uniswap: {
      enabled: raw.UNISWAP_ENABLED,
      swapEnabled: raw.UNISWAP_SWAP_ENABLED,
      apiKey: raw.UNISWAP_API_KEY,
    },
    proofOfShip: {
      attesterKey: raw.HEY_SHIP_ATTESTER_KEY,
      escrowAddresses: raw.HEY_SHIP_ESCROW_ADDRESSES,
      nearEscrows: raw.HEY_SHIP_NEAR_ESCROWS,
    },
    erc8004Validator: {
      enabled: raw.HEY_ERC8004_VALIDATOR_ENABLED,
      key: raw.HEY_ERC8004_VALIDATOR_KEY,
      address: raw.HEY_ERC8004_VALIDATOR_ADDRESS,
      dailyResponses: raw.HEY_ERC8004_VALIDATOR_DAILY_RESPONSES,
      maxGasGweiRobinhood: raw.HEY_ERC8004_VALIDATOR_MAX_GAS_GWEI_ROBINHOOD,
      maxGasGweiBase: raw.HEY_ERC8004_VALIDATOR_MAX_GAS_GWEI_BASE,
      baseBuilderCode: raw.HEY_BASE_BUILDER_CODE,
    },
    securityReview: {
      attesterKey: raw.HEY_REVIEW_ATTESTER_KEY,
      attesterAddress: raw.HEY_REVIEW_ATTESTER_ADDRESS,
      partnerX402fiUrl: raw.HEY_REVIEW_PARTNER_X402FI_URL,
      partnerX402fiToken: raw.HEY_REVIEW_PARTNER_X402FI_TOKEN,
    },
    pay: {
      enabled: raw.HEY_PAY_ENABLED,
      secret: raw.HEY_PAY_SECRET,
      gasKey: raw.HEY_PAY_GAS_KEY,
      receiverBase: raw.HEY_PAY_RECEIVER_BASE,
      receiverRobinhood: raw.HEY_PAY_RECEIVER_ROBINHOOD,
      raetoPayTo: raw.HEY_RAETO_PAY_TO,
      raetoKey: raw.HEY_RAETO_PAY_KEY,
    },
    solana: {
      heliusApiKey: raw.HEY_HELIUS_API_KEY,
      seedOwnerTie: raw.HEY_SOLANA_SEED_OWNER_TIE,
    },
    nodereal: {
      apiKey: raw.HEY_NODEREAL_API_KEY,
    },
    tweetapi: {
      enabled: raw.TWEETAPI_ENABLED,
      apiKey: raw.TWEETAPI_KEY,
      dailyCredits: raw.TWEETAPI_DAILY_CREDITS,
    },
    twitterapis: {
      enabled: raw.TWITTERAPIS_ENABLED,
      apiKey: raw.TWITTERAPIS_KEY,
      dailyCredits: raw.TWITTERAPIS_DAILY_CREDITS,
    },
    xResearch: {
      announcements: raw.X_ANNOUNCEMENTS_ENABLED,
      ecosystemWatch: raw.X_ECOSYSTEM_WATCH_ENABLED,
      opportunities: raw.X_OPPORTUNITIES_ENABLED,
      postRecheck: raw.X_POST_RECHECK_ENABLED,
    },
    github: {
      clientId: raw.GITHUB_CLIENT_ID,
      clientSecret: raw.GITHUB_CLIENT_SECRET,
      publicApiToken: raw.GITHUB_PUBLIC_API_TOKEN,
    },
    githubApp: {
      appId: raw.GITHUB_APP_ID,
      slug: raw.GITHUB_APP_SLUG,
      privateKey: raw.GITHUB_APP_PRIVATE_KEY,
      webhookSecret: raw.GITHUB_APP_WEBHOOK_SECRET,
      badgePrEnabled: raw.HEY_GITHUB_APP_BADGE_PR_ENABLED,
    },
    storage: {
      endpoint: raw.S3_ENDPOINT,
      bucket: raw.S3_BUCKET,
      accessKeyId: raw.S3_ACCESS_KEY_ID,
      secretAccessKey: raw.S3_SECRET_ACCESS_KEY,
    },
    ai: {
      provider: raw.AI_PROVIDER,
      apiKey: raw.AI_API_KEY,
      dailyBudgetUsd: raw.AI_DAILY_BUDGET_USD,
      model: raw.AI_MODEL,
      modelPrices: raw.AI_MODEL_PRICES,
    },
    hey: {
      chainId: raw.HEY_CHAIN_ID,
      status: raw.HEY_TOKEN_STATUS,
      tokenAddress: raw.HEY_TOKEN_ADDRESS,
      treasuryAddress: raw.HEY_TREASURY_ADDRESS,
      ponsVersion: raw.HEY_PONS_VERSION,
      ponsFactory: raw.HEY_PONS_FACTORY,
      creatorTaxBps: raw.HEY_CREATOR_TAX_BPS,
      ponsLaunchConfigId: raw.HEY_PONS_LAUNCH_CONFIG_ID,
      ponsDexConfigId: raw.HEY_PONS_DEX_CONFIG_ID,
      requestResearchEnabled: raw.HEY_REQUEST_RESEARCH_ENABLED,
      requestResearchHeyAmount: raw.REQUEST_RESEARCH_HEY_AMOUNT,
      walletConnectProjectId: raw.WALLETCONNECT_PROJECT_ID,
      walletPreviewEnabled: raw.HEY_WALLET_PREVIEW_ENABLED,
      bountiesEnabled: raw.HEY_BOUNTIES_ENABLED,
      paymentConfirmations: raw.HEY_PAYMENT_CONFIRMATIONS,
      bondsEnabled: raw.HEY_BONDS_ENABLED,
      earlyAccessEnabled: raw.HEY_EARLY_ACCESS_ENABLED,
      terminalBetaEnabled: raw.HEY_TERMINAL_BETA_ENABLED,
      marketIntegrityExposure: raw.HEY_MARKET_INTEGRITY,
      marketIntegrityExitLabels: raw.HEY_MARKET_INTEGRITY_EXIT_LABELS,
      marketIntegrityExitLabelsTerminal: raw.HEY_MARKET_INTEGRITY_EXIT_LABELS_TERMINAL,
      askEnabled: raw.HEY_ASK_ENABLED,
      compareEnabled: raw.HEY_COMPARE_ENABLED,
      watchlistEnabled: raw.HEY_WATCHLIST_ENABLED,
      alertsEnabled: raw.HEY_ALERTS_ENABLED,
      boardsEnabled: raw.HEY_BOARDS_ENABLED,
      desksEnabled: raw.HEY_DESKS_ENABLED,
      holderVoteEnabled: raw.HEY_HOLDER_VOTE_ENABLED,
      scoutStakingEnabled: raw.HEY_SCOUT_STAKING_ENABLED,
      evidenceChallengesEnabled: raw.HEY_EVIDENCE_CHALLENGES_ENABLED,
      apiCreditsEnabled: raw.HEY_API_CREDITS_ENABLED,
    },
    mail: {
      enabled: raw.HEY_MAIL_ENABLED,
      apiKey: raw.RESEND_API_KEY,
      from: raw.HEY_MAIL_FROM,
    },
    alerts: {
      telegramBotToken: raw.HEY_TELEGRAM_BOT_TOKEN,
      telegramChatId: raw.HEY_TELEGRAM_CHAT_ID,
    },
    telegram: {
      enabled: raw.HEY_TELEGRAM_BOT_ENABLED,
      botToken: raw.TELEGRAM_BOT_TOKEN,
      webhookSecret: raw.TELEGRAM_WEBHOOK_SECRET,
      botUsername: raw.TELEGRAM_BOT_USERNAME,
      miniAppShortName: raw.TELEGRAM_MINIAPP_SHORT_NAME,
      actorSecret: raw.TELEGRAM_ACTOR_SECRET,
      channelId: raw.HEY_TELEGRAM_CHANNEL_ID,
    },
    searchConsole: {
      credentialsJson: raw.GOOGLE_SEARCH_CONSOLE_CREDENTIALS,
      site: raw.GOOGLE_SEARCH_CONSOLE_SITE,
    },
    indexNow: {
      key: raw.INDEXNOW_KEY,
    },
    softwareHeritage: {
      enabled: raw.HEY_SOFTWARE_HERITAGE_ENABLED,
    },
    datasets: {
      dir: raw.HEY_DATASETS_DIR,
    },
    webhooks: {
      masterKey: raw.WEBHOOK_MASTER_KEY,
      denyAddresses: raw.WEBHOOK_DENY_ADDRESSES,
    },
    worker: {
      heartbeatMs: raw.WORKER_HEARTBEAT_MS,
      pollIntervalMs: raw.WORKER_POLL_INTERVAL_MS,
      jobConcurrency: raw.WORKER_JOB_CONCURRENCY,
      jobClaimLimit: raw.WORKER_JOB_CLAIM_LIMIT,
      discoveryIntervalMs: raw.DISCOVERY_INTERVAL_MS,
      discoveryEnabled: raw.DISCOVERY_ENABLED,
      stockTokenPricesEnabled: raw.HEY_STOCK_TOKEN_PRICES_ENABLED,
    },
  };
}

/** Map a nested schema path back to the `.env` key a developer has to fix. */
export const ENV_KEY_BY_PATH: Record<string, string> = {
  nodeEnv: 'NODE_ENV',
  appUrl: 'APP_URL',
  publicRepoUrl: 'HEY_PUBLIC_REPO_URL',
  legalEntity: 'HEY_LEGAL_ENTITY',
  buildSha: 'HEY_BUILD_SHA',
  databaseUrl: 'DATABASE_URL',
  databaseStatementTimeoutMs: 'DATABASE_STATEMENT_TIMEOUT_MS',
  databasePoolAcquireTimeoutMs: 'DATABASE_POOL_ACQUIRE_TIMEOUT_MS',
  sessionSecret: 'SESSION_SECRET',
  'chain.chainId': 'RH_CHAIN_ID',
  'chain.dexscreenerSlug': 'RH_DEXSCREENER_CHAIN_SLUG',
  'chain.geckoterminalNetwork': 'RH_GECKOTERMINAL_NETWORK',
  'chain.rpcUrl': 'RH_RPC_URL',
  'chain.rpcFallbackUrl': 'RH_RPC_FALLBACK_URL',
  'chain.blockscoutBaseUrl': 'RH_BLOCKSCOUT_BASE_URL',
  'chain.blockscoutApiKey': 'RH_BLOCKSCOUT_API_KEY',
  'chains.enabled': 'HEY_CHAINS_ENABLED',
  'chains.public': 'HEY_CHAINS_PUBLIC',
  'chains.base.rpcUrl': 'BASE_RPC_URL',
  'chains.base.rpcFallbackUrl': 'BASE_RPC_FALLBACK_URL',
  'chains.ethereum.rpcUrl': 'ETH_RPC_URL',
  'chains.ethereum.rpcFallbackUrl': 'ETH_RPC_FALLBACK_URL',
  'chains.elysium.rpcUrl': 'ELYSIUM_RPC_URL',
  'chains.elysium.rpcFallbackUrl': 'ELYSIUM_RPC_FALLBACK_URL',
  'chains.bsc.rpcUrl': 'BSC_RPC_URL',
  'chains.bsc.rpcFallbackUrl': 'BSC_RPC_FALLBACK_URL',
  'baseBudgets.websiteDailyReads': 'HEY_BASE_WEBSITE_DAILY_READS',
  'baseSiteTokens.write': 'HEY_BASE_SITE_TOKENS',
  'market.dexscreenerBaseUrl': 'DEXSCREENER_BASE_URL',
  'market.coingeckoApiKey': 'COINGECKO_API_KEY',
  'market.bitqueryApiKey': 'BITQUERY_API_KEY',
  'market.bitqueryMethodDailyRequests': 'BITQUERY_METHOD_DAYS_DAILY_REQUESTS',
  'market.bitqueryStreamEnabled': 'BITQUERY_STREAM_ENABLED',
  'market.geckoterminalBaseUrl': 'GECKOTERMINAL_BASE_URL',
  'uniswap.enabled': 'UNISWAP_ENABLED',
  'uniswap.swapEnabled': 'UNISWAP_SWAP_ENABLED',
  'uniswap.apiKey': 'UNISWAP_API_KEY',
  'proofOfShip.attesterKey': 'HEY_SHIP_ATTESTER_KEY',
  'proofOfShip.escrowAddresses': 'HEY_SHIP_ESCROW_ADDRESSES',
  'proofOfShip.nearEscrows': 'HEY_SHIP_NEAR_ESCROWS',
  'erc8004Validator.enabled': 'HEY_ERC8004_VALIDATOR_ENABLED',
  'erc8004Validator.key': 'HEY_ERC8004_VALIDATOR_KEY',
  'erc8004Validator.address': 'HEY_ERC8004_VALIDATOR_ADDRESS',
  'erc8004Validator.dailyResponses': 'HEY_ERC8004_VALIDATOR_DAILY_RESPONSES',
  'erc8004Validator.maxGasGweiRobinhood': 'HEY_ERC8004_VALIDATOR_MAX_GAS_GWEI_ROBINHOOD',
  'erc8004Validator.maxGasGweiBase': 'HEY_ERC8004_VALIDATOR_MAX_GAS_GWEI_BASE',
  'erc8004Validator.baseBuilderCode': 'HEY_BASE_BUILDER_CODE',
  'securityReview.attesterKey': 'HEY_REVIEW_ATTESTER_KEY',
  'securityReview.attesterAddress': 'HEY_REVIEW_ATTESTER_ADDRESS',
  'securityReview.partnerX402fiUrl': 'HEY_REVIEW_PARTNER_X402FI_URL',
  'securityReview.partnerX402fiToken': 'HEY_REVIEW_PARTNER_X402FI_TOKEN',
  'pay.enabled': 'HEY_PAY_ENABLED',
  'pay.secret': 'HEY_PAY_SECRET',
  'pay.gasKey': 'HEY_PAY_GAS_KEY',
  'pay.receiverBase': 'HEY_PAY_RECEIVER_BASE',
  'pay.receiverRobinhood': 'HEY_PAY_RECEIVER_ROBINHOOD',
  'pay.raetoPayTo': 'HEY_RAETO_PAY_TO',
  'pay.raetoKey': 'HEY_RAETO_PAY_KEY',
  'tweetapi.enabled': 'TWEETAPI_ENABLED',
  'twitterapis.enabled': 'TWITTERAPIS_ENABLED',
  'solana.heliusApiKey': 'HEY_HELIUS_API_KEY',
  'solana.seedOwnerTie': 'HEY_SOLANA_SEED_OWNER_TIE',
  'nodereal.apiKey': 'HEY_NODEREAL_API_KEY',
  'tweetapi.apiKey': 'TWEETAPI_KEY',
  'tweetapi.dailyCredits': 'TWEETAPI_DAILY_CREDITS',
  'twitterapis.apiKey': 'TWITTERAPIS_KEY',
  'twitterapis.dailyCredits': 'TWITTERAPIS_DAILY_CREDITS',
  'xResearch.announcements': 'X_ANNOUNCEMENTS_ENABLED',
  'xResearch.ecosystemWatch': 'X_ECOSYSTEM_WATCH_ENABLED',
  'xResearch.opportunities': 'X_OPPORTUNITIES_ENABLED',
  'xResearch.postRecheck': 'X_POST_RECHECK_ENABLED',
  'github.clientId': 'GITHUB_CLIENT_ID',
  'github.clientSecret': 'GITHUB_CLIENT_SECRET',
  'github.publicApiToken': 'GITHUB_PUBLIC_API_TOKEN',
  'githubApp.appId': 'GITHUB_APP_ID',
  'githubApp.slug': 'GITHUB_APP_SLUG',
  'githubApp.privateKey': 'GITHUB_APP_PRIVATE_KEY',
  'githubApp.webhookSecret': 'GITHUB_APP_WEBHOOK_SECRET',
  'githubApp.badgePrEnabled': 'HEY_GITHUB_APP_BADGE_PR_ENABLED',
  'storage.endpoint': 'S3_ENDPOINT',
  'storage.bucket': 'S3_BUCKET',
  'storage.accessKeyId': 'S3_ACCESS_KEY_ID',
  'storage.secretAccessKey': 'S3_SECRET_ACCESS_KEY',
  'ai.provider': 'AI_PROVIDER',
  'ai.apiKey': 'AI_API_KEY',
  'ai.dailyBudgetUsd': 'AI_DAILY_BUDGET_USD',
  'ai.model': 'AI_MODEL',
  'ai.modelPrices': 'AI_MODEL_PRICES',
  'hey.chainId': 'HEY_CHAIN_ID',
  'hey.status': 'HEY_TOKEN_STATUS',
  'hey.tokenAddress': 'HEY_TOKEN_ADDRESS',
  'hey.treasuryAddress': 'HEY_TREASURY_ADDRESS',
  'hey.ponsVersion': 'HEY_PONS_VERSION',
  'hey.ponsFactory': 'HEY_PONS_FACTORY',
  'hey.creatorTaxBps': 'HEY_CREATOR_TAX_BPS',
  'hey.ponsLaunchConfigId': 'HEY_PONS_LAUNCH_CONFIG_ID',
  'hey.ponsDexConfigId': 'HEY_PONS_DEX_CONFIG_ID',
  'hey.requestResearchEnabled': 'HEY_REQUEST_RESEARCH_ENABLED',
  'hey.requestResearchHeyAmount': 'REQUEST_RESEARCH_HEY_AMOUNT',
  'hey.walletConnectProjectId': 'WALLETCONNECT_PROJECT_ID',
  'hey.walletPreviewEnabled': 'HEY_WALLET_PREVIEW_ENABLED',
  'hey.bountiesEnabled': 'HEY_BOUNTIES_ENABLED',
  'hey.paymentConfirmations': 'HEY_PAYMENT_CONFIRMATIONS',
  'hey.bondsEnabled': 'HEY_BONDS_ENABLED',
  'hey.earlyAccessEnabled': 'HEY_EARLY_ACCESS_ENABLED',
  'hey.terminalBetaEnabled': 'HEY_TERMINAL_BETA_ENABLED',
  'hey.marketIntegrityExposure': 'HEY_MARKET_INTEGRITY',
  'hey.marketIntegrityExitLabels': 'HEY_MARKET_INTEGRITY_EXIT_LABELS',
  'hey.marketIntegrityExitLabelsTerminal': 'HEY_MARKET_INTEGRITY_EXIT_LABELS_TERMINAL',
  'hey.askEnabled': 'HEY_ASK_ENABLED',
  'hey.compareEnabled': 'HEY_COMPARE_ENABLED',
  'hey.watchlistEnabled': 'HEY_WATCHLIST_ENABLED',
  'hey.alertsEnabled': 'HEY_ALERTS_ENABLED',
  'hey.boardsEnabled': 'HEY_BOARDS_ENABLED',
  'hey.desksEnabled': 'HEY_DESKS_ENABLED',
  'hey.holderVoteEnabled': 'HEY_HOLDER_VOTE_ENABLED',
  'hey.scoutStakingEnabled': 'HEY_SCOUT_STAKING_ENABLED',
  'hey.evidenceChallengesEnabled': 'HEY_EVIDENCE_CHALLENGES_ENABLED',
  'hey.apiCreditsEnabled': 'HEY_API_CREDITS_ENABLED',
  'mail.enabled': 'HEY_MAIL_ENABLED',
  'mail.apiKey': 'RESEND_API_KEY',
  'mail.from': 'HEY_MAIL_FROM',
  'alerts.telegramBotToken': 'HEY_TELEGRAM_BOT_TOKEN',
  'alerts.telegramChatId': 'HEY_TELEGRAM_CHAT_ID',
  'telegram.enabled': 'HEY_TELEGRAM_BOT_ENABLED',
  'telegram.botToken': 'TELEGRAM_BOT_TOKEN',
  'telegram.webhookSecret': 'TELEGRAM_WEBHOOK_SECRET',
  'telegram.botUsername': 'TELEGRAM_BOT_USERNAME',
  'telegram.miniAppShortName': 'TELEGRAM_MINIAPP_SHORT_NAME',
  'telegram.actorSecret': 'TELEGRAM_ACTOR_SECRET',
  'telegram.channelId': 'HEY_TELEGRAM_CHANNEL_ID',
  'searchConsole.credentialsJson': 'GOOGLE_SEARCH_CONSOLE_CREDENTIALS',
  'searchConsole.site': 'GOOGLE_SEARCH_CONSOLE_SITE',
  'indexNow.key': 'INDEXNOW_KEY',
  'softwareHeritage.enabled': 'HEY_SOFTWARE_HERITAGE_ENABLED',
  'datasets.dir': 'HEY_DATASETS_DIR',
  'webhooks.masterKey': 'WEBHOOK_MASTER_KEY',
  'webhooks.denyAddresses': 'WEBHOOK_DENY_ADDRESSES',
  'worker.heartbeatMs': 'WORKER_HEARTBEAT_MS',
  'worker.pollIntervalMs': 'WORKER_POLL_INTERVAL_MS',
  'worker.jobConcurrency': 'WORKER_JOB_CONCURRENCY',
  'worker.jobClaimLimit': 'WORKER_JOB_CLAIM_LIMIT',
  'worker.discoveryIntervalMs': 'DISCOVERY_INTERVAL_MS',
  'worker.discoveryEnabled': 'DISCOVERY_ENABLED',
  'worker.stockTokenPricesEnabled': 'HEY_STOCK_TOKEN_PRICES_ENABLED',
};

export class EnvValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(
      `Invalid environment configuration:\n${issues.map((issue) => `  - ${issue}`).join('\n')}`,
    );
    this.name = 'EnvValidationError';
  }
}

export type ParsedServerEnv =
  | { ok: true; env: ServerEnv }
  /**
   * `issues` carries the full Zod message and belongs in a log. `variables` is
   * the names alone, safe to answer an unauthenticated probe with: an operator
   * reading a 503 needs to know which variable to look at, and nobody else
   * needs to know what value it currently holds (2026-09-15).
   */
  | { ok: false; issues: string[]; variables: string[] };

/** Parse without throwing. Used by health endpoints and diagnostics. */
export function safeParseServerEnv(raw: RawEnv = process.env): ParsedServerEnv {
  const result = serverEnvSchema.safeParse(shapeEnv(raw), ZOD_MESSAGES);
  if (result.success) return { ok: true, env: result.data };

  const named = zod3Issues(result.error.issues).map((issue) => {
    const path = issue.path.join('.');
    return { variable: ENV_KEY_BY_PATH[path] ?? (path || 'env'), message: issue.message };
  });
  return {
    ok: false,
    issues: named.map((issue) => `${issue.variable}: ${issue.message}`),
    variables: [...new Set(named.map((issue) => issue.variable))],
  };
}

export function parseServerEnv(raw: RawEnv = process.env): ServerEnv {
  const result = safeParseServerEnv(raw);
  if (!result.ok) throw new EnvValidationError(result.issues);
  return result.env;
}

/**
 * The home chain's id read by the same rule as `env.chain.chainId`, without validating the rest of the environment
 * (multichain WP1.2): for a module evaluated at build time, which never calls `getServerEnv` (the sitemap,
 * `apps/web/src/lib/no-provider-calls.test.ts`), and still never reads `RH_CHAIN_ID` past this file. A value that does
 * not parse reads as Robinhood Chain here; the full parse refuses it at runtime.
 */
export function homeChainIdFromRawEnv(raw: RawEnv = process.env): number {
  const result = homeChainIdSchema.safeParse(raw.RH_CHAIN_ID);
  return result.success ? result.data : ROBINHOOD_CHAIN_ID;
}

let cached: ServerEnv | undefined;

/**
 * Lazily validated, memoised server environment.
 *
 * Deliberately lazy so `next build` never requires runtime configuration.
 */
export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv();
  return cached;
}

/** Test-only escape hatch for the module-level cache. */
export function resetServerEnvCache(): void {
  cached = undefined;
}

/**
 * Builder sign-in and claiming need a session secret and a GitHub OAuth app.
 * Public browsing works without either, so their absence disables write flows
 * rather than breaking the site.
 */
export function isBuilderAuthConfigured(env: ServerEnv): boolean {
  return Boolean(env.sessionSecret && env.github.clientId && env.github.clientSecret);
}

/**
 * The HEY GitHub App is configured (2026-10-05, docs/GITHUB_APP.md): its id,
 * URL name, private key and webhook secret are all set. Off, every install
 * path is hidden, `/api/github/webhook` answers 404 and nothing changes for
 * the worker's reads.
 */
export function isGithubAppConfigured(env: ServerEnv): boolean {
  return Boolean(env.githubApp.appId && env.githubApp.slug && env.githubApp.privateKey && env.githubApp.webhookSecret);
}

/**
 * Whether a Proof of Ship attester key is set on this host (2026-11-09): its presence only, for a surface that says
 * whether HEY signs (the tie route, the public page, the console) and never holds the key itself.
 */
export function isProofOfShipAttesterConfigured(env: ServerEnv): boolean {
  return Boolean(env.proofOfShip.attesterKey);
}

/** The opt-in README badge pull request: the app configured and the founder's flag on. Off by default. */
export function isGithubAppBadgePrEnabled(env: ServerEnv): boolean {
  return isGithubAppConfigured(env) && env.githubApp.badgePrEnabled;
}

/** Where a builder installs the app, with HEY's single-use state; undefined while the app is not configured. */
export function githubAppInstallUrl(env: ServerEnv, state: string): string | undefined {
  if (!isGithubAppConfigured(env)) return undefined;
  const url = new URL(`https://github.com/apps/${env.githubApp.slug as string}/installations/new`);
  url.searchParams.set('state', state);
  return url.toString();
}

/**
 * Whether a surface may show Market Integrity (2026-09-25). The admin review
 * always may; the Terminal from `terminal`; the project page, the API and the
 * MCP server only at `public`. Fail closed: the default is `internal`.
 */
export function marketIntegrityVisible(env: ServerEnv, surface: 'admin' | 'terminal' | 'public'): boolean {
  if (surface === 'admin') return true;
  const level = env.hey.marketIntegrityExposure;
  return surface === 'terminal' ? level === 'terminal' || level === 'public' : level === 'public';
}

/**
 * Whether an exit-pattern classification may be named on that surface (2026-11-22, founder delegation): the
 * admin review always; the Research Terminal only with `HEY_MARKET_INTEGRITY_EXIT_LABELS_TERMINAL=true` beside
 * Market Integrity reaching the Terminal; a public surface never — the page, the API, the MCP, the evidence
 * receipt, the ledger's public events, alerts, webhooks, Telegram and datasets. The older
 * `HEY_MARKET_INTEGRITY_EXIT_LABELS` is retired: it opens nothing.
 */
export function marketIntegrityExitLabelsVisible(env: ServerEnv, surface: 'admin' | 'terminal' | 'public'): boolean {
  if (surface === 'admin') return true;
  if (surface === 'public') return false;
  return env.hey.marketIntegrityExitLabelsTerminal && marketIntegrityVisible(env, 'terminal');
}

/** AI must be opt-in; every caller checks this before doing enrichment work. */
/**
 * The reads of official X accounts (2026-10-18), through TweetAPI since 2026-12-19: on only with the flag set to
 * exactly "true" AND a key. Either missing, no request is made and nothing is written.
 */
export function isTweetApiEnabled(env: ServerEnv): boolean {
  return env.tweetapi.enabled && typeof env.tweetapi.apiKey === 'string' && env.tweetapi.apiKey.length > 0;
}

/** twitterapis (2026-12-19): parsed and kept, read by no job; HEY reads X through TweetAPI. */
export function isTwitterApisEnabled(env: ServerEnv): boolean {
  return env.twitterapis.enabled && typeof env.twitterapis.apiKey === 'string' && env.twitterapis.apiKey.length > 0;
}

/**
 * Bounded X research (2026-10-20). Announcements and the opportunity queue make no provider call and need only
 * their own switch (and are read in the web process, which never holds the key); everything that asks TweetAPI
 * also needs `isTweetApiEnabled` — the master switch turns every X read off at once. These three are the
 * worker's checks: the web never holds the key, so its checks read `workerXResearchSwitches` (apps/web
 * `lib/admin-config.ts`), which takes the key's presence from `HEY_WORKER_HAS_TWEETAPI_KEY`.
 */
export function isXAnnouncementsEnabled(env: ServerEnv): boolean {
  return env.xResearch.announcements;
}
export function isXOpportunitiesEnabled(env: ServerEnv): boolean {
  return env.xResearch.opportunities;
}
export function isXOpportunityContextEnabled(env: ServerEnv): boolean {
  return env.xResearch.opportunities && isTweetApiEnabled(env);
}
export function isXEcosystemWatchEnabled(env: ServerEnv): boolean {
  return env.xResearch.ecosystemWatch && isTweetApiEnabled(env);
}
export function isXPostRecheckEnabled(env: ServerEnv): boolean {
  return env.xResearch.postRecheck && isTweetApiEnabled(env);
}

export function isAiEnabled(env: ServerEnv): boolean {
  return env.ai.provider !== 'disabled' && env.ai.dailyBudgetUsd > 0 && Boolean(env.ai.apiKey);
}

/** Bounties are open: the flag, a live token, and a treasury to pay from (M13-B). */
export function isBountiesOpen(env: ServerEnv): boolean {
  return (
    env.hey.bountiesEnabled &&
    env.hey.status === 'live' &&
    env.hey.tokenAddress !== null &&
    env.hey.treasuryAddress !== null
  );
}

/** The vote is open to run: the flag and a live token (M13-D). */
export function isHolderVoteOpen(env: ServerEnv): boolean {
  return env.hey.holderVoteEnabled && env.hey.status === 'live' && env.hey.tokenAddress !== null;
}

/** Early access is open: the flag and a live token (M13-F). */
export function isEarlyAccessOpen(env: ServerEnv): boolean {
  return env.hey.earlyAccessEnabled && env.hey.status === 'live';
}

/** API keys are open: the flag and a live token (M13-E). */
export function isApiKeysOpen(env: ServerEnv): boolean {
  return env.hey.apiCreditsEnabled && env.hey.status === 'live' && env.hey.tokenAddress !== null;
}

/** Bonds are open: the flag, a live token, and a treasury to hold them (M13-C). */
export function isBondsOpen(env: ServerEnv): boolean {
  return (
    env.hey.bondsEnabled &&
    env.hey.status === 'live' &&
    env.hey.tokenAddress !== null &&
    env.hey.treasuryAddress !== null
  );
}

/**
 * Mail is opt-in twice over: the flag, and a configuration that validated.
 * Every send path checks this and no-ops when it is false, so development and
 * CI behave exactly like production minus the message.
 */
export function isMailEnabled(env: ServerEnv): boolean {
  return env.mail.enabled && Boolean(env.mail.apiKey) && Boolean(env.mail.from);
}

/**
 * The HEY Telegram bot (2026-09-30, docs/TELEGRAM.md) is on when the flag is
 * set and the token, the webhook secret and the username are all present.
 * Off, the account page says Telegram is not available yet, the webhook
 * answers 404 and nothing is delivered.
 */
export function isTelegramBotEnabled(env: ServerEnv): boolean {
  return env.telegram.enabled && Boolean(env.telegram.botToken) && Boolean(env.telegram.webhookSecret) && Boolean(env.telegram.botUsername);
}

/**
 * The secret the admin-only Telegram actor key is derived from (2026-10-11): `TELEGRAM_ACTOR_SECRET`,
 * else the session secret, else nothing — and with nothing, no actor is recorded (never a key made
 * up from a default).
 */
export function telegramActorSecret(env: ServerEnv): string | undefined {
  return env.telegram.actorSecret ?? env.sessionSecret;
}

/** The bot's public link, `https://t.me/<username>`, or undefined while the bot is off. */
export function telegramBotUrl(env: ServerEnv): string | undefined {
  return isTelegramBotEnabled(env) ? `https://t.me/${env.telegram.botUsername as string}` : undefined;
}

/**
 * The Mini App's short name (2026-10-06, docs/TELEGRAM.md "The Mini App"), only while the bot is
 * on and the founder has named it: what the bot's direct links (`t.me/<bot>/<short name>`) and the
 * menu button wait for. Undefined, nothing links the Mini App.
 */
export function telegramMiniAppShortName(env: ServerEnv): string | undefined {
  return isTelegramBotEnabled(env) && env.telegram.miniAppShortName ? env.telegram.miniAppShortName : undefined;
}

/**
 * HEY's own public channel (2026-10-14, docs/TELEGRAM.md "The HEY channel"): its numeric chat id,
 * only while the bot is on and the founder has set it. Undefined, `POST_CHANNEL_DIGEST` posts nothing.
 */
export function telegramChannelId(env: ServerEnv): number | undefined {
  if (!isTelegramBotEnabled(env) || !env.telegram.channelId) return undefined;
  const id = Number(env.telegram.channelId);
  return Number.isSafeInteger(id) ? id : undefined;
}

/** Telegram ops alerts are on when both the bot token and the chat id are set. */
export function isTelegramAlertsEnabled(env: ServerEnv): boolean {
  return Boolean(env.alerts.telegramBotToken) && Boolean(env.alerts.telegramChatId);
}

/** Both Search Console values are set; the key itself is only parsed by the client that uses it. */
export function isSearchConsoleConfigured(env: ServerEnv): boolean {
  return Boolean(env.searchConsole.credentialsJson && env.searchConsole.site);
}

/**
 * Where explorer reads go (2026-09-12; keyed only since 2026-09-30): the PRO
 * API with the chain and key, and nowhere without a key. The instance itself
 * is no longer read — its CDN challenges non-browser clients, and the founder
 * ruled on 2026-09-30 that HEY does not rely on an agent string getting past
 * it — so without `RH_BLOCKSCOUT_API_KEY` every explorer read is "not read".
 * Explorer links for people always use `chain.blockscoutBaseUrl`.
 */
export function explorerApiFor(chain: {
  chainId: number;
  blockscoutBaseUrl?: string | undefined;
  blockscoutApiKey?: string | undefined;
}): { baseUrl: string; chainId: number; apiKey: string } | undefined {
  if (!chain.blockscoutApiKey) return undefined;
  return { baseUrl: 'https://api.blockscout.com', chainId: chain.chainId, apiKey: chain.blockscoutApiKey };
}
