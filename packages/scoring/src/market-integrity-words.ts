/**
 * Market Integrity's public state vocabularies (2026-11-30, state-machine audit §4): what `/api/projects/{slug}/market-integrity`
 * sends as `marketIntegrity.collapse`, `marketIntegrity.lockState` and `events[].kind`. They describe the tracked token
 * market, never whether development stopped, and decide nothing on HEY (product rule 1, as amended 2026-09-25). The
 * exit-pattern classification is not here: it is named in the Terminal only (2026-11-22) and no public vocabulary lists
 * it. Moved here from `market-integrity.ts`, which keeps its types and re-exports the words.
 *
 * A word module: it imports nothing at run time (`word-modules.test.ts`).
 */
import type { BuilderMarketConflict, CollapseLevel, IntegrityEventKind, LockState } from './market-integrity';

/** How far the tracked token's liquidity fell from the level it held. */
export const MARKET_INTEGRITY_COLLAPSE_LEVELS = ['NONE', 'DECLINE', 'COLLAPSE', 'SEVERE'] as const satisfies readonly CollapseLevel[];

export const MARKET_INTEGRITY_COLLAPSE_WORDS: Readonly<Record<CollapseLevel, string>> = {
  NONE: 'No fall from the level it held',
  DECLINE: 'Liquidity declined from the level it held',
  COLLAPSE: 'Liquidity collapsed from the level it held',
  SEVERE: 'Liquidity fell to almost nothing of the level it held',
};

/** The tracked token's HoodLock lock, as Market Integrity read it. */
export const MARKET_INTEGRITY_LOCK_STATES = ['NONE', 'ACTIVE', 'EXPIRED', 'WITHDRAWN'] as const satisfies readonly LockState[];

export const MARKET_INTEGRITY_LOCK_STATE_WORDS: Readonly<Record<LockState, string>> = {
  NONE: 'No lock HEY reads',
  ACTIVE: 'Locked',
  EXPIRED: 'A lock expired',
  WITHDRAWN: 'A locked deposit was withdrawn',
};

/** Plain words for each conflict between the building and the token market, for every surface to share. */
export const CONFLICT_COPY: Readonly<Record<BuilderMarketConflict, string>> = {
  BUILDER_ACTIVE_MARKET_GONE: 'HEY observed recent builder activity while the tracked token market had already lost most of its liquidity.',
  RECENT_SHIP_AFTER_LIQUIDITY_REMOVAL: 'The project shipped after the tracked token lost its liquidity.',
  RECENT_RELEASE_AFTER_MARKET_ABANDONED: 'The project published a release after HEY last saw a market for its token.',
  BUILDING_WITH_LOW_LIQUIDITY: 'The project is building while its token trades with little liquidity.',
  BUILDER_DORMANT_MARKET_ACTIVE: 'The token keeps trading while HEY has seen no meaningful building for a long time.',
  MARKET_ACTIVITY_WITHOUT_RECENT_BUILDING: 'The token keeps trading while recent building has gone quiet.',
  BUILDER_RESUMED_AFTER_MARKET_COLLAPSE: 'Building resumed after the tracked token market collapsed.',
};

/** The event kinds a public answer may carry: every kind but the Terminal-only exit-pattern classification. */
export type PublicIntegrityEventKind = Exclude<IntegrityEventKind, 'EXIT_PATTERN' | 'EXIT_PATTERN_HIGH_CONFIDENCE'>;

/** Plain words for each public market-integrity event kind (`events[].label`). */
export const MARKET_INTEGRITY_EVENT_KIND_WORDS: Readonly<Record<PublicIntegrityEventKind, string>> = {
  LIQUIDITY_COLLAPSE: 'Liquidity fell far below the level it held',
  MARKET_ACTIVITY_COLLAPSE: 'Trading fell far below its busiest week',
  TRADING_STOPPED: 'No trades recorded for a week or more',
  MIGRATION_DETECTED: 'Liquidity appears to have moved',
  LOCK_EXPIRED: 'A lock on this token expired',
  LOCK_WITHDRAWN: 'A locked deposit was withdrawn',
  MARKET_DATA_CONFLICT: 'Market sources disagree',
  ...CONFLICT_COPY,
};
