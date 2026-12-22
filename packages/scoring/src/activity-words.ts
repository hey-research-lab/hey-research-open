/**
 * Activity status in words: the one table every surface reads (2026-10-01).
 *
 * The chip on the card and the project page, the Research Summary's build
 * line, the token lookup (`GET /api/token/{chain}/{address}`) and the partner
 * card all print the same words for the same project. Until this table moved
 * here, the words lived in `@hey/ui` (the chip) and a copy lived in the domain
 * (the summary), and the copy did not know why an UNKNOWN was unknown: the
 * page said "Activity not measurable" while the API said "Activity unknown"
 * for the same project (outsider usability test, 2026-10-01).
 *
 * Pure: no React, no database. `@hey/ui` adds its icons and colours on top,
 * and the domain imports the words directly.
 */
export type ActivityStatusWordsKey = 'SHIPPING' | 'ACTIVE' | 'QUIET' | 'DORMANT' | 'RESUMED' | 'UNKNOWN';

export const ACTIVITY_STATUS_WORDS: Readonly<Record<ActivityStatusWordsKey, { label: string; help: string }>> = {
  SHIPPING: { label: 'Shipping', help: 'Shipped something meaningful in the last 7 days.' },
  ACTIVE: { label: 'Active', help: 'Meaningful updates in the last month.' },
  QUIET: { label: 'Quiet', help: 'No meaningful updates for over a month.' },
  DORMANT: { label: 'Dormant', help: 'No meaningful updates observed for a long time. Not the same as abandoned.' },
  RESUMED: { label: 'Resumed building', help: 'Started shipping again after a long gap.' },
  UNKNOWN: { label: 'Not measured — activity unknown', help: 'Not enough public sources to judge activity yet.' },
};

/*
 * One chip for UNKNOWN (2026-10-28 simplicity study, CON-8): six phrasings had grown for one state that is 62% of the
 * catalogue — "Activity unknown", "No builder source linked", "Builder source held, not counted", "Activity not
 * measurable", "Not researched yet", "Building not checked yet". Each is now a reason under one head, "Not measured",
 * with the one separator (CON-10): a line of text prints "Not measured — no builder source linked", and the chip
 * prints the head with the reason as its second line (`activityChipWords`). The reasons and their help are unchanged.
 */
export const ACTIVITY_NOT_MEASURED_HEAD = 'Not measured';
const notMeasured = (reason: string): string => `${ACTIVITY_NOT_MEASURED_HEAD} — ${reason}`;

/** A status label as the chip draws it: the head, and the reason a "Not measured" label carries, capitalised for its own line. */
export function activityChipWords(label: string): { head: string; reason?: string } {
  const prefix = `${ACTIVITY_NOT_MEASURED_HEAD} — `;
  if (!label.startsWith(prefix)) return { head: label };
  const reason = label.slice(prefix.length);
  return { head: ACTIVITY_NOT_MEASURED_HEAD, reason: `${reason.charAt(0).toUpperCase()}${reason.slice(1)}` };
}

/**
 * UNKNOWN with nothing to read (2026-09-13). Most token projects HEY found
 * through trades hold no repository, changelog or feed, so "Activity unknown"
 * on them read as HEY not having looked. It looked; there is nothing to read
 * building from yet, and trading is not building.
 */
/*
 * "No builder source linked" since 2026-10-02 (outsider audit): "No builder
 * signal yet" beside $579M of TVL on Morpho Blue read as "nothing is being
 * built". What HEY knows is narrower — it has no repository, changelog or feed
 * linked to read building from — so the label says that, and a project with
 * no such source is never DORMANT ("we looked and saw nothing").
 */
export const NO_BUILDER_SIGNAL = {
  label: notMeasured('no builder source linked'),
  help: 'HEY has no repository, changelog or feed linked for this project, so whether it is building is not measured. It does not mean nothing is being built. Trading is not building.',
} as const;

/**
 * UNKNOWN with a ship on record and nothing HEY can keep reading
 * (data-correctness pass, 2026-09-28). A Verified Builder whose ships came
 * from a deployment, an X post or a repository now gone printed
 * "VERIFIED BUILDER" directly above "Activity unknown · Last ship 2mo ago":
 * a verdict and its opposite, with nothing joining them. Both are true — the
 * badge says HEY verified what it shipped, the status says HEY cannot tell
 * whether it is shipping now — so the label says why.
 */
export const ACTIVITY_NOT_MEASURABLE = {
  label: notMeasured('activity not measurable'),
  help: 'HEY has a ship on record but no repository, changelog or feed it can keep reading, so whether this project is building now cannot be judged. The last ship is the newest evidence HEY holds.',
} as const;

/**
 * UNKNOWN beside a builder source HEY holds only as context (2026-10-18, persona audit PB-11): the page listed
 * a GitHub repository under "No builder source linked … HEY has no repository linked", and the builder fixed the
 * wrong thing. HEY holds it; nothing yet ties it to the project, so it is not read as this project's building.
 * What would make it count is written under the source itself (`sources/context-words.ts`).
 */
export const BUILDER_SOURCE_HELD = {
  label: notMeasured('builder source held, not counted'),
  help: 'HEY holds a repository, changelog or feed for this project only as context: nothing yet ties it to the project, so whether it is building is not measured. Each source says what would make it count. It does not mean nothing is being built.',
} as const;

/**
 * UNKNOWN because every builder source stopped answering (2026-11-11, a private HEY record):
 * each repository, changelog and feed HEY read the project's building from answers 404 or is gone. The scorer files
 * it UNKNOWN 21 days after the last one went dark with no counted ship since (hbm-v37), and earlier when no counted
 * ship is in its window at all. A 404 is also what a renamed or moved repository returns, so the words say what HEY
 * read, never why.
 */
export const BUILDER_SOURCES_STOPPED = {
  label: notMeasured('builder sources stopped answering'),
  help: 'Every repository, changelog or feed HEY read this project’s building from stopped answering, so whether it is building now is not measured. A repository that was renamed or moved answers the same way. The ships HEY recorded before stay on the timeline.',
} as const;

/** Every own builder source unavailable, as the read layer carries it (`builderSourcesUnavailableSql`): the newest `unavailable_since` and how many. */
export type BuilderSourcesUnavailable = {
  /** The day the last builder source went dark (the newest `unavailable_since`). */
  since: Date | string;
  /** How many own builder sources (repositories, changelogs, feeds) are unavailable. */
  sourceCount: number;
  /** Every one of them is a GitHub repository; absent or false names them "builder sources". */
  repositoriesOnly?: boolean;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** A UTC day as "3 Dec 2026", or "3 Dec" when `withYear` is false. Null for a date that does not parse. */
function utcDayWords(value: Date | string, withYear = true): string | null {
  const at = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(at.getTime())) return null;
  const day = `${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]}`;
  return withYear ? `${day} ${at.getUTCFullYear()}` : day;
}

/** The market statuses that add the liquidity clause to the line: what HEY reads as liquidity gone. */
const LIQUIDITY_GONE_CLAUSE: Readonly<Record<string, string>> = {
  LIQUIDITY_REMOVED: 'Liquidity no longer detected',
  NO_LIQUIDITY: 'No liquidity detected',
};

/**
 * A team's own accounts HEY can no longer read (2026-12-14, founder "okay proceed", after Elyra deleted its X account and
 * HEY's page did not say so), as the read layer carries them (`ownAccountsGoneFactsSql`): the page's own official X
 * account that HEY once confirmed as the project's own and later read NOT_FOUND or SUSPENDED — never one never confirmed,
 * never one a moderator, a reassignment or HEY itself holds, never one HEY found by name — dated by the first read in
 * that state; its own website confirmed gone (NOT_FOUND or DNS_UNRESOLVED on two
 * reads at least six hours apart), dated by the first gone read; and, beside them, whether a builder source HEY reads
 * still answers. Display only: it decides nothing.
 */
export type OwnAccountsGone = {
  /** An account HEY once confirmed as the project's own and later read gone; `since` the first read in that state. */
  x?: { state: 'NOT_FOUND' | 'SUSPENDED'; since: Date | string } | null | undefined;
  website?: { errorKind: 'NOT_FOUND' | 'DNS_UNRESOLVED'; since: Date | string } | null | undefined;
  /** A builder source HEY reads still answers: `repository` when each one answering is a repository. */
  buildingAnswering?: 'repository' | 'builder_source' | null | undefined;
};

/** Whether the facts name anything gone (an X account or a website), so the line reads them. */
export const ownAccountsGoneHolds = (accounts: OwnAccountsGone | null | undefined): accounts is OwnAccountsGone =>
  Boolean(accounts && (accounts.x || accounts.website));

const X_GONE_WORDS: Readonly<Record<string, string>> = { NOT_FOUND: 'X account not found', SUSPENDED: 'X account suspended' };
const WEBSITE_GONE_WORDS: Readonly<Record<string, string>> = { NOT_FOUND: 'website not found', DNS_UNRESOLVED: 'website name no longer resolves' };

const toDate = (value: Date | string): Date => (value instanceof Date ? value : new Date(value));

/**
 * The "what HEY can no longer read" form of the line (2026-12-14): each own source that stopped answering with the day HEY
 * first read it so, grouped by day, oldest first; and a builder source still answering when one does.
 *
 *   full:  "Since 14 Dec: X account not found · repository still answering"
 *          "Since 3 Dec: repository stopped answering · since 14 Dec: X account not found"
 *   short: "X account not found since 14 Dec" / "Repository not answering since 3 Dec · X account not found since 14 Dec"
 *
 * The year shows only when it is not `now`'s. What HEY read and when, never why.
 */
function ownSourcesGoneLine(input: {
  gone?: BuilderSourcesUnavailable | null | undefined;
  accounts: OwnAccountsGone;
  form: 'full' | 'short';
  market?: { status: string | null | undefined; since?: Date | string | null | undefined } | null | undefined;
  now: Date;
}): string | null {
  const year = input.now.getUTCFullYear();
  const dayOf = (value: Date | string): string | null => {
    const at = toDate(value);
    if (Number.isNaN(at.getTime())) return null;
    return utcDayWords(at, at.getUTCFullYear() !== year);
  };
  type Item = { words: string; short: string; at: Date | null; day: string | null };
  const items: Item[] = [];
  const gone = input.gone;
  if (gone) {
    const count = Math.max(1, Math.floor(gone.sourceCount));
    const subject = gone.repositoriesOnly === true ? (count === 1 ? 'repository' : `${count} repositories`) : count === 1 ? 'builder source' : `${count} builder sources`;
    const at = toDate(gone.since);
    items.push({ words: `${subject} stopped answering`, short: `${subject} not answering`, at: Number.isNaN(at.getTime()) ? null : at, day: dayOf(gone.since) });
  }
  const { x, website } = input.accounts;
  if (x && Object.hasOwn(X_GONE_WORDS, x.state)) {
    const at = toDate(x.since);
    items.push({ words: X_GONE_WORDS[x.state]!, short: X_GONE_WORDS[x.state]!, at: Number.isNaN(at.getTime()) ? null : at, day: dayOf(x.since) });
  }
  if (website && Object.hasOwn(WEBSITE_GONE_WORDS, website.errorKind)) {
    const at = toDate(website.since);
    items.push({ words: WEBSITE_GONE_WORDS[website.errorKind]!, short: WEBSITE_GONE_WORDS[website.errorKind]!, at: Number.isNaN(at.getTime()) ? null : at, day: dayOf(website.since) });
  }
  const dated = items.filter((item): item is Item & { at: Date; day: string } => item.at !== null && item.day !== null);
  if (dated.length === 0) return null;
  dated.sort((a, b) => a.at.getTime() - b.at.getTime());
  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

  if (input.form === 'short') return capital(dated.map((item) => `${item.short} since ${item.day}`).join(' · '));

  const groups: { day: string; words: string[] }[] = [];
  for (const item of dated) {
    const last = groups[groups.length - 1];
    if (last && last.day === item.day) last.words.push(item.words);
    else groups.push({ day: item.day, words: [item.words] });
  }
  const parts = groups.map((group) => `since ${group.day}: ${group.words.join(' · ')}`);
  // The liquidity fact rides only beside the building fact (Rule B of 2026-11-11, UI rule 5).
  const status = input.market?.status;
  const clause = gone && status && Object.hasOwn(LIQUIDITY_GONE_CLAUSE, status) ? LIQUIDITY_GONE_CLAUSE[status]! : undefined;
  const marketDay = clause && input.market?.since ? dayOf(input.market.since) : null;
  if (clause) parts.push(`${clause.charAt(0).toLowerCase()}${clause.slice(1)}${marketDay ? ` since ${marketDay}` : ''}`);
  const answering = !gone && input.accounts.buildingAnswering;
  if (answering) parts.push(`${answering === 'repository' ? 'repository' : 'builder source'} still answering`);
  return capital(parts.join(' · '));
}

/**
 * Rule B of 2026-11-11 (display only, a private HEY record §3): the one dated line a page shows
 * when every own builder source stopped answering, the one function every surface prints it through (UI rule 15) —
 * the page header (`form: 'full'`), the card and the list row (`form: 'short'`), the Telegram card, the API, the MCP
 * and the explain engine.
 *
 *   full:  "HEY cannot read this project's building: its repository stopped answering on 3 Dec 2026."
 *          with the tracked token's market LIQUIDITY_REMOVED or NO_LIQUIDITY, the second fact in the market's own
 *          words: "… Liquidity no longer detected since 5 Dec 2026."
 *   short: "Repository not answering since 3 Dec" (the year when it is not `now`'s year).
 *
 * It states what HEY read and when, never why: it never says rug, scam, exit, abandoned, private or dead
 * (`activity-words.test.ts`). The liquidity clause rides only inside this line, a fact beside the building fact: it
 * decides nothing. Null when the date does not parse.
 */
export function builderSourcesGoneLine(input: {
  gone?: BuilderSourcesUnavailable | null | undefined;
  /**
   * The team's own accounts HEY can no longer read (2026-12-14): when one is gone the line names each own source that
   * stopped answering with its day ("Since 14 Dec: X account not found · repository still answering"); otherwise the
   * line is the 2026-11-11 building line, word for word.
   */
  accounts?: OwnAccountsGone | null | undefined;
  form?: 'full' | 'short';
  /** The tracked token's market status, and when HEY first read it in that status (the market's own transition date). */
  market?: { status: string | null | undefined; since?: Date | string | null | undefined } | null | undefined;
  now?: Date;
}): string | null {
  if (ownAccountsGoneHolds(input.accounts)) {
    return ownSourcesGoneLine({ gone: input.gone, accounts: input.accounts, form: input.form ?? 'full', market: input.market, now: input.now ?? new Date() });
  }
  const { gone } = input;
  if (!gone) return null;
  const count = Math.max(1, Math.floor(gone.sourceCount));
  const repositories = gone.repositoriesOnly === true;
  if (input.form === 'short') {
    const now = input.now ?? new Date();
    const at = gone.since instanceof Date ? gone.since : new Date(gone.since);
    const day = utcDayWords(gone.since, !Number.isNaN(at.getTime()) && at.getUTCFullYear() !== now.getUTCFullYear());
    if (day === null) return null;
    const subject = count === 1 ? (repositories ? 'Repository' : 'Builder source') : `${count} ${repositories ? 'repositories' : 'builder sources'}`;
    return `${subject} not answering since ${day}`;
  }
  const day = utcDayWords(gone.since);
  if (day === null) return null;
  const building =
    count === 1
      ? `its ${repositories ? 'repository' : 'builder source'} stopped answering on ${day}.`
      : `its ${count} ${repositories ? 'repositories' : 'builder sources'} stopped answering, the last on ${day}.`;
  const status = input.market?.status;
  const clause = status && Object.hasOwn(LIQUIDITY_GONE_CLAUSE, status) ? LIQUIDITY_GONE_CLAUSE[status] : undefined;
  const marketDay = clause && input.market?.since ? utcDayWords(input.market.since) : null;
  const liquidity = clause ? ` ${clause}${marketDay ? ` since ${marketDay}` : ''}.` : '';
  return `HEY cannot read this project’s building: ${building}${liquidity}`;
}

/**
 * Why an UNKNOWN status is unknown, from facts every surface already
 * holds: the status, whether HEY reads a builder source (the scorer's
 * `observableBuilderSource`, selected as `hasBuilderSource`), whether it holds
 * one only as context (`heldBuilderSource`) and the last meaningful ship.
 *
 *   - `builder_sources_unavailable` — every builder source HEY read stopped answering (`builderSourcesUnavailable`,
 *     2026-11-11); it outranks the others, since it says which sources and that HEY read them;
 *   - `no_builder_signal` — nothing to read and nothing ever shipped;
 *   - `held_as_context` — nothing to read as the project's own, a builder source held as context, nothing shipped;
 *   - `no_readable_source` — a ship on record, and nothing HEY can keep reading;
 *   - `null` — not UNKNOWN, or UNKNOWN beside a source HEY reads ("Activity unknown").
 *
 * `hasBuilderSource` undefined means the caller does not know, and the words
 * stay the plain status word rather than guess; `heldBuilderSource` undefined
 * reads as no source held, the words before 2026-10-18.
 */
export const UNKNOWN_ACTIVITY_REASONS = ['no_builder_signal', 'held_as_context', 'no_readable_source', 'builder_sources_unavailable'] as const;
export type UnknownActivityReason = (typeof UNKNOWN_ACTIVITY_REASONS)[number];

/** A reason read from a public answer (open since 2026-11-30): one this build knows, else null — never a guessed reason. */
export const knownUnknownActivityReason = (value: string | null | undefined): UnknownActivityReason | null =>
  (UNKNOWN_ACTIVITY_REASONS as readonly string[]).includes(value ?? '') ? (value as UnknownActivityReason) : null;

/**
 * The facts the activity words read, as one type (2026-11-12 state-machine audit, F2): the status, whether HEY reads a
 * builder source (`hasBuilderSource`), whether it holds one only as context (`heldBuilderSource`), the last meaningful
 * ship and, since 2026-11-11, whether every builder source stopped answering (`builderSourcesUnavailable`). Six
 * readers re-picked two or three of these and dropped the last, so their chips kept the reasons before Rule B.
 *
 * A reader selects them together — `activityReadFactsSql` / `activityReadFactsSelection` in `@hey/domain`, read back
 * with `activityReadFactsOf` — and hands the row whole to `unknownActivityReason` / `projectActivityWords`, never an
 * object literal re-picking fields (`activity-read-facts.test.ts` fails the build on one). A key a reader does not
 * hold is absent, which reads as "does not know": the words stay the plain status word rather than guess.
 */
export type ActivityReadFacts = {
  activityStatus: string;
  hasBuilderSource?: boolean | null | undefined;
  heldBuilderSource?: boolean | null | undefined;
  lastMeaningfulShipAt?: Date | string | null | undefined;
  builderSourcesUnavailable?: BuilderSourcesUnavailable | null | undefined;
};

export function unknownActivityReason(project: ActivityReadFacts): UnknownActivityReason | null {
  if (project.activityStatus !== 'UNKNOWN') return null;
  if (project.builderSourcesUnavailable) return 'builder_sources_unavailable';
  if (project.hasBuilderSource === undefined || project.hasBuilderSource === null) return null;
  /*
   * A ship on record beside UNKNOWN is the scorer's "not enough source coverage" whatever the source flag reads now
   * (2026-10-28 simplicity study, DATA-10): the scorer files a project with a ship as UNKNOWN only when it found no
   * source it could keep reading (`deriveActivityStatus`'s `hasSourceCoverage`). A source read since, or one another
   * page holds, made 38 pages print a bare "Activity unknown" beside their last ship date; the next score decides.
   */
  if (project.lastMeaningfulShipAt) return 'no_readable_source';
  if (project.hasBuilderSource !== false) return null;
  return project.heldBuilderSource === true ? 'held_as_context' : 'no_builder_signal';
}

/** The words for a status, with the reason an UNKNOWN is unknown: the one label map every surface reads. */
/**
 * Each UNKNOWN reason's words (2026-11-13, state-machine audit gap 10): a table keyed by the typed list, so a reason
 * added to {@link UNKNOWN_ACTIVITY_REASONS} fails the build until it has words, where the if-chain before it fell
 * through to the bare status word.
 */
export const UNKNOWN_ACTIVITY_REASON_WORDS: Readonly<Record<UnknownActivityReason, { label: string; help: string }>> = {
  no_builder_signal: { label: NO_BUILDER_SIGNAL.label, help: NO_BUILDER_SIGNAL.help },
  held_as_context: { label: BUILDER_SOURCE_HELD.label, help: BUILDER_SOURCE_HELD.help },
  no_readable_source: { label: ACTIVITY_NOT_MEASURABLE.label, help: ACTIVITY_NOT_MEASURABLE.help },
  builder_sources_unavailable: { label: BUILDER_SOURCES_STOPPED.label, help: BUILDER_SOURCES_STOPPED.help },
};

export function activityPresentation(status: string, unknownReason?: UnknownActivityReason | null): { label: string; help: string } {
  if (status === 'UNKNOWN' && unknownReason) return { ...UNKNOWN_ACTIVITY_REASON_WORDS[unknownReason] };
  const words = ACTIVITY_STATUS_WORDS[status as ActivityStatusWordsKey] ?? ACTIVITY_STATUS_WORDS.UNKNOWN;
  return { label: words.label, help: words.help };
}

/** The plain status word, without a reason: for a status change ("Quiet → Shipping") or a facet, where the reason is not part of the claim — UNKNOWN is the chip's head, "Not measured". */
export const activityStatusLabel = (status: string): string => activityChipWords((ACTIVITY_STATUS_WORDS[status as ActivityStatusWordsKey] ?? ACTIVITY_STATUS_WORDS.UNKNOWN).label).head;

/** The words for one project's status, from the facts every surface holds. */
export function projectActivityWords(project: ActivityReadFacts): { label: string; help: string } {
  return activityPresentation(project.activityStatus, unknownActivityReason(project));
}

/**
 * A code week's verdict in words (2026-09-27, founder ruling G1; one table since 2026-11-30, state-machine words): the
 * Terminal's "What changed" and the MCP's code lines each kept their own copy ("Not fully read", "substance not fully
 * read"). Keyed by the stored `code_substance` verdict; a verdict this build does not know reads as not fully read.
 */
export const CODE_WEEK_VERDICT_WORDS: Readonly<Record<'SUBSTANTIVE' | 'LOW_INFORMATION' | 'UNKNOWN', string>> = {
  SUBSTANTIVE: 'Changed code',
  LOW_INFORMATION: 'Documentation or maintenance only',
  UNKNOWN: 'Not fully read',
};

/** A stored verdict's words; anything else reads "Not fully read", never more than HEY read. */
export function codeWeekVerdictWords(verdict: string | null | undefined): string {
  return CODE_WEEK_VERDICT_WORDS[verdict as keyof typeof CODE_WEEK_VERDICT_WORDS] ?? CODE_WEEK_VERDICT_WORDS.UNKNOWN;
}

/**
 * What a `LOW_INFORMATION` code week rests on (`codeSubstance.basis`, null otherwise): every listed commit read, a sample
 * of a burst week, or automated commits only (2026-11-30, state-machine audit §2: it was a closed enum).
 */
export const CODE_SUBSTANCE_BASES = ['all_read', 'burst_sample', 'automated_only'] as const;
export type CodeSubstanceBasis = (typeof CODE_SUBSTANCE_BASES)[number];

export const CODE_SUBSTANCE_BASIS_WORDS: Readonly<Record<CodeSubstanceBasis, string>> = {
  all_read: 'Every commit HEY listed was read',
  burst_sample: 'A sample of a burst week was read',
  automated_only: 'Automated commits only',
};

/**
 * Where HEY's reading of a code week stands (`codeSubstance.reading`, 22 Dec 2026): `UNKNOWN` was one word for commits
 * still waiting to be read and for a reading that is finished and did not settle the week. It states the reading; both
 * count exactly as `UNKNOWN` always has.
 */
export const CODE_WEEK_READINGS = ['pending', 'decided', 'undecided'] as const;
export type CodeWeekReading = (typeof CODE_WEEK_READINGS)[number];

export const CODE_WEEK_READING_WORDS: Readonly<Record<CodeWeekReading, string>> = {
  pending: 'Commits the reading needs are still waiting to be read',
  decided: 'The reading settled what the week changed',
  undecided: 'The reading is finished and did not settle what the week changed',
};
