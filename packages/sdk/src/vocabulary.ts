/**
 * The known values of HEY's public state vocabularies (2026-11-13, additive), as plain lists a client can switch on,
 * validate against or print a table from.
 *
 * Each list is a copy of the vocabulary HEY's own code declares (`@hey/scoring`'s `STATE_VOCABULARIES`, published at
 * /developers under "States and reasons" and in the OpenAPI document as `x-hey-known-values`). The SDK carries no
 * workspace dependency, so the values are spelled here and held equal to that vocabulary by a test in the web app
 * (`sdk-vocabulary-parity.test.ts`): a value HEY adds fails the build until it is listed here too.
 *
 * The lists are **open**. They only grow, and a value is never renamed or given a new meaning (machine rule 10); a
 * response may carry a value a client built against an older SDK does not know. Read such a value as unknown — never
 * fail on it — which is why the response types stay `string` and these are `readonly string[]`, not closed unions.
 */

/** What HEY claims about a project's activity (`HeyProject.activityStatus`). `UNKNOWN` is "not measured", never "abandoned". */
export const HEY_ACTIVITY_STATUSES: readonly string[] = ['SHIPPING', 'ACTIVE', 'QUIET', 'DORMANT', 'RESUMED', 'UNKNOWN'];

/** Why an `UNKNOWN` status is unknown (`HeyProject.activity.unknownReason`): a gap in what HEY reads, never a finding about the team. */
export const HEY_UNKNOWN_ACTIVITY_REASONS: readonly string[] = ['no_builder_signal', 'held_as_context', 'no_readable_source', 'builder_sources_unavailable'];

/** The tracked token's market status (`HeyProject.tokenMarket.status`): context only, never an input to activity status. */
export const HEY_TOKEN_MARKET_STATUSES: readonly string[] = ['ACTIVE_MARKET', 'LOW_LIQUIDITY', 'NO_LIQUIDITY', 'TRADING_INACTIVE', 'LIQUIDITY_REMOVED', 'MARKET_ABANDONED', 'INSUFFICIENT_DATA'];

/** The classifier's reason behind a market status (`HeyProject.tokenMarket.reason`). */
export const HEY_TOKEN_MARKET_REASONS: readonly string[] = [
  'trades_observed',
  'no_trades_24h',
  'no_liquidity_reading',
  'no_recent_reading_after_market',
  'readings_stale',
  'no_readings',
  'liquidity_reading_stale_after_market',
  'launch_pool_trading',
  'launch_pool_volume_unknown',
  'launch_pool_no_trades',
  'readings_implausible',
  'liquidity_in_another_pool',
  'no_volume_24h',
  'pool_readings_disagree',
  'removal_unconfirmed',
  'liquidity_gone_after_market',
  'no_liquidity',
  'liquidity_far_below_peak',
  'liquidity_below_threshold',
  'liquidity_below_exit_threshold',
  'liquidity_and_volume',
  'not_a_fungible_token',
  'reading_not_current',
  'volume_unknown',
  'liquidity_not_current',
  'liquidity_quote_side_thin',
  // 2026-11-30: never written by the classifier; the builder card's market on a chain HEY reads no market on yet.
  'not_measured_on_chain',
  // 2026-12-11: Base's own market lines (a Base token's status only).
  'liquidity_below_chain_line',
  'volume_below_chain_line',
];

/** Whether the project names its tracked token (`HeyProject.tokenVerification.status`). */
export const HEY_TOKEN_VERIFICATION_STATUSES: readonly string[] = ['VERIFIED', 'UNVERIFIED', 'MISMATCH'];

/** The reason the token check was written with (`HeyProject.tokenVerification.reason`); `not_checked` is "not read", never a "no". */
export const HEY_TOKEN_VERIFICATION_REASONS: readonly string[] = [
  'onchain_signature',
  'site_names_contract',
  'deploy_record_in_own_repo',
  'site_names_another_contract',
  'issuer_token',
  'site_disclaims_contract',
  'site_unreachable',
  'site_names_contract_contested',
  'site_off_page_names_contract',
  'site_lists_contract_among_others',
  'owner_has_not_published_contract',
  'self_reported',
  'launchpad_record_site_silent',
  'launchpad_record',
  'market_listing',
  'site_silent',
  'not_checked',
];

/** What stands behind a ship (`HeyShip.verification`); self-reported and source-backed are different states. */
export const HEY_SHIP_VERIFICATIONS: readonly string[] = ['PUBLICLY_VERIFIED', 'ADMIN_VERIFIED', 'SOURCE_LINKED', 'SELF_REPORTED', 'DISPUTED', 'RETRACTED'];

/** Why the Discovery Gap (and so Under the Radar) is not measured (`score.discoveryGapWithheld`): not measured, never zero. */
export const HEY_DISCOVERY_GAP_WITHHELD_REASONS: readonly string[] = [
  'no_token',
  'market_not_live',
  'token_not_the_projects',
  'market_too_thin',
  'active_pool_not_read',
  'no_market_reading',
  'no_build_momentum',
  'activity_unknown',
  // 2026-12-11: another chain's Discovery Gap below its cohort line (20 measured markets on Base).
  'too_few_comparable_markets',
];

/** Why Still Building is not measured (`score.stillBuildingWithheld`): not measured, never "not held". */
export const HEY_STILL_BUILDING_WITHHELD_REASONS: readonly string[] = [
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
];

/** Why HEY prints no live link to a project's official X account (`HeyOfficialX.linkHeld`). */
export const HEY_OFFICIAL_X_LINK_HOLDS: readonly string[] = ['handle_reassigned', 'links_other_project', 'not_the_project', 'copied_pair', 'account_of_another_page'];

/*
 * Added 2026-11-30 (additive): every public state machine now has its list, so a client reads them all from here.
 */

/** How far HEY's research on a project went (`HeyProject.researchLevel`); public pages draw only the Verified Builder badge. */
export const HEY_RESEARCH_LEVELS: readonly string[] = ['INDEXED', 'RESEARCHED', 'VERIFIED_BUILDER'];

/** What HEY read a week of a repository's commits to be (`codeWeek.verdict`); `UNKNOWN` is not fully read, never a zero. */
export const HEY_CODE_WEEK_VERDICTS: readonly string[] = ['SUBSTANTIVE', 'LOW_INFORMATION', 'UNKNOWN'];

/**
 * The kinds of checkable evidence a changelog or feed entry links to (`HeyShip.entryLinks.links[].kind`). Three states:
 * no `entryLinks` is "not read", `links: []` is the project's own word, otherwise these kinds.
 */
export const HEY_SHIP_ENTRY_LINK_KINDS: readonly string[] = ['commit', 'pull_request', 'release', 'package', 'transaction', 'address'];

/** Why a project has no Build Momentum figure (`score.buildMomentumWithheld`): not measured, never zero. */
export const HEY_BUILD_MOMENTUM_WITHHELD_REASONS: readonly string[] = ['activity_unknown', 'builder_sources_unavailable', 'not_researched', 'not_scored'];

/** A project's standing on one chain, held per chain ("Verified Builder on Base"); one chain never lends the badge on another. */
export const HEY_CHAIN_STANDINGS: readonly string[] = ['HIDDEN_CANDIDATE', 'QUALIFIED', 'VERIFIED_BUILDER'];

/** What a contract control log is (a `ctrl:` receipt; the `contract.*` changes): ownership, proxy admin, timelock. */
export const HEY_CONTRACT_CONTROL_EVENT_KINDS: readonly string[] = [
  'OWNERSHIP_TRANSFERRED',
  'OWNERSHIP_TRANSFER_STARTED',
  'ADMIN_CHANGED',
  'TIMELOCK_SCHEDULED',
  'TIMELOCK_EXECUTED',
  'TIMELOCK_CANCELLED',
];

/** What a new owner or proxy admin is, by kind, never an account (a `ctrl:` receipt's `metadata.toKind`); `UNREAD` is not read. */
export const HEY_CONTRACT_CONTROL_COUNTERPARTY_KINDS: readonly string[] = ['ZERO', 'PROJECT_CONTRACT', 'CONTRACT', 'NO_CODE', 'UNREAD'];

/** What a timelock operation calls into, by kind (a `ctrl:` receipt's `metadata.targetKind`). */
export const HEY_CONTRACT_CONTROL_TARGET_KINDS: readonly string[] = ['PROJECT_CONTRACT', 'OTHER', 'UNREAD'];

/*
 * Added 2026-11-30, second pass (additive; state-machine audits of the machine surfaces and the schema): every list below
 * was a closed `enum` in the OpenAPI document, a literal union in these types, or a sentence. Open, as every list here.
 */

/** How an agent claim or answer line is tagged (`HeyAgentResponse.claims[].status`, `answerStatus`). */
export const HEY_AGENT_CLAIM_STATUSES: readonly string[] = ['FACT', 'DERIVED', 'UNKNOWN'];

/** How old the reading behind an agent claim is (`claims[].freshness`, `freshness[].freshnessStatus`). `unknown` is never read. */
export const HEY_AGENT_FRESHNESS_STATUSES: readonly string[] = ['live', 'recent', 'daily', 'weekly', 'stale', 'unknown'];

/** What kind of gap an agent unknown is (`unknowns[].category`): never negative evidence. */
export const HEY_AGENT_UNKNOWN_CATEGORIES: readonly string[] = ['UNKNOWN', 'NOT_MEASURED', 'NOT_VERIFIED', 'STALE', 'INSUFFICIENT_EVIDENCE'];

/** What an agent claim rests on (`claims[].evidenceKind`). */
export const HEY_AGENT_EVIDENCE_KINDS: readonly string[] = ['evidence_record', 'rule_output', 'ledger_count', 'coverage_state', 'market_reading', 'usage_reading', 'registry_record', 'canonical_read', 'not_held'];

/** A data family's freshness on the coverage read (`HeyProjectCoverage.freshness[].state`) and the explain engine's lineage. */
export const HEY_SOURCE_FRESHNESS_STATES: readonly string[] = ['fresh', 'stale', 'unknown'];

/** Still Building as three states (`stillBuildingState`). */
export const HEY_STILL_BUILDING_STATES: readonly string[] = ['HELD', 'NOT_HELD', 'NOT_MEASURED'];

/** Under the Radar as three states (`underTheRadar.state`). */
export const HEY_UNDER_THE_RADAR_STATES: readonly string[] = ['HELD', 'NOT_HELD', 'NOT_MEASURED'];

/** Why Under the Radar is not measured (`underTheRadar.reason`): the Discovery Gap's withheld reasons and `not_in_cohort`. */
export const HEY_UNDER_THE_RADAR_REASONS: readonly string[] = [...HEY_DISCOVERY_GAP_WITHHELD_REASONS, 'not_in_cohort'];

/** Why a page that ships is not a Verified Builder (`verifiedBuilderWithheld`). */
export const HEY_VERIFIED_BUILDER_WITHHELD_REASONS: readonly string[] = ['integration_record', 'activity_not_measured', 'single_ship_day'];

/** What HEY's last read of an official X account found (`HeyOfficialX.status`); null is no read, with `statusReason`. */
export const HEY_OFFICIAL_X_STATUSES: readonly string[] = ['ACTIVE', 'SUSPENDED', 'UNAVAILABLE', 'NOT_FOUND'];

/** Why `HeyOfficialX.status` is null (`statusReason`). */
export const HEY_OFFICIAL_X_STATUS_REASONS: readonly string[] = ['not_read', 'read_failed'];

/** What corroborates an X account as the project's own (`HeyOfficialX.corroboration`). */
export const HEY_OFFICIAL_X_CORROBORATIONS: readonly string[] = ['mutual_site_link'];

/** Where a token's launch stands (`launchStage`). */
export const HEY_LAUNCH_STAGES: readonly string[] = ['CURVE', 'GRADUATED', 'DEX'];

/** How much of a time HEY knows: machine rule 2's one precision vocabulary (ships, changes, agent claims, Market Integrity's `precisionCode`). */
export const HEY_PRECISIONS: readonly string[] = ['EXACT', 'DATE', 'WEEK', 'WINDOW', 'OBSERVED', 'SCHEDULED'];

/** What a `LOW_INFORMATION` code week rests on (`codeSubstance.basis`). */
export const HEY_CODE_SUBSTANCE_BASES: readonly string[] = ['all_read', 'burst_sample', 'automated_only'];

/** Where HEY's reading of a code week stands (`codeSubstance.reading`). */
export const HEY_CODE_WEEK_READINGS: readonly string[] = ['pending', 'decided', 'undecided'];

/** Why a page on another chain carries no activity status (`activityStatusWithheld`, `status_withheld`, `hey_status_withheld`). */
export const HEY_CHAIN_ACTIVITY_WITHHELD_REASONS: readonly string[] = ['not_scored_on_chain'];

/** The scan card's `status`: the activity status in lower case. Not the builder card's `status`. */
export const HEY_PARTNER_ACTIVITY_STATUSES: readonly string[] = ['shipping', 'active', 'quiet', 'dormant', 'resumed', 'unknown'];

/** The builder card's `status`: a bucket over the activity status (`active` = SHIPPING, ACTIVE or RESUMED). Read `hey_status` for the status. */
export const HEY_PARTNER_BUILDER_STATUSES: readonly string[] = ['active', 'stale', 'dormant', 'unknown'];

/** Why the scan card found no project (`reason` beside `found: false`). */
export const HEY_SCAN_CARD_REASONS: readonly string[] = ['chain', 'not_a_token', 'issuer_token'];

/** What HEY holds for an unpublished token (`research_state` on the not-found scan card). */
export const HEY_SCAN_RESEARCH_STATES: readonly string[] = ['not_researched', 'not_published', 'not_indexed'];

/** Whether the scan card's counts are measurements (`coverage`). */
export const HEY_PARTNER_COVERAGE_STATES: readonly string[] = ['measured', 'no_source', 'not_researched', 'not_read'];

/** Whether a token lookup found a published project (`HeyTokenLookup.status`). */
export const HEY_TOKEN_LOOKUP_STATUSES: readonly string[] = ['published', 'unknown'];

/** Which case an error answers (`HeyApiError`'s `reason` beside the `error` code). */
export const HEY_API_ERROR_REASONS: readonly string[] = [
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
];

/** Why a webhook subscription is DISABLED (`HeyWebhookSubscription.disabledCause`). */
export const HEY_WEBHOOK_DISABLED_CAUSES: readonly string[] = ['owner', 'delivery_failures', 'key_revoked'];

/** Why HEY's live scan did not answer (`unavailableReason` on `POST /api/scan`): never a statement about the address. */
export const HEY_SCAN_UNAVAILABLE_REASONS: readonly string[] = ['caller_allowance', 'budget', 'address_daily_limit', 'not_configured', 'chain_refused', 'chain_timeout'];

/**
 * Why a DefiLlama-sourced field is null on the API (2026-12-08): `protocolEconomicsWithheld`, `defiTvlWithheld`,
 * `externalListedWithheld`, `tvlDaysWithheld`. Served under the source's terms on the project page only; withheld, never
 * zero or "none".
 */
export const HEY_SOURCE_TERMS_WITHHELD_REASONS: readonly string[] = ['source_terms'];

/**
 * Why a project has no record start (2026-12-14): `recordWithheld` beside a null `recordStartedAt` and `recordDays` — HEY
 * holds no counted building ship yet. Never 0 days. Display only.
 */
export const HEY_RECORD_AGE_WITHHELD_REASONS: readonly string[] = ['no_counted_ship'];

/*
 * The `HEY_PROOF_OF_SHIP_*` lists keep their names (2026-12-21): `/api/v1/proof-of-ship/tie` and `/ships` keep serving
 * HEY's ERC-8004 validation answers after Proof of Ship's retirement on 21 December 2026, so these lists describe live fields.
 */

/** What ties an address to a project (`ties[].kind` on the tie route). */
export const HEY_PROOF_OF_SHIP_TIE_KINDS: readonly string[] = ['wallet_claim', 'token_deployer'];

/** Why the tie route lists no address (`reason`). */
export const HEY_PROOF_OF_SHIP_TIE_REASONS: readonly string[] = ['no_token', 'token_not_verified', 'issuer_token', 'site_disclaims_contract', 'site_names_another_contract', 'contested', 'no_tie'];

/** Why the token deployer ties nothing (`deployerTie` beside `reason: no_tie`). */
export const HEY_PROOF_OF_SHIP_DEPLOYER_TIE_GAPS: readonly string[] = ['not_measured', 'serial_launcher', 'shared', 'other_token', 'none_recorded'];

/**
 * Whether HEY signs Proof of Ship attestations (`attestation` on the tie route). Since 21 December 2026 the route
 * answers `retired` only: Proof of Ship was retired and HEY signs no attestation. The earlier codes are never sent again.
 * @deprecated Proof of Ship attestations were retired on 21 December 2026; the field only ever reads `retired` now.
 */
export const HEY_PROOF_OF_SHIP_ATTESTATION_STATES: readonly string[] = ['signing', 'paused', 'not_configured', 'retired'];

/** Why a window of counted ships is not measured (`reason` beside a null `ships` on the ships route). */
export const HEY_PROOF_OF_SHIP_WINDOW_WITHHELD_REASONS: readonly string[] = ['window_before_hey_read', 'activity_not_measured'];

/** How far the tracked token market fell (`HeyMarketIntegrity.marketIntegrity.collapse`). */
export const HEY_MARKET_INTEGRITY_COLLAPSE_LEVELS: readonly string[] = ['NONE', 'DECLINE', 'COLLAPSE', 'SEVERE'];

/** The token's lock as Market Integrity read it (`marketIntegrity.lockState`). */
export const HEY_MARKET_INTEGRITY_LOCK_STATES: readonly string[] = ['NONE', 'ACTIVE', 'EXPIRED', 'WITHDRAWN'];

/** What a Market Integrity event is (`events[].kind`, `conflicts[].type`). */
export const HEY_MARKET_INTEGRITY_EVENT_KINDS: readonly string[] = [
  'LIQUIDITY_COLLAPSE',
  'MARKET_ACTIVITY_COLLAPSE',
  'TRADING_STOPPED',
  'MIGRATION_DETECTED',
  'LOCK_EXPIRED',
  'LOCK_WITHDRAWN',
  'MARKET_DATA_CONFLICT',
  'BUILDER_ACTIVE_MARKET_GONE',
  'RECENT_SHIP_AFTER_LIQUIDITY_REMOVAL',
  'RECENT_RELEASE_AFTER_MARKET_ABANDONED',
  'BUILDING_WITH_LOW_LIQUIDITY',
  'BUILDER_DORMANT_MARKET_ACTIVE',
  'MARKET_ACTIVITY_WITHOUT_RECENT_BUILDING',
  'BUILDER_RESUMED_AFTER_MARKET_COLLAPSE',
];

/**
 * Why a project's source is context only (`HeyProjectDetail.sources[].contextReason`, beside `contextOnly: true`;
 * `contextWords` is the sentence). A gap in what ties the source to the project, never a verdict on it.
 */
export const HEY_SOURCE_CONTEXT_REASONS: readonly string[] = [
  'site_feed_not_corroborated',
  'repo_not_corroborated',
  'owner_identity_not_corroborated',
  'owner_declared_untied',
  'site_link_without_owner_tie',
  'audit_report_repository',
  'repo_shared_with_published',
  'contract_shared_with_published',
  'third_party_contract',
  'contract_on_two_pages',
  'not_a_docs_page',
  'owner_disowned',
  'source_disputed',
  'source_retracted',
  'package_registry',
  'robinhood_brand_account',
  'site_links_other_account',
  'issuer_token_listing',
  'not_a_project_website',
  'not_a_telegram_link',
  'awaiting_quality_gate',
  'famous_non_project_host',
  'not_a_release_feed',
  'data_feed',
  'third_party_program',
  'program_on_two_pages',
  'program_verified_for_another_repository',
  'program_not_tied',
];

/**
 * Why a recorded ship is not counted (`contextReason` on the held timeline lens and a ship's receipt). A value behind
 * `source:` is the reason of the source the ship was read from (`source:context_only` when none was named).
 */
export const HEY_SHIP_CONTEXT_REASONS: readonly string[] = [
  'held_by_another_project',
  'shared_deployer',
  'serial_launcher_deployer',
  'launch_window',
  'token_mismatch',
  'deployer_not_held',
  'deployer_not_tied',
  'rolling_tag',
  'not_a_release_feed',
  'data_feed',
  'not_a_release_entry',
  'republished_entry',
  'renamed_repository_week',
  'repository_source_gone',
  'template_not_own_source',
  'explorer_matched_not_own_source',
  'base_contract_refused',
  'token_link_not_proven',
  'declared_contract_not_tied',
  'blog_article',
  'other_chain_entry',
  'governance_entry',
  'renamed_repository_release',
  'release_also_on_github',
  'changelog_feed_duplicate',
  'renamed_entry',
  'edited_entry',
  'copied_repository_record',
  'legacy_unrecorded',
  'source:site_feed_not_corroborated',
  'source:repo_not_corroborated',
  'source:owner_identity_not_corroborated',
  'source:owner_declared_untied',
  'source:site_link_without_owner_tie',
  'source:audit_report_repository',
  'source:repo_shared_with_published',
  'source:contract_shared_with_published',
  'source:third_party_contract',
  'source:contract_on_two_pages',
  'source:not_a_docs_page',
  'source:owner_disowned',
  'source:source_disputed',
  'source:source_retracted',
  'source:package_registry',
  'source:robinhood_brand_account',
  'source:site_links_other_account',
  'source:issuer_token_listing',
  'source:not_a_project_website',
  'source:not_a_telegram_link',
  'source:awaiting_quality_gate',
  'source:famous_non_project_host',
  'source:not_a_release_feed',
  'source:data_feed',
  'source:third_party_program',
  'source:program_on_two_pages',
  'source:program_verified_for_another_repository',
  'source:program_not_tied',
  'source:context_only',
];
