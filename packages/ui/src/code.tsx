import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { GitBranch } from 'lucide-react';
import { cn } from './cn';
import { useStateWords } from './status';

/**
 * Public code activity (UI/UX V2 sections 21, 22, 44).
 *
 * A private or unmapped repository is reported as *not measurable*, never as
 * zero — missing public code is not failed development. Dimensions HEY does not
 * collect say so explicitly rather than scoring nil.
 */
export type CodeActivityData =
  /** `quiet`: HEY read the repository in the window and found nothing — a finding, not "not measurable" (2026-09-25). */
  | {
      measurable: false;
      reason: string;
      /** Why, by key (2026-12-21): the reader's language reads the sentence by it; without one the English `reason` prints. */
      reasonCode?: 'quiet' | 'no_repository' | 'context_only' | 'not_observed' | undefined;
      windowDays?: number | undefined;
      quiet?: true;
    }
  | {
      measurable: true;
      score: number;
      activeDevDays: number;
      windowDays: number;
      /** Null where no day of the window recorded one — never zero. */
      contributors: number | null;
      /** GitHub release days: a repository's full releases of one UTC day count once. */
      releases: number;
      /** Every GitHub release behind those days; absent from callers that do not read it. */
      releasesPublished?: number;
      lastCodeUpdate?: Date;
      dimensions: { key?: 'activeDevDays' | 'releases' | 'pullRequests' | 'contributors' | 'recency'; label: string; value: number; weight: number; measured: boolean }[];
      heatmap: { day: string; commits: number }[];
    };

/** The panel's heading; the page owns the outline, so it is an h2 like the column's other blocks. */
function CodeHeading() {
  const t = useTranslations('ui');
  return (
    <h2 id="public-code-heading" className="flex items-center gap-2 text-t-ui font-semibold text-hey-secondary">
      <GitBranch aria-hidden="true" size={14} strokeWidth={1.9} />
      {t('code.heading')}
    </h2>
  );
}

/**
 * One light block, not a dark panel beside a second "Code activity" block
 * (public UX review, 2026-09-28). The column stacked "Code activity" over
 * "CODE ACTIVITY", printed the heatmap caption twice, and set a bare "42" in
 * the heaviest element of the page next to Build Momentum 37 — a KPI wall
 * beside the builder story (UI rule 5), and a number with no scale. The
 * figure now says what it is out of and what it is made of, and the heatmap
 * (passed as `children`) sits inside the block it belongs to.
 */
export function PublicCodeCard({
  data,
  className,
  children,
}: {
  data: CodeActivityData;
  className?: string;
  /** The day grid, drawn under the figures (`CodeHeatmap` with `bare`). */
  children?: ReactNode;
}) {
  // The card's words in the reader's language (2026-12-21): production printed "Public code activity" and "Quiet" in English on every translated page.
  const t = useTranslations('ui');
  const { relativeTime } = useStateWords();
  if (!data.measurable) {
    const reason =
      data.reasonCode === 'quiet' && data.windowDays !== undefined
        ? t('code.reason.quiet', { days: String(data.windowDays) })
        : data.reasonCode && data.reasonCode !== 'quiet'
          ? t(`code.reason.${data.reasonCode}`)
          : data.reason;
    return (
      <section aria-labelledby="public-code-heading" className={className} data-testid="public-code">
        <CodeHeading />
        <p className="mt-2 text-t-prose font-medium text-hey-ink">{data.quiet ? t('code.quiet') : t('code.notMeasurable')}</p>
        <p className="mt-1 text-t-ui text-hey-secondary">{reason}</p>
      </section>
    );
  }

  return (
    <section aria-labelledby="public-code-heading" className={className} data-testid="public-code">
      <CodeHeading />
      <p className="mt-2 flex items-baseline gap-1.5" data-testid="public-code-score">
        <span className="text-[22px] font-semibold leading-none tabular-nums text-hey-ink">{data.score}</span>
        <span className="text-t-ui text-hey-muted">/ 100</span>
      </p>
      <p className="mt-1.5 text-t-ui text-hey-secondary">
        {t('code.about', { days: String(data.windowDays) })}
      </p>

      <dl className="mt-4 space-y-2 text-t-body">
        {/*
          * "Days with recorded activity", not "active dev days" (2026-09-06).
          *
          * Ingestion collapses a 90-day GitHub read into one event dated at the
          * last commit, and this counts the days those events fall on — so a
          * project whose own ship line says "100 commits, 79 active days" shows
          * 3 here. The right fix is to store an aggregate per commit day with
          * its window and SHA; until that exists the number must say what it
          * actually counts rather than imply a distribution HEY never recorded.
          */}
        <Row
          label={t('code.activeDays')}
          value={`${data.activeDevDays} / ${data.windowDays}`}
        />
        <Row
          label={t('code.contributors')}
          value={data.contributors === null || data.contributors === 0 ? '—' : String(data.contributors)}
        />
        {/*
          * Release days, said as such (2026-10-18, persona audit PB-16): three tags published seconds apart
          * read "GitHub releases 1" under three releases on the timeline, and the builder thought HEY lost two.
          */}
        <Row
          label={t('code.releases')}
          value={data.releasesPublished !== undefined && data.releasesPublished > data.releases ? t('code.releasesValue', { published: String(data.releasesPublished), days: data.releases }) : String(data.releases)}
        />
        <Row
          label={t('code.lastUpdate')}
          value={data.lastCodeUpdate ? relativeTime(data.lastCodeUpdate) : '—'}
        />
      </dl>

      {children}

      {data.dimensions.some((dimension) => !dimension.measured) ? (
        <p className="mt-3 text-t-ui text-hey-muted">
          {t('code.notMeasuredTail', {
            list: data.dimensions
              .filter((dimension) => !dimension.measured)
              .map((dimension) => (dimension.key ? t(`code.dimension.${dimension.key}`) : dimension.label))
              .join(', '),
          })}
        </p>
      ) : null}
    </section>
  );
}

/** "3 on 1 release day" when a day carried several releases, else the count; releases of one repository on one UTC day count once. */
export function releasesValue(releaseDays: number, published: number | undefined): string {
  if (published === undefined || published <= releaseDays) return String(releaseDays);
  return `${published} on ${releaseDays} release ${releaseDays === 1 ? 'day' : 'days'}`;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-hey-secondary">{label}</dt>
      <dd className="tabular-nums text-hey-ink">{value}</dd>
    </div>
  );
}

/**
 * Code contribution heatmap (UI/UX V2 section 22).
 *
 * Compact and supporting, never the central metric. Built from the capped daily
 * activity summaries HEY records, so it shows observed days rather than a
 * commit leaderboard.
 */
export function CodeHeatmap({
  days,
  weeks = 12,
  now = new Date(),
  bare = false,
  className,
}: {
  days: readonly { day: string; commits: number }[];
  weeks?: number;
  now?: Date;
  /** Inside a block that already carries the heading: no label of its own (the caption stays, once). */
  bare?: boolean;
  className?: string;
}) {
  const t = useTranslations('ui');
  if (days.length === 0) return null;

  const byDay = new Map(days.map((entry) => [entry.day, entry.commits]));
  const cells: { day: string; commits: number }[] = [];

  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  for (let index = weeks * 7 - 1; index >= 0; index -= 1) {
    const date = new Date(end.getTime() - index * 24 * 60 * 60 * 1000);
    const key = date.toISOString().slice(0, 10);
    cells.push({ day: key, commits: byDay.get(key) ?? 0 });
  }

  const max = Math.max(...cells.map((cell) => cell.commits), 1);
  const intensity = (commits: number) => {
    if (commits === 0) return 'bg-hey-border';
    const ratio = commits / max;
    if (ratio > 0.66) return 'bg-status-shipping';
    if (ratio > 0.33) return 'bg-status-shipping/70';
    return 'bg-status-shipping/40';
  };

  return (
    <div className={className}>
      {bare ? null : (
        <p className="text-t-meta font-medium text-hey-muted">
          {t('code.heatmapHeading')}
        </p>
      )}
      <div
        className={cn('grid grid-flow-col grid-rows-7 gap-[3px]', !bare && 'mt-2')}
        role="img"
        aria-label={t('code.heatmapLabel', { weeks: String(weeks) })}
      >
        {cells.map((cell) => (
          <span
            key={cell.day}
            className={cn('h-2.5 w-2.5 rounded-[2px]', intensity(cell.commits))}
            /* The attribute: `<title>` in HTML is metadata, hoisted into <head> by React 19. */
            title={cell.commits > 0 ? t('code.heatmapCommits', { day: cell.day, count: String(cell.commits) }) : t('code.heatmapNone', { day: cell.day })}
          />
        ))}
      </div>
      <p className="mt-2 text-t-ui text-hey-secondary">
        {t('code.heatmapNote')}
      </p>
    </div>
  );
}
