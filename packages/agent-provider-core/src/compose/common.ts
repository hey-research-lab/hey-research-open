import type { HeyChangeUpsert, HeyPublishedNamesakes } from '@hey-research-lab/sdk';
import { activityPresentation } from '@hey/scoring/activity-words';
import { entryLinksLabel } from '@hey/scoring/verification-words';
import {
  PUBLISHED_ELSEWHERE_NOT_READ,
  PUBLISHED_ELSEWHERE_NOT_READ_SENTENCE,
  PUBLISHED_ON_ANOTHER_CHAIN,
  publishedOnAnotherChainMessage,
  type ChainPublication,
} from '@hey/scoring/chain-words';

import type { AgentCapability } from '../capabilities';
import { MACHINE_TEXT_VERSION, derivedText, externalText, heyText, isSafeUrl, type AgentText } from '../text';
import { AGENT_FRESHNESS_VERSION } from '../freshness';
import { HEY_OWN_TOKEN_DISCLOSURE, HEY_OWN_TOKEN_DISCLOSURE_CODE, type OwnProject } from '../disclosures';
import type { AgentEvidenceKind } from '../evidence-kinds';
import { recordTag, summaryIsSourceText } from '../records';
import {
  AGENT_LIMITS,
  AGENT_SCHEMA,
  AGENT_SCHEMA_VERSION,
  type AgentBoundaries,
  type AgentCandidate,
  type AgentChange,
  type AgentClaim,
  type AgentDisclosure,
  type AgentEvidenceRef,
  type AgentFreshness,
  type AgentIntelligenceResponse,
  type AgentPrecision,
  type AgentQuery,
  type AgentResolvedFrom,
  type AgentResponseOf,
  type AgentResponseStatus,
  type AgentSubject,
  type AgentUnknown,
} from '../schema';
import { citationText, subjectChainName } from '../words';

/**
 * What every composer needs and nothing it could compute a second way
 * (2026-09-30): where HEY answers, which chain, when, and the canonical
 * disclaimer. `selfUrl` is the REST URL of this very answer.
 */
export type AgentComposeContext = {
  baseUrl: string;
  chainId: number;
  chainName: string;
  now: Date;
  /** The public API's own disclaimer (`API_DISCLAIMER`), restated, never reworded. */
  disclaimer: string;
  selfUrl: string;
  query: AgentQuery;
  /**
   * Where HEY's own project is (round 4, 2026-09-30): its published slugs and
   * `$HEY`'s contract, from the canonical `$HEY` configuration. Absent, no
   * disclosure is added. It changes nothing else in the answer.
   */
  own?: OwnProject;
  /**
   * How the subject was found when the caller sent `q` or `address` instead
   * of a slug (2026-10-14, AG-01): carried onto `subject.resolvedFrom` by
   * every composer that answers about one project. Absent when the caller
   * named the slug.
   */
  resolvedFrom?: AgentResolvedFrom;
  /**
   * The integration the request declared (`x-hey-integration`, 2026-10-14,
   * AG-02): the only case in which `links.pageAttributed` is written, as the
   * clean page plus `utm_source=hey-agent&utm_medium=<this>`. Shape-checked
   * by the request's own label parser before it reaches here.
   */
  attributionMedium?: string;
};

/** The `utm_source` of a page link an agent integration opened (AG-02). */
export const AGENT_ATTRIBUTION_SOURCE = 'hey-agent';
const ATTRIBUTION_MEDIUM = /^[a-z0-9][a-z0-9._-]{0,63}$/;

/** The clean page with HEY's attribution labels, for a client that declared itself; nothing for one that did not. */
export function attributedPageUrl(page: string | undefined, medium: string | undefined): string | undefined {
  if (!page || !medium || !ATTRIBUTION_MEDIUM.test(medium)) return undefined;
  const url = new URL(page);
  url.searchParams.set('utm_source', AGENT_ATTRIBUTION_SOURCE);
  url.searchParams.set('utm_medium', medium);
  return url.toString();
}

/** What HEY never returns, as machine codes (readiness §26): research only, never a trade. */
export const AGENT_NOT_PROVIDED = [
  'investment_recommendation',
  'buy_or_sell_signal',
  'price_prediction',
  'price_target',
  'position_size',
  'leverage',
  'stop_loss',
  'ranking_by_expected_return',
  'risk_score',
  'safety_verdict',
  'smart_money_label',
  'wallet_pnl',
  'wallet_profile',
] as const;

export function boundaries(ctx: AgentComposeContext): AgentBoundaries {
  return { notAdvice: true, notProvided: [...AGENT_NOT_PROVIDED], marketIsContextOnly: true, disclaimer: heyText(ctx.disclaimer) };
}

export const receiptUrl = (baseUrl: string, id: string): string => `${baseUrl}/api/evidence/${encodeURIComponent(id)}`;

/** A typed evidence id with its receipt URL. `sourceUrl` is the record's own public URL, carried as data. */
export function evidenceRef(baseUrl: string, id: string, sourceUrl?: string): AgentEvidenceRef {
  const absolute = sourceUrl && sourceUrl.startsWith('/') ? `${baseUrl}${sourceUrl}` : sourceUrl;
  return { id, receiptUrl: receiptUrl(baseUrl, id), ...(isSafeUrl(absolute, 600) ? { sourceUrl: absolute } : {}) };
}

/** Evidence refs from a change event's evidence list: typed ids only, once each, bounded. */
export function changeEvidence(baseUrl: string, evidence: readonly { id: string; url?: string }[], isEvidenceId: (id: string) => boolean): AgentEvidenceRef[] {
  const seen = new Set<string>();
  const out: AgentEvidenceRef[] = [];
  for (const entry of evidence) {
    if (!isEvidenceId(entry.id) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    out.push(evidenceRef(baseUrl, entry.id, entry.url));
    if (out.length >= AGENT_LIMITS.evidencePerClaim) break;
  }
  return out;
}

/**
 * A typed evidence id, by shape (`family:rest`), for the families HEY resolves
 * at `/api/evidence/{id}`. An event id with a suffix (`source:<uuid>:added`)
 * is not one: the resolver refuses it, so it is never offered as evidence.
 * The web app passes the domain's own parser; this is the fallback shape
 * check for a pure caller.
 */
/**
 * Every typed evidence id family `/api/evidence/{id}` resolves, for the
 * packages that cannot import the domain (MCP, pure callers). The web app's
 * `agent-contract-parity.test.ts` holds it equal to the domain's
 * `EVIDENCE_FAMILIES` (`evidence/ids.ts`), the one definition, so the MCP
 * `get_evidence` description and llms.txt cannot list fewer (full audit
 * 2026-10-03: they listed 11 and 9 of 14). `integrity` resolves only while
 * HEY publishes Market Integrity.
 */
export const HEY_EVIDENCE_FAMILIES = ['ship', 'signal', 'abi', 'impl', 'lock', 'source', 'claim', 'state', 'integrity', 'narrative', 'method', 'sourcechange', 'security', 'v4hook', 'v4pool', 'ponsgrad', 'ctrl'] as const;
/** The families as a reader lists them: `integrity:` only where Market Integrity is public. */
export function evidenceFamiliesFor(options: { marketIntegrityPublic: boolean }): readonly string[] {
  return HEY_EVIDENCE_FAMILIES.filter((family) => options.marketIntegrityPublic || family !== 'integrity');
}
const EVIDENCE_FAMILIES: ReadonlySet<string> = new Set(HEY_EVIDENCE_FAMILIES);
export function looksLikeEvidenceId(id: string): boolean {
  const family = id.split(':')[0] ?? '';
  return EVIDENCE_FAMILIES.has(family) && /^[a-z][a-z0-9]*:[A-Za-z0-9:._-]{1,220}$/.test(id) && !/:(added|removed|restored|unavailable|changed)$/.test(id);
}

/** The fields of a ledger event the contract reads: `/api/changes`'s upsert and the snapshot's latest changes both carry them. */
export type ChangeLike = Pick<HeyChangeUpsert, 'id' | 'revision' | 'occurredAt' | 'detectedAt' | 'recordedAt' | 'summary' | 'evidence' | 'source'> & {
  /** The API's summary in today's words, when it restates the stored one (`HeyChangeUpsertRead`, 2026-10-16). */
  summaryCurrent?: string;
  /** The API's summary in a reader's words (`HeyChangeUpsertRead.readerSummary`, 2026-11-30): the words HEY's pages print. */
  readerSummary?: string;
  type: string;
  domain: string;
  precision: string;
  countsAsBuilding?: true;
  /** The ledger's plain facts beside the summary; a ship's `verification` is read from them. */
  facts?: Record<string, string | number | boolean>;
  /** A changelog or feed entry's checkable links, where the read carries them (2026-11-30, `HeyShipEntryLinks`). */
  entryLinks?: { links: readonly { kind: string }[] };
};

/**
 * A code week's detail as a composer takes it (2026-10-18, PB-25): the domain's `CodeWeekDetail`, read by the caller
 * for the `build.code_activity` events it lists, keyed by the event id. Commit subjects are a source's words.
 */
export type AgentCodeWeekInput = { commits: number | null; commitsAtLeast: boolean; highlights: readonly { subject: string; url?: string }[] };
export type AgentCodeWeeks = ReadonlyMap<string, AgentCodeWeekInput>;

/** A code week in the contract's words: the count as HEY holds it, and at most two subjects quoted as data. */
export function agentCodeWeek(week: AgentCodeWeekInput): NonNullable<AgentChange['code']> {
  return {
    commits: week.commits,
    commitsAtLeast: week.commitsAtLeast,
    highlights: week.highlights.slice(0, AGENT_LIMITS.codeHighlights).map((highlight) => ({
      subject: externalText(highlight.subject, 'commit_subject', highlight.url, 200),
      ...(isSafeUrl(highlight.url, 600) ? { url: highlight.url } : {}),
    })),
  };
}

/** One ledger event as the agent contract carries it: its summary typed by whose words it holds, its tag by the record rule. */
export function agentChange(event: ChangeLike, project: { slug: string; url: string }, baseUrl: string, isEvidenceId: (id: string) => boolean = looksLikeEvidenceId, codeWeek?: AgentCodeWeekInput): AgentChange {
  const firstUrl = event.evidence.find((entry) => entry.url)?.url;
  /*
   * The summary in a reader's words when the API sends them (`readerSummary`, 2026-11-30: a token check in its check
   * words, a market move in the market labels, never the stored "Unverified to Verified"), else in today's words
   * (`summaryCurrent`, 2026-10-16), else as stored.
   */
  const words = event.readerSummary ?? event.summaryCurrent ?? event.summary;
  const summary: AgentText = summaryIsSourceText(event.id, event.type) ? externalText(words, 'source_title', firstUrl) : derivedText(words);
  // A ship's verification state (2026-09-30, product rule 10): self-reported and verified stay visibly distinct.
  const verification = typeof event.facts?.verification === 'string' && /^[A-Z_]{1,40}$/.test(event.facts.verification) ? event.facts.verification : undefined;
  return {
    id: event.id,
    revision: event.revision,
    type: event.type,
    domain: event.domain,
    occurredAt: event.occurredAt,
    precision: event.precision as AgentPrecision,
    detectedAt: event.detectedAt,
    recordedAt: event.recordedAt,
    summary,
    status: recordTag(event.id),
    countsAsBuilding: event.countsAsBuilding === true,
    ...(verification ? { verification } : {}),
    // The entry words the page prints beside the backing (2026-11-30, `entryLinksLabel`); none without a reading.
    ...((entry) => (entry ? { entryEvidence: entry } : {}))(entryLinksLabel(event.entryLinks)),
    project: { slug: project.slug, url: project.url },
    evidence: changeEvidence(baseUrl, event.evidence, isEvidenceId),
    source: event.source.slice(0, 120),
    // What the week changed (PB-25): only on a code week HEY holds the detail of.
    ...(codeWeek && event.type === 'build.code_activity' ? { code: agentCodeWeek(codeWeek) } : {}),
  };
}

/**
 * Change domains and types whose events are context, never building (2026-09-30): market readings, market integrity, product usage,
 * and new Uniswap v4 pools on a project's attributed hook (2026-10-15: the hook's use, not the project's work).
 */
const CONTEXT_DOMAINS: ReadonlySet<string> = new Set(['market', 'market_integrity']);
// Who can change a project's contract (2026-11-22, the contract control watch): context about the contract, never building.
const CONTEXT_TYPES: ReadonlySet<string> = new Set([
  'contract.usage_changed',
  'contract.method_first_observed',
  'contract.method_resumed',
  'contract.v4_pool_initialized',
  'contract.ownership_changed',
  'contract.admin_changed',
  'contract.timelock_operation',
]);
export const isContextChange = (change: { domain: string; type: string }): boolean => CONTEXT_DOMAINS.has(change.domain) || CONTEXT_TYPES.has(change.type);

/** Every evidence id the answer cites, once each, in first-seen order, bounded. */
export function collectEvidence(groups: readonly (readonly AgentEvidenceRef[])[]): AgentEvidenceRef[] {
  const seen = new Set<string>();
  const out: AgentEvidenceRef[] = [];
  for (const group of groups) {
    for (const ref of group) {
      if (seen.has(ref.id)) continue;
      seen.add(ref.id);
      out.push(ref);
      if (out.length >= AGENT_LIMITS.evidence) return out;
    }
  }
  return out;
}

export type EnvelopeParts<C extends AgentCapability> = {
  capability: C;
  status: AgentResponseStatus;
  subject: AgentSubject;
  answer: AgentText;
  answerStatus: AgentClaim['status'];
  claims?: AgentClaim[];
  unknowns?: AgentUnknown[];
  freshness?: AgentFreshness[];
  data: AgentResponseOf<C>['data'];
  /** Evidence refs carried in `data` (changes, supporting evidence) as well as the claims'. */
  dataEvidence?: readonly AgentEvidenceRef[];
  rules?: { id: string; version: string }[];
  page?: string;
  canonical?: string[];
  citationProject?: string;
  scoringVersion?: string | null;
  error?: AgentIntelligenceResponse['error'];
};

/** The whole answer around one capability's parts: boundaries, methodology, links, the receipt citation, bounds applied. */
/**
 * A claim's basis when its composer did not name one (round 4): cited records,
 * nothing held, or one canonical read. A composer names the rest itself (a
 * rule's output, a ledger count, a coverage state, a market reading).
 */
export function withEvidenceKind(claim: AgentClaim): AgentClaim {
  if (claim.evidenceKind) return claim;
  const kind: AgentEvidenceKind = claim.evidence.length > 0 ? 'evidence_record' : claim.status === 'UNKNOWN' ? 'not_held' : 'canonical_read';
  return { ...claim, evidenceKind: kind };
}

/**
 * An UNKNOWN claim names no source (AgentIntelligenceResponse v1, the published
 * `checkAgentInvariants`): a rule that could not decide is not the claim's source.
 * The envelope applies it to every claim, so no composer can break it.
 */
export function unknownNamesNoSource(claim: AgentClaim): AgentClaim {
  return claim.status === 'UNKNOWN' && claim.source !== null ? { ...claim, source: null } : claim;
}

/** Every project slug and contract an answer names, for the own-token disclosure. */
function namedSubjects(subject: AgentSubject, data: unknown): { slugs: Set<string>; contracts: Set<string> } {
  const slugs = new Set<string>();
  const contracts = new Set<string>();
  if (subject?.project) {
    slugs.add(subject.project.slug);
    if (subject.project.token) contracts.add(subject.project.token.address.toLowerCase());
  }
  for (const project of subject?.projects ?? []) slugs.add(project.slug);
  if (subject?.contract) contracts.add(subject.contract.address.toLowerCase());
  const payload = data as { items?: readonly { project?: { slug?: unknown } }[]; recordedProject?: { slug?: unknown } | null; projects?: readonly { slug?: unknown }[] } | null;
  for (const item of payload?.items ?? []) if (typeof item.project?.slug === 'string') slugs.add(item.project.slug);
  if (typeof payload?.recordedProject?.slug === 'string') slugs.add(payload.recordedProject.slug);
  for (const project of payload?.projects ?? []) if (typeof project.slug === 'string') slugs.add(project.slug);
  return { slugs, contracts };
}

/**
 * The `$HEY` disclosure (round 4, 2026-09-30): when HEY's own project or
 * token is anywhere in the answer, the answer says so, in the founder's words.
 * Nothing else changes: no figure, order or tag.
 */
export function ownTokenDisclosures(ctx: AgentComposeContext, subject: AgentSubject, data: unknown): AgentDisclosure[] {
  const own = ctx.own;
  if (!own) return [];
  const named = namedSubjects(subject, data);
  const projects = own.slugs.filter((slug) => named.slugs.has(slug));
  const contract = own.token !== null && named.contracts.has(own.token.address.toLowerCase());
  if (projects.length === 0 && !contract) return [];
  return [{ code: HEY_OWN_TOKEN_DISCLOSURE_CODE, statement: heyText(HEY_OWN_TOKEN_DISCLOSURE), projects: projects.slice(0, 8) }];
}

/** A project subject with how it was found (AG-01), when the caller sent a name, ticker or contract rather than the slug. */
export function subjectWithResolution(ctx: AgentComposeContext, subject: AgentSubject): AgentSubject {
  return subject && ctx.resolvedFrom && subject.kind === 'project' ? { ...subject, resolvedFrom: ctx.resolvedFrom } : subject;
}

export function envelope<C extends AgentCapability>(ctx: AgentComposeContext, parts: EnvelopeParts<C>): AgentResponseOf<C> {
  const claims = (parts.claims ?? []).slice(0, AGENT_LIMITS.claims).map(withEvidenceKind).map(unknownNamesNoSource);
  const subject = subjectWithResolution(ctx, parts.subject);
  const disclosures = ownTokenDisclosures(ctx, subject, parts.data);
  const unknowns = (parts.unknowns ?? []).slice(0, AGENT_LIMITS.unknowns);
  const asOf = ctx.now.toISOString();
  const attributed = attributedPageUrl(parts.page, ctx.attributionMedium);
  // The citation's rules: the scoring version the answer rests on, else the capability's own first rule (AG-02).
  const firstRule = parts.rules?.[0];
  const response = {
    schema: AGENT_SCHEMA,
    schemaVersion: AGENT_SCHEMA_VERSION,
    capability: parts.capability,
    status: parts.status,
    query: ctx.query,
    chain: { chainId: ctx.chainId, name: ctx.chainName },
    subject,
    answer: parts.answer,
    answerStatus: parts.answerStatus,
    claims,
    unknowns,
    freshness: (parts.freshness ?? []).slice(0, AGENT_LIMITS.freshness),
    evidence: collectEvidence([...claims.map((claim) => claim.evidence), parts.dataEvidence ?? []]),
    data: parts.data,
    methodology: {
      rules: [...(parts.rules ?? []), { id: 'agent_freshness', version: AGENT_FRESHNESS_VERSION }, { id: 'machine_text', version: MACHINE_TEXT_VERSION }].slice(0, 12),
      url: `${ctx.baseUrl}/methodology`,
    },
    links: { self: ctx.selfUrl, ...(parts.page ? { page: parts.page } : {}), ...(attributed ? { pageAttributed: attributed } : {}), canonical: (parts.canonical ?? []).slice(0, 12) },
    citation:
      parts.status === 'ok'
        ? {
            kind: 'hey_agent_answer' as const,
            capability: parts.capability,
            schemaVersion: AGENT_SCHEMA_VERSION,
            url: ctx.selfUrl,
            asOf,
            ...(parts.citationProject ? { project: parts.citationProject } : {}),
            ...(parts.scoringVersion ? { scoringVersion: parts.scoringVersion } : {}),
            text: citationText({ chainName: subjectChainName(ctx.chainId, ctx.chainName), url: parts.page ?? ctx.selfUrl, asOf, rules: parts.scoringVersion ?? (firstRule ? `${firstRule.id} ${firstRule.version}` : null) }),
          }
        : null,
    boundaries: boundaries(ctx),
    ...(parts.error ? { error: parts.error } : {}),
    ...(disclosures.length > 0 ? { disclosures } : {}),
    asOf,
  };
  return response as unknown as AgentResponseOf<C>;
}

/** An answer that could not be given: not found, moved, invalid or switched off. No claim, no citation. */
export function refusal<C extends AgentCapability>(
  ctx: AgentComposeContext,
  capability: C,
  status: Exclude<AgentResponseStatus, 'ok'>,
  code: string,
  message: string,
  movedTo?: string,
): AgentResponseOf<C> {
  return envelope(ctx, {
    capability,
    status,
    subject: null,
    answer: derivedText(message),
    answerStatus: 'UNKNOWN',
    data: null as AgentResponseOf<C>['data'],
    error: { code, message: derivedText(message), ...(movedTo ? { movedTo } : {}) },
  });
}

/** The error code and words when a name or ticker matched several published projects (AG-01). */
export const AMBIGUOUS_CODE = 'ambiguous';
/** The error code when a name, ticker or contract matched no published project (AG-01). */
export const NOT_PUBLISHED_CODE = 'not_published';

/** One candidate an ambiguous name or ticker could mean: HEY's identity row and its building state, never a market figure. */
export type AmbiguousCandidate = {
  slug: string;
  name: string;
  url: string;
  token?: { chainId: number; address: string };
  symbol?: string;
  activityStatus?: string;
  catalogStatus?: string;
};

/**
 * A name or ticker that several published projects could be (AG-01): an
 * answer with `status: ambiguous` (2026-11-08; `invalid_request` before, the
 * candidates then only under `error`) that lists the candidates — slug, name as a source's
 * words, the tracked token, its ticker, activity status and catalog status
 * (2026-10-17, AG-3) — in the order the caller gave (research readiness,
 * then activity), and picks none. `total` is how many matched, so a list of
 * eight says it is eight of how many. The message names HEY's own slugs,
 * never the caller's text.
 */
export function ambiguousRefusal<C extends AgentCapability>(ctx: AgentComposeContext, capability: C, candidates: readonly AmbiguousCandidate[], total?: { count: number; atLeast: boolean }): AgentResponseOf<C> {
  const listed: AgentCandidate[] = candidates.slice(0, 8).map((candidate) => ({
    slug: candidate.slug,
    name: externalText(candidate.name, 'project_record', undefined, 120),
    url: candidate.url,
    ...(candidate.token ? { token: { chainId: candidate.token.chainId, address: candidate.token.address.toLowerCase() } } : {}),
    ...(candidate.symbol ? { symbol: externalText(candidate.symbol, 'project_record', undefined, 40) } : {}),
    ...(candidate.activityStatus ? { activityStatus: candidate.activityStatus, activityLabel: activityPresentation(candidate.activityStatus).label } : {}),
    ...(candidate.catalogStatus ? { catalogStatus: candidate.catalogStatus } : {}),
  }));
  const count = Math.max(total?.count ?? listed.length, listed.length);
  const of = count > listed.length ? ` (the first ${listed.length} of ${total?.atLeast ? 'at least ' : ''}${count}, Verified Builders and active builders first)` : '';
  /*
   * Worded by count (2026-10-16, audit finding 114): a single prefix match read "More than one published project
   * matches … courier-world". One candidate is the closest match, not a crowd; the code stays `ambiguous`, since HEY
   * still picks nothing for the caller.
   */
  const message =
    listed.length === 1 && count === 1
      ? `No published project has exactly that name or ticker; the closest is ${listed[0]!.slug}. HEY does not guess: send it as project, or the contract as address.`
      : `More than one published project matches that name or ticker: ${listed.map((candidate) => candidate.slug).join(', ')}${of}. HEY does not guess: send one of them as project, or the contract as address.`;
  const base = refusal(ctx, capability, 'ambiguous', AMBIGUOUS_CODE, message);
  const counted = total ? { candidatesTotal: { count, atLeast: total.atLeast } } : {};
  // The list top-level (2026-11-08, growth rule 3) and, as before, under `error` with code `ambiguous` (machine rule 10: additive).
  return { ...base, error: { ...base.error!, candidates: listed, ...counted }, candidates: listed, ...counted } as AgentResponseOf<C>;
}

/** No published project for the name, ticker or contract asked about (AG-01): a statement about HEY's index, never about the project. */
/**
 * The published projects carrying a contract's name or ticker on another contract (2026-10-18, persona audit
 * PB-22), as an agent reads them: each named by its slug — HEY's own id, never a name a record carries — with its
 * own contract, what it shares and whether its address ends in the same four characters. Facts, never which
 * token is real. Undefined when there are none (or HEY had nothing to compare).
 */
export function namesakeSentence(namesakes: Pick<HeyPublishedNamesakes, 'total' | 'items'> | undefined): string | undefined {
  if (!namesakes || namesakes.items.length === 0) return undefined;
  const shared = (shares: HeyPublishedNamesakes['items'][number]['shares']) => (shares === 'name_and_ticker' ? 'name and ticker' : shares);
  const each = namesakes.items
    .map((item) => `"${item.slug}" on ${item.contractAddress} (the same ${shared(item.shares)}${item.sharesAddressEnding ? '; an address ending in the same four characters' : ''})`)
    .join('; ');
  const more = namesakes.total > namesakes.items.length ? `; and ${namesakes.total - namesakes.items.length} more` : '';
  const lead = namesakes.total === 1 ? 'A published project carries' : `${namesakes.total} published projects carry`;
  return `${lead} this token’s name or ticker on a different contract: ${each}${more}. On chain a token is its contract, never its name or ticker.`;
}

/**
 * `namesakes` (2026-10-18, persona audit PB-22): for a contract, the published projects carrying its name or
 * ticker on another contract (`namesakeSentence`), appended as a fact — an agent asked "is this the Chit token?"
 * otherwise learned nothing about the published Chit.
 */
export function notPublishedRefusal<C extends AgentCapability>(
  ctx: AgentComposeContext,
  capability: C,
  by: 'q' | 'address',
  namesakes?: Pick<HeyPublishedNamesakes, 'total' | 'items'>,
): AgentResponseOf<C> {
  const message =
    by === 'address'
      ? 'HEY holds no published project for that contract. That is a statement about HEY’s index, not about the token; verify_project says what HEY recorded about the contract itself.'
      : 'HEY holds no published project matching that name or ticker. That is a statement about HEY’s index, not about the project.';
  const facts = by === 'address' ? namesakeSentence(namesakes) : undefined;
  return refusal(ctx, capability, 'not_found', NOT_PUBLISHED_CODE, facts ? `${message} ${facts}` : message);
}

/**
 * A slug the website publishes only on another chain (2026-11-30, state-machine words; the 2026-11-14 "web first"
 * ruling): still `not_found` with its code (machine rule 10), but never "HEY holds no published project" — the answer
 * says where the page is published, its standing there and the page, in the scoring word module's sentence
 * (`publishedOnAnotherChainMessage`, `MACHINE_SURFACES_HOME_ONLY`), with `error.reason: published_on_another_chain`.
 * `code` is the one the path already answered (2026-12-04): `not_found` for a slug, `not_published` for a name or an address.
 */
export function publishedOnAnotherChainRefusal<C extends AgentCapability>(
  ctx: AgentComposeContext,
  capability: C,
  elsewhere: { publishedOn: readonly ChainPublication[]; pageUrl: string },
  code: string = 'not_found',
): AgentResponseOf<C> {
  const base = refusal(ctx, capability, 'not_found', code, publishedOnAnotherChainMessage(elsewhere.publishedOn, elsewhere.pageUrl));
  return {
    ...base,
    error: { ...base.error!, reason: PUBLISHED_ON_ANOTHER_CHAIN, publishedOn: elsewhere.publishedOn.slice(0, 8).map((entry) => ({ ...entry })), pageUrl: elsewhere.pageUrl },
  } as AgentResponseOf<C>;
}

/**
 * A not-found answer when HEY could not check its other chains (2026-12-06, state-machine audit B-3): the code the path
 * already answered (machine rule 10), its message qualified as covering Robinhood Chain only, and
 * `error.reason: published_elsewhere_not_read` (additive). Never "nothing published" (machine rule 4).
 */
export function elsewhereNotReadRefusal<C extends AgentCapability>(ctx: AgentComposeContext, capability: C, code: string, message: string): AgentResponseOf<C> {
  const base = refusal(ctx, capability, 'not_found', code, `${message} ${PUBLISHED_ELSEWHERE_NOT_READ_SENTENCE}`);
  return { ...base, error: { ...base.error!, reason: PUBLISHED_ELSEWHERE_NOT_READ } } as AgentResponseOf<C>;
}

/**
 * Several pages published on another chain only that a `q` matches (2026-12-06, state-machine audit B-4): the ambiguity
 * shape (`status: ambiguous`, the candidates, HEY picks none) with `error.reason: published_on_another_chain` and a
 * sentence saying where they are, never "HEY holds no published project".
 */
export function ambiguousElsewhereRefusal<C extends AgentCapability>(ctx: AgentComposeContext, capability: C, candidates: readonly AmbiguousCandidate[]): AgentResponseOf<C> {
  const base = ambiguousRefusal(ctx, capability, candidates);
  const slugs = candidates.slice(0, 8).map((candidate) => candidate.slug);
  const message = derivedText(
    `No page on Robinhood Chain matches that name or ticker; on another chain only, these do: ${slugs.join(', ')}. HEY does not guess: open one's page. The agent contract reads Robinhood Chain only for now.`,
  );
  return { ...base, answer: message, error: { ...base.error!, message, reason: PUBLISHED_ON_ANOTHER_CHAIN } } as AgentResponseOf<C>;
}

/** The slug-only URL of a project's API resource. */
export const projectApi = (ctx: AgentComposeContext, slug: string, path = ''): string => `${ctx.baseUrl}/api/projects/${slug}${path}`;
export const projectPage = (ctx: AgentComposeContext, slug: string): string => `${ctx.baseUrl}/project/${slug}`;
