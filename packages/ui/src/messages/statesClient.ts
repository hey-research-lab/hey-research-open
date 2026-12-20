/**
 * Namespace `statesClient` (multi-language phase 1). See ../README.md for the conventions.
 *
 * Every state word a `packages/ui` chip draws that a `'use client'` tree can render — the activity chip (in the project
 * preview and the hooks directory), the card's token check and Still Building badge (in the BN254 list), the market
 * label, relative ages, record age, the contract address's controls and a market move's spoken words — keyed by the
 * state's code. It travels to the browser, so the long titles only server components draw stay in `states`.
 *
 * The English is imported from the word modules that own it (`@hey/scoring/*-words`, `@hey/ui/state-words`), never
 * copied: the API, the SDK, the MCP and Telegram keep reading those modules in English (machine rule 10). The literal
 * messages here are the ICU form of an English that a function composes with a value ("2d ago", "15 days of record");
 * `../states-coverage.test.ts` holds each to that function's output.
 */
import { ACTIVITY_NOT_MEASURED_HEAD, ACTIVITY_STATUS_WORDS, activityChipWords, UNKNOWN_ACTIVITY_REASON_WORDS } from '@hey/scoring/activity-words';
import {
  DAILY_HISTORY_TOO_SHORT_LABEL,
  LAUNCH_POOL_ONLY_LABEL,
  NOT_CLASSIFIED_YET_LABEL,
  NOT_FUNGIBLE_LABEL,
  READING_NOT_CURRENT_LABEL,
  READINGS_NOT_CONFIRMED_LABEL,
  TOKEN_MARKET_LABELS,
} from '@hey/scoring/market-status-words';
import { RECORD_AGE_WITHHELD_WORDS } from '@hey/scoring/record-age-words';
import { TOKEN_NOT_CHECKED_WORDS, TOKEN_NOT_CONFIRMED_LABEL, TOKEN_VERIFICATION_WORDS } from '@hey/scoring/verification-words';
import {
  CONTRACT_ADDRESS_WORDS,
  MARKET_WINDOW_KEYS,
  MARKET_WINDOW_WORDS,
  NO_TOKEN_TRACKED_LABEL,
  STILL_BUILDING_HELP,
  STILL_BUILDING_LABEL,
} from '../state-words';

/** The second line the chip draws under "Not measured" ("No builder source linked"), read from the label itself. */
function chipLine(label: string): string {
  const line = activityChipWords(label).reason;
  if (line === undefined) throw new Error(`"${label}" carries no "${ACTIVITY_NOT_MEASURED_HEAD} — …" reason`);
  return line;
}

const activityWords = (words: { label: string; help: string }) => ({ label: words.label, help: words.help });
const notMeasuredWords = (words: { label: string; help: string }) => ({ label: words.label, help: words.help, line: chipLine(words.label) });

const marketWindow = Object.fromEntries(
  Object.entries(MARKET_WINDOW_KEYS).map(([code, key]) => [key, MARKET_WINDOW_WORDS[code]!]),
) as Readonly<Record<'h24' | 'd1' | 'd7' | 'd30' | 'd90' | 'y1' | 'all' | 'sinceEvent' | 'vsBefore', string>>;

export const statesClient = {
  /** The head every "we do not measure" chip draws. */
  notMeasured: ACTIVITY_NOT_MEASURED_HEAD,
  /** Activity status by code: the single-line label, the chip's title and, for UNKNOWN, the chip's second line. */
  activity: {
    SHIPPING: activityWords(ACTIVITY_STATUS_WORDS.SHIPPING),
    ACTIVE: activityWords(ACTIVITY_STATUS_WORDS.ACTIVE),
    QUIET: activityWords(ACTIVITY_STATUS_WORDS.QUIET),
    DORMANT: activityWords(ACTIVITY_STATUS_WORDS.DORMANT),
    RESUMED: activityWords(ACTIVITY_STATUS_WORDS.RESUMED),
    UNKNOWN: notMeasuredWords(ACTIVITY_STATUS_WORDS.UNKNOWN),
  },
  /** Why an UNKNOWN is unknown, by reason code (`UNKNOWN_ACTIVITY_REASONS`). */
  unknownReason: {
    no_builder_signal: notMeasuredWords(UNKNOWN_ACTIVITY_REASON_WORDS.no_builder_signal),
    held_as_context: notMeasuredWords(UNKNOWN_ACTIVITY_REASON_WORDS.held_as_context),
    no_readable_source: notMeasuredWords(UNKNOWN_ACTIVITY_REASON_WORDS.no_readable_source),
    builder_sources_unavailable: notMeasuredWords(UNKNOWN_ACTIVITY_REASON_WORDS.builder_sources_unavailable),
  },
  /** Token market labels: each status code, the chip-only TOKEN_NOT_LAUNCHED, and the labels a reason chooses. */
  market: {
    ...TOKEN_MARKET_LABELS,
    TOKEN_NOT_LAUNCHED: NO_TOKEN_TRACKED_LABEL,
    launchPoolOnly: LAUNCH_POOL_ONLY_LABEL,
    notFungible: NOT_FUNGIBLE_LABEL,
    readingNotCurrent: READING_NOT_CURRENT_LABEL,
    readingsNotConfirmed: READINGS_NOT_CONFIRMED_LABEL,
    notClassifiedYet: NOT_CLASSIFIED_YET_LABEL,
    dailyHistoryTooShort: DAILY_HISTORY_TOO_SHORT_LABEL,
  },
  /** Whether the project names its token, by verification code, and the two words a reason chooses. */
  verification: {
    VERIFIED: { ...TOKEN_VERIFICATION_WORDS.VERIFIED },
    UNVERIFIED: { ...TOKEN_VERIFICATION_WORDS.UNVERIFIED },
    MISMATCH: { ...TOKEN_VERIFICATION_WORDS.MISMATCH },
    notChecked: { ...TOKEN_NOT_CHECKED_WORDS },
    notConfirmed: TOKEN_NOT_CONFIRMED_LABEL,
  },
  stillBuilding: { label: STILL_BUILDING_LABEL, help: STILL_BUILDING_HELP },
  /** A relative age (`formatRelativeTime`, `formatAgeShort`) by unit: m, h, d, mo, y. */
  relative: {
    justNow: 'just now',
    today: 'today',
    yesterday: 'yesterday',
    inMoment: 'in a moment',
    ago: { m: '{count}m ago', h: '{count}h ago', d: '{count}d ago', mo: '{count}mo ago', y: '{count}y ago' },
    in: { m: 'in {count}m', h: 'in {count}h', d: 'in {count}d', mo: 'in {count}mo', y: 'in {count}y' },
    short: { m: '{count}m', h: '{count}h', d: '{count}d', mo: '{count}mo', y: '{count}y' },
  },
  /** A UTC day as HEY writes it: "29 Nov 2026", "29 Nov". */
  /* A code week's title (`codeWeekTitleIn`, `ship-phrase.ts`): the running week and a finished one, with its commit count. */
  codeWeek: {
    running: 'Code changes this week (since Mon {date})',
    range: 'Code changes, week of {first} – {last}',
    commits: '{count} {count, plural, one {commit} other {commits}}',
    commitsAtLeast: 'at least {count} {count, plural, one {commit} other {commits}}',
    withCount: '{title} · {commits}',
  },
  date: {
    dayMonth: '{day} {month}',
    dayMonthYear: '{day} {month} {year}',
    month: { jan: 'Jan', feb: 'Feb', mar: 'Mar', apr: 'Apr', may: 'May', jun: 'Jun', jul: 'Jul', aug: 'Aug', sep: 'Sep', oct: 'Oct', nov: 'Nov', dec: 'Dec' },
  },
  /** How old HEY's record of a project's building is (`@hey/scoring/record-age-words`, UI rule 4 A 2026-12-14). */
  recordAge: {
    span: {
      underDay: 'under a day',
      days: '{count, plural, one {# day} other {# days}}',
      months: '{count, plural, one {# month} other {# months}}',
      years: '{count, plural, one {# year} other {# years}}',
    },
    shortSpan: { underDay: '<1d', days: '{count}d', months: '{count}mo', years: '{count}y' },
    compact: '{span} of record',
    short: '{span} record',
    line: 'First counted ship {day} · {compact}',
    lineWithWeeks: 'First counted ship {day} · {compact} · counted ships in {weeks, plural, one {# week} other {# weeks}}',
    withheld: { ...RECORD_AGE_WITHHELD_WORDS },
  },
  /** The copy and explorer controls beside a contract address. */
  contract: { ...CONTRACT_ADDRESS_WORDS },
  /** A measured market move's words for a screen reader, and a stale reading's age. */
  marketChange: {
    window: marketWindow,
    overDays: 'over {count, plural, one {# day} other {# days}}',
    overWindow: 'over {window}',
    unchanged: 'unchanged {window}',
    up: 'up {value} percent {window}',
    down: 'down {value} percent {window}',
    upMore: 'up more than {value} percent {window}',
    downMore: 'down more than {value} percent {window}',
    staleReading: '{sentence}, reading {age} old',
    notReported: '{window} change not reported',
    notReportedSinceEvent: 'change since the event not reported',
    old: '· {age} old',
  },
};
