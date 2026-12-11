import { describe, expect, it } from 'vitest';

import { chainMarketMeasured, CHAIN_MARKET_LINE_REASONS, classifyChainTokenMarket, type ChainMarketEvidence } from './chain-market';
import { BASE_MARKET_LINES, chainMarketLinesFor, CHAIN_MARKET_LINE_CHAINS, MARKET_MEASURED_CHAINS, marketThresholdsFor } from './market-thresholds';
import { CHAIN_MARKET_LINE_REASON_WORDS, marketWords, TOKEN_MARKET_PUBLIC_REASON_WORDS } from './market-status-words';
import { classifyTokenMarket } from './token-market';
import { DISCOVERY_GAP_WITHHELD_REASONS, DISCOVERY_GAP_WITHHELD_WORDS } from './withheld-words';
import { tooFewComparableMarketsOnChainNamed } from './chain-words';

/**
 * Base's market lines (2026-12-11, founder "ikut cadangan kau, buat semua"): ACTIVE_MARKET on Base needs $20,000 of
 * liquidity and $1,000 of measured 24 h volume; every other rule is Robinhood Chain's own, applied unchanged.
 */
const now = new Date('2026-12-11T12:00:00Z');
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);
const reading = (liquidityUsd: number, volume24hUsd: number | undefined, extra: Partial<NonNullable<ChainMarketEvidence['latest']>> = {}, ageHours = 2): ChainMarketEvidence => ({
  now,
  latestObservedAt: hoursAgo(ageHours),
  latest: { observedAt: hoursAgo(ageHours), liquidityUsd, ...(volume24hUsd === undefined ? {} : { volume24hUsd }), fdvUsd: liquidityUsd * 20, ...extra },
});

describe('Base’s own market lines', () => {
  it('lives in one place, Base alone, never Robinhood Chain’s thresholds', () => {
    expect(BASE_MARKET_LINES).toMatchObject({ chainId: 8453, activeMinLiquidityUsd: 20_000, lowLiquidityExitUsd: 24_000, activeMinVolume24hUsd: 1_000, cohortMinMeasuredMarkets: 20 });
    expect(chainMarketLinesFor(8453)).toBe(BASE_MARKET_LINES);
    expect(chainMarketLinesFor(4663)).toBeNull();
    expect(chainMarketLinesFor(1)).toBeNull();
    expect(CHAIN_MARKET_LINE_CHAINS).toEqual([8453]);
    // Robinhood Chain's market measurement is unchanged: its sweep and cohort read 4663 alone, and Base has no home thresholds.
    expect(MARKET_MEASURED_CHAINS).toEqual([4663]);
    expect(marketThresholdsFor(8453)).toBeNull();
  });

  it('is active at $20,000 of liquidity and $1,000 of volume', () => {
    expect(classifyChainTokenMarket(reading(20_000, 1_000), BASE_MARKET_LINES)).toEqual({ status: 'ACTIVE_MARKET', reason: 'liquidity_and_volume' });
    expect(classifyChainTokenMarket(reading(97_000, 7_600), BASE_MARKET_LINES)).toEqual({ status: 'ACTIVE_MARKET', reason: 'liquidity_and_volume' });
  });

  it('reads liquidity under $20,000 as low, whatever Robinhood Chain’s $5,000 line says', () => {
    // Robinhood Chain would call $10K with $5K of volume active; Base's own line holds it low.
    expect(classifyTokenMarket(reading(10_000, 5_000)).status).toBe('ACTIVE_MARKET');
    expect(classifyChainTokenMarket(reading(10_000, 5_000), BASE_MARKET_LINES)).toEqual({ status: 'LOW_LIQUIDITY', reason: 'liquidity_below_chain_line' });
    expect(classifyChainTokenMarket(reading(3_000, 5_000), BASE_MARKET_LINES)).toEqual({ status: 'LOW_LIQUIDITY', reason: 'liquidity_below_chain_line' });
    expect(classifyChainTokenMarket(reading(19_999, undefined), BASE_MARKET_LINES)).toEqual({ status: 'LOW_LIQUIDITY', reason: 'liquidity_below_chain_line' });
  });

  it('holds a market already low until it reaches the $24,000 exit line, 20% above the active line (2026-12-11)', () => {
    expect(BASE_MARKET_LINES.lowLiquidityExitUsd).toBe(24_000);
    // Never low before: $22K with volume is active.
    expect(classifyChainTokenMarket(reading(22_000, 5_000), BASE_MARKET_LINES)).toEqual({ status: 'ACTIVE_MARKET', reason: 'liquidity_and_volume' });
    expect(classifyChainTokenMarket(reading(22_000, 5_000), BASE_MARKET_LINES, null)).toEqual({ status: 'ACTIVE_MARKET', reason: 'liquidity_and_volume' });
    // Already low: $22K stays low, $24K leaves.
    expect(classifyChainTokenMarket(reading(22_000, 5_000), BASE_MARKET_LINES, 'LOW_LIQUIDITY')).toEqual({ status: 'LOW_LIQUIDITY', reason: 'liquidity_below_chain_line' });
    expect(classifyChainTokenMarket(reading(24_000, 5_000), BASE_MARKET_LINES, 'LOW_LIQUIDITY')).toEqual({ status: 'ACTIVE_MARKET', reason: 'liquidity_and_volume' });
    // An active market only falls at the active line.
    expect(classifyChainTokenMarket(reading(20_500, 5_000), BASE_MARKET_LINES, 'ACTIVE_MARKET')).toEqual({ status: 'ACTIVE_MARKET', reason: 'liquidity_and_volume' });
  });

  it('reads a traded volume under $1,000 as below the active line, never active', () => {
    expect(classifyTokenMarket(reading(50_000, 383)).status).toBe('ACTIVE_MARKET');
    expect(classifyChainTokenMarket(reading(50_000, 383), BASE_MARKET_LINES)).toEqual({ status: 'TRADING_INACTIVE', reason: 'volume_below_chain_line' });
    expect(classifyChainTokenMarket(reading(50_000, 999.99), BASE_MARKET_LINES).reason).toBe('volume_below_chain_line');
  });

  it('applies every other home rule unchanged: stale, unknown and frozen volume, no current reading, launch pools, dust', () => {
    expect(classifyChainTokenMarket(reading(50_000, 0.5), BASE_MARKET_LINES)).toEqual({ status: 'TRADING_INACTIVE', reason: 'no_volume_24h' });
    // A volume the reader drops as frozen arrives as none: `volume_unknown`, never active.
    expect(classifyChainTokenMarket(reading(50_000, undefined), BASE_MARKET_LINES)).toEqual({ status: 'INSUFFICIENT_DATA', reason: 'volume_unknown' });
    // The 36-hour fallback is read when the reading carries no volume.
    expect(classifyChainTokenMarket({ ...reading(50_000, undefined), recentVolume: { observedAt: hoursAgo(10), volume24hUsd: 4_000 } }, BASE_MARKET_LINES).status).toBe('ACTIVE_MARKET');
    expect(classifyChainTokenMarket(reading(50_000, 5_000, {}, 40), BASE_MARKET_LINES)).toEqual({ status: 'INSUFFICIENT_DATA', reason: 'reading_not_current' });
    expect(classifyChainTokenMarket(reading(50_000, 5_000, {}, 24 * 31), BASE_MARKET_LINES)).toEqual({ status: 'INSUFFICIENT_DATA', reason: 'readings_stale' });
    expect(classifyChainTokenMarket(reading(40_000, 5_000, { fdvUsd: 60_000 }), BASE_MARKET_LINES)).toEqual({ status: 'ACTIVE_MARKET', reason: 'launch_pool_trading' });
    expect(classifyChainTokenMarket(reading(8_000, 5_000, { fdvUsd: 10_000 }), BASE_MARKET_LINES)).toEqual({ status: 'ACTIVE_MARKET', reason: 'launch_pool_trading' });
    expect(classifyChainTokenMarket(reading(50, 5_000), BASE_MARKET_LINES)).toEqual({ status: 'NO_LIQUIDITY', reason: 'no_liquidity' });
    expect(classifyChainTokenMarket({ now }, BASE_MARKET_LINES)).toEqual({ status: 'INSUFFICIENT_DATA', reason: 'no_readings' });
    expect(classifyChainTokenMarket({ ...reading(50_000, 5_000), decimals: 0 }, BASE_MARKET_LINES).reason).toBe('not_a_fungible_token');
  });

  it('counts a market as measured only when active by the lines and more than a launch pool', () => {
    expect(chainMarketMeasured('ACTIVE_MARKET', 'liquidity_and_volume')).toBe(true);
    expect(chainMarketMeasured('ACTIVE_MARKET', 'launch_pool_trading')).toBe(false);
    expect(chainMarketMeasured('TRADING_INACTIVE', 'volume_below_chain_line')).toBe(false);
    expect(chainMarketMeasured(null, null)).toBe(false);
  });

  it('words the two line reasons with Base’s ruled figures, and the cohort’s withheld reason as the founder wrote it', () => {
    expect(Object.keys(CHAIN_MARKET_LINE_REASON_WORDS).sort()).toEqual([...CHAIN_MARKET_LINE_REASONS].sort());
    expect(CHAIN_MARKET_LINE_REASON_WORDS.liquidity_below_chain_line).toContain(`$${BASE_MARKET_LINES.activeMinLiquidityUsd.toLocaleString('en-US')}`);
    expect(CHAIN_MARKET_LINE_REASON_WORDS.volume_below_chain_line).toContain(`$${BASE_MARKET_LINES.activeMinVolume24hUsd.toLocaleString('en-US')}`);
    for (const reason of CHAIN_MARKET_LINE_REASONS) expect(TOKEN_MARKET_PUBLIC_REASON_WORDS[reason]).toBe(CHAIN_MARKET_LINE_REASON_WORDS[reason]);
    expect(marketWords('LOW_LIQUIDITY', 'liquidity_below_chain_line').sentence).toBe(`Low liquidity: ${CHAIN_MARKET_LINE_REASON_WORDS.liquidity_below_chain_line}.`);
    expect(DISCOVERY_GAP_WITHHELD_REASONS).toContain('too_few_comparable_markets');
    expect(DISCOVERY_GAP_WITHHELD_WORDS.too_few_comparable_markets).toMatch(/^Not measured — /);
    expect(tooFewComparableMarketsOnChainNamed('Base')).toBe('Not measured on Base yet: too few comparable markets');
  });
});
