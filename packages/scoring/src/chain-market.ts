import { discoveryGapMarketMeasurable, classifyTokenMarket, TOKEN_MARKET, tokenMarketVolume, type TokenMarketEvidence, type TokenMarketReason, type TokenMarketStatusValue } from './token-market';
import type { ChainMarketLines } from './market-thresholds';

/**
 * Another chain's market status by its own lines (D7; Base's ruled 2026-12-11, `BASE_MARKET_LINES`).
 *
 * Robinhood Chain's classifier (`classifyTokenMarket`) runs unchanged on the chain's evidence — the classifier itself is
 * not touched, so nothing Robinhood Chain reads can move — and only the active-market line is then held to the chain's
 * own figures, in the classifier's own order:
 *  - a market that is more than dust and not a launch-pool shape, but holds less than `activeMinLiquidityUsd`, is
 *    LOW_LIQUIDITY (`liquidity_below_chain_line`). The home classifier tests the low line before whether the reading is
 *    current or traded, so every reason it reaches after that test (`reading_not_current`, `volume_unknown`,
 *    `no_volume_24h`, `liquidity_not_current`, `liquidity_and_volume`, and its own low reasons) reads the chain's line;
 *  - an active market whose measured 24 h volume is below `activeMinVolume24hUsd` is TRADING_INACTIVE
 *    (`volume_below_chain_line`): it traded, less than the chain's active market needs.
 * Everything else is the home classifier's answer: a stale or missing reading, a launch pool, an implausible figure,
 * dust. The chain's own exit band applies (`lowLiquidityExitUsd`): a market whose stored state is LOW_LIQUIDITY reads the
 * exit line instead of the active line, so it stays low until its liquidity reaches the exit line. Robinhood Chain's
 * classifier still gets no `previousStatus`, so its own band never reads another chain's state.
 *
 * The evidence is one series of readings, as another chain holds (DEX Screener's pools of the token summed): no other
 * pool, chain index, trade record, liquidity high or drain, which only Robinhood Chain's index keeps.
 */
export type ChainMarketEvidence = Pick<TokenMarketEvidence, 'latestObservedAt' | 'recentVolume' | 'decimals' | 'now'> & {
  latest?: Omit<NonNullable<TokenMarketEvidence['latest']>, 'quoteSideThin'>;
};

/** The two reasons another chain's lines add; never written to `tokens.market_status_reason` (its check is unchanged). */
export const CHAIN_MARKET_LINE_REASONS = ['liquidity_below_chain_line', 'volume_below_chain_line'] as const;
export type ChainMarketLineReason = (typeof CHAIN_MARKET_LINE_REASONS)[number];

export type ChainMarketClassification = {
  status: TokenMarketStatusValue;
  reason: TokenMarketReason | ChainMarketLineReason;
};

/** The home reasons reached after the classifier's low-liquidity test, on a reading that is not a launch-pool shape. */
const PAST_THE_LOW_LINE: ReadonlySet<string> = new Set([
  'liquidity_below_threshold',
  'liquidity_below_exit_threshold',
  'reading_not_current',
  'volume_unknown',
  'no_volume_24h',
  'liquidity_not_current',
  'liquidity_and_volume',
]);

export function classifyChainTokenMarket(
  evidence: ChainMarketEvidence,
  lines: ChainMarketLines,
  previousStatus?: TokenMarketStatusValue | null,
): ChainMarketClassification {
  const home = classifyTokenMarket(evidence);
  const latest = evidence.latest;
  if (!latest) return home;
  const launchShaped = latest.fdvUsd !== undefined && latest.fdvUsd > 0 && latest.liquidityUsd >= latest.fdvUsd * TOKEN_MARKET.ownSupplyShareOfFdv;
  if (launchShaped) return home;
  const lowLine = previousStatus === 'LOW_LIQUIDITY' ? lines.lowLiquidityExitUsd : lines.activeMinLiquidityUsd;
  if (PAST_THE_LOW_LINE.has(home.reason) && latest.liquidityUsd > TOKEN_MARKET.dustLiquidityUsd && latest.liquidityUsd < lowLine) {
    return { status: 'LOW_LIQUIDITY', reason: 'liquidity_below_chain_line' };
  }
  if (home.status === 'ACTIVE_MARKET' && home.reason === 'liquidity_and_volume') {
    const volume = tokenMarketVolume(evidence);
    if (volume !== undefined && volume < lines.activeMinVolume24hUsd) return { status: 'TRADING_INACTIVE', reason: 'volume_below_chain_line' };
  }
  return home;
}

/**
 * Whether a chain's market is one its lines measure: ACTIVE_MARKET by the chain's own lines and more than a launch pool
 * (the Discovery Gap's own market test, `discoveryGapMarketMeasurable`). The count the chain's cohort switch reads.
 */
export function chainMarketMeasured(status: string | null | undefined, reason: string | null | undefined): boolean {
  return status === 'ACTIVE_MARKET' && discoveryGapMarketMeasurable(status, null, reason);
}

/** Whether a stored value is one of the chain line reasons. */
export function isChainMarketLineReason(value: string | null | undefined): value is ChainMarketLineReason {
  return typeof value === 'string' && (CHAIN_MARKET_LINE_REASONS as readonly string[]).includes(value);
}
