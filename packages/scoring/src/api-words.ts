/**
 * The state vocabularies HEY's machine surfaces carry outside the project answer (2026-11-30, state-machine audit #4, #5,
 * #8, #9, #10 and #15): the partner cards (`/api/v1/scan`, `/api/v1/builder`), the token lookup, the error envelope,
 * webhook subscriptions and the live scan. Each was a closed `enum`, a literal union or a sentence; the one registry
 * now declares each, the OpenAPI document lists its values as `x-hey-known-values` and the SDK
 * exports its list. A value is added, never renamed, and a partner reads one it does not know as unknown (machine
 * rule 10).
 *
 * A word module: it imports nothing at run time (`word-modules.test.ts`).
 */
import type { ActivityStatusWordsKey } from './activity-words';

/**
 * The scan card's `status` (`/api/v1/scan`): HEY's activity status in lower case (`shipping`, `active`, …), the same
 * status the project page shows. Not the builder card's `status`, which is a coarser freshness bucket
 * ({@link PARTNER_BUILDER_STATUSES}); the builder card carries this status upper-cased as `hey_status`.
 */
export const PARTNER_ACTIVITY_STATUSES = ['shipping', 'active', 'quiet', 'dormant', 'resumed', 'unknown'] as const satisfies readonly Lowercase<ActivityStatusWordsKey>[];
export type PartnerActivityStatus = (typeof PARTNER_ACTIVITY_STATUSES)[number];

/**
 * The builder card's `status` (`/api/v1/builder`): a freshness bucket over the activity status, for a partner that prints
 * one word. `active` here is SHIPPING, ACTIVE or RESUMED; `stale` is QUIET; `dormant` is DORMANT; `unknown` is UNKNOWN.
 * Read `hey_status` for the status itself. There is no `abandoned`: HEY sees silence, not intent.
 */
export const PARTNER_BUILDER_STATUSES = ['active', 'stale', 'dormant', 'unknown'] as const;
export type PartnerBuilderStatusCode = (typeof PARTNER_BUILDER_STATUSES)[number];

export const PARTNER_BUILDER_STATUS_WORDS: Readonly<Record<PartnerBuilderStatusCode, string>> = {
  active: 'Building now: shipping, active or resumed',
  stale: 'Quiet: no counted ship in 30 days',
  dormant: 'Dormant: no counted ship in 60 days',
  unknown: 'Not measured — activity unknown',
};

/** The builder bucket each activity status reads as: the one mapping (`PARTNER_STATUS` in `@hey/domain` restates it). */
export const PARTNER_BUILDER_STATUS_OF: Readonly<Record<ActivityStatusWordsKey, PartnerBuilderStatusCode>> = {
  SHIPPING: 'active',
  ACTIVE: 'active',
  RESUMED: 'active',
  QUIET: 'stale',
  DORMANT: 'dormant',
  UNKNOWN: 'unknown',
};

/** Why the scan card found no project (`reason`, beside `found: false`); absent on an unpublished token, which carries `scan_url`. */
export const SCAN_CARD_REASONS = ['chain', 'not_a_token', 'issuer_token'] as const;
export type ScanCardReason = (typeof SCAN_CARD_REASONS)[number];

export const SCAN_CARD_REASON_WORDS: Readonly<Record<ScanCardReason, string>> = {
  chain: 'A chain HEY does not index',
  not_a_token: 'Not a token: the zero address stands for the native coin',
  issuer_token: 'An issuer’s own token, never a project on HEY',
};

/** What HEY holds for a token it has no published page for (`research_state` on the not-found scan card). */
export const SCAN_RESEARCH_STATES = ['not_researched', 'not_published', 'not_indexed'] as const;
export type ScanResearchState = (typeof SCAN_RESEARCH_STATES)[number];

export const SCAN_RESEARCH_STATE_WORDS: Readonly<Record<ScanResearchState, string>> = {
  not_researched: 'A launch record HEY indexed and has not published',
  not_published: 'Held by HEY, with no launch record it shows',
  not_indexed: 'Not in HEY’s index',
};

/** Why a partner card's counts are or are not measurements (`coverage` on the scan card). */
export const PARTNER_COVERAGE_STATES = ['measured', 'no_source', 'not_researched', 'not_read'] as const;
export type PartnerCoverageState = (typeof PARTNER_COVERAGE_STATES)[number];

export const PARTNER_COVERAGE_WORDS: Readonly<Record<PartnerCoverageState, string>> = {
  measured: 'Measured: HEY reads a builder source for the project',
  no_source: 'Not measured — no builder source linked',
  not_researched: 'Not measured — activity not researched yet',
  not_read: 'Not read — HEY could not read the project’s activity facts for this answer',
};

/** Whether the token lookup (`/api/token/{chainId}/{address}`) found a published project. `unknown` is an answer, not an error. */
export const TOKEN_LOOKUP_STATUSES = ['published', 'unknown'] as const;
export type TokenLookupStatus = (typeof TOKEN_LOOKUP_STATUSES)[number];

export const TOKEN_LOOKUP_STATUS_WORDS: Readonly<Record<TokenLookupStatus, string>> = {
  published: 'A published project holds this token',
  unknown: 'HEY has not published a project for this token: a statement about HEY’s index, not about the token',
};

/**
 * Why an error answered as it did (`reason` on the error envelope, beside `error`): a refused key or partner, a route a
 * partner key is not permitted, the Terminal's holder routes, a page published only on another chain, and the logo
 * route's refusals. The top-level `error` code keeps its meaning; `reason` says which case.
 */
export const API_ERROR_REASONS = [
  'key_suspended',
  'account_suspended',
  'account_blocked',
  'partner_suspended',
  'partner_blocked',
  'route_not_permitted',
  'not_terminal_account',
  'published_on_another_chain',
  'published_elsewhere_not_read',
  'chain_unread',
  'missing_url',
  'host_not_allowed',
  'bad_size',
] as const;
export type ApiErrorReason = (typeof API_ERROR_REASONS)[number];

export const API_ERROR_REASON_WORDS: Readonly<Record<ApiErrorReason, string>> = {
  key_suspended: 'The API key is suspended',
  account_suspended: 'API access for the key’s account is suspended',
  account_blocked: 'API access for the key’s account is blocked',
  partner_suspended: 'API access for the partner is suspended',
  partner_blocked: 'API access for the partner is blocked',
  route_not_permitted: 'The partner key is not permitted this route group (`group` names it)',
  not_terminal_account: 'The key’s account is not admitted to the Research Terminal (the answer says why)',
  published_on_another_chain: 'The page is published on another chain only (`publishedOn` names each, `pageUrl` the page)',
  published_elsewhere_not_read: 'Not read — HEY could not check its other chains just now; the not-found answer covers Robinhood Chain only',
  chain_unread: 'Not read — HEY could not read whether the chain the call named is live just now (a 503 with a retry, never cached); never “not live”',
  missing_url: 'The logo route was asked for no image',
  host_not_allowed: 'The logo route takes images only from hosts HEY already reads logos from',
  bad_size: 'The logo route serves fixed sizes only',
};

/**
 * Why a webhook subscription is DISABLED (`disabledCause`, additive, beside the sentence `disabledReason`): its owner
 * disabled it, HEY's sender disabled it after repeated failed deliveries, or the account's last API key was revoked.
 * Absent when the subscription is not DISABLED, or when the stored sentence names none of the three (unknown, never a
 * guess).
 */
export const WEBHOOK_DISABLED_CAUSES = ['owner', 'delivery_failures', 'key_revoked'] as const;
export type WebhookDisabledCause = (typeof WEBHOOK_DISABLED_CAUSES)[number];

export const WEBHOOK_DISABLED_CAUSE_WORDS: Readonly<Record<WebhookDisabledCause, string>> = {
  owner: 'Disabled by its owner: re-enable it to resume',
  delivery_failures: 'Disabled automatically after failed deliveries: fix the endpoint, then re-enable it',
  key_revoked: 'Paused because the account’s API key was revoked: issue a new key, then re-enable it',
};

/**
 * Why HEY's live scan did not answer (`unavailableReason`, additive, beside `status: unavailable` on `POST /api/scan`):
 * the caller's own day of live scans, HEY's own scan budget, the one address's daily live reads, no chain node on this
 * host, or the chain refusing or not answering. `resumesAt` says when an allowance opens again, where HEY knows it. None
 * is a statement about the address.
 */
export const SCAN_UNAVAILABLE_REASONS = ['caller_allowance', 'budget', 'address_daily_limit', 'not_configured', 'chain_refused', 'chain_timeout'] as const;
export type ScanUnavailableReason = (typeof SCAN_UNAVAILABLE_REASONS)[number];

export const SCAN_UNAVAILABLE_REASON_WORDS: Readonly<Record<ScanUnavailableReason, string>> = {
  caller_allowance: 'Your live scans for today are used; they reset at midnight UTC',
  budget: 'HEY has spent what it set aside for scans today; scheduled indexing comes first',
  address_daily_limit: 'HEY has read this contract live as often as it does in a day',
  not_configured: 'No chain node is configured on this host, so nothing can be read',
  chain_refused: 'The chain refused HEY’s read just now; try again in a minute',
  chain_timeout: 'The chain did not answer in time; try again',
};

/**
 * Why HEY serves no figure from a third-party source on its machine surfaces (2026-12-08, founder approval: "boleh
 * mulakan"). DefiLlama's team (3 Dec and 8 Dec 2026) allows its Robinhood Chain value locked on HEY's free project pages,
 * credited "Source: DefiLlama" with a link to the protocol's DefiLlama page, and internal use of its listing to find
 * and cross-check projects, never a republication of its data; it reviews anything served through an API or MCP
 * separately. So the API, the MCP, the agent contract, A2A and the bot carry none of it: the field stays, null, with
 * `source_terms` beside it (`protocolEconomicsWithheld`, `tvlDaysWithheld`, `defiTvlWithheld`,
 * `externalListedWithheld`), and the coverage entry reads `WITHHELD` with that reason. Withheld, never zero or "none".
 */
export const SOURCE_TERMS_WITHHELD_REASONS = ['source_terms'] as const;
export type SourceTermsWithheldReason = (typeof SOURCE_TERMS_WITHHELD_REASONS)[number];

export const SOURCE_TERMS_WITHHELD_WORDS: Readonly<Record<SourceTermsWithheldReason, string>> = {
  source_terms: 'Not served here under the source’s terms: the project page shows its value locked with its source',
};

/** The one line a machine answer prints in place of DefiLlama's figures (2026-12-08): plain, no figure, no "verified". */
export const REGISTRY_FIGURES_NOT_SERVED_LINE =
  'Value locked: shown on the project page with its source (DefiLlama); not served here under the source’s terms.';

/**
 * The Research Terminal's words where DefiLlama's TVL, fees, revenue or DEX volume used to print (2026-12-08): the
 * Terminal is holder-gated, and DefiLlama cleared its figures for HEY's free project pages only. Never 0 or "none".
 */
export const REGISTRY_FIGURES_WITHHELD_TEXT = 'Not served here under the source’s terms';
export const REGISTRY_FIGURES_SOURCE_TEXT = 'Source: DefiLlama';
export const REGISTRY_FIGURES_WITHHELD_SENTENCE = `TVL, fees and revenue: ${REGISTRY_FIGURES_WITHHELD_TEXT.toLowerCase()}. ${REGISTRY_FIGURES_SOURCE_TEXT}.`;
