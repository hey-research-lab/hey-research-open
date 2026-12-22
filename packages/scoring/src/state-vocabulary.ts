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
  AGENT_CLAIM_STATUS_WORDS,
  AGENT_CLAIM_STATUSES,
  AGENT_EVIDENCE_KIND_MEANINGS,
  AGENT_EVIDENCE_KINDS,
  AGENT_FRESHNESS_STATUS_WORDS,
  AGENT_FRESHNESS_STATUSES,
  AGENT_RESPONSE_STATUS_WORDS,
  AGENT_RESPONSE_STATUSES,
  AGENT_UNKNOWN_CATEGORIES,
  DO_NOT_CONCLUDE,
  SOURCE_FRESHNESS_STATES,
  SOURCE_FRESHNESS_WORDS,
} from './agent-words';
import {
  API_ERROR_REASON_WORDS,
  API_ERROR_REASONS,
  PARTNER_ACTIVITY_STATUSES,
  PARTNER_BUILDER_STATUS_WORDS,
  PARTNER_BUILDER_STATUSES,
  PARTNER_COVERAGE_STATES,
  PARTNER_COVERAGE_WORDS,
  SCAN_CARD_REASON_WORDS,
  SCAN_CARD_REASONS,
  SCAN_RESEARCH_STATE_WORDS,
  SCAN_RESEARCH_STATES,
  SCAN_UNAVAILABLE_REASON_WORDS,
  SCAN_UNAVAILABLE_REASONS,
  SOURCE_TERMS_WITHHELD_REASONS,
  SOURCE_TERMS_WITHHELD_WORDS,
  TOKEN_LOOKUP_STATUS_WORDS,
  TOKEN_LOOKUP_STATUSES,
  WEBHOOK_DISABLED_CAUSE_WORDS,
  WEBHOOK_DISABLED_CAUSES,
} from './api-words';
import {
  ACTIVITY_STATUS_WORDS,
  CODE_SUBSTANCE_BASES,
  CODE_SUBSTANCE_BASIS_WORDS,
  CODE_WEEK_READING_WORDS,
  CODE_WEEK_READINGS,
  CODE_WEEK_VERDICT_WORDS,
  UNKNOWN_ACTIVITY_REASON_WORDS,
  UNKNOWN_ACTIVITY_REASONS,
  type ActivityStatusWordsKey,
} from './activity-words';
import { CHAIN_ACTIVITY_WITHHELD_REASONS, CHAIN_ACTIVITY_WITHHELD_WORDS, CHAIN_NAMES, CHAIN_STANDINGS, chainStandingWordsOn, type ChainStanding } from './chain-words';
import { SHIP_CONTEXT_REASON_CODES, shipContextWords, SOURCE_CONTEXT_REASON_WORDS, SOURCE_CONTEXT_REASONS } from './context-reason-words';
import {
  CONTRACT_CONTROL_EVENT_KINDS,
  CONTROL_COUNTERPARTY_KIND_WORDS,
  CONTROL_COUNTERPARTY_KINDS,
  CONTROL_EVENT_KIND_WORDS,
  CONTROL_TARGET_KIND_WORDS,
  CONTROL_TARGET_KINDS,
} from './control-words';
import { LAUNCH_STAGE_WORDS } from './launch-origin-words';
import {
  MARKET_INTEGRITY_COLLAPSE_LEVELS,
  MARKET_INTEGRITY_COLLAPSE_WORDS,
  MARKET_INTEGRITY_EVENT_KIND_WORDS,
  MARKET_INTEGRITY_LOCK_STATE_WORDS,
  MARKET_INTEGRITY_LOCK_STATES,
} from './market-integrity-words';
import { TOKEN_MARKET_LABELS, TOKEN_MARKET_PUBLIC_REASON_WORDS } from './market-status-words';
import { PRECISION_WORDS, PRECISIONS } from './precision-words';
import {
  PROOF_OF_SHIP_ATTESTATION_STATE_WORDS,
  PROOF_OF_SHIP_ATTESTATION_STATES,
  PROOF_OF_SHIP_DEPLOYER_TIE_GAP_WORDS,
  PROOF_OF_SHIP_DEPLOYER_TIE_GAPS,
  PROOF_OF_SHIP_TIE_KIND_WORDS,
  PROOF_OF_SHIP_TIE_KINDS,
  PROOF_OF_SHIP_TIE_REASON_WORDS,
  PROOF_OF_SHIP_TIE_REASONS,
} from './proof-of-ship-words';
import { RECORD_AGE_WITHHELD_REASONS, RECORD_AGE_WITHHELD_WORDS } from './record-age-words';
import { SHIP_WINDOW_WITHHELD_REASONS, SHIP_WINDOW_WITHHELD_SENTENCES } from './ship-window-words';
import { RESEARCH_LEVEL_WORDS, VERIFIED_BUILDER_WITHHELD_REASONS, VERIFIED_BUILDER_WITHHELD_WORDS, type ResearchLevelWordsKey } from './research-level-words';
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
  STILL_BUILDING_STATE_WORDS,
  STILL_BUILDING_STATES,
  STILL_BUILDING_WITHHELD_REASONS,
  STILL_BUILDING_WITHHELD_WORDS,
  UNDER_THE_RADAR_REASON_WORDS,
  UNDER_THE_RADAR_STATE_WORDS,
  UNDER_THE_RADAR_STATES,
} from './withheld-words';
import {
  OFFICIAL_X_CORROBORATION_WORDS,
  OFFICIAL_X_CORROBORATIONS,
  OFFICIAL_X_LINK_HOLD_WORDS,
  OFFICIAL_X_LINK_HOLDS,
  OFFICIAL_X_STATUS_REASON_WORDS,
  OFFICIAL_X_STATUS_REASONS,
  OFFICIAL_X_STATUS_WORDS,
} from './x-account-words';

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
  /**
   * Where the value appears on HEY's public JSON, as a path into the OpenAPI document's component schemas: `Schema`
   * (the component itself), `Schema.field`, or deeper (`Schema.field.items.field`), read through `properties`, `items`
   * and a `oneOf`'s branches (2026-11-30). Empty only for a machine on a route the document gives no schema to; its
   * `meaning` then names where it is sent.
   */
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
    fields: ['Project.activityStatus', 'ChainProject.activityStatus', 'TokenLookup.project.activityStatus', 'PartnerBuilderCard.hey_status'],
    sdkList: 'HEY_ACTIVITY_STATUSES',
  },
  {
    id: 'activity-unknown-reason',
    title: 'Why activity is unknown',
    meaning: 'Why HEY cannot measure a project’s building: a gap in what HEY reads, never a finding about the team.',
    codes: UNKNOWN_ACTIVITY_REASONS,
    notKnown: UNKNOWN_ACTIVITY_REASONS,
    words: (code) => UNKNOWN_ACTIVITY_REASON_WORDS[code as (typeof UNKNOWN_ACTIVITY_REASONS)[number]]?.label ?? '',
    fields: ['ProjectActivity.unknownReason', 'ChainProject.activityUnknownReason'],
    sdkList: 'HEY_UNKNOWN_ACTIVITY_REASONS',
  },
  {
    id: 'code-week-verdict',
    title: 'Code week verdict',
    meaning: 'What HEY read a week of a repository’s commits to be: code changed, documentation or maintenance only, or not fully read.',
    codes: keysOf(CODE_WEEK_VERDICT_WORDS),
    notKnown: ['UNKNOWN'],
    words: (code) => CODE_WEEK_VERDICT_WORDS[code as keyof typeof CODE_WEEK_VERDICT_WORDS] ?? CODE_WEEK_VERDICT_WORDS.UNKNOWN,
    fields: ['CodeSubstance.verdict'],
    sdkList: 'HEY_CODE_WEEK_VERDICTS',
  },
  {
    id: 'research-level',
    title: 'Research level',
    meaning: 'How far HEY’s research on a project went; public pages draw only the Verified Builder badge.',
    codes: keysOf(RESEARCH_LEVEL_WORDS),
    notKnown: [],
    words: (code) => (RESEARCH_LEVEL_WORDS[code as ResearchLevelWordsKey] ?? RESEARCH_LEVEL_WORDS.INDEXED).label,
    fields: ['Project.researchLevel', 'ScanCard.research_level', 'PartnerBuilderCard.research_level', 'TokenLookup.project.researchLevel'],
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
    meaning:
      'The classifier’s reason behind a token’s market status; `not_measured_on_chain`, which no classifier writes, on the builder card for a token on a chain HEY reads no market on yet (2026-11-30); and, since 2026-12-11, `liquidity_below_chain_line` and `volume_below_chain_line`, the reasons Base’s own market lines add (a Base token’s status only).',
    codes: keysOf(TOKEN_MARKET_PUBLIC_REASON_WORDS),
    notKnown: ['not_measured_on_chain'],
    words: (code) => TOKEN_MARKET_PUBLIC_REASON_WORDS[code as keyof typeof TOKEN_MARKET_PUBLIC_REASON_WORDS] ?? '',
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
    fields: ['TokenVerification.status', 'ScanCard.token_verification', 'PartnerBuilderCard.token_verification'],
    sdkList: 'HEY_TOKEN_VERIFICATION_STATUSES',
  },
  {
    id: 'token-verification-reason',
    title: 'Why the token is or is not the project’s',
    meaning: 'The reason the token check was written with.',
    codes: TOKEN_VERIFICATION_REASONS,
    notKnown: ['not_checked'],
    words: (code) => TOKEN_REASON_SENTENCES[code as (typeof TOKEN_VERIFICATION_REASONS)[number]] ?? '',
    fields: ['TokenVerification.reason', 'ScanCard.token_verification_reason', 'PartnerBuilderCard.token_verification_reason'],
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
    fields: ['ProjectScore.discoveryGapWithheld', 'ChainProject.discoveryGapWithheld'],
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
      'The gate’s state for a project on one chain, held per chain: one chain’s evidence never lends the badge on another (D2). Every machine default is Robinhood Chain (D9); since 2026-11-30 a call that names chain 8453 reads Base’s own standing (WP3.3), since 2026-12-07 one that names chain 1 reads Ethereum’s, and since 2026-12-11 one that names chain 56 or 99901 reads BNB Smart Chain’s or Elysium’s. The website labels every chain fact by its chain.',
    codes: CHAIN_STANDINGS,
    notKnown: [],
    words: (code) => (CHAIN_STANDINGS as readonly string[]).includes(code) ? chainStandingWordsOn(code as ChainStanding, 'that chain').label : '',
    fields: ['ChainProject.standing'],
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
  /*
   * Added 2026-11-30 (state-machine audits: machine surfaces #1, #4, #5, #8–#11, #15, #18; schema and domain §2, §4).
   * Each was a closed `enum`, a literal union, a sentence or a list no registry named.
   */
  {
    id: 'agent-response-status',
    title: 'How an agent answer ended',
    meaning: 'The agent contract’s `status` (REST, MCP `research_answer`, A2A `contract`): `ambiguous` and `not_found` are answers about HEY’s index, never findings about a project.',
    codes: AGENT_RESPONSE_STATUSES,
    notKnown: ['unavailable'],
    words: (code) => AGENT_RESPONSE_STATUS_WORDS[code as (typeof AGENT_RESPONSE_STATUSES)[number]] ?? '',
    fields: ['AgentIntelligenceResponse.status'],
    sdkList: 'HEY_AGENT_STATUSES',
  },
  {
    id: 'agent-claim-status',
    title: 'How a claim is tagged',
    meaning: 'Every claim and answer line of the agent contract: recorded with its source, a rule HEY applied, or not held.',
    codes: AGENT_CLAIM_STATUSES,
    notKnown: ['UNKNOWN'],
    words: (code) => AGENT_CLAIM_STATUS_WORDS[code as (typeof AGENT_CLAIM_STATUSES)[number]] ?? '',
    fields: ['AgentIntelligenceResponse.answerStatus', 'AgentIntelligenceResponse.claims.items.status'],
    sdkList: 'HEY_AGENT_CLAIM_STATUSES',
  },
  {
    id: 'agent-freshness-status',
    title: 'How old the reading behind a claim is',
    meaning: 'The agent contract’s freshness scale, per claim and per data family. A second scale from the coverage read’s `source-freshness`; the two never mix.',
    codes: AGENT_FRESHNESS_STATUSES,
    notKnown: ['unknown'],
    words: (code) => AGENT_FRESHNESS_STATUS_WORDS[code as (typeof AGENT_FRESHNESS_STATUSES)[number]] ?? '',
    fields: ['AgentIntelligenceResponse.claims.items.freshness', 'AgentIntelligenceResponse.freshness.items.freshnessStatus'],
    sdkList: 'HEY_AGENT_FRESHNESS_STATUSES',
  },
  {
    id: 'agent-unknown-category',
    title: 'What kind of gap an unknown is',
    meaning: 'The five kinds of gap an agent answer lists, each with what not to conclude from it. A gap is never negative evidence.',
    codes: AGENT_UNKNOWN_CATEGORIES,
    notKnown: AGENT_UNKNOWN_CATEGORIES,
    words: (code) => DO_NOT_CONCLUDE[code as (typeof AGENT_UNKNOWN_CATEGORIES)[number]] ?? '',
    fields: ['AgentIntelligenceResponse.unknowns.items.category'],
    sdkList: 'HEY_AGENT_UNKNOWN_CATEGORIES',
  },
  {
    id: 'agent-evidence-kind',
    title: 'What a claim rests on',
    meaning: 'The kind of basis every agent claim restates, with or without a typed evidence id; it never makes a claim stronger than its tag.',
    codes: AGENT_EVIDENCE_KINDS,
    notKnown: ['not_held'],
    words: (code) => AGENT_EVIDENCE_KIND_MEANINGS[code as (typeof AGENT_EVIDENCE_KINDS)[number]] ?? '',
    fields: ['AgentIntelligenceResponse.claims.items.evidenceKind'],
    sdkList: 'HEY_AGENT_EVIDENCE_KINDS',
  },
  {
    id: 'source-freshness',
    title: 'Whether a data family is fresh',
    meaning:
      'A data family’s freshness on the coverage read (`/api/projects/{slug}/coverage`, `freshness[].state`) and the explain engine’s lineage (`freshness.state`): fresh inside its limit, stale past it, unknown when never read. Not the agent contract’s scale.',
    codes: SOURCE_FRESHNESS_STATES,
    notKnown: ['unknown'],
    words: (code) => SOURCE_FRESHNESS_WORDS[code as (typeof SOURCE_FRESHNESS_STATES)[number]] ?? '',
    fields: [],
    sdkList: 'HEY_SOURCE_FRESHNESS_STATES',
  },
  {
    id: 'still-building-state',
    title: 'Still Building as three states',
    meaning: 'Sent as `stillBuildingState` beside `stillBuilding`, which keeps its v1 meaning: held, measured and not met, or not measured (`stillBuildingWithheld` says why).',
    codes: STILL_BUILDING_STATES,
    notKnown: ['NOT_MEASURED'],
    words: (code) => STILL_BUILDING_STATE_WORDS[code as (typeof STILL_BUILDING_STATES)[number]] ?? '',
    fields: ['StillBuildingState'],
    sdkList: 'HEY_STILL_BUILDING_STATES',
  },
  {
    id: 'under-the-radar-state',
    title: 'Under the Radar as three states',
    meaning: 'Sent as `underTheRadar.state`: held, measured and not met, or not measured (`underTheRadar.reason` says why).',
    codes: UNDER_THE_RADAR_STATES,
    notKnown: ['NOT_MEASURED'],
    words: (code) => UNDER_THE_RADAR_STATE_WORDS[code as (typeof UNDER_THE_RADAR_STATES)[number]] ?? '',
    fields: ['UnderTheRadar.state'],
    sdkList: 'HEY_UNDER_THE_RADAR_STATES',
  },
  {
    id: 'under-the-radar-reason',
    title: 'Why Under the Radar is not measured',
    meaning: 'Sent as `underTheRadar.reason` beside `state: NOT_MEASURED`: the Discovery Gap’s withheld reasons, and `not_in_cohort` when the project sits in no cohort.',
    codes: keysOf(UNDER_THE_RADAR_REASON_WORDS),
    notKnown: keysOf(UNDER_THE_RADAR_REASON_WORDS),
    words: (code) => UNDER_THE_RADAR_REASON_WORDS[code as keyof typeof UNDER_THE_RADAR_REASON_WORDS] ?? '',
    fields: ['UnderTheRadar.reason'],
    sdkList: 'HEY_UNDER_THE_RADAR_REASONS',
  },
  {
    id: 'verified-builder-withheld',
    title: 'Why a page that ships is not a Verified Builder',
    meaning: 'Sent as `verifiedBuilderWithheld`: the gate’s stored reason, an integration record first; null when the badge is not withheld.',
    codes: VERIFIED_BUILDER_WITHHELD_REASONS,
    notKnown: ['activity_not_measured'],
    words: (code) => VERIFIED_BUILDER_WITHHELD_WORDS[code as (typeof VERIFIED_BUILDER_WITHHELD_REASONS)[number]] ?? '',
    fields: ['Project.verifiedBuilderWithheld', 'ProjectDetail.verifiedBuilderWithheld'],
    sdkList: 'HEY_VERIFIED_BUILDER_WITHHELD_REASONS',
  },
  {
    id: 'official-x-status',
    title: 'What HEY’s last read of an X account found',
    meaning: 'Sent as `officialX.status`; null when HEY holds no read, with `statusReason`. Do not link an account read SUSPENDED or NOT_FOUND.',
    codes: keysOf(OFFICIAL_X_STATUS_WORDS),
    notKnown: ['UNAVAILABLE'],
    words: (code) => OFFICIAL_X_STATUS_WORDS[code as keyof typeof OFFICIAL_X_STATUS_WORDS] ?? '',
    fields: ['OfficialX.status'],
    sdkList: 'HEY_OFFICIAL_X_STATUSES',
  },
  {
    id: 'official-x-status-reason',
    title: 'Why an X account has no read',
    meaning: 'Sent as `officialX.statusReason` beside `status: null`: never read yet, or the read failed. Never a state of the account.',
    codes: OFFICIAL_X_STATUS_REASONS,
    notKnown: OFFICIAL_X_STATUS_REASONS,
    words: (code) => OFFICIAL_X_STATUS_REASON_WORDS[code as (typeof OFFICIAL_X_STATUS_REASONS)[number]] ?? '',
    fields: ['OfficialX.statusReason'],
    sdkList: 'HEY_OFFICIAL_X_STATUS_REASONS',
  },
  {
    id: 'official-x-corroboration',
    title: 'What corroborates an X account',
    meaning: 'Sent as `officialX.corroboration`: trust in the X account itself as the project’s own, and nothing else; null when it does not hold or HEY cannot say.',
    codes: OFFICIAL_X_CORROBORATIONS,
    notKnown: [],
    words: (code) => OFFICIAL_X_CORROBORATION_WORDS[code as (typeof OFFICIAL_X_CORROBORATIONS)[number]] ?? '',
    fields: ['OfficialX.corroboration'],
    sdkList: 'HEY_OFFICIAL_X_CORROBORATIONS',
  },
  {
    id: 'launch-stage',
    title: 'Where a token’s launch stands',
    meaning: 'Sent as `launchStage`: on its launch curve, graduated, or trading in a DEX pool. Absent when HEY does not know.',
    codes: keysOf(LAUNCH_STAGE_WORDS),
    notKnown: [],
    words: (code) => LAUNCH_STAGE_WORDS[code as keyof typeof LAUNCH_STAGE_WORDS] ?? '',
    fields: ['Project.launchStage', 'ProjectDetail.launchStage'],
    sdkList: 'HEY_LAUNCH_STAGES',
  },
  {
    id: 'precision',
    title: 'How much of a time HEY knows',
    meaning:
      'Machine rule 2’s one precision vocabulary: the change ledger’s, a ship’s `precision` (four of the six), an agent claim’s, and Market Integrity’s `events[].precisionCode` beside its older words.',
    codes: PRECISIONS,
    notKnown: [],
    words: (code) => PRECISION_WORDS[code as (typeof PRECISIONS)[number]] ?? '',
    fields: ['Ship.precision', 'AgentIntelligenceResponse.claims.items.precision', 'MarketIntegrity.events.items.precisionCode'],
    sdkList: 'HEY_PRECISIONS',
  },
  {
    id: 'code-substance-basis',
    title: 'What a low-information code week rests on',
    meaning: 'Sent as `codeSubstance.basis` beside `verdict: LOW_INFORMATION`; null otherwise.',
    codes: CODE_SUBSTANCE_BASES,
    notKnown: [],
    words: (code) => CODE_SUBSTANCE_BASIS_WORDS[code as (typeof CODE_SUBSTANCE_BASES)[number]] ?? '',
    fields: ['CodeSubstance.basis'],
    sdkList: 'HEY_CODE_SUBSTANCE_BASES',
  },
  {
    id: 'code-week-reading',
    title: 'Where HEY’s reading of a code week stands',
    meaning: 'Sent as `codeSubstance.reading`. `pending` and `undecided` both go with `verdict: UNKNOWN`, which counts as building as before; `undecided` is a finished reading, not one still running.',
    codes: CODE_WEEK_READINGS,
    notKnown: ['pending', 'undecided'],
    words: (code) => CODE_WEEK_READING_WORDS[code as (typeof CODE_WEEK_READINGS)[number]] ?? '',
    fields: ['CodeSubstance.reading'],
    sdkList: 'HEY_CODE_WEEK_READINGS',
  },
  {
    id: 'chain-activity-withheld',
    title: 'Why a page on another chain carries no activity status',
    meaning:
      'Sent as `activityStatusWithheld` on `/api/projects?chain=`, `status_withheld` on the scan card and `hey_status_withheld` on the builder card: the scorer has not judged the page yet. Read as unknown, never a status.',
    codes: CHAIN_ACTIVITY_WITHHELD_REASONS,
    notKnown: CHAIN_ACTIVITY_WITHHELD_REASONS,
    words: (code) => CHAIN_ACTIVITY_WITHHELD_WORDS[code as (typeof CHAIN_ACTIVITY_WITHHELD_REASONS)[number]] ?? '',
    fields: ['ChainProject.activityStatusWithheld', 'ScanCard.status_withheld', 'PartnerBuilderCard.hey_status_withheld'],
    sdkList: 'HEY_CHAIN_ACTIVITY_WITHHELD_REASONS',
  },
  {
    id: 'partner-activity-status',
    title: 'The scan card’s status',
    meaning:
      'The scan card’s `status` (`/api/v1/scan`): HEY’s activity status in lower case, the status the project page shows. Not the builder card’s `status` (`partner-builder-status`), a coarser bucket; the builder card sends this status upper-cased as `hey_status`.',
    codes: PARTNER_ACTIVITY_STATUSES,
    notKnown: ['unknown'],
    words: (code) => (ACTIVITY_STATUS_WORDS[code.toUpperCase() as ActivityStatusWordsKey] ?? { label: '' }).label,
    fields: ['ScanCard.status'],
    sdkList: 'HEY_PARTNER_ACTIVITY_STATUSES',
  },
  {
    id: 'partner-builder-status',
    title: 'The builder card’s freshness bucket',
    meaning:
      'The builder card’s `status` (`/api/v1/builder`): `active` is SHIPPING, ACTIVE or RESUMED, `stale` QUIET, `dormant` DORMANT, `unknown` UNKNOWN. Not the scan card’s `status` (`partner-activity-status`); read `hey_status` for the status itself.',
    codes: PARTNER_BUILDER_STATUSES,
    notKnown: ['unknown'],
    words: (code) => PARTNER_BUILDER_STATUS_WORDS[code as (typeof PARTNER_BUILDER_STATUSES)[number]] ?? '',
    fields: ['PartnerBuilderCard.status'],
    sdkList: 'HEY_PARTNER_BUILDER_STATUSES',
  },
  {
    id: 'scan-card-reason',
    title: 'Why the scan card found no project',
    meaning: 'Sent as `reason` beside `found: false`: another chain, the zero address, or an issuer’s own token. An unpublished token carries `scan_url` instead.',
    codes: SCAN_CARD_REASONS,
    notKnown: [],
    words: (code) => SCAN_CARD_REASON_WORDS[code as (typeof SCAN_CARD_REASONS)[number]] ?? '',
    fields: ['ScanCard.reason'],
    sdkList: 'HEY_SCAN_CARD_REASONS',
  },
  {
    id: 'scan-research-state',
    title: 'What HEY holds for an unpublished token',
    meaning: 'Sent as `research_state` on the not-found scan card, beside `scan_url`: a reading of HEY’s own index, never a verdict on the token.',
    codes: SCAN_RESEARCH_STATES,
    notKnown: [],
    words: (code) => SCAN_RESEARCH_STATE_WORDS[code as (typeof SCAN_RESEARCH_STATES)[number]] ?? '',
    fields: ['ScanCard.research_state'],
    sdkList: 'HEY_SCAN_RESEARCH_STATES',
  },
  {
    id: 'partner-coverage',
    title: 'Whether a partner card’s counts are measurements',
    meaning: 'Sent as `coverage` on the scan card: measured, no builder source HEY reads, or not researched yet. Beside `no_source` or `not_researched` a 0 is not a finding.',
    codes: PARTNER_COVERAGE_STATES,
    notKnown: ['no_source', 'not_researched', 'not_read'],
    words: (code) => PARTNER_COVERAGE_WORDS[code as (typeof PARTNER_COVERAGE_STATES)[number]] ?? '',
    fields: ['ScanCard.coverage'],
    sdkList: 'HEY_PARTNER_COVERAGE_STATES',
  },
  {
    id: 'token-lookup-status',
    title: 'Whether a token lookup found a project',
    meaning: 'Sent as `status` on `/api/token/{chainId}/{address}`: `unknown` is an answer about HEY’s index, not an error and not a statement about the token.',
    codes: TOKEN_LOOKUP_STATUSES,
    notKnown: ['unknown'],
    words: (code) => TOKEN_LOOKUP_STATUS_WORDS[code as (typeof TOKEN_LOOKUP_STATUSES)[number]] ?? '',
    fields: ['TokenLookup.status'],
    sdkList: 'HEY_TOKEN_LOOKUP_STATUSES',
  },
  {
    id: 'api-error-reason',
    title: 'Which case an error answers',
    meaning:
      'Sent as `reason` on the error envelope beside its `error` code, which keeps its meaning: a held key or partner, a route group a partner key is not permitted, the Terminal’s holder routes, a page published on another chain only, other chains HEY could not check just now, a named chain whose stage HEY could not read, the logo route’s refusals. The agent contract’s `error.reason` reads the same codes (2026-12-06).',
    codes: API_ERROR_REASONS,
    notKnown: ['published_elsewhere_not_read', 'chain_unread'],
    words: (code) => API_ERROR_REASON_WORDS[code as (typeof API_ERROR_REASONS)[number]] ?? '',
    fields: ['Error.reason', 'AgentIntelligenceResponse.error.reason'],
    sdkList: 'HEY_API_ERROR_REASONS',
  },
  {
    id: 'webhook-disabled-cause',
    title: 'Why a webhook subscription is disabled',
    meaning:
      'Sent as `disabledCause` on a webhook subscription (`/api/webhooks`) beside the sentence `disabledReason`: the owner, failed deliveries, or a revoked API key. Absent when not DISABLED or when the stored sentence names none of them.',
    codes: WEBHOOK_DISABLED_CAUSES,
    notKnown: [],
    words: (code) => WEBHOOK_DISABLED_CAUSE_WORDS[code as (typeof WEBHOOK_DISABLED_CAUSES)[number]] ?? '',
    fields: [],
    sdkList: 'HEY_WEBHOOK_DISABLED_CAUSES',
  },
  {
    id: 'scan-unavailable-reason',
    title: 'Why a live scan did not answer',
    meaning:
      'Sent as `unavailableReason` beside `status: unavailable` on `POST /api/scan` (the site’s and the bot’s live scan), with `resumesAt` where HEY knows when an allowance opens. None is a statement about the address.',
    codes: SCAN_UNAVAILABLE_REASONS,
    notKnown: SCAN_UNAVAILABLE_REASONS,
    words: (code) => SCAN_UNAVAILABLE_REASON_WORDS[code as (typeof SCAN_UNAVAILABLE_REASONS)[number]] ?? '',
    fields: [],
    sdkList: 'HEY_SCAN_UNAVAILABLE_REASONS',
  },
  {
    id: 'source-terms-withheld',
    title: 'Why a third-party source’s figures are not served here',
    meaning:
      'Why HEY serves no DefiLlama figure on its machine surfaces (2026-12-08): the field is null and this reason stands beside it — `protocolEconomicsWithheld` on the snapshot, `defiTvlWithheld` and `externalListedWithheld` on the project detail, `tvlDaysWithheld` on the market route — and `coverage.protocolEconomics` reads `WITHHELD` with it. The project page shows the value locked with its source. Withheld, never zero or none.',
    codes: SOURCE_TERMS_WITHHELD_REASONS,
    notKnown: SOURCE_TERMS_WITHHELD_REASONS,
    words: (code) => SOURCE_TERMS_WITHHELD_WORDS[code as (typeof SOURCE_TERMS_WITHHELD_REASONS)[number]] ?? '',
    fields: ['ProjectSnapshot.protocolEconomicsWithheld', 'ProjectDetail.defiTvlWithheld', 'ProjectDetail.externalListedWithheld'],
    sdkList: 'HEY_SOURCE_TERMS_WITHHELD_REASONS',
  },
  {
    id: 'record-age-withheld',
    title: 'Why a project has no record start',
    meaning:
      'How old HEY’s record of a project’s building is (2026-12-14, display only): `recordStartedAt` is the date of the earliest ship HEY counts as building, `recordDays` the calendar UTC days from its date to today’s. With no counted ship both are null and `recordWithheld` says why — never 0 days. It describes HEY’s record, never the project, and decides nothing.',
    codes: RECORD_AGE_WITHHELD_REASONS,
    notKnown: RECORD_AGE_WITHHELD_REASONS,
    words: (code) => RECORD_AGE_WITHHELD_WORDS[code as (typeof RECORD_AGE_WITHHELD_REASONS)[number]] ?? '',
    fields: ['ProjectDetail.recordWithheld'],
    sdkList: 'HEY_RECORD_AGE_WITHHELD_REASONS',
  },
  {
    id: 'proof-of-ship-tie-kind',
    title: 'What ties a payout address',
    meaning: 'Sent as `ties[].kind` on Proof of Ship’s tie route: the claim signer or the token deployer. An address there is one project’s payout tie, never a profile.',
    codes: PROOF_OF_SHIP_TIE_KINDS,
    notKnown: [],
    words: (code) => PROOF_OF_SHIP_TIE_KIND_WORDS[code as (typeof PROOF_OF_SHIP_TIE_KINDS)[number]] ?? '',
    fields: ['ProofOfShipTie.ties.items.kind'],
    sdkList: 'HEY_PROOF_OF_SHIP_TIE_KINDS',
  },
  {
    id: 'proof-of-ship-tie-reason',
    title: 'Why no payout address is tied',
    meaning: 'Sent as `reason` on Proof of Ship’s tie route when `ties` is empty: the first condition that failed.',
    codes: PROOF_OF_SHIP_TIE_REASONS,
    notKnown: [],
    words: (code) => PROOF_OF_SHIP_TIE_REASON_WORDS[code as (typeof PROOF_OF_SHIP_TIE_REASONS)[number]] ?? '',
    fields: ['ProofOfShipTie.reason'],
    sdkList: 'HEY_PROOF_OF_SHIP_TIE_REASONS',
  },
  {
    id: 'proof-of-ship-deployer-tie',
    title: 'Why the token deployer ties nothing',
    meaning: 'Sent as `deployerTie` beside `reason: no_tie`. It explains and never ties; it names no address.',
    codes: PROOF_OF_SHIP_DEPLOYER_TIE_GAPS,
    notKnown: ['not_measured'],
    words: (code) => PROOF_OF_SHIP_DEPLOYER_TIE_GAP_WORDS[code as (typeof PROOF_OF_SHIP_DEPLOYER_TIE_GAPS)[number]] ?? '',
    fields: ['ProofOfShipTie.deployerTie'],
    sdkList: 'HEY_PROOF_OF_SHIP_DEPLOYER_TIE_GAPS',
  },
  {
    id: 'proof-of-ship-attestation-state',
    title: 'Whether HEY signs attestations now',
    meaning: 'Sent as `attestation` on Proof of Ship’s tie route. Proof of Ship was retired on 21 December 2026: the route answers `retired`, and the earlier codes are never sent again.',
    codes: PROOF_OF_SHIP_ATTESTATION_STATES,
    notKnown: [],
    words: (code) => PROOF_OF_SHIP_ATTESTATION_STATE_WORDS[code as (typeof PROOF_OF_SHIP_ATTESTATION_STATES)[number]] ?? '',
    fields: ['ProofOfShipTie.attestation'],
    sdkList: 'HEY_PROOF_OF_SHIP_ATTESTATION_STATES',
  },
  {
    id: 'proof-of-ship-window-withheld',
    title: 'Why a window of counted ships is not measured',
    meaning: 'Sent as `reason` on the unsigned restatement (the ERC-8004 validator’s response URI) beside a null `ships`: never 0.',
    codes: SHIP_WINDOW_WITHHELD_REASONS,
    notKnown: SHIP_WINDOW_WITHHELD_REASONS,
    words: (code) => SHIP_WINDOW_WITHHELD_SENTENCES[code as (typeof SHIP_WINDOW_WITHHELD_REASONS)[number]] ?? '',
    fields: ['ProofOfShipShips.reason'],
    sdkList: 'HEY_PROOF_OF_SHIP_WINDOW_WITHHELD_REASONS',
  },
  {
    id: 'market-integrity-collapse',
    title: 'How far the token market fell',
    meaning: 'Sent as `marketIntegrity.collapse`: the tracked token market against the level it held. It describes the market, never whether development stopped.',
    codes: MARKET_INTEGRITY_COLLAPSE_LEVELS,
    notKnown: [],
    words: (code) => MARKET_INTEGRITY_COLLAPSE_WORDS[code as (typeof MARKET_INTEGRITY_COLLAPSE_LEVELS)[number]] ?? '',
    fields: ['MarketIntegrity.marketIntegrity.collapse'],
    sdkList: 'HEY_MARKET_INTEGRITY_COLLAPSE_LEVELS',
  },
  {
    id: 'market-integrity-lock-state',
    title: 'The token’s lock as Market Integrity read it',
    meaning: 'Sent as `marketIntegrity.lockState`. A lock is context, never a verdict.',
    codes: MARKET_INTEGRITY_LOCK_STATES,
    notKnown: [],
    words: (code) => MARKET_INTEGRITY_LOCK_STATE_WORDS[code as (typeof MARKET_INTEGRITY_LOCK_STATES)[number]] ?? '',
    fields: ['MarketIntegrity.marketIntegrity.lockState'],
    sdkList: 'HEY_MARKET_INTEGRITY_LOCK_STATES',
  },
  {
    id: 'market-integrity-event-kind',
    title: 'What a Market Integrity event is',
    meaning:
      'Sent as `events[].kind` (with `label`, its words) and `conflicts[].type` for the building-versus-market kinds. The Terminal-only exit-pattern classification is never a public kind.',
    codes: keysOf(MARKET_INTEGRITY_EVENT_KIND_WORDS),
    notKnown: [],
    words: (code) => MARKET_INTEGRITY_EVENT_KIND_WORDS[code as keyof typeof MARKET_INTEGRITY_EVENT_KIND_WORDS] ?? '',
    fields: ['MarketIntegrity.events.items.kind'],
    sdkList: 'HEY_MARKET_INTEGRITY_EVENT_KINDS',
  },
  // 2026-11-30 (state-machine cleanup, "kau check semua sekali then fix semua"): the two context-reason machines, public on
  // `/api/projects/{slug}` (`sources[].contextReason`), the held timeline lens and the evidence receipts, had no
  // declaration; the database now refuses a value these lists do not name.
  {
    id: 'source-context-reason',
    title: 'Why a source is context only',
    meaning:
      'Why HEY shows a project’s source for background and counts nothing from it, as `contextReason` beside `contextOnly: true`, with `contextWords` the sentence that says what would make it count. A gap in what ties the source to the project, never a verdict on it.',
    codes: SOURCE_CONTEXT_REASONS,
    notKnown: [],
    words: (code) => (SOURCE_CONTEXT_REASON_WORDS as Readonly<Record<string, string>>)[code] ?? '',
    fields: [],
    sdkList: 'HEY_SOURCE_CONTEXT_REASONS',
  },
  {
    id: 'ship-context-reason',
    title: 'Why a recorded ship is not counted',
    meaning:
      'Why HEY keeps a ship on record and does not count it as building (`contextReason` on the held timeline lens and on a ship’s receipt). A reason behind `source:` is the reason of the source the ship was read from (`source:context_only` when the writer named none); the source’s own words say why.',
    codes: SHIP_CONTEXT_REASON_CODES,
    notKnown: [],
    words: shipContextWords,
    fields: [],
    sdkList: 'HEY_SHIP_CONTEXT_REASONS',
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
