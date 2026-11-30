/**
 * HEY's public state vocabularies, declared once (2026-11-13, state-machine audit: "one declared registry").
 *
 * Two audits in five days (2026-11-09, 2026-11-12) found the same pattern: a state or reason was added where it is
 * decided, and the surfaces that print it — the page, the bot, the API, the SDK, MCP, the agent contract, the explain
 * engine — kept their own copy of the list or its words, so a new reason read as an older one, or as nothing. This
 * module names every state machine a reader or an agent meets, with:
 *
 *  - `codes`: every value HEY writes, read from the word module that already owns the list (nothing is copied here);
 *  - `notKnown`: the codes that mean HEY could not measure or read — never a zero, a "no" or a pass (machine rule 4);
 *  - `words`: the reader's words for each code, from the same table every surface reads;
 *  - `fields`: where the code appears on HEY's public JSON, so the OpenAPI document can name its known values;
 *  - `sdkList`: the SDK's known-value list for it (`@hey-research-lab/sdk`), held equal by the web app's parity test.
 *
 * Since 2026-11-30 it covers every public state machine (`state-vocabulary-coverage.test.ts` fails when a word module carries a
 * list or a table of codes the registry does not declare), and the SDK and the OpenAPI document are held to all of it.
 *
 * It decides nothing: the deciding functions stay in the scorer and the domain. It imports only the word modules, which
 * import nothing at run time, so the MCP bundle and the agent contract can read it. `state-vocabulary.test.ts` holds
 * every entry to its tables (each code has words, `notKnown` is a subset, no code twice), and the web app's OpenAPI
 * test holds each documented field's `x-hey-known-values` to `codes`.
 *
 * The values are open: a partner must read an unknown value as unknown, never fail on it (machine rule 10). That is
 * why the OpenAPI document lists them as known values and not as a closed `enum`.
 */
import {
  ACTIVITY_STATUS_WORDS,
  CODE_WEEK_VERDICT_WORDS,
  UNKNOWN_ACTIVITY_REASON_WORDS,
  UNKNOWN_ACTIVITY_REASONS,
  type ActivityStatusWordsKey,
} from './activity-words';
import { CHAIN_NAMES, CHAIN_STANDINGS, chainStandingWordsOn, type ChainStanding } from './chain-words';
import {
  CONTRACT_CONTROL_EVENT_KINDS,
  CONTROL_COUNTERPARTY_KIND_WORDS,
  CONTROL_COUNTERPARTY_KINDS,
  CONTROL_EVENT_KIND_WORDS,
  CONTROL_TARGET_KIND_WORDS,
  CONTROL_TARGET_KINDS,
} from './control-words';
import { TOKEN_MARKET_LABELS, TOKEN_MARKET_REASON_WORDS } from './market-status-words';
import { RESEARCH_LEVEL_WORDS, type ResearchLevelWordsKey } from './research-level-words';
import {
  ENTRY_EVIDENCE_KIND_WORDS,
  ENTRY_OWN_WORD_LABEL,
  SHIP_VERIFICATION_WORDS,
  TOKEN_REASON_SENTENCES,
  TOKEN_VERIFICATION_REASONS,
  TOKEN_VERIFICATION_WORDS,
  type TokenVerificationWordsKey,
} from './verification-words';
import {
  BUILD_MOMENTUM_WITHHELD_REASONS,
  BUILD_MOMENTUM_WITHHELD_WORDS,
  DISCOVERY_GAP_WITHHELD_REASONS,
  DISCOVERY_GAP_WITHHELD_WORDS,
  STILL_BUILDING_WITHHELD_REASONS,
  STILL_BUILDING_WITHHELD_WORDS,
} from './withheld-words';
import { OFFICIAL_X_LINK_HOLD_WORDS, OFFICIAL_X_LINK_HOLDS } from './x-account-words';

export type StateVocabulary = {
  /** Stable kebab-case id; never renamed (a doc or an agent may cite it). */
  id: string;
  /** The machine in a few words. */
  title: string;
  /** What the value says, in one sentence a reader or an agent can quote. */
  meaning: string;
  /** Every value HEY writes. */
  codes: readonly string[];
  /** The values that mean HEY could not measure or read: unknown, never zero (machine rule 4). */
  notKnown: readonly string[];
  /** A value's words, from the table every surface reads. */
  words: (code: string) => string;
  /** Where the value appears on HEY's public JSON (`Schema.field` in the OpenAPI document). */
  fields: readonly string[];
  /** The SDK's known-value list for this machine, by its export name (`@hey-research-lab/sdk`). */
  sdkList: string;
  /**
   * A machine held per chain (D2): the chains it is read on, and a value's words on one of them. `words` is then the
   * chain-neutral form.
   */
  perChain?: { chains: readonly { id: number; name: string }[]; words: (code: string, chainId: number) => string };
  /**
   * A machine carried as a list of codes: what an absent list and an empty one mean. An absent list is always not known
   * (machine rule 4); an empty one is a reading.
   */
  listStates?: { absent: string; empty: string };
};

const keysOf = <K extends string>(table: Readonly<Record<K, unknown>>): readonly K[] => Object.keys(table) as K[];

export const STATE_VOCABULARIES: readonly StateVocabulary[] = [
  {
    id: 'activity-status',
    title: 'Activity status',
    meaning: 'What HEY claims about a project’s building, from meaningful builder activity it reads — never from price.',
    codes: keysOf(ACTIVITY_STATUS_WORDS),
    notKnown: ['UNKNOWN'],
    words: (code) => (ACTIVITY_STATUS_WORDS[code as ActivityStatusWordsKey] ?? ACTIVITY_STATUS_WORDS.UNKNOWN).label,
    fields: ['Project.activityStatus'],
    sdkList: 'HEY_ACTIVITY_STATUSES',
  },
  {
    id: 'activity-unknown-reason',
    title: 'Why activity is unknown',
    meaning: 'Why HEY cannot measure a project’s building: a gap in what HEY reads, never a finding about the team.',
    codes: UNKNOWN_ACTIVITY_REASONS,
    notKnown: UNKNOWN_ACTIVITY_REASONS,
    words: (code) => UNKNOWN_ACTIVITY_REASON_WORDS[code as (typeof UNKNOWN_ACTIVITY_REASONS)[number]]?.label ?? '',
    fields: ['ProjectActivity.unknownReason'],
    sdkList: 'HEY_UNKNOWN_ACTIVITY_REASONS',
  },
  {
    id: 'code-week-verdict',
    title: 'Code week verdict',
    meaning: 'What HEY read a week of a repository’s commits to be: code changed, documentation or maintenance only, or not fully read.',
    codes: keysOf(CODE_WEEK_VERDICT_WORDS),
    notKnown: ['UNKNOWN'],
    words: (code) => CODE_WEEK_VERDICT_WORDS[code as keyof typeof CODE_WEEK_VERDICT_WORDS] ?? CODE_WEEK_VERDICT_WORDS.UNKNOWN,
    fields: [],
    sdkList: 'HEY_CODE_WEEK_VERDICTS',
  },
  {
    id: 'research-level',
    title: 'Research level',
    meaning: 'How far HEY’s research on a project went; public pages draw only the Verified Builder badge.',
    codes: keysOf(RESEARCH_LEVEL_WORDS),
    notKnown: [],
    words: (code) => (RESEARCH_LEVEL_WORDS[code as ResearchLevelWordsKey] ?? RESEARCH_LEVEL_WORDS.INDEXED).label,
    fields: ['Project.researchLevel'],
    sdkList: 'HEY_RESEARCH_LEVELS',
  },
  {
    id: 'token-market-status',
    title: 'Token market status',
    meaning: 'What HEY reads of the tracked token’s market: context only, never an input to activity status or Build Momentum.',
    codes: keysOf(TOKEN_MARKET_LABELS),
    notKnown: ['INSUFFICIENT_DATA'],
    words: (code) => TOKEN_MARKET_LABELS[code as keyof typeof TOKEN_MARKET_LABELS] ?? '',
    fields: ['TokenMarketState.status', 'TokenMarketDetail.status'],
    sdkList: 'HEY_TOKEN_MARKET_STATUSES',
  },
  {
    id: 'token-market-reason',
    title: 'Why the market reads as it does',
    meaning: 'The classifier’s reason behind a token’s market status.',
    codes: keysOf(TOKEN_MARKET_REASON_WORDS),
    notKnown: [],
    words: (code) => TOKEN_MARKET_REASON_WORDS[code as keyof typeof TOKEN_MARKET_REASON_WORDS] ?? '',
    fields: ['TokenMarketState.reason', 'TokenMarketDetail.reason'],
    sdkList: 'HEY_TOKEN_MARKET_REASONS',
  },
  {
    id: 'token-verification',
    title: 'Whether the project names its token',
    meaning: 'Whether the project itself ties the tracked contract to the project: its site, its own repository, or an on-chain signature.',
    codes: keysOf(TOKEN_VERIFICATION_WORDS),
    notKnown: [],
    words: (code) => (TOKEN_VERIFICATION_WORDS[code as TokenVerificationWordsKey] ?? TOKEN_VERIFICATION_WORDS.UNVERIFIED).label,
    fields: ['TokenVerification.status'],
    sdkList: 'HEY_TOKEN_VERIFICATION_STATUSES',
  },
  {
    id: 'token-verification-reason',
    title: 'Why the token is or is not the project’s',
    meaning: 'The reason the token check was written with.',
    codes: TOKEN_VERIFICATION_REASONS,
    notKnown: ['not_checked'],
    words: (code) => TOKEN_REASON_SENTENCES[code as (typeof TOKEN_VERIFICATION_REASONS)[number]] ?? '',
    fields: ['TokenVerification.reason'],
    sdkList: 'HEY_TOKEN_VERIFICATION_REASONS',
  },
  {
    id: 'ship-verification',
    title: 'What stands behind a ship',
    meaning: 'How a ship is backed; self-reported and source-backed are different states.',
    codes: keysOf(SHIP_VERIFICATION_WORDS),
    notKnown: [],
    words: (code) => SHIP_VERIFICATION_WORDS[code as keyof typeof SHIP_VERIFICATION_WORDS] ?? '',
    fields: ['Ship.verification'],
    sdkList: 'HEY_SHIP_VERIFICATIONS',
  },
  {
    id: 'ship-entry-evidence',
    title: 'What a changelog or feed entry links to',
    meaning:
      'Checkable evidence a project’s own changelog or feed entry links to (2026-11-29), on `entryLinks.links`. Three states: no `entryLinks` is not read; `links: []` is the project’s own word; otherwise the kinds below. Display only.',
    codes: keysOf(ENTRY_EVIDENCE_KIND_WORDS),
    notKnown: [],
    words: (code) => (ENTRY_EVIDENCE_KIND_WORDS[code as keyof typeof ENTRY_EVIDENCE_KIND_WORDS] ? `Links ${ENTRY_EVIDENCE_KIND_WORDS[code as keyof typeof ENTRY_EVIDENCE_KIND_WORDS]}` : ''),
    fields: ['ShipEntryLink.kind'],
    sdkList: 'HEY_SHIP_ENTRY_LINK_KINDS',
    listStates: {
      absent: 'Not read — HEY recorded the entry before it read entry links, or the ship is no changelog or feed entry',
      empty: ENTRY_OWN_WORD_LABEL,
    },
  },
  {
    id: 'discovery-gap-withheld',
    title: 'Why the Discovery Gap is not measured',
    meaning:
      'Why HEY withholds a project’s Discovery Gap and Under the Radar: not measured, never zero. Sent as `score.discoveryGapWithheld`, the snapshot’s `build.discoveryGapWithheld`, and a history day’s `withheld` beside a null gap.',
    codes: DISCOVERY_GAP_WITHHELD_REASONS,
    notKnown: DISCOVERY_GAP_WITHHELD_REASONS,
    words: (code) => DISCOVERY_GAP_WITHHELD_WORDS[code as (typeof DISCOVERY_GAP_WITHHELD_REASONS)[number]] ?? '',
    fields: ['ProjectScore.discoveryGapWithheld'],
    sdkList: 'HEY_DISCOVERY_GAP_WITHHELD_REASONS',
  },
  {
    id: 'still-building-withheld',
    title: 'Why Still Building is not measured',
    meaning: 'Why HEY does not measure Still Building for a project: not measured, never “not held”. Sent as `score.stillBuildingWithheld` and the snapshot’s `build.stillBuildingWithheld`.',
    codes: STILL_BUILDING_WITHHELD_REASONS,
    notKnown: STILL_BUILDING_WITHHELD_REASONS,
    words: (code) => STILL_BUILDING_WITHHELD_WORDS[code as (typeof STILL_BUILDING_WITHHELD_REASONS)[number]] ?? '',
    fields: ['ProjectScore.stillBuildingWithheld'],
    sdkList: 'HEY_STILL_BUILDING_WITHHELD_REASONS',
  },
  {
    id: 'build-momentum-withheld',
    title: 'Why Build Momentum is not published',
    meaning:
      'Why HEY publishes no Build Momentum figure for a project: not measured, never zero. Sent as `score.buildMomentumWithheld`, the snapshot’s `build.buildMomentumWithheld`, compare’s `buildMomentumWithheld` and, since 2026-11-30, `buildMomentumWithheld` on a page another chain lists.',
    codes: BUILD_MOMENTUM_WITHHELD_REASONS,
    notKnown: BUILD_MOMENTUM_WITHHELD_REASONS,
    words: (code) => BUILD_MOMENTUM_WITHHELD_WORDS[code as (typeof BUILD_MOMENTUM_WITHHELD_REASONS)[number]] ?? '',
    fields: ['ProjectScore.buildMomentumWithheld', 'ChainProject.buildMomentumWithheld'],
    sdkList: 'HEY_BUILD_MOMENTUM_WITHHELD_REASONS',
  },
  {
    id: 'chain-standing',
    title: 'A project’s standing on one chain',
    meaning:
      'The gate’s state for a project on one chain, held per chain: one chain’s evidence never lends the badge on another (D2). Every machine default is Robinhood Chain (D9); since 2026-11-30 a call that names chain 8453 reads Base’s own standing (WP3.3). The website labels every chain fact by its chain.',
    codes: CHAIN_STANDINGS,
    notKnown: [],
    words: (code) => (CHAIN_STANDINGS as readonly string[]).includes(code) ? chainStandingWordsOn(code as ChainStanding, 'that chain').label : '',
    fields: [],
    sdkList: 'HEY_CHAIN_STANDINGS',
    perChain: {
      chains: Object.entries(CHAIN_NAMES).map(([id, name]) => ({ id: Number(id), name })),
      words: (code, chainId) => {
        const name = CHAIN_NAMES[chainId];
        return name && (CHAIN_STANDINGS as readonly string[]).includes(code) ? chainStandingWordsOn(code as ChainStanding, name).label : '';
      },
    },
  },
  {
    id: 'contract-control-event-kind',
    title: 'What a contract control log is',
    meaning:
      'A log of a project’s own contract that changes who controls it: an ownership moved or proposed, a proxy admin moved, a timelock operation. Contract facts, never a judgement of the team or the token; it reaches the ledger’s summaries and the control receipts.',
    codes: CONTRACT_CONTROL_EVENT_KINDS,
    notKnown: [],
    words: (code) => CONTROL_EVENT_KIND_WORDS[code as (typeof CONTRACT_CONTROL_EVENT_KINDS)[number]] ?? '',
    fields: [],
    sdkList: 'HEY_CONTRACT_CONTROL_EVENT_KINDS',
  },
  {
    id: 'contract-control-counterparty-kind',
    title: 'What a new owner or admin is',
    meaning:
      'What the new owner or proxy admin of a project’s contract is, by kind, never by account (machine rule 12): a receipt’s `metadata.toKind`. `UNREAD` is not read, never an account HEY knows.',
    codes: CONTROL_COUNTERPARTY_KINDS,
    notKnown: ['UNREAD'],
    words: (code) => CONTROL_COUNTERPARTY_KIND_WORDS[code as (typeof CONTROL_COUNTERPARTY_KINDS)[number]] ?? '',
    fields: [],
    sdkList: 'HEY_CONTRACT_CONTROL_COUNTERPARTY_KINDS',
  },
  {
    id: 'contract-control-target-kind',
    title: 'What a timelock operation calls',
    meaning: 'What a timelock operation on a project’s contract calls into, by kind: a receipt’s `metadata.targetKind`.',
    codes: CONTROL_TARGET_KINDS,
    notKnown: ['UNREAD'],
    words: (code) => CONTROL_TARGET_KIND_WORDS[code as (typeof CONTROL_TARGET_KINDS)[number]] ?? '',
    fields: [],
    sdkList: 'HEY_CONTRACT_CONTROL_TARGET_KINDS',
  },
  {
    id: 'official-x-link-held',
    title: 'Why an official X link is held',
    meaning: 'Why HEY prints no live link to a project’s X account: a dated fact, never a judgement about the account.',
    codes: OFFICIAL_X_LINK_HOLDS,
    notKnown: [],
    words: (code) => OFFICIAL_X_LINK_HOLD_WORDS[code as (typeof OFFICIAL_X_LINK_HOLDS)[number]]?.machine('handle', '') ?? '',
    fields: ['OfficialX.linkHeld'],
    sdkList: 'HEY_OFFICIAL_X_LINK_HOLDS',
  },
];

/** One vocabulary by id. */
export const stateVocabulary = (id: string): StateVocabulary | undefined => STATE_VOCABULARIES.find((entry) => entry.id === id);

/** The known values of every documented public field, keyed `Schema.field`: what the OpenAPI document names. */
export function knownValuesByField(): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, readonly string[]>();
  for (const entry of STATE_VOCABULARIES) for (const field of entry.fields) out.set(field, entry.codes);
  return out;
}
