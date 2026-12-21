/**
 * Namespace `states` (multi-language phase 1). See ../README.md for the conventions.
 *
 * State words keyed by code that only server components draw: the market chip's title for each status and reason, the
 * classifier's reason clauses, the token check's reason sentences, the research level, a ship's backing, the shipping
 * streak, a launch's stage and the record age's definition. The short words a client tree can draw (activity status,
 * market labels, the token check, ages) are `statesClient`.
 *
 * The English is imported from the word modules that own it (`@hey/scoring/*-words`, `@hey/ui/state-words`), never
 * copied: those modules also feed the API, the SDK, the MCP and Telegram, which stay English (machine rule 10). A reader
 * sees these words by code (`t('market.help.LOW_LIQUIDITY')`), never by translating an English sentence.
 */
import { RESEARCH_LEVEL_WORDS, RESEARCHED_NO_BUILDER_SOURCE_WORDS } from '@hey/scoring/research-level-words';
import { TOKEN_MARKET_PUBLIC_REASON_WORDS, UNKNOWN_HEADS } from '@hey/scoring/market-status-words';
import { RECORD_AGE_DEFINITION } from '@hey/scoring/record-age-words';
import {
  ENTRY_EVIDENCE_KIND_WORDS,
  ENTRY_LINKS_HELP,
  ENTRY_OWN_WORD_HELP,
  ENTRY_OWN_WORD_LABEL,
  SHIP_VERIFICATION_WORDS,
  TOKEN_REASON_SENTENCES,
} from '@hey/scoring/verification-words';
import { CONTRACT_SOURCE_VERIFIED_LABEL, SHIP_EVENT_TYPE_LABELS } from '../format';
import { CONTRACT_SOURCE_KIND, LAUNCH_STAGE_LABEL, SHIP_PROJECT_WIDE_WORDS, TOKEN_MARKET_HELP, TOKEN_MARKET_REASON_HELP } from '../state-words';

export const states = {
  /** The four heads every "we do not know" is said under ("Not measured — …"). */
  heads: { ...UNKNOWN_HEADS },
  market: {
    /** The market chip's title: by status code, TOKEN_NOT_LAUNCHED, and the labels a reason chooses. */
    help: { ...TOKEN_MARKET_HELP },
    /** The more exact title of a reason whose readings do not settle a status (`UNCONFIRMED_MARKET_REASONS`). */
    reasonHelp: { ...TOKEN_MARKET_REASON_HELP },
    /** Each classifier reason as a clause (`TOKEN_MARKET_PUBLIC_REASON_WORDS`), keyed by the reason code. */
    reason: { ...TOKEN_MARKET_PUBLIC_REASON_WORDS },
  },
  verification: {
    /** Each token check reason in one reader sentence (`TOKEN_REASON_SENTENCES`), keyed by the reason code. */
    reason: { ...TOKEN_REASON_SENTENCES },
  },
  /** The research level's words ("Verified Builder" is a badge's name and is never translated). */
  researchLevel: {
    INDEXED: { ...RESEARCH_LEVEL_WORDS.INDEXED },
    RESEARCHED: { ...RESEARCH_LEVEL_WORDS.RESEARCHED },
    VERIFIED_BUILDER: { ...RESEARCH_LEVEL_WORDS.VERIFIED_BUILDER },
    noBuilderSource: { ...RESEARCHED_NO_BUILDER_SOURCE_WORDS },
  },
  /** What stands behind a ship, by its stored verification status. */
  shipVerification: { ...SHIP_VERIFICATION_WORDS },
  /** A ship as a row or a tile prints it (2026-12-20): its kind, what its entry links to, its time and its source. */
  ship: {
    kind: { ...SHIP_EVENT_TYPE_LABELS, [CONTRACT_SOURCE_KIND]: CONTRACT_SOURCE_VERIFIED_LABEL },
    notChecked: 'Not checked',
    entry: {
      ownWord: ENTRY_OWN_WORD_LABEL,
      ownWordHelp: ENTRY_OWN_WORD_HELP,
      links: 'Links {list}',
      linksHelp: ENTRY_LINKS_HELP,
      kind: { ...ENTRY_EVIDENCE_KIND_WORDS },
    },
    seenByHey: 'seen by HEY',
    seenHelp: 'HEY saw it then; the source gives no time, so it may have happened earlier.',
    source: 'Source',
    sourceLabel: 'Source: {title} (opens in a new tab)',
    codeChangesIn: 'Code changes in {repository}',
    /** A release titled with its version alone, with the repository it was cut from (Phase 2, 2026-12-21). */
    releaseIn: '{version} in {repository}',
    /** A ship of the whole project, not one chain's (Phase 2, 2026-12-21). */
    projectWide: SHIP_PROJECT_WIDE_WORDS.label,
    projectWideHelp: SHIP_PROJECT_WIDE_WORDS.help,
    /** Beside "Project-wide" on a page on several chains, when the ship counts as building. */
    countedOnce: 'Counted once',
    countedOnceHelp: 'A ship with no chain (a release, a code week, a feed entry) is the project’s own and counts once for its activity, whichever chains the project is on.',
  },
  /** Where a launch stands (Market Lens). */
  launchStage: { ...LAUNCH_STAGE_LABEL },
  shippingStreak: '{weeks}-week shipping streak',
  recordAge: { definition: RECORD_AGE_DEFINITION },
};
