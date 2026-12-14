/**
 * How old HEY's record of a project's building is (founder ruling 2026-12-14, "okay proceed"): every page and card that
 * shows a project's building says when HEY's record of that building starts — the date of the earliest ship HEY counts
 * as building (`countedBuildingEvidenceSql`, the definition activity status reads) — and how long it runs to today.
 *
 * Display only, and never a verdict: a short record is a fact about HEY's record, not about the project. The words carry
 * no colour, no warning and no judgement ("new", "risky", "young", "verified" are never said); a record of a few days
 * reads exactly like a record of years. Nothing decides on it: activity status, Build Momentum, the Discovery Gap, Still
 * Building, the Radar, badges, any order, the ledger, alerts and webhooks never read it (`hey/neutrality.test.ts`, "the
 * record age is display only").
 *
 * A word module: it imports nothing at run time (`word-modules.test.ts`). Dates are UTC, written "29 Nov 2026".
 */

/** Why a project has no record start: HEY holds no counted building ship for it. Never 0 days. */
export const RECORD_AGE_WITHHELD_REASONS = ['no_counted_ship'] as const;
export type RecordAgeWithheldReason = (typeof RECORD_AGE_WITHHELD_REASONS)[number];

export const RECORD_AGE_WITHHELD_WORDS: Readonly<Record<RecordAgeWithheldReason, string>> = {
  no_counted_ship: 'No counted ship yet',
};

/** What the record age is, one sentence, for a title or a glossary. */
export const RECORD_AGE_DEFINITION =
  'How long HEY’s record of this project’s building runs: from the first ship HEY counts as building to today. It describes HEY’s record, not the project.';

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

const utcDay = (date: Date): number => Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

/**
 * Calendar UTC days from the record's start to `now`: today's UTC date less the first ship's UTC date (a first ship on 12 Dec
 * reads 2 days on 14 Dec, whatever the hour; live-site audit, 14 Dec 2026), so the count matches the dates a reader sees.
 * 0 on the start's own day, never below 0 (a ship dated ahead of HEY's clock reads 0).
 */
export function recordAgeDays(startedAt: Date, now: Date): number {
  return Math.max(0, Math.round((utcDay(now) - utcDay(startedAt)) / DAY_MS));
}

/** "29 Nov 2026", UTC. */
export function recordStartDay(startedAt: Date): string {
  return `${startedAt.getUTCDate()} ${MONTHS[startedAt.getUTCMonth()]} ${startedAt.getUTCFullYear()}`;
}

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * The span in plain words: days under 60 ("under a day" on the start's own UTC day, "1 day", "15 days"), months under two years ("4 months"),
 * years after ("3 years"). Whole units, rounded down, so the words never claim more record than HEY holds.
 */
export function recordAgeSpan(days: number): string {
  if (days < 1) return 'under a day';
  if (days < 60) return plural(days, 'day');
  if (days < 730) return plural(Math.floor(days / 30.4375), 'month');
  return plural(Math.floor(days / 365.25), 'year');
}

/** The span in a list row's terse units, beside an age like "2d ago": "<1d", "27d", "13mo", "3y" (the same thresholds). */
export function recordAgeShortSpan(days: number): string {
  if (days < 1) return '<1d';
  if (days < 60) return `${days}d`;
  if (days < 730) return `${Math.floor(days / 30.4375)}mo`;
  return `${Math.floor(days / 365.25)}y`;
}

export type RecordAgeWords = {
  /** The start, "29 Nov 2026". */
  day: string;
  /** Whole days of record. */
  days: number;
  /** "15 days of record". */
  compact: string;
  /** "15d record": a list row's cell, beside the latest ship's "2d ago", so the row keeps its height. */
  short: string;
  /** "First counted ship 29 Nov 2026 · 15 days of record", with "· ships in 3 weeks" when the weeks are given. */
  line: string;
};

/**
 * The record's words, for every surface that prints them. `weeks` (the distinct UTC ISO weeks holding a counted ship) is
 * added only where a surface reads it; absent, the line says only the start and the span.
 */
export function recordAgeWords(input: { startedAt: Date; now: Date; weeks?: number | undefined }): RecordAgeWords {
  const days = recordAgeDays(input.startedAt, input.now);
  const day = recordStartDay(input.startedAt);
  const compact = `${recordAgeSpan(days)} of record`;
  const weeks = input.weeks !== undefined && input.weeks > 0 ? ` · counted ships in ${plural(input.weeks, 'week')}` : '';
  return { day, days, compact, short: `${recordAgeShortSpan(days)} record`, line: `First counted ship ${day} · ${compact}${weeks}` };
}
