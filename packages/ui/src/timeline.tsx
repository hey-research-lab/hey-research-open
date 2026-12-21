import type { ReactNode } from 'react';

import { ChainChips, type ChainMark } from './chain-tracked';
import { cn } from './cn';
import { emailSafe } from './email-safe';
import { TIMELINE_RUN_COUNTED_EN } from './state-words';
import { formatEntryEvidence, formatRelativeTime, formatVerification, plainText, readableSummary, shipKindLabel, shortenHexInText, type ReadableSummary } from './format';

/**
 * Build Timeline (PRD V4 section 11 and the autonomous brief section 11).
 *
 * Answers one question: what did this project actually ship? Meaningful events
 * only — never a raw commit log.
 */
export type TimelineItem = {
  id: string;
  title: string;
  summary?: string;
  eventType: string;
  /** Where the evidence came from; it decides the kind's word for a verified contract (`shipKindLabel`). */
  sourceKind?: string;
  publishedAt: Date;
  verificationStatus: string;
  sourceUrl?: string;
  /**
   * One plain sentence about what a week of code activity changed
   * (2026-09-27): "Documentation or maintenance only — not counted as
   * building", or what HEY read. Worded by the domain, shown as text.
   */
  substanceNote?: string;
  /**
   * What a code week shipped (2026-10-02): up to three commits by the
   * subject the repository gave them, each linking to the commit. Chosen by
   * the domain (`codeWeekDetails`); the timeline only lists them.
   */
  highlights?: readonly { text: string; href?: string }[];
  /**
   * The repository the ship came from, `owner/repo` (2026-10-16, audit U3): set
   * by the page only when its ships come from more than one repository, so two
   * weeks of code from two repositories never read as the same week twice.
   */
  repo?: string;
  /**
   * HEY read the week as maintenance or automation only, so it does not count as building
   * (`codeSubstance.countsAsBuilding === false`). Consecutive such weeks fold to one line
   * (2026-10-24 full audit, UI-2); the week stays on the record, one tap away.
   */
  notCounted?: boolean;
  /**
   * The chains the ship is on, on a page published on more than one chain (multichain WP3.2): a ship with no chain (a
   * release, a code week, a feed entry) carries every chain's chip, a contract ship its own chain's. Set by the page only
   * on such a page; a page on one chain draws no chip, so its timeline is unchanged. Display only.
   */
  chains?: readonly ChainMark[];
  /** Short tags beside the chips ("Counted once", "Not in What changed"), each with its title. Worded by the page. */
  tags?: readonly TimelineTag[];
  /** Already on record when HEY began tracking its chain: drawn quieter (the 17 Nov "not news" decision). */
  muted?: boolean;
  /**
   * What a changelog or feed entry links to that someone else can check (2026-11-29): "Links a commit", or "Project’s
   * own word" for none. Absent when HEY holds no reading: nothing is printed. Display only.
   */
  entryLinks?: { links: readonly { kind: string; url: string }[] };
};

export type TimelineTag = { label: string; help?: string };

/**
 * One muted line where HEY began tracking a project on another chain (multichain WP3.2): the ships of that chain below it
 * were already on record and were not news. Worded by the page; it holds no ship and counts toward no limit.
 */
export type TimelineBreak = { kind: 'tracking_began'; id: string; line: string };

/**
 * A run the page folded to one line (2026-10-19 audit): a deploy script's
 * contracts or a repository's releases of one day, which the score counts
 * once. `line` is the domain's own sentence (`foldTimelineRuns`); every ship
 * of the run stays listed, newest first, one tap away under it.
 */
export type TimelineRun = {
  kind: 'deploy_run' | 'release_burst';
  /** A stable key: the newest ship's id. */
  id: string;
  line: string;
  items: readonly TimelineItem[];
  /** The run's chains, on a page on more than one chain (multichain WP3.2); as an item's. */
  chains?: readonly ChainMark[];
  tags?: readonly TimelineTag[];
};

/** Consecutive weeks HEY read as maintenance or automation only, folded to one line (UI-2). */
export type TimelineQuiet = { kind: 'not_counted'; id: string; items: readonly TimelineItem[] };

type TimelineEntryShape = TimelineItem | TimelineRun | TimelineQuiet | TimelineBreak;

const isRun = (entry: TimelineEntryShape): entry is TimelineRun => 'line' in entry && 'items' in entry;
const isQuiet = (entry: TimelineEntryShape): entry is TimelineQuiet => 'kind' in entry && entry.kind === 'not_counted' && 'items' in entry;
const isBreak = (entry: TimelineEntryShape): entry is TimelineBreak => 'kind' in entry && entry.kind === 'tracking_began';

/** How many entries the timeline shows before "Earlier ships" (2026-10-24 full audit, UI-2). */
export const TIMELINE_SHOWN = 8;

/**
 * The timeline's shape (2026-10-24 full audit, UI-2): runs of two or more consecutive not-counted
 * weeks fold to one line, then the newest `limit` entries are shown and the rest sit behind one
 * "Earlier ships" disclosure. Nothing is dropped: every item stays in exactly one place.
 */
export function shapeTimeline(
  items: readonly (TimelineItem | TimelineRun | TimelineBreak)[],
  limit: number = TIMELINE_SHOWN,
): { shown: TimelineEntryShape[]; earlier: TimelineEntryShape[]; earlierCount: number } {
  const folded: TimelineEntryShape[] = [];
  let quiet: TimelineItem[] = [];
  const flush = () => {
    if (quiet.length >= 2) folded.push({ kind: 'not_counted', id: quiet[0]!.id, items: quiet });
    else folded.push(...quiet);
    quiet = [];
  };
  for (const entry of items) {
    if (!isRun(entry) && !isBreak(entry) && entry.notCounted) {
      quiet.push(entry);
      continue;
    }
    flush();
    folded.push(entry);
  }
  flush();
  // A break line counts toward no limit: the newest `limit` ships are shown, and a break stays before the ships it heads.
  const max = Math.max(0, limit);
  let taken = 0;
  let cut = 0;
  while (cut < folded.length && taken < max) {
    if (!isBreak(folded[cut]!)) taken += 1;
    cut += 1;
  }
  const shown = folded.slice(0, cut);
  const earlier = folded.slice(cut);
  const earlierCount = earlier.reduce((sum, entry) => sum + (isBreak(entry) ? 0 : isRun(entry) || isQuiet(entry) ? entry.items.length : 1), 0);
  return { shown, earlier, earlierCount };
}

/**
 * The timeline's own words, handed in by the page in the reader's language (multi-language phase 2, 2026-12-21); this
 * package reads no catalogue here, so a test renders it bare. Absent, the English.
 */
export type TimelineWords = {
  viewEvidence: string;
  /** The evidence link's hidden rest: ": <title> (opens in a new tab)". */
  evidenceFor: (title: ReactNode) => ReactNode;
  earlierShips: (count: number) => string;
  hideEarlierShips: string;
  /* Multi-language phase 3 (2026-12-21): the rest of the timeline's own words. */
  /** "3d ago". */
  relativeTime: (date: Date, now?: Date) => string;
  /** "GitHub release" (`shipKindLabel`). */
  shipKind: (ship: { eventType: string; sourceKind?: string | null | undefined }) => string;
  /** "Self-reported" (`formatVerification`). */
  verification: (status: string) => string;
  /** "Links a commit" (`formatEntryEvidence`); undefined with no reading. */
  entryEvidence: (entryLinks: { links: readonly { kind: string }[] } | null | undefined) => { label: string; help: string } | undefined;
  /** A code week's title in the reader's words; any other title as it is. */
  title: (title: string) => string;
  /** A folded run's line ("4 releases in acme/app on 18 Dec"). */
  runLine: (run: TimelineRun) => string;
  runShowAll: (count: number, kind: TimelineRun['kind']) => string;
  runHide: (kind: TimelineRun['kind']) => string;
  /**
   * How a folded run counts (Phase 2, 2026-12-21): "Counts as one release day" — so "3 releases" never reads as three
   * counted ships. Optional: a caller with no words of its own gets the English.
   */
  runCounted?: (kind: TimelineRun['kind']) => string;
  quietLine: (count: number) => string;
  quietNewest: (age: string) => string;
  quietShowAll: (count: number) => string;
  quietHide: string;
  howReadWeek: string;
  highlights: CodeWeekHighlightsWords;
  summary: ShipSummaryWords;
};

/** `CodeWeekHighlights`' own words. */
export type CodeWeekHighlightsWords = { label: string };
/** `ShipSummary`'s own words. */
export type ShipSummaryWords = { showAll: string; showLess: string };

export const CODE_WEEK_HIGHLIGHTS_WORDS_EN: CodeWeekHighlightsWords = { label: 'What changed, in the repository’s own words:' };
export const SHIP_SUMMARY_WORDS_EN: ShipSummaryWords = { showAll: 'Show all', showLess: 'Show less' };

export const TIMELINE_WORDS_EN: TimelineWords = {
  viewEvidence: 'View evidence',
  evidenceFor: (title) => <>: {title} (opens in a new tab)</>,
  earlierShips: (count) => `Earlier ships (${count})`,
  hideEarlierShips: 'Hide earlier ships',
  relativeTime: (date, now) => formatRelativeTime(date, now),
  shipKind: (ship) => shipKindLabel(ship),
  verification: (status) => formatVerification(status),
  entryEvidence: (entryLinks) => formatEntryEvidence(entryLinks),
  title: (title) => title,
  runLine: (run) => run.line,
  runShowAll: (count, kind) => `Show all ${count} ${kind === 'deploy_run' ? 'contracts' : 'releases'}`,
  runHide: (kind) => `Hide the ${kind === 'deploy_run' ? 'contracts' : 'releases'}`,
  runCounted: (kind) => TIMELINE_RUN_COUNTED_EN[kind],
  quietLine: (count) => `${count} code weeks of maintenance or automation only — not counted as building`,
  quietNewest: (age) => `newest ${age}`,
  quietShowAll: (count) => `Show the ${count} weeks`,
  quietHide: 'Hide the weeks',
  howReadWeek: 'How HEY read this week',
  highlights: CODE_WEEK_HIGHLIGHTS_WORDS_EN,
  summary: SHIP_SUMMARY_WORDS_EN,
};

export function BuildTimeline({
  items,
  now,
  className,
  action,
  limit = TIMELINE_SHOWN,
  words = TIMELINE_WORDS_EN,
}: {
  items: readonly (TimelineItem | TimelineRun | TimelineBreak)[];
  now?: Date;
  className?: string;
  /**
   * One quiet control after an item's evidence link (2026-09-30): the
   * project page's Share. The page decides which items get one; the timeline
   * only places it, so this package holds no share semantics.
   */
  action?: (item: TimelineItem) => ReactNode;
  /** Entries shown before the "Earlier ships" disclosure (UI-2). */
  limit?: number;
  words?: TimelineWords;
}) {
  const { shown, earlier, earlierCount } = shapeTimeline(items, limit);
  const draw = (entry: TimelineEntryShape) =>
    isBreak(entry) ? (
      <TimelineBreakEntry key={`break-${entry.id}`} entry={entry} />
    ) : isQuiet(entry) ? (
      <TimelineQuietEntry key={`quiet-${entry.id}`} quiet={entry} now={now} action={action} words={words} />
    ) : isRun(entry) ? (
      <TimelineRunEntry key={`run-${entry.id}`} run={entry} now={now} action={action} words={words} />
    ) : (
      <TimelineEntry key={entry.id} item={entry} now={now} action={action} words={words} />
    );
  return (
    <div className={className}>
      <ol className="relative space-y-6">{shown.map(draw)}</ol>
      {earlier.length > 0 ? (
        <details className="group mt-6" data-testid="timeline-earlier">
          <summary className="inline-flex min-h-6 cursor-pointer list-none items-center text-sm text-hey-secondary underline decoration-hey-border-strong underline-offset-4 marker:hidden hover:text-hey-ink [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">{words.earlierShips(earlierCount)}</span>
            <span className="hidden group-open:inline">{words.hideEarlierShips}</span>
          </summary>
          <ol className="relative mt-6 space-y-6">{earlier.map(draw)}</ol>
        </details>
      ) : null}
    </div>
  );
}

/** The dot and the connector every entry draws. */
function TimelineMarks() {
  return (
    <>
      <span aria-hidden="true" className="absolute left-0 top-1.5 h-2 w-2 rounded-full bg-hey-accent" />
      {/*
        `last:hidden` never matched (layout audit, 2026-09-22): `last:` is
        `&:last-child`, and this span is the second of five children of the
        <li>, so the final entry drew a connector hanging a full item's
        height below itself with nothing to connect to. The rule belongs on
        the <li>.
      */}
      <span aria-hidden="true" className="absolute left-[3px] top-5 h-full w-px bg-hey-border" />
    </>
  );
}

/** The chips and tags of an item or a run on a page on more than one chain; nothing on a page on one chain. */
function TimelineChains({ chains, tags }: { chains?: readonly ChainMark[] | undefined; tags?: readonly TimelineTag[] | undefined }) {
  if ((!chains || chains.length === 0) && (!tags || tags.length === 0)) return null;
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-1.5" data-testid="timeline-chains">
      {chains && chains.length > 0 ? <ChainChips chains={chains} /> : null}
      {(tags ?? []).map((tag) => (
        <span
          key={tag.label}
          className="inline-flex min-h-5 items-center rounded-chip bg-hey-subtle px-1.5 text-t-meta font-medium leading-4 text-hey-secondary"
          data-testid="timeline-tag"
          {...(tag.help ? { title: tag.help } : {})}
        >
          {tag.label}
        </span>
      ))}
    </p>
  );
}

/** Where HEY began tracking the project on another chain: one muted line, no dot, the ships of that chain below it. */
function TimelineBreakEntry({ entry }: { entry: TimelineBreak }) {
  return (
    <li className="relative border-l border-dashed border-hey-border-strong py-1 pl-5 text-t-meta leading-snug text-hey-muted" data-testid="timeline-tracking-began">
      {emailSafe(entry.line)}
    </li>
  );
}

/**
 * A folded run: the domain's line, the newest ship's time and kind, then
 * every ship of the run inside a disclosure (UI rule 6) — never 22 rows of
 * "Deployed a new contract".
 */
function TimelineRunEntry({ run, now, action, words = TIMELINE_WORDS_EN }: { run: TimelineRun; now?: Date | undefined; action?: ((item: TimelineItem) => ReactNode) | undefined; words?: TimelineWords }) {
  const newest = run.items[0];
  if (!newest) return null;
  return (
    <li className="relative pl-6 last:[&>span:nth-child(2)]:hidden" data-testid="timeline-run" data-run-kind={run.kind}>
      <TimelineMarks />
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 className="text-sm font-medium break-words">{emailSafe(words.runLine(run))}</h3>
        <time dateTime={newest.publishedAt.toISOString()} className="text-xs text-hey-secondary">
          {words.relativeTime(newest.publishedAt, now)}
        </time>
      </div>
      <p className="mt-1 text-xs text-hey-secondary">
        {words.shipKind(newest)}
        <span data-testid="timeline-run-counted"> · {(words.runCounted ?? TIMELINE_WORDS_EN.runCounted!)(run.kind)}</span>
      </p>
      <TimelineChains chains={run.chains} tags={run.tags} />
      <details className="group mt-2" data-testid="timeline-run-details">
        <summary className="inline-flex min-h-6 cursor-pointer list-none items-center text-sm text-hey-secondary underline decoration-hey-border-strong underline-offset-4 marker:hidden hover:text-hey-ink [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">{words.runShowAll(run.items.length, run.kind)}</span>
          <span className="hidden group-open:inline">{words.runHide(run.kind)}</span>
        </summary>
        <ol className="relative mt-4 space-y-5">
          {run.items.map((item) => (
            <TimelineEntry key={item.id} item={item} now={now} action={action} words={words} />
          ))}
        </ol>
      </details>
    </li>
  );
}

/**
 * Weeks HEY read as maintenance or automation only, as one line (UI-2): they never count as
 * building, so they do not take a card each; every week stays listed one tap away.
 */
function TimelineQuietEntry({ quiet, now, action, words = TIMELINE_WORDS_EN }: { quiet: TimelineQuiet; now?: Date | undefined; action?: ((item: TimelineItem) => ReactNode) | undefined; words?: TimelineWords }) {
  const newest = quiet.items[0];
  if (!newest) return null;
  return (
    <li className="relative pl-6 last:[&>span:nth-child(2)]:hidden" data-testid="timeline-not-counted">
      <TimelineMarks />
      <p className="text-sm text-hey-secondary">
        {words.quietLine(quiet.items.length)}
        <span aria-hidden="true"> · </span>
        <time dateTime={newest.publishedAt.toISOString()} className="text-xs">
          {words.quietNewest(words.relativeTime(newest.publishedAt, now))}
        </time>
      </p>
      <details className="group mt-2">
        <summary className="inline-flex min-h-6 cursor-pointer list-none items-center text-sm text-hey-secondary underline decoration-hey-border-strong underline-offset-4 marker:hidden hover:text-hey-ink [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">{words.quietShowAll(quiet.items.length)}</span>
          <span className="hidden group-open:inline">{words.quietHide}</span>
        </summary>
        <ol className="relative mt-4 space-y-5">
          {quiet.items.map((item) => (
            <TimelineEntry key={item.id} item={item} now={now} action={action} words={words} />
          ))}
        </ol>
      </details>
    </li>
  );
}

/**
 * " · Links a commit" or " · Project’s own word" after a ship's verification words (2026-11-29), with what it means as
 * its title; nothing when HEY holds no reading. Plain text, no colour of its own.
 */
export function EntryEvidenceWords({
  entryLinks,
  words: wordsOf = formatEntryEvidence,
}: {
  entryLinks?: { links: readonly { kind: string }[] } | null | undefined;
  /** The words in the reader's language (`TimelineWords.entryEvidence`); absent, the English. */
  words?: TimelineWords['entryEvidence'];
}) {
  const words = wordsOf(entryLinks);
  if (!words) return null;
  return (
    <>
      <span aria-hidden="true"> · </span>
      <span title={words.help} data-testid="ship-entry-evidence">
        {words.label}
      </span>
    </>
  );
}

function TimelineEntry({ item, now, action, words = TIMELINE_WORDS_EN }: { item: TimelineItem; now?: Date | undefined; action?: ((item: TimelineItem) => ReactNode) | undefined; words?: TimelineWords }) {
  return (
    <li
      id={`ship-${item.id}`}
      className="relative pl-6 last:[&>span:nth-child(2)]:hidden"
      {...(item.muted ? { 'data-muted': 'true' } : {})}
    >
      <TimelineMarks />

      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        {/* Release notes arrive as Markdown; the timeline shows the words (QA sweep 2026-09-04). */}
        <h3 className={cn('text-sm font-medium break-words', item.muted ? 'text-hey-secondary' : undefined)}>
          {emailSafe(shortenHexInText(plainText(words.title(item.title))))}
          {/* A space in the text, not only a margin (UI-15): "15 commitsowner/repo" read run together. */}
          {item.repo ? ' ' : null}
          {item.repo ? (
            <span className="font-mono text-t-meta font-normal text-hey-secondary [overflow-wrap:anywhere]" data-testid="timeline-repo">
              {item.repo}
            </span>
          ) : null}
        </h3>
        <time dateTime={item.publishedAt.toISOString()} className="text-xs text-hey-secondary">
          {words.relativeTime(item.publishedAt, now)}
        </time>
      </div>

      <p className="mt-1 text-xs text-hey-secondary">
        {words.shipKind(item)}
        <span aria-hidden="true"> · </span>
        {/* Evidence quality is always visible, never implied. */}
        <span>{words.verification(item.verificationStatus)}</span>
        <EntryEvidenceWords entryLinks={item.entryLinks} words={words.entryEvidence} />
      </p>
      <TimelineChains chains={item.chains} tags={item.tags} />

      {/*
        A code week leads with what changed (2026-10-16, audit U1): the commit subjects first, the
        stored count and its caveat after them, quieter. Any other ship keeps its summary first.
      */}
      {item.highlights && item.highlights.length > 0 ? (
        <>
          <CodeWeekHighlights highlights={item.highlights} className="mt-2" words={words.highlights} />
          <ShipSummary summary={readableSummary(item.summary)} className="mt-1.5" tone="secondary" words={words.summary} />
        </>
      ) : (
        <ShipSummary summary={readableSummary(item.summary)} className="mt-2 text-sm" words={words.summary} />
      )}

      {/*
        How HEY read the week (UI-2): a counted week's reading sits behind one press — the timeline's
        heading says the rule once; a week that does not count keeps its sentence in view.
      */}
      {item.substanceNote ? (
        item.notCounted ? (
          <p className="mt-1 text-xs text-hey-secondary [overflow-wrap:anywhere]">{emailSafe(item.substanceNote)}</p>
        ) : (
          <details className="mt-1 text-xs text-hey-secondary" data-testid="timeline-substance">
            <summary className="inline-flex min-h-6 cursor-pointer list-none items-center underline decoration-hey-border-strong underline-offset-4 marker:hidden hover:text-hey-ink [&::-webkit-details-marker]:hidden">
              {words.howReadWeek}
            </summary>
            <p className="mt-1 [overflow-wrap:anywhere]">{emailSafe(item.substanceNote)}</p>
          </details>
        )
      ) : null}

      {item.sourceUrl || action ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
          {item.sourceUrl ? (
            <a
              href={item.sourceUrl}
              rel="nofollow noopener noreferrer"
              target="_blank"
              // Counted as an evidence open by the page's one listener (`ValueClicks`, 2026-10-05).
              data-evidence="ship"
              // At least 24px to press (WCAG 2.5.8; 2026-10-16, audit U13).
              className="inline-flex min-h-6 items-center text-sm text-hey-ink underline decoration-hey-border-strong underline-offset-4 transition-colors hover:decoration-hey-ink"
            >
              {words.viewEvidence}
              {/* Every row has this link: its accessible name says which ship, and that it leaves HEY (2026-10-19). */}
              <span className="sr-only">{words.evidenceFor(emailSafe(shortenHexInText(plainText(words.title(item.title)))))}</span>
            </a>
          ) : null}
          {action?.(item)}
        </div>
      ) : null}
    </li>
  );
}

/**
 * What a code week changed, in the repository's own words (2026-10-02): up to
 * three commit subjects, each linking to its commit. The timeline and the
 * latest-ship card both draw it, so a code week reads the same in either.
 */
export function CodeWeekHighlights({
  highlights,
  className,
  words = CODE_WEEK_HIGHLIGHTS_WORDS_EN,
}: {
  highlights: readonly { text: string; href?: string }[] | undefined;
  className?: string;
  words?: CodeWeekHighlightsWords;
}) {
  if (!highlights || highlights.length === 0) return null;
  return (
    <div className={className}>
      <p className="text-xs text-hey-secondary">{words.label}</p>
      {/* Stacked links 6 px apart (2026-10-16, audit #169): at 2 px their 24 px target circles overlapped (WCAG 2.5.8). */}
      <ul className="mt-1 list-disc space-y-1.5 pl-5 text-sm text-hey-ink/80" data-testid="code-week-highlights">
        {highlights.map((highlight, index) => (
          <li key={index} className="[overflow-wrap:anywhere]">
            {highlight.href ? (
              <a href={highlight.href} rel="nofollow noopener noreferrer" target="_blank" className="underline decoration-hey-border-strong underline-offset-4 hover:decoration-hey-ink">
                {emailSafe(shortenHexInText(highlight.text))}
              </a>
            ) : (
              emailSafe(shortenHexInText(highlight.text))
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A ship's summary through the one sanitiser (`readableSummary`, public UX
 * review 2026-09-28): the short form first, cut at a word; the whole text, as
 * points, one tap away when anything was left out or it was a list. The
 * timeline and the latest-ship card both draw it, so a release reads the same
 * in either place.
 *
 * Every piece goes through `emailSafe` (FE-1, 2026-10-12): release notes say
 * `npm install @scope/pkg@1.2.3`, which Cloudflare's e-mail obfuscation
 * rewrote in the HTML — #418 and "[email protected]" on seven project pages.
 */
export function ShipSummary({
  summary,
  className,
  tone = 'primary',
  words = SHIP_SUMMARY_WORDS_EN,
}: {
  summary: ReadableSummary | undefined;
  className?: string;
  /**
   * `secondary` (2026-10-16, audit U1): under a code week's commit subjects the
   * stored summary is the count and its caveat, so it reads quieter. The tone
   * is the component's, never a caller's colour class (`cn` does not merge).
   */
  tone?: 'primary' | 'secondary';
  words?: ShipSummaryWords;
}) {
  if (!summary) return null;
  const toneClass = tone === 'secondary' ? 'text-t-ui leading-snug text-hey-secondary' : 'leading-relaxed text-hey-ink/80';
  const expandable = summary.truncated || summary.items.length > 1;
  if (!expandable) {
    return <p className={cn(toneClass, 'break-words', className)} data-testid="ship-summary" data-tone={tone}>{emailSafe(summary.short)}</p>;
  }
  return (
    <details className={cn('group', toneClass, className)} data-testid="ship-summary" data-tone={tone}>
      <summary className="cursor-pointer list-none break-words marker:hidden [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">{emailSafe(summary.short)}</span>{' '}
        <span className="whitespace-nowrap text-hey-secondary underline underline-offset-4 group-open:hidden">{words.showAll}</span>
        <span className="hidden text-hey-secondary underline underline-offset-4 group-open:inline">{words.showLess}</span>
      </summary>
      {summary.items.length > 1 ? (
        <ul className="mt-1 list-disc space-y-1 pl-5 break-words">
          {summary.items.map((point, index) => (
            <li key={index}>{emailSafe(point)}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 break-words">{emailSafe(summary.items[0])}</p>
      )}
    </details>
  );
}
