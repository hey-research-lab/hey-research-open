import { DISCOVERY_GAP, STILL_BUILDING, UNDER_THE_RADAR } from './config';
import { MARKET_INTEGRITY } from './market-integrity';
import { TOKEN_MARKET } from './token-market';
import { VALUATION_PLAUSIBILITY } from './valuation-plausibility';

/**
 * The market thresholds per chain (multichain WP1.8, 2026-11-12; D3).
 *
 * Every market threshold HEY applies — what an active market is, when a market is too thin to measure, when a
 * valuation is plausible, when a liquidity move is a removal, the Discovery Gap, Under the Radar and Still Building —
 * was set and calibrated on Robinhood Chain's markets. Another chain's markets are not measured until a ruling sets
 * its thresholds: `marketThresholdsFor` answers null, which a caller reads as "not measured on this chain", never as a
 * zero or a pass. The answer for Robinhood Chain is the very constants the rules read (the same objects), so nothing
 * Robinhood Chain reads moves and the scoring rules digest is unchanged.
 *
 * The chain is the valuation gate's own (`VALUATION_PLAUSIBILITY.chainId`, held equal to `ROBINHOOD_CHAIN_ID` by its
 * test): `@hey/scoring` reads no configuration.
 */
export type MarketThresholds = {
  readonly chainId: number;
  readonly tokenMarket: typeof TOKEN_MARKET;
  readonly discoveryGap: typeof DISCOVERY_GAP;
  readonly underTheRadar: typeof UNDER_THE_RADAR;
  readonly stillBuilding: typeof STILL_BUILDING;
  readonly valuationPlausibility: typeof VALUATION_PLAUSIBILITY;
  readonly marketIntegrity: typeof MARKET_INTEGRITY;
};

const ROBINHOOD_MARKET_THRESHOLDS: MarketThresholds = {
  chainId: VALUATION_PLAUSIBILITY.chainId,
  tokenMarket: TOKEN_MARKET,
  discoveryGap: DISCOVERY_GAP,
  underTheRadar: UNDER_THE_RADAR,
  stillBuilding: STILL_BUILDING,
  valuationPlausibility: VALUATION_PLAUSIBILITY,
  marketIntegrity: MARKET_INTEGRITY,
};

/** The chains whose markets HEY measures: Robinhood Chain alone until a ruling adds one. */
export const MARKET_MEASURED_CHAINS: readonly number[] = [ROBINHOOD_MARKET_THRESHOLDS.chainId];

/** A chain's market thresholds, or null: not measured on this chain (never a zero, never a pass). */
export function marketThresholdsFor(chainId: number): MarketThresholds | null {
  return chainId === ROBINHOOD_MARKET_THRESHOLDS.chainId ? ROBINHOOD_MARKET_THRESHOLDS : null;
}

/**
 * Another chain's own market lines (D7), and the only place they live. Base's were ruled on 2026-12-11 by the founder
 * ("ikut cadangan kau, buat semua"), read from Base's own distribution (`data:base-market-distribution`, 44 of 1,305 Base
 * contracts listed: liquidity p25 $20.1K, 24 h volume p25 $383, median $7.6K). Robinhood Chain's lines are never read on
 * another chain (D3), and these are never read on Robinhood Chain: `marketThresholdsFor` and every constant the scoring
 * digest pins are untouched, so nothing Robinhood Chain reads moves.
 *
 * Every other market rule is Robinhood Chain's own, applied unchanged to the chain's readings
 * (the chain classifier in `chain-market.ts`): a reading older than 36 h is not current, a depth reading older than a week makes no
 * market active, a frozen volume is no volume, an unread volume is `volume_unknown`, a launch-pool shape is "Launch pool
 * only". Only the active-market line moves: liquidity of at least `activeMinLiquidityUsd` and a measured 24 h volume of at
 * least `activeMinVolume24hUsd`. A market already LOW_LIQUIDITY leaves it only at `lowLiquidityExitUsd`, 20% above the
 * line, as Robinhood Chain's own band does (`TOKEN_MARKET.lowLiquidityExitUsd`, ruled for Base by the founder on 2026-12-11,
 * "ikut cadangan kau, tambah 20% tu"), so a pool hovering at the line does not flap.
 *
 * The valuation gate runs rule 1 (`valuation_over_liquidity`) alone on another chain (ruling of 2026-11-30, item 4): rules
 * 2, 3 and 5 need Robinhood Chain's listings or HEY's chain pool index and stay silent there.
 *
 * The chain's Discovery Gap and Under the Radar are measured in its own cohort only once at least
 * `cohortMinMeasuredMarkets` of its published pages hold their own token on a market these lines measure; below that every
 * page of the chain reads "Not measured on <chain> yet: too few comparable markets" (`too_few_comparable_markets`). It
 * turns on by itself at the line, with no further ruling. Still Building is not measured on another chain (it needs the
 * chain's daily closes, a separate package).
 *
 * `@hey/scoring` reads no configuration: the chain id is written here, held equal to `BASE_CHAIN_ID` by its test.
 */
export type ChainMarketLines = {
  readonly chainId: number;
  /** Stored beside every status and cohort these lines decide, so a reading says which lines it was measured against. */
  readonly rulesVersion: string;
  /** ACTIVE_MARKET needs at least this liquidity; below it (above dust) the market is LOW_LIQUIDITY. */
  readonly activeMinLiquidityUsd: number;
  /** A market already LOW_LIQUIDITY stays there until its liquidity reaches this exit line (the anti-flap band). */
  readonly lowLiquidityExitUsd: number;
  /** … and at least this measured 24 h volume; below it (above $1) the market is TRADING_INACTIVE. */
  readonly activeMinVolume24hUsd: number;
  /** The chain's Discovery Gap and Under the Radar are measured only with at least this many measured markets. */
  readonly cohortMinMeasuredMarkets: number;
};

export const BASE_MARKET_LINES: ChainMarketLines = {
  chainId: 8453,
  rulesVersion: 'base-market-lines-2026-12-11',
  activeMinLiquidityUsd: 20_000,
  lowLiquidityExitUsd: 24_000,
  activeMinVolume24hUsd: 1_000,
  cohortMinMeasuredMarkets: 20,
};

/** The chains other than Robinhood Chain whose own market lines are ruled: Base alone. */
export const CHAIN_MARKET_LINE_CHAINS: readonly number[] = [BASE_MARKET_LINES.chainId];

/** A chain's own market lines, or null: no lines ruled there (never Robinhood Chain's, D3). */
export function chainMarketLinesFor(chainId: number): ChainMarketLines | null {
  return chainId === BASE_MARKET_LINES.chainId ? BASE_MARKET_LINES : null;
}
