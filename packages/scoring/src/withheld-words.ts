/**
 * Why a Discovery Gap or Still Building is withheld, and the words for each reason: the one table every surface reads
 * (2026-10-28 simplicity study, CON-9). Moved out of `discovery-gap.ts` so it imports nothing at run time: the MCP
 * (`@hey/mcp-core`, bundled into the published stdio server) and the agent contract (`@hey/agent-provider-core`) read
 * it directly instead of keeping literal copies held equal by parity tests. `word-modules.test.ts` keeps it import-free.
 */
/**
 * Why a project has no Discovery Gap (hbm-v18, 2026-09-30; which markets are
 * measured is the market side's rule, `discoveryGapMarketMeasurable` in
 * `token-market.ts`), persisted beside
 * the gap as `components.discoveryGapWithheld` and sent by the API as
 * `discoveryGapWithheld`: a missing gap is "not measured, because …", never
 * a zero. In the order the rebuild tests them.
 */
/*
 * `active_pool_not_read` (hbm-v21, founder ruling F1, 2026-10-01): the market
 * is active only because another pool of the same token holds it, and HEY
 * holds no current reading of that pool to measure on — the thin pool's own
 * reading is never used instead.
 */
export const DISCOVERY_GAP_WITHHELD_REASONS = [
  'no_token',
  'market_not_live',
  'token_not_the_projects',
  'market_too_thin',
  'active_pool_not_read',
  'no_market_reading',
  'no_build_momentum',
  // hbm-v27 (2026-10-12, audit INV-4), appended so the list only grows: building HEY cannot read.
  'activity_unknown',
  /*
   * Base's market lines (2026-12-11, founder "ikut cadangan kau, buat semua"), appended the same way: another chain's
   * Discovery Gap is measured in its own cohort only once enough of its published pages hold their own token on a market
   * its lines measure (`ChainMarketLines.cohortMinMeasuredMarkets`, 20 on Base). Below that every page of the chain reads
   * this. Robinhood Chain's scorer never writes it, so `discovery_gap_days` never holds it.
   */
  'too_few_comparable_markets',
] as const;
export type DiscoveryGapWithheldReason = (typeof DISCOVERY_GAP_WITHHELD_REASONS)[number];

/** Each reason in words, for every surface that prints a missing gap (the Terminal, the MCP, the explain engine). */
export const DISCOVERY_GAP_WITHHELD_WORDS: Readonly<Record<DiscoveryGapWithheldReason, string>> = {
  no_token: 'Not measured — no tracked token',
  // The market's own label says what the market is (2026-10-28, CON-2): the gap's reason points at it, never restates it.
  market_not_live: 'Not measured — see market',
  token_not_the_projects: 'Not measured — the token is not tied to the project',
  market_too_thin: 'Not measured — market too thin',
  active_pool_not_read: 'Not measured — no reading of the pool that makes the market active',
  no_market_reading: 'Not measured — no current market reading',
  // "No building recorded" read beside a ship on record (2026-10-28, PROJ-5): what is missing is the score.
  no_build_momentum: 'Not measured — no Build Momentum',
  activity_unknown: 'Not measured — activity unknown',
  too_few_comparable_markets: 'Not measured — too few comparable markets on this chain',
};

/**
 * The "Not measured — …" label of a withheld badge or gap on a market HEY has not confirmed any reading for (2026-10-24
 * full audit INV-9, label only): `INSUFFICIENT_DATA` withheld under `market_too_thin` reads "market readings not
 * confirmed" — the market status's own "Readings not confirmed" — never "market too thin", a thinness nothing measured.
 * Moved here from the explain engine on 2026-11-30 so the MCP reads the same words (state-machine words); the code is
 * unchanged everywhere.
 */
export const MARKET_READINGS_NOT_CONFIRMED_LABEL = 'Not measured — market readings not confirmed';

/** A withheld reason's words beside the market's status: `market_too_thin` on `INSUFFICIENT_DATA` reads the label above. */
export function withheldMarketWords(words: string, reason: string, market: string | null | undefined): string {
  return reason === 'market_too_thin' && market === 'INSUFFICIENT_DATA' ? MARKET_READINGS_NOT_CONFIRMED_LABEL : words;
}

/** A stored reason read back: one of the list, or undefined for anything else (a row scored before hbm-v18). */
export function discoveryGapWithheldReason(value: unknown): DiscoveryGapWithheldReason | undefined {
  return typeof value === 'string' && (DISCOVERY_GAP_WITHHELD_REASONS as readonly string[]).includes(value) ? (value as DiscoveryGapWithheldReason) : undefined;
}

/**
 * Why Still Building was not measured (hbm-v19, 2026-09-30): the market it
 * would be measured on is not one HEY measures a drawdown on. Persisted beside
 * the badge as `components.stillBuildingWithheld` and sent by the API as
 * `stillBuildingWithheld`, beside `stillBuilding: false`, so "not measured"
 * is never read as "not met". The words are the Discovery Gap's for the same
 * market: one sentence per market, whichever badge it withholds.
 */
/*
 * `valuation_not_plausible` (hbm-v20, 2026-09-30): the valuation gate withheld
 * the current valuation (`valuation-plausibility.ts`), so there is no current
 * value to measure a drawdown against — not measured, never "not met".
 */
/*
 * hbm-v21 (2026-10-01), appended so the list only grows:
 * - `active_pool_not_read` (founder ruling F1): a market active only because
 *   another pool holds it, with no current reading of that pool;
 * - `no_token`, `no_market_reading`, `activity_unknown` (founder ruling F2):
 *   no tracked token, no current reading of the market, or building HEY
 *   cannot read (activity UNKNOWN) — HEY never measured the badge;
 * - `not_scored` (F2): never persisted by the scorer; the readers send it for
 *   a project with no score under the current rules yet.
 *
 * 2026-10-16 (audit #143, F2 enforced), appended the same way:
 * - `no_tracked_high`: a current, plausible reading of a measured market, but
 *   no plausible reading at least `minDrawdownAgeDays` old in the tracked-high
 *   window — a market HEY began reading under a week ago. There is no high to
 *   measure a drawdown from, so the badge is not measured; it used to read
 *   "No market context available." as measured and not met.
 *
 * hbm-v31 (2026-10-18, founder delegation "repair semua sekali", PA-17),
 * appended the same way:
 * - `builder_sources_unavailable`: every builder source of the project — each
 *   repository, changelog and feed of its own the refresh reads — is
 *   unavailable (a repository answering 404), so whether it kept building
 *   through a decline is not something HEY can see. The same ruling withholds
 *   the badge as `token_not_the_projects` on a token whose ticker another
 *   published project's token carries, and as `market_too_thin` on a market
 *   whose 24-hour volume is below `DISCOVERY_GAP.minVolume24hUsd` — reasons
 *   already on the list.
 */
export const STILL_BUILDING_WITHHELD_REASONS = [
  'market_not_live',
  'token_not_the_projects',
  'market_too_thin',
  'valuation_not_plausible',
  'no_token',
  'active_pool_not_read',
  'no_market_reading',
  'activity_unknown',
  'not_scored',
  'no_tracked_high',
  'builder_sources_unavailable',
] as const;
export type StillBuildingWithheldReason = (typeof STILL_BUILDING_WITHHELD_REASONS)[number];

export const STILL_BUILDING_WITHHELD_WORDS: Readonly<Record<StillBuildingWithheldReason, string>> = {
  market_not_live: DISCOVERY_GAP_WITHHELD_WORDS.market_not_live,
  token_not_the_projects: DISCOVERY_GAP_WITHHELD_WORDS.token_not_the_projects,
  market_too_thin: DISCOVERY_GAP_WITHHELD_WORDS.market_too_thin,
  valuation_not_plausible: 'Not measured — valuation not plausible',
  no_token: DISCOVERY_GAP_WITHHELD_WORDS.no_token,
  active_pool_not_read: DISCOVERY_GAP_WITHHELD_WORDS.active_pool_not_read,
  no_market_reading: DISCOVERY_GAP_WITHHELD_WORDS.no_market_reading,
  activity_unknown: 'Not measured — activity unknown',
  not_scored: 'Not measured — not scored yet',
  no_tracked_high: 'Not measured — no tracked high yet',
  builder_sources_unavailable: 'Not measured — builder sources stopped answering',
};

/** A stored reason read back: one of the list, or undefined for anything else (a row scored before hbm-v19). */
export function stillBuildingWithheldReason(value: unknown): StillBuildingWithheldReason | undefined {
  return typeof value === 'string' && (STILL_BUILDING_WITHHELD_REASONS as readonly string[]).includes(value) ? (value as StillBuildingWithheldReason) : undefined;
}

/**
 * Why a project's Build Momentum is not published (founder, 2026-11-15, "yes"): sent by the API as
 * `buildMomentumWithheld` beside a missing `buildMomentum`, so "not measured" is never read as 0 (machine rule 4).
 * Read by `buildMomentumWithheldOf` (`momentum.ts`), the one rule; the stored score is unchanged.
 * - `activity_unknown`: the activity status is UNKNOWN — HEY does not measure the project's building, so a stored
 *   score is not shown beside it (the status half of `activityMeasuredSql`);
 * - `builder_sources_unavailable`: the same, where the scorer filed the status UNKNOWN because every builder source
 *   stopped answering (`components.activityUnknownReason`, hbm-v37);
 * - `not_researched`: a stored 0 on a project whose activity research never ran (2026-09-25, A10-12);
 * - `not_scored`: no score under the current rules.
 */
export const BUILD_MOMENTUM_WITHHELD_REASONS = ['activity_unknown', 'builder_sources_unavailable', 'not_researched', 'not_scored'] as const;
export type BuildMomentumWithheldReason = (typeof BUILD_MOMENTUM_WITHHELD_REASONS)[number];

export const BUILD_MOMENTUM_WITHHELD_WORDS: Readonly<Record<BuildMomentumWithheldReason, string>> = {
  activity_unknown: 'Not measured — activity unknown',
  builder_sources_unavailable: 'Not measured — builder sources stopped answering',
  not_researched: 'Not measured — activity not researched yet',
  not_scored: 'Not measured — not scored yet',
};

/** A reason read back from an answer: one of the list, or undefined for anything else. */
export function buildMomentumWithheldReason(value: unknown): BuildMomentumWithheldReason | undefined {
  return typeof value === 'string' && (BUILD_MOMENTUM_WITHHELD_REASONS as readonly string[]).includes(value) ? (value as BuildMomentumWithheldReason) : undefined;
}

/**
 * Still Building as three states (2026-09-30, additive), sent beside `stillBuilding` — which keeps its v1 meaning — as
 * `stillBuildingState`. Moved here from `discovery-gap.ts` (2026-11-30, state-machine audit #5) so the registry declares
 * it; `discovery-gap.ts` and the agent contract re-export this one list.
 */
export const STILL_BUILDING_STATES = ['HELD', 'NOT_HELD', 'NOT_MEASURED'] as const;
export type StillBuildingStateCode = (typeof STILL_BUILDING_STATES)[number];

export const STILL_BUILDING_STATE_WORDS: Readonly<Record<StillBuildingStateCode, string>> = {
  HELD: 'Still Building',
  NOT_HELD: 'Not held — measured, and not met',
  NOT_MEASURED: 'Not measured',
};

/**
 * Under the Radar as three states (2026-10-18, PA-6), the API's `underTheRadar.state`: the same three words as Still
 * Building's (2026-11-30, audit #5).
 */
export const UNDER_THE_RADAR_STATES = ['HELD', 'NOT_HELD', 'NOT_MEASURED'] as const;
export type UnderTheRadarStateCode = (typeof UNDER_THE_RADAR_STATES)[number];

export const UNDER_THE_RADAR_STATE_WORDS: Readonly<Record<UnderTheRadarStateCode, string>> = {
  HELD: 'Under the Radar',
  NOT_HELD: 'Not held — measured, and not met',
  NOT_MEASURED: 'Not measured',
};

/** Why Under the Radar is not measured when the project sits in no cohort: the explain engine's `NOT_IN_COHORT`. */
export const UNDER_THE_RADAR_NOT_IN_COHORT = 'not_in_cohort';

/**
 * Why Under the Radar is not measured (`underTheRadar.reason`, beside `state: NOT_MEASURED`): the Discovery Gap's withheld
 * reasons, and `not_in_cohort` when the project sits in no cohort (2026-11-30, audit #5: it was documented as free text).
 */
export const UNDER_THE_RADAR_REASON_WORDS: Readonly<Record<DiscoveryGapWithheldReason | typeof UNDER_THE_RADAR_NOT_IN_COHORT, string>> = {
  ...DISCOVERY_GAP_WITHHELD_WORDS,
  not_in_cohort: 'Not measured — no comparable projects to rank against',
};
