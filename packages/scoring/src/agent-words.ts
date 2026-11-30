/**
 * The agent contract's state vocabularies (2026-11-30, state-machine audit #1, #12 and #18), moved here from
 * `@hey/agent-provider-core` so HEY's one public state registry can declare them. The agent contract re-exports
 * every list and table unchanged; its Zod schemas still check its own answers strictly, while the published surfaces (the
 * MCP output schema, the OpenAPI document, the SDK) read them as known values, open (machine rule 10).
 *
 * A word module: it imports nothing at run time (`word-modules.test.ts`).
 */

/** How an agent answer ended (`status`): `ambiguous` added 2026-11-08 (several projects match a `q`; HEY picks none). */
export const AGENT_RESPONSE_STATUSES = ['ok', 'ambiguous', 'not_found', 'moved', 'invalid_request', 'unavailable'] as const;
export type AgentResponseStatusCode = (typeof AGENT_RESPONSE_STATUSES)[number];

/** What each answer status means, in one sentence an agent can quote. */
export const AGENT_RESPONSE_STATUS_WORDS: Readonly<Record<AgentResponseStatusCode, string>> = {
  ok: 'Answered: an answer HEY stands behind, with its citation.',
  ambiguous: 'Several published projects match; HEY picks none and lists them as candidates.',
  not_found: 'HEY holds no published project for the query: a statement about HEY’s index, not about the project.',
  moved: 'The project was renamed; the answer names where it is now.',
  invalid_request: 'The request was malformed; nothing was read.',
  unavailable: 'HEY could not answer now; try again later. Not a finding.',
};

/** How a claim or an answer line is tagged: recorded with its source, a rule HEY applied, or not held. */
export const AGENT_CLAIM_STATUSES = ['FACT', 'DERIVED', 'UNKNOWN'] as const;
export type AgentClaimStatusCode = (typeof AGENT_CLAIM_STATUSES)[number];

export const AGENT_CLAIM_STATUS_WORDS: Readonly<Record<AgentClaimStatusCode, string>> = {
  FACT: 'Recorded with its source',
  DERIVED: 'A rule HEY applied to what it recorded',
  UNKNOWN: 'Not held: HEY does not know, never a zero',
};

/** The age of HEY's newest reading behind a claim or a data family. */
export const AGENT_FRESHNESS_STATUSES = ['live', 'recent', 'daily', 'weekly', 'stale', 'unknown'] as const;
export type AgentFreshnessStatusCode = (typeof AGENT_FRESHNESS_STATUSES)[number];

export const AGENT_FRESHNESS_STATUS_WORDS: Readonly<Record<AgentFreshnessStatusCode, string>> = {
  live: 'Read in the last 15 minutes',
  recent: 'Read in the last 6 hours',
  daily: 'Read in the last 36 hours',
  weekly: 'Read longer ago, inside its limit',
  stale: 'Older than its freshness limit: do not treat it as current',
  unknown: 'Never read: not known, never a zero',
};

/** The five kinds of gap an answer lists under `unknowns`. */
export const AGENT_UNKNOWN_CATEGORIES = ['UNKNOWN', 'NOT_MEASURED', 'NOT_VERIFIED', 'STALE', 'INSUFFICIENT_EVIDENCE'] as const;
export type AgentUnknownCategoryCode = (typeof AGENT_UNKNOWN_CATEGORIES)[number];

/** What an agent must not conclude from each kind of gap (`doNotConclude`). */
export const DO_NOT_CONCLUDE: Readonly<Record<AgentUnknownCategoryCode, string>> = {
  NOT_MEASURED: 'HEY has not measured this. Do not read it as zero, as absent or as negative evidence about the project.',
  INSUFFICIENT_EVIDENCE: 'HEY has read too little of this to say. Do not treat a partial figure as the whole, or the gap as a finding.',
  STALE: 'HEY’s newest reading is older than its freshness limit. Do not treat it as current.',
  // The category stays NOT_VERIFIED (machine rule 10); its sentence says "tied", never "verified" (R2, 2026-10-31 audit L7-3).
  NOT_VERIFIED: 'HEY holds nothing yet that ties this link to the project. Do not treat it as the project’s own, and do not treat it as false either.',
  UNKNOWN: 'HEY cannot say. A missing value is not negative evidence.',
};

/**
 * What a claim rests on (2026-09-30, round 4): every claim in the agent contract names the kind of basis it restates,
 * whether or not that basis has a typed evidence id. The kind never makes a claim stronger than its tag.
 */
export const AGENT_EVIDENCE_KINDS = [
  'evidence_record',
  'rule_output',
  'ledger_count',
  'coverage_state',
  'market_reading',
  'usage_reading',
  'registry_record',
  'canonical_read',
  'not_held',
] as const;
export type AgentEvidenceKindCode = (typeof AGENT_EVIDENCE_KINDS)[number];

/** One sentence each, served in the catalogue (`GET /api/agent`) and the docs. */
export const AGENT_EVIDENCE_KIND_MEANINGS: Readonly<Record<AgentEvidenceKindCode, string>> = {
  evidence_record: 'One or more published records, each cited by a typed evidence id that resolves at /api/evidence/{id}.',
  rule_output: 'The output of a HEY rule (activity status, Build Momentum, Still Building); explainUrl gives the rule, its inputs and lineage. Evidence ids, when present, are the records the explain engine cites.',
  ledger_count: 'A true total over the change ledger for the window. Evidence ids, when present, are the listed events of that kind, not every one counted.',
  coverage_state: 'A coverage state from the project\'s coverage read (MEASURED, NO_SOURCE, STALE …): a state, never a score, and no single record behind it.',
  market_reading: 'A market provider\'s reading HEY stored: context only, never a builder input, and no evidence id family exists for it.',
  usage_reading: 'Decoded contract calls HEY counted per UTC day: context only, never a builder input.',
  registry_record: 'HEY\'s own record — its contract registry or token verification record — stated by the canonical read in explainUrl.',
  canonical_read: 'A field of one canonical public read (snapshot, token lookup, contract read), with the read time in observedAt.',
  not_held: 'HEY does not hold this: the claim is UNKNOWN and carries a reason.',
};

/**
 * A data family's freshness on HEY's own coverage read (`GET /api/projects/{slug}/coverage`, `freshness[].state`, and the
 * explain engine's lineage): fresh inside its limit, stale past it, unknown when never read. A second, coarser scale than
 * the agent contract's `freshnessStatus`; the two never mix (2026-11-30, audit #18).
 */
export const SOURCE_FRESHNESS_STATES = ['fresh', 'stale', 'unknown'] as const;
export type SourceFreshnessStateCode = (typeof SOURCE_FRESHNESS_STATES)[number];

export const SOURCE_FRESHNESS_WORDS: Readonly<Record<SourceFreshnessStateCode, string>> = {
  fresh: 'Read inside its freshness limit',
  stale: 'Older than its freshness limit: do not treat it as current',
  unknown: 'Never read: not known, never a zero',
};

/**
 * A tag read from a public answer, as the agent contract states it (2026-11-30): a tag this build knows, else `UNKNOWN`.
 * The SDK reads every tag open (machine rule 10); a tag added later is never promoted to a fact here.
 */
export function agentClaimStatusOf(tag: string | null | undefined): AgentClaimStatusCode {
  return (AGENT_CLAIM_STATUSES as readonly string[]).includes(tag ?? '') ? (tag as AgentClaimStatusCode) : 'UNKNOWN';
}
