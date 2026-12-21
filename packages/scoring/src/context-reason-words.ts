/**
 * Why a source or a ship is context only, in one sentence per reason, and the lists of every reason HEY writes
 * (2026-10-02 outsider audit; moved here from `@hey/domain`'s `sources/context-words.ts` and declared on 2026-11-30, the
 * state-machine cleanup, "kau check semua sekali then fix semua").
 *
 * A reader saw a project's own site and docs labelled "Context only" beside a GitHub repository labelled "Unverified"
 * whose commits were counted, and could not tell why the project's own site counted for less than an unverified
 * repository. Both labels were right — the gate holds a site that only a launch record or a listing declared, and
 * nothing ties it to the token, as context — but nothing on the page said so, or what would change it. These sentences
 * restate the gate's rules (`candidates/quality-gate.ts`, `candidates/qualify.ts`, `builders/promote-candidate.ts`,
 * `builders/owner-source-tie.ts`, `builders/site-link-tie.ts`, `builders/site-link-pointback.ts`,
 * `builders/audit-report-repo.ts`, `projects/owner-profile.ts`, `sources/held.ts`); they change none of them, and the
 * source-authority registry still decides what a source may prove (`sources/authority.ts`).
 *
 * The two lists below are every value `project_sources.context_reason` and `ship_events.context_reason` may hold: the
 * database checks are built from copies of them (`@hey/db`, held equal by `packages/domain/src/state-checks.test.ts`),
 * the registry declares them (`source-context-reason`, `ship-context-reason`) and the SDK lists them. A ship read from a
 * context source carries that source's reason behind `source:` (`source:repo_not_corroborated`), or
 * `source:context_only` when the caller named none.
 *
 * Pure and import-free: the page, the Terminal, an API, the MCP bundle and the registry can print the same words.
 */

/** Every reason the quality gate, a person or a one-off rule writes on `project_sources.context_reason`. */
export const SOURCE_CONTEXT_REASONS = [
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
  // Solana's program refusals (2026-12-01, the state-machine audit of the dark chains §8; `chains/solana/program-guards.ts`):
  // declared before the gate's first write, which the validated check would otherwise refuse when Solana opens.
  'third_party_program',
  'program_on_two_pages',
  'program_verified_for_another_repository',
  'program_not_tied',
] as const;
export type SourceContextReason = (typeof SOURCE_CONTEXT_REASONS)[number];

/**
 * Every reason a ship is held with on its own (`ship_events.context_reason`), beside the `source:` family below.
 * `legacy_unrecorded` is migration 0272's placeholder for a ship held before a reason was kept, on pages the gate has not
 * read since.
 */
export const SHIP_CONTEXT_REASONS = [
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
] as const;
export type ShipOwnContextReason = (typeof SHIP_CONTEXT_REASONS)[number];

/** A ship held because of the source it was read from carries the source's reason behind this prefix (DQ-10). */
export const SHIP_CONTEXT_REASON_SOURCE_PREFIX = 'source:';
/** The `source:` reason a ship is recorded with when its caller held it as context without naming the source's rule. */
export const SHIP_CONTEXT_SOURCE_UNNAMED = 'context_only';
/** The suffixes a `source:` ship reason may carry: every source reason, and the unnamed one. */
export const SHIP_CONTEXT_SOURCE_SUFFIXES = [...SOURCE_CONTEXT_REASONS, SHIP_CONTEXT_SOURCE_UNNAMED] as const;
/** The `source:` family as the database check reads it: the prefix and a lower-case word. */
export const SHIP_CONTEXT_SOURCE_REASON_PATTERN = '^source:[a-z_]+$';
export type ShipContextReason = ShipOwnContextReason | `source:${(typeof SHIP_CONTEXT_SOURCE_SUFFIXES)[number]}`;

/** Every value `ship_events.context_reason` holds, the `source:` family spelled out: the registry's codes. */
export const SHIP_CONTEXT_REASON_CODES: readonly string[] = [
  ...SHIP_CONTEXT_REASONS,
  ...SHIP_CONTEXT_SOURCE_SUFFIXES.map((suffix) => `${SHIP_CONTEXT_REASON_SOURCE_PREFIX}${suffix}`),
];

export const SOURCE_CONTEXT_REASON_WORDS: Readonly<Record<SourceContextReason, string>> = {
  /*
   * Each sentence names only what lifts the reason under the rules today (2026-10-17, BC-2): since
   * 2026-10-10 a claim proves ownership, not a repository (S-03), and an owner's addition alone ties
   * nothing (S-01, `builders/owner-source-tie.ts`), so "claims the project" and "a verified owner adds
   * it" promised fixes the gate no longer grants.
   *
   * And never a fix HEY refuses (2026-10-18, persona audit PA-8): "a person submits the project to HEY"
   * was offered on pages already on HEY, where a submission is refused as a duplicate
   * (`auth/submission.ts`, `existingProjectFor`); and a repository another page holds counts on that
   * page, not on neither.
   */
  site_feed_not_corroborated:
    'Context only because HEY reached this site through a launch record or a listing and nothing yet ties it to this token; it counts once the site names the token’s contract, a GitHub claim names one of the project’s repositories, or a moderator confirms one of them.',
  repo_not_corroborated:
    'Context only because a launch record or a listing declared this repository and nothing yet ties it to this token; it counts once the repository names the token’s contract, HEY’s code search finds a Robinhood Chain marker in one of the project’s own repositories, a GitHub claim names it, the project’s site names the token’s contract, or a moderator confirms it.',
  owner_identity_not_corroborated:
    'Context only because HEY found this repository by its owner alone and nothing the project controls ties it to the project; it counts once a moderator accepts it, or once the project’s owner who proved control adds it and a GitHub claim names it, it names the token’s contract, it carries a Robinhood Chain dedication HEY matched to this project, or its homepage is the project’s own site (one the owner did not type in).',
  owner_declared_untied:
    'Context only because the project’s owner added this source and nothing HEY reads ties it to the project yet; a repository or organisation counts once a GitHub claim names it, a repository also once it names the token’s contract, carries a Robinhood Chain dedication HEY matched to this project or has the project’s own site as its homepage, docs or a feed once they sit on that site (one the owner did not type in), and a moderator can confirm any of them.',
  site_link_without_owner_tie:
    'Context only because the project’s own site links this repository but nothing on GitHub points back to the project — not its owner, its homepage, its owner’s website or X account, or its README naming the project’s site, token, X account or Robinhood Chain; it counts once HEY’s next read finds one of them, the repository names the project’s contract or carries a Robinhood Chain marker, a GitHub claim names it, or a moderator confirms it.',
  audit_report_repository:
    'Context only because this is an auditor’s report repository: an audit is evidence that an audit took place, never the project’s building, so its commits and releases are never counted.',
  repo_shared_with_published:
    'Context only because another published project holds this repository as its own — the one whose token its own site verifies, or else the one HEY recorded first; it counts there, not here, until a moderator decides whose it is.',
  contract_shared_with_published:
    'Context only because another published project already declares this contract as its own or holds it as its token; a moderator decides whose it is, and until then it counts only for the project that held it first.',
  // 2026-11-09 data-trust audit (contracts/third-party-contract.ts).
  third_party_contract:
    'Context only because this contract is never one project’s own — a Robinhood Stock Token, chain infrastructure every project uses (a Uniswap, Pons or HoodLock contract) or an ERC-8004 registry — so its calls and changes are not this project’s; a moderator can confirm it on the page whose contract it is.',
  contract_on_two_pages:
    'Context only because another published project also holds this contract as its own; it counts on neither page until a moderator decides whose it is.',
  not_a_docs_page: 'Context only because this file sits beside the docs — an image, a video or a font — and is not a docs page; it is never counted as documentation.',
  owner_disowned: 'Context only because the project’s owner who proved control marked it as not theirs; it stays on record and no longer counts.',
  source_disputed: 'Context only because HEY’s sources disagree about it; a moderator resolves the conflict rather than HEY choosing one.',
  package_registry: 'Context only because a package registry page is never a project’s own evidence; a package counts only when an official source links it.',
  // Reader words for two reasons the gate already wrote (2026-10-24 full audit INV-11): they fell back to the generic sentence.
  robinhood_brand_account:
    'Context only because this is one of Robinhood’s own accounts or sites: it says nothing about this project and never counts as its source; Robinhood does not endorse projects on Robinhood Chain.',
  site_links_other_account:
    'Context only because the project’s own site links a different X account than the one a launch or market listing gave it; HEY treats the account the site links as the project’s.',
  // 2026-11-09 data-trust audit (lane D #2, #7): a website that is no website, a Telegram link that is no channel.
  not_a_project_website:
    'Context only because this link is not a project’s website — a GitHub page, a marketplace collection or a search page — so it is never shown or counted as this project’s site; a GitHub repository counts as a GitHub source instead.',
  not_a_telegram_link:
    'Context only because this is not a Telegram channel or group — a handle too short to exist, another site, or a sticker pack — so it is never shown as this project’s Telegram.',
  // 2026-11-10 (sources/held.ts): a held reason released, its decision left to the gate's next pass.
  awaiting_quality_gate:
    'Context only because what held it changed and HEY’s next quality check has not yet decided whether it counts; until then it is shown for background and not counted.',
  famous_non_project_host:
    'Context only because this is a famous site that is nobody’s project site — a government’s, a large company’s, a charity’s, an exchange’s or a person’s own — copied beside a token named after it; it is never counted as this project’s site or building.',
  // 2026-11-30 (state-machine cleanup): reasons the gate and its writers already stored, which fell back to the generic sentence.
  source_retracted:
    'Context only because a moderator withdrew this repository as the project’s source; it stays on record with its provenance and counts again only if a moderator restores it.',
  issuer_token_listing:
    'Context only because HEY copied it from the listing of a Robinhood issuer token the page was named for; an issuer’s listing says nothing about this project, so it is never counted as its source.',
  not_a_release_feed:
    'Context only because this file is not a release feed — a sitemap, an oEmbed document, a comments feed or a feed on HEY’s own site — so it is never read as this project’s releases or counted as coverage.',
  data_feed:
    'Context only because this feed publishes data, scores, statuses or other projects’ releases rather than this project’s own releases, as HEY last read it; its entries are never counted, and it counts again once a read finds releases of its own.',
  // 2026-12-01 (the state-machine audit of the dark chains §8): Solana's program refusals (`chains/solana/program-guards.ts`).
  third_party_program:
    'Context only because this Solana program is never one project’s own — a program HEY labels as shared (an exchange, a token program, an oracle or a launchpad) or a token issuer’s mint — so its upgrades and calls are not this project’s; a moderator can confirm it on the page whose program it is.',
  program_on_two_pages:
    'Context only because another published project also holds this Solana program as its own; it counts on neither page until a moderator decides whose it is.',
  program_verified_for_another_repository:
    'Context only because this Solana program’s verified build, signed by its upgrade authority, names a repository this project does not hold as its own; it counts once the project holds that repository, or a moderator confirms whose program it is.',
  program_not_tied:
    'Context only because the project’s own site links this Solana program and nothing else ties it to the project yet, and a site link alone never does; it counts once one of the project’s own repositories declares the program’s id or its verified build, signed by its upgrade authority, names one of them, and a moderator can also confirm it.',
};

/** A source that is not context only and that nothing the project controls has vouched for yet. */
export const SOURCE_UNVERIFIED_WORDS =
  'Not tied yet: HEY reads it, and nothing the project controls links to it yet; a link from the project’s own site makes it official, and a moderator can confirm it.';

/** A context-only source whose reason HEY has no sentence for. */
export const SOURCE_CONTEXT_DEFAULT_WORDS = 'Context only: shown for background and not counted as this project’s evidence.';

/** The sentence for one source's label, or undefined when the label needs none. */
export function sourceTrustWords(source: { contextOnly?: boolean | undefined; contextReason?: string | null | undefined }): string | undefined {
  if (!source.contextOnly) return undefined;
  return (source.contextReason ? (SOURCE_CONTEXT_REASON_WORDS as Readonly<Record<string, string>>)[source.contextReason] : undefined) ?? SOURCE_CONTEXT_DEFAULT_WORDS;
}

/**
 * Why a recorded ship does not count, in one sentence per reason (2026-10-18, persona audit PA-10).
 *
 * A builder whose follow-up deploys, releases or feed entries the gate held saw "Quiet" or "No builder source linked"
 * and could not learn which rule held them: the ship-level reasons the gate writes (`candidates/qualify.ts`,
 * `ships/rolling-tag.ts`, `ships/feed-kind.ts`, `ships/data-feed.ts`, `ships/feed-entry.ts`,
 * `contracts/verified-ship.ts`, `contracts/declared-contract-tie.ts`) had no reader words. These restate those rules
 * and change none of them. An account is never named and never called a person's.
 */
export const SHIP_CONTEXT_REASON_WORDS: Readonly<Record<ShipOwnContextReason, string>> = {
  held_by_another_project: 'Recorded, not counted: another published project already counts this same record as its own.',
  shared_deployer: 'Recorded, not counted: the account that deployed it launched tokens for several projects HEY tracks, so a deployment from it does not tie the contract to this one.',
  serial_launcher_deployer: 'Recorded, not counted: the account that deployed it created a hundred or more contracts in ninety days, so a deployment from it does not tie the contract to this project.',
  launch_window: 'Recorded, not counted: it was deployed within 24 hours of the token’s own creation, so it is part of the launch, not building after it.',
  token_mismatch: 'Recorded, not counted: the project’s own site names a different contract than the token whose deployer put this one up.',
  deployer_not_held: 'Recorded, not counted: the account that deployed it is not the deployer HEY records for this project — its token went back to its own page, or the record sits on another page — so the deployment is not this project’s.',
  deployer_not_tied: 'Recorded, not counted: nothing ties the token’s deployer to this project yet; its deployments count once the project holds a repository of its own or its site names the token.',
  rolling_tag: 'Recorded, not counted: it was cut from a rolling tag (latest, nightly, a dated or hashed build), which names a moving build rather than a release.',
  not_a_release_feed: 'Recorded, not counted: it came from a sitemap, a comments feed or another file that is not a release feed.',
  data_feed: 'Recorded, not counted: it came from a feed that publishes data or other projects’ releases, not this project’s own releases.',
  not_a_release_entry: 'Recorded, not counted: the entry is a page’s section heading (Changelog, Getting started …), not a release.',
  republished_entry: 'Recorded, not counted: the same entry, published again under a new id, is already on the timeline.',
  renamed_repository_week: 'Recorded, not counted: the same repository’s week, read again under its new name after a rename or a transfer, is already on the timeline.',
  repository_source_gone: 'Recorded, not counted: the project no longer lists the repository it was read from, so it counts again only if a source for that repository returns.',
  template_not_own_source: 'Recorded, not counted: the verified source is a launchpad’s template, not code the project wrote.',
  explorer_matched_not_own_source: 'Recorded, not counted: the explorer matched it to source published for another contract, not source the project published.',
  // 2026-11-30, the Base refusal retraction (`chains/base/evidence.ts`, `baseVerifiedShipReadingRefusedSql`).
  base_contract_refused: 'Recorded, not counted: HEY read this contract again on its chain and no longer counts it as the project’s — it holds no code, it is a Safe multisig, it was found on a legal page, or its verified name is not the one the deployment record gives it.',
  token_link_not_proven: 'Recorded, not counted: the page no longer holds the evidence that tied this token to the project.',
  declared_contract_not_tied: 'Recorded, not counted: it is an upgrade of a contract the owner declared, and it counts once HEY sees the token’s deployer deploy that contract.',
  // 2026-10-18 feed classification (`ships/feed-article.ts`); reader words 2026-10-24 (full audit INV-11).
  blog_article: 'Recorded, not counted: it is a blog or news article, an announcement rather than a release; an article whose title names a version or a release counts.',
  other_chain_entry: 'Recorded, not counted: the entry is about another chain’s product and never names Robinhood Chain, so it is not building on Robinhood Chain.',
  // 2026-11-09 data-trust audit (`ships/feed-article.ts`, `ships/release-counted-twice.ts`).
  governance_entry: 'Recorded, not counted: the entry is a governance vote, a proposal or a forum post, not a release; governance is never counted as building.',
  renamed_repository_release: 'Recorded, not counted: the same GitHub release, read again under the repository’s other name after a rename or a transfer, is already on the timeline.',
  release_also_on_github: 'Recorded, not counted: the changelog entry names a version this project’s GitHub release of the same days already counts, so the release counts once.',
  // 2026-11-15 (the founder, "agree", then "yes": the page's copy stands; `ships/changelog-feed-duplicate.ts`).
  changelog_feed_duplicate: 'Recorded, not counted: the same changelog entry was read from both the project’s changelog page and its feed, and the copy on the changelog page, which carries the entry’s own day, already counts, so the entry counts once.',
  // 2026-11-15 (the founder, "buat rule tu": the corrected copy stands; `ships/renamed-entry.ts`).
  renamed_entry: 'Recorded, not counted: the project republished this entry under a corrected title, and the copy with the title it gives now already counts, so the entry counts once.',
  // 2026-12-03 (under the founder's delegation: the latest copy stands; `ships/edited-entry.ts`).
  edited_entry: 'Recorded, not counted: the project edited this release entry under the same release anchor in its link, and a copy with its latest wording already counts, so the release counts once.',
  // 2026-12-04 (overnight audit B-3, the 2026-11-28/-29 copy rulings applied to the ship; `chains/base/evidence.ts`).
  copied_repository_record: 'Recorded, not counted: the contract is named by the deployment record of a copied, benchmark or practice repository, which is no evidence of building on any page.',
  // 2026-11-30 (state-machine cleanup): migration 0272's placeholder, still on four ships of pages the gate has not read since.
  legacy_unrecorded: 'Recorded, not counted: HEY held it as context before it kept a reason with each held ship, and has not checked this page again since; its next check names the rule.',
};

/** A ship held because of the source it was read from (`source:<reason>`, DQ-10): that source's own sentence says why. */
const SHIP_FROM_CONTEXT_SOURCE = 'Recorded, not counted: it was read from a source HEY holds only as context, and that source says why under Sources.';
// Exported on its own line: the word-module scan reads a one-line `export … from …` as a re-export.
export { SHIP_FROM_CONTEXT_SOURCE };

/** The sentence for one held ship's stored reason; a reason HEY has no words for yet still says it is not counted. */
export function shipContextWords(reason: string | null | undefined): string {
  const own = reason ? (SHIP_CONTEXT_REASON_WORDS as Readonly<Record<string, string>>)[reason] : undefined;
  if (own) return own;
  if (reason?.startsWith('source:')) return SHIP_FROM_CONTEXT_SOURCE;
  return SHIP_CONTEXT_DEFAULT_WORDS;
}

/** A held ship whose reason HEY has no sentence for yet. */
export const SHIP_CONTEXT_DEFAULT_WORDS = 'Recorded, not counted: HEY keeps it on record as context, not as this project’s building.';
