/**
 * Research level in words: the one table the header badge, "What HEY
 * checked" and the Research Summary's build line read (2026-10-01, round 2).
 *
 * The outsider test found the badge "Researched" beside the build line's
 * "Not researched yet · HEY indexed this record and has not read its
 * sources" on 158 published projects. Both were true of different things —
 * the badge says HEY researched the project's public profile, the line said
 * HEY had not yet read its sources for ship events — but the line borrowed
 * the INDEXED level's words for a project that is not indexed-only. The
 * level now decides the words the line uses, so the two can never disagree.
 *
 * Pure: no React, no database. `@hey/ui` adds its colours on top.
 */
export type ResearchLevelWordsKey = 'INDEXED' | 'RESEARCHED' | 'VERIFIED_BUILDER';

export const RESEARCH_LEVEL_WORDS: Readonly<Record<ResearchLevelWordsKey, { label: string; help: string }>> = {
  INDEXED: { label: 'Indexed', help: 'Recorded on Robinhood Chain. Not researched yet.' },
  RESEARCHED: { label: 'Researched', help: 'HEY has enriched this project from public sources.' },
  VERIFIED_BUILDER: { label: 'Verified Builder', help: 'HEY holds evidence of shipping from the project’s own sources.' },
};

/**
 * Whether a surface draws the Verified Builder badge (2026-10-28 simplicity study, CON-5): only where both columns
 * that hold it agree — the scorer's `research_level` and the catalogue's `catalog_status`. The header pill, the share
 * card and the embeddable badge read the first; the Terminal, search and the Telegram card read the second. The two
 * writers stay apart on purpose (the scorer may step down a day before the catalogue's daily gate; it never claims
 * more), so this only reads: a badge is never drawn on one surface while another withholds it. Display only — the API's
 * `catalogStatus`, `researchLevel` and `verified_builder` fields keep their meanings (machine rule 10).
 */
export function showsVerifiedBuilder(facts: { researchLevel: string | null | undefined; catalogStatus: string | null | undefined }): boolean {
  return facts.researchLevel === 'VERIFIED_BUILDER' && facts.catalogStatus === 'VERIFIED_BUILDER';
}

/**
 * The same rule for a machine answer that carries the catalogue's badge as a boolean (`verifiedBuilder` on `/api/compare`
 * and the agent contract, unchanged by machine rule 10) beside the scorer's `researchLevel` (2026-11-13, state-machine
 * audit): the MCP and the agent text print the badge only where both agree. An answer with no level draws no badge — a
 * text never claims more than HEY's page would.
 */
export function showsVerifiedBuilderFlag(facts: { researchLevel?: string | null | undefined; verifiedBuilder: boolean }): boolean {
  return showsVerifiedBuilder({ researchLevel: facts.researchLevel, catalogStatus: facts.verifiedBuilder ? 'VERIFIED_BUILDER' : null });
}

/** The badge's word for a level; an unknown level reads as the lowest one, never as more research than HEY did. */
export function researchLevelWords(level: string | null | undefined): { label: string; help: string } {
  return RESEARCH_LEVEL_WORDS[level as ResearchLevelWordsKey] ?? RESEARCH_LEVEL_WORDS.INDEXED;
}

/**
 * The RESEARCHED level on a page HEY reads no builder source for (persona
 * audit PB-4, 2026-10-18): /project/bv7x wore a blue capitalised
 * "RESEARCHED" pill styled like Verified Builder, directly above "Token
 * unverified" and "No builder source linked", and a reader from X took it for
 * "HEY checked this and it's OK". There the level says what it is — a profile
 * filled from public sources — as quiet text, never a badge.
 */
export const RESEARCHED_NO_BUILDER_SOURCE_WORDS = {
  label: 'Profile from public sources',
  help: 'HEY filled this profile from public sources and reads no builder source for it yet, so the level says nothing about building, the token or whether the project can be trusted.',
} as const;

/** The level's words for one page: the RESEARCHED level without a builder source HEY reads gets its own; every other is `researchLevelWords`. */
export function researchLevelWordsFor(level: string | null | undefined, hasBuilderSource: boolean | undefined): { label: string; help: string; quiet: boolean } {
  if (level === 'RESEARCHED' && hasBuilderSource === false) return { ...RESEARCHED_NO_BUILDER_SOURCE_WORDS, quiet: true };
  return { ...researchLevelWords(level), quiet: false };
}

/**
 * The build answer when HEY has not read a project's building sources yet,
 * worded by its research level:
 *
 *  - INDEXED — "Not researched yet": HEY only indexed the record;
 *  - RESEARCHED or VERIFIED_BUILDER — "Building not checked yet": HEY
 *    researched the project and has not yet read its sources for ship events.
 *    Never "Not researched yet" beside a "Researched" badge.
 */
export function buildNotReadWords(level: string | null | undefined): { answer: string; text: string; reason: 'indexed_only' | 'building_not_read' } {
  if (level === 'RESEARCHED' || level === 'VERIFIED_BUILDER') {
    return {
      answer: 'Not measured — building not checked yet',
      text: 'HEY researched this project’s public profile and has not yet read its sources for ship events.',
      reason: 'building_not_read',
    };
  }
  return { answer: 'Not measured — not researched yet', text: 'HEY indexed this record and has not read its sources.', reason: 'indexed_only' };
}

/**
 * What the Verified Builder badge verified, in one line under the badge
 * (outsider audit, 2026-10-02). A builder read "VERIFIED BUILDER" beside
 * "nobody has yet proved they run it" and "Activity not measurable" on the
 * same page and could not tell which claim the badge made. It makes one: HEY
 * holds verified evidence of shipping from the project's own public sources.
 * It says nothing about who runs the page — that is the claim, a separate
 * check — and nothing about whether the project is shipping now.
 *
 * Undefined below VERIFIED_BUILDER: there is no badge to explain.
 */
export const VERIFIED_BUILDER_SCOPE_WORDS = {
  unclaimed: 'HEY checked shipping evidence from the project’s own public sources; ownership of this page is not claimed yet.',
  claimed: 'HEY checked shipping evidence from the project’s own public sources; the owner proved control of the project separately.',
} as const;

export function verifiedBuilderScopeWords(input: { researchLevel: string | null | undefined; isClaimed: boolean }): string | undefined {
  if (input.researchLevel !== 'VERIFIED_BUILDER') return undefined;
  return input.isClaimed ? VERIFIED_BUILDER_SCOPE_WORDS.claimed : VERIFIED_BUILDER_SCOPE_WORDS.unclaimed;
}

/**
 * The integration record's one sentence (2026-10-15, founder ruling "integrators vs builders": yes; reworded by R3,
 * 2026-10-28, to what every record shares). One string for the project page (`IntegrationRecordNote`), the API's
 * agent answers and the MCP text (2026-11-09 data-trust audit, lane E issue 1): a machine reader met "shipping
 * consistently" where the page said the project is not a Verified Builder. The gate's stored reason decides it.
 */
export const INTEGRATION_RECORD_SENTENCE =
  'Integration record: HEY holds no Robinhood Chain evidence for this project (no token, contract or registry listing on the chain), so its ships are recorded here but it is not a Verified Builder.';

/**
 * Why the gate withholds the Verified Builder badge from a page that ships (`verifiedBuilderWithheld`, additive,
 * 2026-11-12 identity audit M8): an integration record first (R3), then building HEY does not measure, then counted
 * building on one UTC day (2026-12-05, A-8). Moved here from
 * the quality gate (2026-11-30, state-machine audit #5) so the registry declares it; the gate re-exports this list.
 */
export const VERIFIED_BUILDER_WITHHELD_REASONS = ['integration_record', 'activity_not_measured', 'single_ship_day'] as const;
export type VerifiedBuilderWithheldCode = (typeof VERIFIED_BUILDER_WITHHELD_REASONS)[number];

export const VERIFIED_BUILDER_WITHHELD_WORDS: Readonly<Record<VerifiedBuilderWithheldCode, string>> = {
  integration_record: 'Not a Verified Builder — integration record: no Robinhood Chain evidence',
  activity_not_measured: 'Not a Verified Builder — HEY does not measure its building now',
  // 2026-12-05 (founder "Ikut cadangan kau", A-8): a new badge needs counted building on a second UTC day.
  single_ship_day: 'Not a Verified Builder yet — counted ships on one UTC day so far; the badge needs a second day',
};

/**
 * The one sentence a reader surface prints where the badge would show, after the activity status (2026-12-06, state-machine
 * audit B-8): the page, the snapshot, the agent contract, the MCP text and the bot card. Display only. Undefined for no
 * reason, or one this build does not know (its code still travels on the API). An integration record keeps its own fuller
 * sentence ({@link INTEGRATION_RECORD_SENTENCE}) where a surface already prints it; pass `besideIntegrationSentence` there.
 */
export function verifiedBuilderWithheldSentence(reason: string | null | undefined, options: { besideIntegrationSentence?: boolean } = {}): string | undefined {
  if (!reason || !(VERIFIED_BUILDER_WITHHELD_REASONS as readonly string[]).includes(reason)) return undefined;
  if (reason === 'integration_record' && options.besideIntegrationSentence) return undefined;
  return `${VERIFIED_BUILDER_WITHHELD_WORDS[reason as VerifiedBuilderWithheldCode]}.`;
}
