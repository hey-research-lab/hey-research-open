/**
 * How much of a time HEY knows: machine rule 2's one precision vocabulary (2026-09-26), declared in the registry
 * (2026-11-30, state-machine audit §2 and §4). The change ledger stores it, a ship's `precision` carries four of the six,
 * the agent contract's claims carry all six, and Market Integrity's events carry it as `precisionCode` beside their own
 * older words (`exact`, `day`, `window`, `observed`), which keep their meaning (machine rule 10).
 *
 * A word module: it imports nothing at run time (`word-modules.test.ts`).
 */
export const PRECISIONS = ['EXACT', 'DATE', 'WEEK', 'WINDOW', 'OBSERVED', 'SCHEDULED'] as const;
export type PrecisionCode = (typeof PRECISIONS)[number];

export const PRECISION_WORDS: Readonly<Record<PrecisionCode, string>> = {
  EXACT: 'Exact: the source dates the instant',
  DATE: 'Date precision: the source recorded the day only',
  WEEK: 'Week precision: an ISO week of code activity',
  WINDOW: 'Somewhere inside a window',
  OBSERVED: 'Seen by HEY: the source gives no time, so the time is HEY’s',
  SCHEDULED: 'Scheduled: a future time the source has fixed',
};

