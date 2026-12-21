/**
 * State words in the reader's language (multi-language phase 1, founder 2026-12-19).
 *
 * The chips (`status.tsx`, `relative-time.tsx`, `market-change.tsx`, `token-identity.tsx`) read their words through
 * next-intl, keyed by the state's code — `activity.SHIPPING.label`, `market.LOW_LIQUIDITY`, `verification.notChecked` —
 * never by translating an English sentence. The English lives where it always lived: the scoring word modules, which
 * also feed the API, the SDK, the MCP and Telegram and stay English (machine rule 10), and this file, for the words
 * `@hey/ui` owns (the market help sentences, the relative-age units, the window phrases). The web app's English
 * catalogue (`packages/ui/src/messages/states.ts`, `statesClient.ts`) imports both, never a copy.
 *
 * Pure: no React, no next-intl, so the catalogue can import it. The functions taking a translator (`…In`) are the one
 * place a code becomes a key; each one returns, through the English catalogue, exactly the English the plain function
 * beside it returns (`apps/web/src/i18n/states-coverage.test.ts` holds them equal).
 *
 * Two namespaces: `statesClient` holds every word a chip draws that a `'use client'` tree can render (the activity chip
 * sits in the preview and the hooks directory, the card in the BN254 list), so it travels to the browser; `states`
 * holds the long sentences only server components draw (the market chip's title, the reason sentences).
 */
import { activityChipWords, activityPresentation, ACTIVITY_NOT_MEASURED_HEAD, type UnknownActivityReason } from '@hey/scoring/activity-words';
import {
  isLaunchPoolReason,
  isUnconfirmedMarketReason,
  LAUNCH_POOL_ONLY_LABEL,
  NOT_FUNGIBLE_LABEL,
  READING_NOT_CURRENT_LABEL,
  READINGS_NOT_CONFIRMED_LABEL,
  TOKEN_MARKET_LABELS,
  tokenMarketStatusLabel,
  type UnconfirmedMarketReason,
} from '@hey/scoring/market-status-words';
import { recordAgeDays } from '@hey/scoring/record-age-words';
import {
  ENTRY_EVIDENCE_KIND_WORDS,
  SHIP_VERIFICATION_WORDS,
  TOKEN_NOT_CHECKED_WORDS,
  TOKEN_NOT_CONFIRMED_LABEL,
  tokenCheckNotRun,
  tokenVerificationLabelFor,
} from '@hey/scoring/verification-words';
import type { TokenMarketStatusValue as StoredTokenMarketStatus } from '@hey/scoring/token-market';

import { formatEventType, isVerifiedContractShip, relativeTimeParts, SHIP_EVENT_TYPE_LABELS, type RelativeTimeParts } from './format';

/** A next-intl translator over one namespace, as the chips call it (the app's typed keys are held by `states-coverage.test.ts`). */
export type StatesTranslator = (key: string, values?: Record<string, string | number>) => string;

/* ------------------------------------------------------------------------ */
/* English that `@hey/ui` owns (moved here from status.tsx and               */
/* market-change.tsx, word for word, so the catalogue can import it).        */
/* ------------------------------------------------------------------------ */

/**
 * What the badge means, in one sentence: the badge's title, the glossary, the card's Term and /radar read it. It names
 * the measure the rule uses, the token's valuation against the high HEY tracked (2026-10-28 simplicity study, CON-19:
 * it said "Market attention declined").
 */
export const STILL_BUILDING_HELP = 'Kept shipping while its token’s valuation fell well below the high HEY tracked.';
export const STILL_BUILDING_LABEL = 'Still Building';

/** The chip's own word for a project with no tracked token: no status HEY stores. */
export const NO_TOKEN_TRACKED_LABEL = 'No token tracked';

/** The market chip's title, keyed by status (and the chip-only TOKEN_NOT_LAUNCHED) or by the label a reason chose. */
export const TOKEN_MARKET_HELP = {
  /*
   * Which volume decided it, in words (2026-11-09 data-trust audit, lane E issue 3): the classifier takes the larger of
   * the reading's own 24h volume and HEY's record of on-chain trades from within a day of that reading, so "traded in
   * the last 24 hours" sat beside "24h volume $0" on 53 tokens whose reading carried none.
   */
  ACTIVE_MARKET: 'The tracked token has liquidity, and trading volume was read for it within a day of its newest market reading — in that reading, or in HEY’s record of on-chain trades.',
  LOW_LIQUIDITY: 'The tracked token has a small pool. Trades move the price a lot.',
  NO_LIQUIDITY: 'HEY found no meaningful liquidity for the tracked token.',
  TRADING_INACTIVE: 'The tracked token has liquidity, but no trading volume was read for it within a day of its newest market reading.',
  LIQUIDITY_REMOVED: 'HEY recorded meaningful liquidity earlier; it is no longer there. A fact HEY observed, not a verdict on why.',
  MARKET_ABANDONED: 'HEY recorded a market earlier and has not been able to read one for weeks.',
  INSUFFICIENT_DATA: 'HEY has not read enough market data to describe this token.',
  TOKEN_NOT_LAUNCHED: 'HEY tracks no token for this project.',
  /* An active market that is only a launch pool (2026-10-02, outsider audit). */
  launchPoolOnly:
    'The only pool HEY reads is the one the token launched in: its "liquidity" is the token’s own supply at its last price, not depth. HEY does not measure a Discovery Gap, Under the Radar or Still Building on it.',
  /* Two reasons that name what the token or reading is (2026-10-03, full audit). */
  notFungible:
    'The tracked token reads 0 decimals: an NFT collection or another token that is not fungible. A marketplace sale of it is not a fungible market, so HEY shows no valuation and measures no Discovery Gap, Under the Radar or Still Building on it.',
  readingNotCurrent: 'HEY’s newest reading of this market is more than 36 hours old, so whether it traded in the last day is not known. The figures shown are that reading’s, with its date.',
  /* A traded market on a depth reading over a week old (2026-10-16, ruling #139). */
  liquidityNotCurrent:
    'The token traded in the last day, but HEY’s newest reading of its pool’s liquidity is more than 7 days old. How deep the market is now is not known, so HEY does not call it an active market.',
  /* A token no evaluation stamped (2026-11-30, state-machine words). */
  notClassified: 'HEY has not classified this token’s market yet, so no market status is claimed. It is not a reading of an empty or thin market.',
} as const satisfies Readonly<Record<StoredTokenMarketStatus | 'TOKEN_NOT_LAUNCHED', string>> & Readonly<Record<string, string>>;
export type TokenMarketHelpKey = keyof typeof TOKEN_MARKET_HELP;

/*
 * Reasons whose sentence is more exact than the status's (2026-09-25): the status alone said "has liquidity and traded"
 * over a reading of $1, because the market was in another pool the page did not name. Keyed by the scoring package's
 * list, so the summary's "Readings not confirmed" rule and these sentences cannot drift.
 */
export const TOKEN_MARKET_REASON_HELP: Readonly<Record<UnconfirmedMarketReason, string>> = {
  liquidity_in_another_pool:
    'The pool the latest reading follows is nearly empty, but another pool HEY read in the last day holds liquidity. The figures shown are the latest reading’s own pool.',
  pool_readings_disagree:
    'HEY’s readings disagree: the latest follows a nearly empty pool, while another pool held liquidity within the week. HEY claims neither a live market nor a drain until a fresh reading settles it.',
  launch_pool_volume_unknown: 'A launch pool still holding the token’s own supply, and no reading reports its volume. Whether it trades is unknown, not zero.',
  readings_implausible:
    'The latest reading reports a large pool, but almost nothing traded in it and HEY’s own chain index does not find that liquidity. HEY does not show a figure it cannot believe, and claims neither a live market nor a drain.',
  volume_unknown:
    'The pool holds liquidity, but no reading from the last 36 hours reports its 24 h volume. Whether it trades is unknown, not zero, so HEY does not call it an active market.',
  liquidity_not_current: TOKEN_MARKET_HELP.liquidityNotCurrent,
  liquidity_quote_side_thin:
    'The pool’s reported liquidity is almost all the token itself, valued at its own price: HEY’s chain index finds the other side of its pools worth less than a ten-thousandth of the token’s valuation. HEY does not show that figure as liquidity and does not call it an active market.',
  removal_unconfirmed:
    'The latest reading finds almost no liquidity, but HEY has not measured a drain: the pool that held the market has not been read empty on two days, or a later reading still found it. HEY claims neither a live market nor a removal until it has.',
};

/** Where a launch stands (Market Lens, 2026-09-12): plain words for the page. */
export const LAUNCH_STAGE_LABEL: Record<'CURVE' | 'GRADUATED' | 'DEX', string> = {
  CURVE: 'On the launch curve',
  GRADUATED: 'Graduated from its launch curve',
  DEX: 'Trading in a DEX pool',
};

/** A market move's window as a spoken phrase, keyed by the window code the chart passes ('24h', '7D', 'since event' …). */
export const MARKET_WINDOW_WORDS: Readonly<Record<string, string>> = {
  '24h': 'over 24 hours',
  '1D': 'over the day',
  '7D': 'over 7 days',
  '30D': 'over 30 days',
  '90D': 'over 90 days',
  '1Y': 'over 1 year',
  All: 'over all recorded history',
  'since event': 'since the event',
  // A level after an event against the level before it (2026-10-09 audit AOP-08): not a move over any fixed span.
  'vs before': 'against the days before',
};

/** The catalogue's key for each window code (a key holds no space or dot). */
export const MARKET_WINDOW_KEYS: Readonly<Record<string, string>> = {
  '24h': 'h24',
  '1D': 'd1',
  '7D': 'd7',
  '30D': 'd30',
  '90D': 'd90',
  '1Y': 'y1',
  All: 'all',
  'since event': 'sinceEvent',
  'vs before': 'vsBefore',
};

/** The copy and explorer controls beside a contract address (`ContractAddress`). */
export const CONTRACT_ADDRESS_WORDS = {
  copyLabel: 'Copy contract address',
  copiedLabel: 'Contract address copied',
  copyTitle: 'Copy full address',
  copiedTitle: 'Copied',
  openLabel: 'Open contract in explorer',
  openTitle: 'Open in explorer',
  copiedAnnouncement: 'Copied full contract address',
} as const;

/** Month abbreviations as HEY writes a UTC day ("29 Nov 2026"), keyed by the month's index. */
export const MONTH_ABBREVIATIONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
export const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] as const;

/* ------------------------------------------------------------------------ */
/* Codes to keys.                                                            */
/* ------------------------------------------------------------------------ */

const ACTIVITY_CODES = ['SHIPPING', 'ACTIVE', 'QUIET', 'DORMANT', 'RESUMED', 'UNKNOWN'] as const;
const isActivityCode = (value: string): value is (typeof ACTIVITY_CODES)[number] => (ACTIVITY_CODES as readonly string[]).includes(value);

/**
 * The activity chip's words: the head, the reason line a "Not measured" label carries, and the title.
 *
 * `answer` (the Research Summary's sentence, or a not-tracked reason) is text composed in the domain or by the caller:
 * it stays as written, and only its "Not measured" head is read by key.
 */
export function activityWordsIn(
  t: StatesTranslator,
  status: string,
  reason: UnknownActivityReason | null,
  answer?: string,
): { head: string; reasonLine?: string; help: string } {
  const base = status === 'UNKNOWN' && reason ? `unknownReason.${reason}` : `activity.${isActivityCode(status) ? status : 'UNKNOWN'}`;
  const help = t(`${base}.help`);
  if (answer !== undefined) {
    const words = activityChipWords(answer);
    const head = words.reason !== undefined || words.head === ACTIVITY_NOT_MEASURED_HEAD ? t('notMeasured') : words.head;
    return words.reason !== undefined ? { head, reasonLine: words.reason, help } : { head, help };
  }
  const english = activityChipWords(activityPresentation(status, reason).label);
  if (english.reason === undefined) return { head: t(`${base}.label`), help };
  return { head: t('notMeasured'), reasonLine: t(`${base}.line`), help };
}

/** The single-line activity label ("Shipping", "Not measured — no builder source linked") in the reader's words. */
export function activityLabelIn(t: StatesTranslator, status: string, reason?: UnknownActivityReason | null): string {
  const base = status === 'UNKNOWN' && reason ? `unknownReason.${reason}` : `activity.${isActivityCode(status) ? status : 'UNKNOWN'}`;
  return t(`${base}.label`);
}

/** The plain status word (UNKNOWN is the head, "Not measured"), as `activityStatusLabel` gives it in English. */
export function activityStatusLabelIn(t: StatesTranslator, status: string): string {
  const code = isActivityCode(status) ? status : 'UNKNOWN';
  return activityChipWords(activityPresentation(code).label).reason !== undefined ? t('notMeasured') : t(`activity.${code}.label`);
}

/** The market label's key, read from the scoring package's one label rule (`tokenMarketStatusLabel`), never restated. */
const SPECIAL_MARKET_LABEL_KEYS: Readonly<Record<string, string>> = {
  [NOT_FUNGIBLE_LABEL]: 'notFungible',
  [READING_NOT_CURRENT_LABEL]: 'readingNotCurrent',
  [READINGS_NOT_CONFIRMED_LABEL]: 'readingsNotConfirmed',
  [LAUNCH_POOL_ONLY_LABEL]: 'launchPoolOnly',
};

export type MarketWordKeys = { labelKey: string; helpKey: string; classified: boolean };

/**
 * The market chip's keys: the label under `statesClient.market`, the title under `states.market.help` or
 * `states.market.reasonHelp`. The same choices `TokenMarketChip` made in English since 2026-10-28.
 */
export function marketWordKeys(status: string, reason?: string | null, classified?: boolean | null): MarketWordKeys {
  if (status === 'TOKEN_NOT_LAUNCHED') return { labelKey: 'TOKEN_NOT_LAUNCHED', helpKey: 'help.TOKEN_NOT_LAUNCHED', classified: true };
  if (classified === false || !Object.hasOwn(TOKEN_MARKET_LABELS, status)) return { labelKey: 'notClassifiedYet', helpKey: 'help.notClassified', classified: false };
  const stored = status as StoredTokenMarketStatus;
  const label = tokenMarketStatusLabel(stored, reason);
  const labelKey = SPECIAL_MARKET_LABEL_KEYS[label] ?? stored;
  if (stored === 'INSUFFICIENT_DATA' && isUnconfirmedMarketReason(reason)) return { labelKey, helpKey: `reasonHelp.${reason}`, classified: true };
  const helpKey =
    reason === 'not_a_fungible_token'
      ? 'notFungible'
      : reason === 'reading_not_current'
        ? 'readingNotCurrent'
        : reason === 'liquidity_not_current'
          ? 'liquidityNotCurrent'
          : stored === 'ACTIVE_MARKET' && isLaunchPoolReason(reason)
            ? 'launchPoolOnly'
            : stored;
  return { labelKey, helpKey: `help.${helpKey}`, classified: true };
}

/** The market label in the reader's words: `tokenMarketLabel`'s rule, read by key (`statesClient`). */
export function tokenMarketLabelIn(t: StatesTranslator, status: string, reason?: string | null, classified?: boolean | null): string {
  return t(`market.${marketWordKeys(status, reason, classified).labelKey}`);
}

/** The market chip's title in the reader's words (`states`). */
export function tokenMarketChipHelpIn(t: StatesTranslator, status: string, reason?: string | null, classified?: boolean | null): string {
  return t(`market.${marketWordKeys(status, reason, classified).helpKey}`);
}

/** `tokenMarketHelp`'s rule (an exact reason sentence wins) in the reader's words (`states`). */
export function tokenMarketHelpIn(t: StatesTranslator, status: string, reason?: string | null, classified?: boolean | null): string {
  if (classified === false) return t('market.help.notClassified');
  if (reason && Object.hasOwn(TOKEN_MARKET_REASON_HELP, reason)) return t(`market.reasonHelp.${reason}`);
  return tokenMarketChipHelpIn(t, status, reason);
}

const VERIFICATION_CODES = ['VERIFIED', 'UNVERIFIED', 'MISMATCH'] as const;
const verificationCode = (value: string | null | undefined): (typeof VERIFICATION_CODES)[number] =>
  (VERIFICATION_CODES as readonly string[]).includes(value ?? '') ? (value as (typeof VERIFICATION_CODES)[number]) : 'UNVERIFIED';

/**
 * The token check's label key: with a reason, the scoring package's `tokenVerificationLabelFor` decides (a check that
 * never ran, a site that names the contract and does not tie it); without one, the verification's own label.
 */
function verificationLabelKey(verification: string, reason?: string | null): string {
  if (!reason) return `verification.${verificationCode(verification)}.label`;
  const english = tokenVerificationLabelFor(verification, reason);
  if (english === TOKEN_NOT_CHECKED_WORDS.label) return 'verification.notChecked.label';
  if (english === TOKEN_NOT_CONFIRMED_LABEL) return 'verification.notConfirmed';
  return `verification.${verificationCode(verification)}.label`;
}

/** `tokenVerificationLabel` in the reader's words. */
export function tokenVerificationLabelIn(t: StatesTranslator, verification: string, reason?: string | null): string {
  return t(verificationLabelKey(verification, reason));
}

/** `tokenVerificationHelp` in the reader's words: "Not checked yet" has its own sentence. */
export function tokenVerificationHelpIn(t: StatesTranslator, verification: string, reason?: string | null): string {
  if (reason && tokenCheckNotRun(verification, reason)) return t('verification.notChecked.help');
  return t(`verification.${verificationCode(verification)}.help`);
}

/* ------------------------------------------------------------------------ */
/* Ages and days.                                                            */
/* ------------------------------------------------------------------------ */

/** A relative age's parts in the reader's words (`formatRelativeTime`'s English through the catalogue). */
export function relativeWordsIn(t: StatesTranslator, parts: RelativeTimeParts): string {
  switch (parts.kind) {
    case 'justNow':
      return t('relative.justNow');
    case 'today':
      return t('relative.today');
    case 'yesterday':
      return t('relative.yesterday');
    case 'inMoment':
      return t('relative.inMoment');
    case 'ago':
      return t(`relative.ago.${parts.unit}`, { count: parts.count });
    case 'in':
      return t(`relative.in.${parts.unit}`, { count: parts.count });
  }
}

/** `formatRelativeTime` in the reader's words: "2d ago", "today", "in 5d". */
export function relativeTimeIn(t: StatesTranslator, date: Date, now: Date = new Date()): string {
  return relativeWordsIn(t, relativeTimeParts(date, now));
}

/** `formatAgeShort` in the reader's words: "5m", "3d", "0d" for today. */
export function ageShortIn(t: StatesTranslator, date: Date, now: Date = new Date()): string {
  const parts = relativeTimeParts(date, now);
  switch (parts.kind) {
    case 'justNow':
      return t('relative.short.m', { count: 0 });
    case 'today':
      return t('relative.short.d', { count: 0 });
    case 'yesterday':
      return t('relative.short.d', { count: 1 });
    case 'ago':
      return t(`relative.short.${parts.unit}`, { count: parts.count });
    default:
      return relativeWordsIn(t, parts);
  }
}

/**
 * A ship's kind and backing in the reader's words (2026-12-20, the homepage's ship rows and Shipping now tiles). The kind
 * is keyed by the stored event type, or `CONTRACT_SOURCE_PUBLISHED` for a verified-contract ship (`shipKindLabel`'s own
 * rule); a type this build has no word for keeps `formatEventType`'s English, never a key path.
 */
/** How a folded timeline run counts toward activity: once (hbm-v23's release day, hbm-v28's deploy run). Phase 2, 2026-12-21. */
export const TIMELINE_RUN_COUNTED_EN: Record<'release_burst' | 'deploy_run', string> = {
  release_burst: 'Counts as one release day',
  deploy_run: 'Counts as one deployment',
};

/**
 * A ship that is the whole project's, not one chain's (Phase 2, 2026-12-21; `shipScopeOf` in `@hey/domain`): a release,
 * a code week or a feed entry. Beside a chain mark it says the mark is the list the project is on, never where the release
 * was made (the Fynd / propeller-heads/tycho case). Display only.
 */
export const SHIP_PROJECT_WIDE_WORDS = {
  label: 'Project-wide',
  help: 'Not specific to one chain: a release, code change or entry of the project itself. A chain mark beside it names the list the project is on, not where this shipped. It counts once.',
} as const;

export const CONTRACT_SOURCE_KIND = 'CONTRACT_SOURCE_PUBLISHED';

export function shipKindCode(ship: { eventType: string; sourceKind?: string | null | undefined }): string {
  return isVerifiedContractShip(ship) ? CONTRACT_SOURCE_KIND : ship.eventType;
}

/** `shipKindLabel` in the reader's words, from `shipKindCode`. Namespace `states`. */
export function shipKindIn(t: StatesTranslator, code: string): string {
  return code === CONTRACT_SOURCE_KIND || Object.hasOwn(SHIP_EVENT_TYPE_LABELS, code) ? t(`ship.kind.${code}`) : formatEventType(code);
}

/** `formatVerification` in the reader's words. Namespace `states`. */
export function shipVerificationIn(t: StatesTranslator, status: string): string {
  return Object.hasOwn(SHIP_VERIFICATION_WORDS, status) ? t(`shipVerification.${status}`) : t('ship.notChecked');
}

/**
 * `formatEntryEvidence` in the reader's words: "Links a commit and a release", "Project’s own word", undefined with no
 * reading. English joins the phrases as `entryEvidenceWords` does; another language with its own list words
 * (`Intl.ListFormat`). Namespace `states`.
 */
export function entryEvidenceIn(
  t: StatesTranslator,
  locale: string,
  entryLinks: { links: readonly { kind: string }[] } | null | undefined,
): { label: string; help: string } | undefined {
  if (!entryLinks) return undefined;
  const kinds = entryLinks.links.map((link) => link.kind);
  const known = (Object.keys(ENTRY_EVIDENCE_KIND_WORDS) as (keyof typeof ENTRY_EVIDENCE_KIND_WORDS)[]).filter((kind) => kinds.includes(kind));
  if (known.length === 0) return kinds.length === 0 ? { label: t('ship.entry.ownWord'), help: t('ship.entry.ownWordHelp') } : undefined;
  const phrases = known.map((kind) => t(`ship.entry.kind.${kind}`));
  const list =
    locale === 'en'
      ? phrases.length === 1
        ? phrases[0]!
        : `${phrases.slice(0, -1).join(', ')} and ${phrases.at(-1)!}`
      : new Intl.ListFormat(locale, { type: 'conjunction' }).format(phrases);
  return { label: t('ship.entry.links', { list }), help: t('ship.entry.linksHelp') };
}

/** A UTC day as HEY writes it ("29 Nov 2026", or "29 Nov" without the year), in the reader's order and month words. */
export function utcDayIn(t: StatesTranslator, at: Date, withYear = true): string {
  const month = t(`date.month.${MONTH_KEYS[at.getUTCMonth()]!}`);
  const day = at.getUTCDate();
  return withYear ? t('date.dayMonthYear', { day, month, year: at.getUTCFullYear() }) : t('date.dayMonth', { day, month });
}

const RUNNING_WEEK = /^Code changes this week \(since Mon (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\)(.*)$/s;
const FINISHED_WEEK = /^Code changes, week of (\d{4}-\d{2}-\d{2}) – (\d{4}-\d{2}-\d{2})(.*)$/s;
const COMMIT_COUNT = /^ · (at least )?(\d+) commits?$/;
const MONTH_WORDS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/**
 * A code week's title in the reader's words (2026-12-21): "Code changes this week (since Mon 14 Dec)" and "Code changes,
 * week of 2026-12-07 – 2026-12-13 · 12 commits" are the domain's English (`codeWeekTitle`, `runningWeekTitle`); this
 * reads them back and words them from `statesClient.codeWeek`. Any other title, or a tail it does not know, is returned
 * unchanged, so English stays byte for byte what the domain wrote.
 */
export function codeWeekTitleIn(t: StatesTranslator, title: string): string {
  let head: string;
  let rest: string;
  const running = RUNNING_WEEK.exec(title);
  const finished = running ? null : FINISHED_WEEK.exec(title);
  if (running) {
    const month = MONTH_WORDS_EN.indexOf(running[2] as (typeof MONTH_WORDS_EN)[number]);
    head = t('codeWeek.running', { date: utcDayIn(t, new Date(Date.UTC(2000, month, Number(running[1]))), false) });
    rest = running[3] ?? '';
  } else if (finished) {
    head = t('codeWeek.range', { first: finished[1]!, last: finished[2]! });
    rest = finished[3] ?? '';
  } else {
    return title;
  }
  if (rest === '') return head;
  const count = COMMIT_COUNT.exec(rest);
  if (!count) return title;
  const commits = t(count[1] ? 'codeWeek.commitsAtLeast' : 'codeWeek.commits', { count: Number(count[2]) });
  return t('codeWeek.withCount', { title: head, commits });
}

/** The record-age span's unit and count, on `recordAgeSpan`'s thresholds (held equal by `states-coverage.test.ts`). */
function recordSpanParts(days: number): { unit: 'underDay' | 'days' | 'months' | 'years'; count: number } {
  if (days < 1) return { unit: 'underDay', count: 0 };
  if (days < 60) return { unit: 'days', count: days };
  if (days < 730) return { unit: 'months', count: Math.floor(days / 30.4375) };
  return { unit: 'years', count: Math.floor(days / 365.25) };
}

/** `recordAgeWords` (`@hey/scoring/record-age-words`) in the reader's words: the same fields, the same English. */
export function recordAgeIn(
  t: StatesTranslator,
  input: { startedAt: Date; now: Date; weeks?: number | undefined },
): { day: string; days: number; compact: string; short: string; line: string } {
  const days = recordAgeDays(input.startedAt, input.now);
  const day = utcDayIn(t, input.startedAt);
  const span = recordSpanParts(days);
  const compact = t('recordAge.compact', { span: t(`recordAge.span.${span.unit}`, { count: span.count }) });
  const short = t('recordAge.short', { span: t(`recordAge.shortSpan.${span.unit}`, { count: span.count }) });
  const line =
    input.weeks !== undefined && input.weeks > 0
      ? t('recordAge.lineWithWeeks', { day, compact, weeks: input.weeks })
      : t('recordAge.line', { day, compact });
  return { day, days, compact, short, line };
}
