import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  CircleHelp,
  Clock3,
  Flame,
  Hammer,
  PackageCheck,
  PauseCircle,
  RefreshCcw,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import {
  ACTIVITY_NOT_MEASURABLE,
  ACTIVITY_STATUS_WORDS,
  activityPresentation,
  activityStatusLabel,
  NO_BUILDER_SIGNAL,
  unknownActivityReason,
  type ActivityStatusWordsKey,
  type UnknownActivityReason,
} from '@hey/scoring/activity-words';
import {
  isLaunchPoolReason,
  isUnconfirmedMarketReason,
  LAUNCH_POOL_ONLY_LABEL,
  NOT_CLASSIFIED_YET_LABEL,
  NOT_FUNGIBLE_LABEL,
  READING_NOT_CURRENT_LABEL,
  READINGS_NOT_CONFIRMED_LABEL,
  TOKEN_MARKET_LABELS,
  tokenMarketStatusLabel,
} from '@hey/scoring/market-status-words';
import { RESEARCH_LEVEL_WORDS, researchLevelWordsFor } from '@hey/scoring/research-level-words';
import { TOKEN_VERIFICATION_WORDS, tokenVerificationHelpFor, tokenVerificationLabelFor } from '@hey/scoring/verification-words';

import type { TokenMarketStatusValue as StoredTokenMarketStatus } from '@hey/scoring';

import { cn } from './cn';
import {
  activityLabelIn,
  activityStatusLabelIn,
  activityWordsIn,
  ageShortIn,
  codeWeekTitleIn,
  LAUNCH_STAGE_LABEL,
  NO_TOKEN_TRACKED_LABEL,
  recordAgeIn,
  relativeTimeIn,
  STILL_BUILDING_HELP,
  TOKEN_MARKET_HELP,
  TOKEN_MARKET_REASON_HELP,
  tokenMarketChipHelpIn,
  tokenMarketHelpIn,
  tokenMarketLabelIn,
  tokenVerificationHelpIn,
  tokenVerificationLabelIn,
  utcDayIn,
  type StatesTranslator,
} from './state-words';

/**
 * The chips' translators (multi-language phase 1, 2026-12-19). `statesClient` holds every word a chip draws that a
 * `'use client'` tree can render, so it reaches the browser; `states` holds the long titles only server components
 * draw. The app's typed keys are held by `apps/web/src/i18n/states-coverage.test.ts`, so the cast loses no check.
 */
const useStatesClient = (): StatesTranslator => useTranslations('statesClient') as unknown as StatesTranslator;
const useStatesServer = (): StatesTranslator => useTranslations('states') as unknown as StatesTranslator;

/**
 * Every state word a chip prints, in the reader's language, for a component that composes its own line from them (the
 * card, the list row, the preview). A hook: a non-async server component or a client component calls it; an async
 * server component builds the same functions over `getTranslations('statesClient')` with `stateWordsWith`.
 */
export function stateWordsWith(t: StatesTranslator) {
  return {
    /** `activityLabel`: the plain status word. */
    activityLabel: (status: string) => activityStatusLabelIn(t, status),
    /** The single-line label with its reason: "Not measured — no builder source linked". */
    activityLine: (status: string, reason?: UnknownActivityReason | null) => activityLabelIn(t, status, reason),
    tokenMarketLabel: (status: string, reason?: string | null, classified?: boolean | null) => tokenMarketLabelIn(t, status, reason, classified),
    tokenVerificationLabel: (verification: string, reason?: string | null) => tokenVerificationLabelIn(t, verification, reason),
    tokenVerificationHelp: (verification: string, reason?: string | null) => tokenVerificationHelpIn(t, verification, reason),
    relativeTime: (date: Date, now?: Date) => relativeTimeIn(t, date, now),
    ageShort: (date: Date, now?: Date) => ageShortIn(t, date, now),
    utcDay: (date: Date, withYear?: boolean) => utcDayIn(t, date, withYear),
    /** A code week's title ("Code changes this week (since Mon 14 Dec)") in the reader's words; other titles unchanged. */
    codeWeekTitle: (title: string) => codeWeekTitleIn(t, title),
    recordAge: (input: { startedAt: Date; now: Date; weeks?: number | undefined }) => recordAgeIn(t, input),
    stillBuilding: { label: t('stillBuilding.label'), help: t('stillBuilding.help') },
  };
}

export function useStateWords() {
  return stateWordsWith(useStatesClient());
}

/** The market chip's long titles (`states`), for a server component: `tokenMarketHelp` in the reader's words. */
export function useMarketHelpWords() {
  const t = useStatesServer();
  return { tokenMarketHelp: (status: string, reason?: string | null, classified?: boolean | null) => tokenMarketHelpIn(t, status, reason, classified) };
}

/**
 * Activity status (UI/UX V4 sections 31, 13).
 *
 * Status outranks every number in the interface, so this is the most prominent
 * signal on a card. Each status carries a text label as well as a colour and a
 * vector icon: status is never communicated by colour alone, and never by emoji
 * — HEY authors zero emoji in production UI (section 12).
 *
 * UNKNOWN is deliberately neutral grey. Red is reserved for real errors, and
 * "HEY has not researched this yet" is a gap in HEY's knowledge, not a fault of
 * the project.
 */
export type ActivityStatusValue = ActivityStatusWordsKey;

/*
 * One guard per status union (2026-10-24 full audit, frontend-8). The unions are the scoring
 * package's own (the words tables are keyed by them, and `lib/status-unions.test.ts` holds them to
 * `@hey/db`'s enums), so a string from a row or a payload is checked once here instead of cast at
 * every call site — a cast let a bad value through to a chip that then silently read UNKNOWN.
 */
const hasKey = (table: object, value: string | null | undefined): value is string =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(table, value);

/** A stored activity status, or UNKNOWN for anything else — what the chip falls back to anyway. */
export function asActivityStatus(value: string | null | undefined): ActivityStatusValue {
  return hasKey(ACTIVITY_STATUS_WORDS, value) ? (value as ActivityStatusValue) : 'UNKNOWN';
}

/** The stored activity statuses in the enum's order (`@hey/db` ACTIVITY_STATUSES, held by `lib/status-unions.test.ts`). */
export const ACTIVITY_STATUS_VALUES = Object.keys(ACTIVITY_STATUS_WORDS) as readonly ActivityStatusValue[];

/**
 * The colour token of an activity status, for a mark drawn in SVG or a style attribute (2026-10-24 full
 * audit, frontend-9: the same six-entry table was typed in the scatter, the map and the admin site page).
 * Anything that is not a stored status is UNKNOWN's grey, as the chip reads it.
 */
export function statusColorVar(status: string | null | undefined): string {
  return `var(--color-status-${asActivityStatus(status).toLowerCase()})`;
}

/**
 * "Building now": shipping, active or resumed — the statuses a share post leads with and the Mini App
 * accents. The project page's badge offer (`badgeOffered`) excludes RESUMED under ruling O3 b; whether
 * a resumed Verified Builder is offered the badge is open for the founder (2026-10-24 full audit).
 */
export const BUILDING_NOW_STATUSES: ReadonlySet<ActivityStatusValue> = new Set<ActivityStatusValue>(['SHIPPING', 'ACTIVE', 'RESUMED']);

export const isBuildingNowStatus = (status: string | null | undefined): boolean => BUILDING_NOW_STATUSES.has(asActivityStatus(status));

/*
 * The words come from `@hey/scoring/activity-words` (2026-10-01): the one
 * table the chip, the Research Summary and the API read, so a project's
 * status reads the same on the page and in an agent's answer. This file adds
 * the icon and the colours.
 */
const STATUS_STYLE: Record<ActivityStatusValue, { Icon: LucideIcon; text: string; surface: string }> = {
  SHIPPING: { Icon: PackageCheck, text: 'text-status-shipping', surface: 'bg-status-shipping-bg text-status-shipping' },
  ACTIVE: { Icon: Activity, text: 'text-status-active', surface: 'bg-status-active-bg text-status-active' },
  QUIET: { Icon: Clock3, text: 'text-status-quiet', surface: 'bg-status-quiet-bg text-status-quiet' },
  DORMANT: { Icon: PauseCircle, text: 'text-status-dormant', surface: 'bg-status-dormant-bg text-status-dormant' },
  RESUMED: { Icon: RefreshCcw, text: 'text-status-resumed', surface: 'bg-status-resumed-bg text-status-resumed' },
  UNKNOWN: { Icon: CircleHelp, text: 'text-status-unknown', surface: 'bg-status-unknown-bg text-status-unknown' },
};

export { ACTIVITY_NOT_MEASURABLE, activityPresentation, NO_BUILDER_SIGNAL, unknownActivityReason, type UnknownActivityReason };

/**
 * Whether a project reads "No builder signal yet" (2026-09-25): UNKNOWN,
 * no source HEY can read building from, *and* no ship on record. A project
 * whose page says "Last ship 1mo ago" has had a builder signal — a
 * deployment, a release read from somewhere else — and the chip printed
 * beside it contradicted the line under it.
 */
export function showsNoBuilderSignal(project: {
  activityStatus: string;
  hasBuilderSource?: boolean | undefined;
  lastMeaningfulShipAt?: Date | string | null | undefined;
}): boolean {
  return unknownActivityReason(project) === 'no_builder_signal';
}

export function ActivityChip({
  status,
  variant = 'text',
  noBuilderSource = false,
  unknownReason,
  answer,
  help: helpOverride,
  size = 'default',
  className,
}: {
  status: ActivityStatusValue;
  /** `surface` gives the chip its own tinted pill, for hero and card headers. */
  variant?: 'text' | 'surface';
  /**
   * `lg` (2026-11-15 Terminal critique #4): the surface pill at 17 px, for a header where building must outweigh the
   * price beside it (UI rule 4). A parameter, not a caller's class: `cn` is a plain joiner (`cn-collision.test.ts`).
   */
  size?: 'default' | 'lg';
  /** UNKNOWN with nothing to read and nothing shipped: "No builder signal yet". Superseded by `unknownReason`. */
  noBuilderSource?: boolean;
  /** Why an UNKNOWN is unknown (`unknownActivityReason`); takes precedence over `noBuilderSource`. */
  unknownReason?: UnknownActivityReason | null;
  /**
   * The human answer to print in place of the status word (2026-10-01): the
   * Research Summary's `answer` ("Quiet for 34 days"), same icon and colour.
   * The status word stays in `data-activity-status` and the title.
   */
  answer?: string | undefined;
  /**
   * The chip's title in place of the status's own help (2026-11-13, additive): for a chip that stands where HEY measures
   * no status at all (`NotTrackedChip`), whose reason is not one of the status's own. Absent, the status's help.
   */
  help?: string | undefined;
  className?: string;
}) {
  const presentation = STATUS_STYLE[status] ?? STATUS_STYLE.UNKNOWN;
  const { Icon } = presentation;
  const reason = unknownReason !== undefined ? unknownReason : noBuilderSource ? 'no_builder_signal' : null;
  // The canonical English stays in the data attributes (parity with the API); the words a reader sees are read by code.
  const { label: statusLabel } = activityPresentation(status, reason);
  const { head, reasonLine, help } = activityWordsIn(useStatesClient(), status, reason, answer);

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-sm font-medium',
        variant === 'surface'
          ? cn(size === 'lg' ? 'rounded-full px-3 py-1 text-t-heading' : 'rounded-full px-2.5 py-1 text-t-ui', presentation.surface)
          : presentation.text,
        className,
      )}
      title={helpOverride ?? help}
      // The canonical value behind the words, so every surface can be checked against the API (2026-09-25).
      data-activity-status={status}
      // The single-line words a text surface prints for the same facts ("Not measured — no builder source linked"), for parity checks.
      data-activity-label={answer ?? statusLabel}
      {...(status === 'UNKNOWN' && reason ? { 'data-unknown-reason': reason } : {})}
    >
      <Icon aria-hidden="true" size={size === 'lg' ? 18 : 15} strokeWidth={1.9} />
      {head}
      {reasonLine ? (
        // Weight sets the reason apart, never opacity (2026-10-30 phase 6): the status colours hold 4.5:1 only at full strength.
        <span className="font-normal" data-testid="activity-chip-reason">
          <span aria-hidden="true">· </span>
          {reasonLine}
        </span>
      ) : null}
    </span>
  );
}

/** The plain status word (UNKNOWN is the chip's head, "Not measured"): the scoring package's `activityStatusLabel`. */
export function activityLabel(status: ActivityStatusValue): string {
  return activityStatusLabel(status);
}

export function activityHelp(status: ActivityStatusValue): string {
  return (ACTIVITY_STATUS_WORDS[status] ?? ACTIVITY_STATUS_WORDS.UNKNOWN).help;
}

/**
 * Still Building (section 32).
 *
 * Gold Soft on Gold Dark text — a HEY intelligence signal, not a market one.
 * The wording stays factual for the same reason the colour is not green: it
 * records that building continued through a drawdown HEY tracked, and implies
 * nothing about what happens next.
 */
/**
 * What the badge means, in one sentence: the badge's title, the glossary, the card's Term and /radar read it. It names
 * the measure the rule uses, the token's valuation against the high HEY tracked (2026-10-28 simplicity study, CON-19:
 * it said "Market attention declined").
 */
export { STILL_BUILDING_HELP };

/**
 * What Under the Radar means, in one sentence: the glossary, the homepage's list link and Explore's empty state and
 * list note read it (2026-10-28 simplicity study, CON-7). The glossary said it "is not a claim that attention is low in
 * itself" while hbm-v30 holds it only at TYPICAL attention or lower, and the other copies left out the attention,
 * fresh-reading and $1,000-volume rules (hbm-v30, hbm-v31). "Counted building", never "Verified building" (2026-10-31,
 * audit L7-3; founder ruling R2): a reader meets "verified" only in "Verified Builder".
 */
export const UNDER_THE_RADAR_HELP =
  'Counted building, with at least two meaningful ships in 30 days, while the token’s market attention is typical or lower and trails that building, relative to the other projects HEY measures (a Discovery Gap above zero). Measured only on an active market HEY read in the last day, with at least $1,000 of 24-hour volume; never a launch pool. Not a list of cheap tokens, and not a buy signal.';

/**
 * What the Still Building list holds, printed above it on / and /explore, and its empty state (2026-11-03 full audit,
 * frontend F8): written in `home-filters.tsx` until then, it named the launch pool and the thin market but not hbm-v31's
 * three withholds — under $1,000 of 24-hour volume, a token HEY cannot tell from a lookalike, every builder source
 * unavailable. The one sentence beside `STILL_BUILDING_HELP`; `explain/facts/activity.ts` (`stillBuildingRuleText`)
 * states the full rule.
 */
export const STILL_BUILDING_LIST_HELP =
  'Counted ships during a market drawdown HEY itself tracked, on an active market HEY can measure: never a launch pool, a thin market or one with under $1,000 of 24-hour volume, a token HEY cannot tell from a lookalike, or a project whose builder sources all stopped answering. It describes building, not the token. Not a buy signal.';

/** Why the Still Building list can be empty: the list's own definition, then what it needs. */
export const STILL_BUILDING_EMPTY_HELP = `Still Building is strict by design. ${STILL_BUILDING_LIST_HELP} It needs both recent ships and a drawdown HEY tracked, so it is often empty.`;

/**
 * What Resumed building means, for its empty state (2026-11-03 full audit, frontend F8): the scorer's own numbers
 * (`ACTIVITY`, passed in so this module reads no config), and the one door the week's movers sit behind since R1 folded
 * This week into Ships: "This week, by project" on /ships.
 */
export function resumedBuildingHelp(rule: { resumedWithinDays: number; dormancyGapDays: number }): string {
  return `Resumed building means a project shipped again in the last ${rule.resumedWithinDays} days after ${rule.dormancyGapDays} days or more with nothing HEY observed, and HEY was reading its sources through the whole gap. It is strict by design, so it is often empty. Projects that were quiet or dormant a week ago and ship now are on Ships, under This week, by project.`;
}

export function StillBuildingBadge({ className }: { className?: string }) {
  const t = useStatesClient();
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-gold-300 bg-gold-soft px-2.5 py-1 text-xs font-medium text-gold-dark',
        className,
      )}
      data-badge="still-building"
      title={t('stillBuilding.help')}
    >
      <Hammer aria-hidden="true" size={14} strokeWidth={1.9} />
      {t('stillBuilding.label')}
    </span>
  );
}

/**
 * Research level (section 39).
 *
 * Distinct from activity status: this says how far HEY's research has gone, not
 * what the project is doing. INDEXED is neutral Ice — a verified launch HEY has
 * not studied yet is not a lesser project, only a less-studied one.
 */
export type ResearchLevelValue = 'INDEXED' | 'RESEARCHED' | 'VERIFIED_BUILDER';

/** The words are `RESEARCH_LEVEL_WORDS` (`@hey/scoring`), the table the build line and "What HEY checked" read too. */
const RESEARCH_PRESENTATION: Record<ResearchLevelValue, { label: string; className: string; help: string }> = {
  INDEXED: { ...RESEARCH_LEVEL_WORDS.INDEXED, className: 'border-hey-border bg-ice-100 text-hey-secondary' },
  RESEARCHED: { ...RESEARCH_LEVEL_WORDS.RESEARCHED, className: 'border-blue-300 bg-blue-soft text-blue-600' },
  VERIFIED_BUILDER: { ...RESEARCH_LEVEL_WORDS.VERIFIED_BUILDER, className: 'border-gold-300 bg-gold-soft text-gold-dark' },
};

export function ResearchLevelBadge({
  level,
  hasBuilderSource,
  className,
}: {
  level: ResearchLevelValue;
  /** False on a page HEY reads no builder source for: RESEARCHED is then quiet text in its own words, never a pill (PB-4). */
  hasBuilderSource?: boolean | undefined;
  className?: string;
}) {
  const t = useStatesServer();
  const presentation = RESEARCH_PRESENTATION[level] ?? RESEARCH_PRESENTATION.INDEXED;
  const known: ResearchLevelValue = Object.hasOwn(RESEARCH_PRESENTATION, level) ? level : 'INDEXED';
  const words = researchLevelWordsFor(level, hasBuilderSource);
  if (words.quiet) {
    return (
      <span className={cn('text-t-ui text-hey-secondary', className)} title={t('researchLevel.noBuilderSource.help')} data-testid="research-level-quiet">
        {t('researchLevel.noBuilderSource.label')}
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-t-meta font-medium',
        presentation.className,
        className,
      )}
      data-badge={level.toLowerCase()}
      title={t(`researchLevel.${known}.help`)}
    >
      {t(`researchLevel.${known}.label`)}
    </span>
  );
}

/** Shipping streak (section 33). Vector flame — never the emoji. */
export function ShippingStreakBadge({ weeks, className }: { weeks: number; className?: string }) {
  const t = useStatesServer();
  if (weeks <= 0) return null;

  return (
    <span className={cn('inline-flex items-center gap-1.5 text-t-ui font-medium', className)}>
      <Flame aria-hidden="true" size={14} strokeWidth={1.9} className="text-gold-dark" />
      {t('shippingStreak', { weeks })}
    </span>
  );
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border border-hey-border px-2.5 py-1 text-xs text-hey-secondary',
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------------ */
/* Token market status and token verification (2026-09-11).                  */
/*                                                                           */
/* Shown beside, never inside, activity status: a project can be shipping    */
/* while its tracked token has no liquidity, and a reader should see both    */
/* facts on the same line without one colouring the other. Neutral surfaces: */
/* these are market observations, not HEY intelligence signals.              */
/*                                                                           */
/* No green (public UX review, 2026-09-28). "Active market" and "Token       */
/* verified" wore the builder status green (#1f7a5b), so on a meme page with */
/* no builder signal the only green was the market. Green is builder state;  */
/* red and green on a market mark are direction (UI rule 13) — a market's    */
/* *state* is neither, so it is ink, and a quieter state is muted.           */
/* ------------------------------------------------------------------------ */

/** A market or token-identity state's tone: never a builder colour, never a direction colour. */
type MarketTone = 'neutral' | 'muted';

/**
 * The scoring package's market statuses plus `TOKEN_NOT_LAUNCHED`, which is no status HEY stores:
 * it is the chip's own word ("No token tracked") for a project with no tracked token.
 */
export type TokenMarketStatusValue = StoredTokenMarketStatus | 'TOKEN_NOT_LAUNCHED';

/** A stored token market status, or null for anything else (never the chip-only TOKEN_NOT_LAUNCHED). */
export function asTokenMarketStatus(value: string | null | undefined): StoredTokenMarketStatus | null {
  return hasKey(TOKEN_MARKET_LABELS, value) ? (value as StoredTokenMarketStatus) : null;
}

const TOKEN_MARKET_PRESENTATION: Record<TokenMarketStatusValue, { label: string; help: string; tone: MarketTone }> = {
  ACTIVE_MARKET: { label: TOKEN_MARKET_LABELS.ACTIVE_MARKET, help: TOKEN_MARKET_HELP.ACTIVE_MARKET, tone: 'neutral' },
  LOW_LIQUIDITY: { label: TOKEN_MARKET_LABELS.LOW_LIQUIDITY, help: TOKEN_MARKET_HELP.LOW_LIQUIDITY, tone: 'neutral' },
  NO_LIQUIDITY: { label: TOKEN_MARKET_LABELS.NO_LIQUIDITY, help: TOKEN_MARKET_HELP.NO_LIQUIDITY, tone: 'neutral' },
  TRADING_INACTIVE: { label: TOKEN_MARKET_LABELS.TRADING_INACTIVE, help: TOKEN_MARKET_HELP.TRADING_INACTIVE, tone: 'neutral' },
  LIQUIDITY_REMOVED: { label: TOKEN_MARKET_LABELS.LIQUIDITY_REMOVED, help: TOKEN_MARKET_HELP.LIQUIDITY_REMOVED, tone: 'neutral' },
  MARKET_ABANDONED: { label: TOKEN_MARKET_LABELS.MARKET_ABANDONED, help: TOKEN_MARKET_HELP.MARKET_ABANDONED, tone: 'muted' },
  INSUFFICIENT_DATA: { label: TOKEN_MARKET_LABELS.INSUFFICIENT_DATA, help: TOKEN_MARKET_HELP.INSUFFICIENT_DATA, tone: 'muted' },
  TOKEN_NOT_LAUNCHED: { label: NO_TOKEN_TRACKED_LABEL, help: TOKEN_MARKET_HELP.TOKEN_NOT_LAUNCHED, tone: 'muted' },
};

const TONE: Record<MarketTone, string> = {
  neutral: 'text-hey-ink',
  muted: 'text-hey-muted',
};

/**
 * An active market that is only a launch pool (2026-10-02, outsider audit):
 * "Launch pool only", muted, never "Active market" beside "launch pool
 * inventory, not a market". The reason is the classifier's; without it the
 * status's own label stands.
 */
export const LAUNCH_POOL_ONLY_PRESENTATION = {
  label: LAUNCH_POOL_ONLY_LABEL,
  help: TOKEN_MARKET_HELP.launchPoolOnly,
  tone: 'muted' as MarketTone,
};
/**
 * Whether a market is a launch pool that traded (`launch_pool_trading`), the
 * one launch-pool reason the classifier calls ACTIVE_MARKET. The chip, the
 * card's valuation slot and its Market Lens line read this one test
 * (2026-10-09, red team RT2-01): the card printed the pool's valuation and
 * "Liquidity" as a measured market.
 */
export const isLaunchPoolOnlyMarket = (status: string | null | undefined, reason: string | null | undefined): boolean =>
  status === 'ACTIVE_MARKET' && isLaunchPoolReason(reason);
/*
 * Two reasons that name what the token or reading is (2026-10-03, full
 * audit): an NFT collection is no fungible market, and a reading days old
 * says nothing about the last day's trading.
 */
const NOT_FUNGIBLE_PRESENTATION = {
  label: NOT_FUNGIBLE_LABEL,
  help: TOKEN_MARKET_HELP.notFungible,
  tone: 'muted' as MarketTone,
};
const READING_NOT_CURRENT_PRESENTATION = {
  label: READING_NOT_CURRENT_LABEL,
  help: TOKEN_MARKET_HELP.readingNotCurrent,
  tone: 'muted' as MarketTone,
};
/* A traded market on a depth reading over a week old (2026-10-16, ruling #139): "Readings not confirmed", never "Active market". */
const LIQUIDITY_NOT_CURRENT_PRESENTATION = {
  label: READINGS_NOT_CONFIRMED_LABEL,
  help: TOKEN_MARKET_HELP.liquidityNotCurrent,
  tone: 'muted' as MarketTone,
};
/*
 * The label is the scoring package's one rule, `tokenMarketStatusLabel` (2026-10-28 simplicity study, CON-2): this file
 * kept a literal copy that named only `liquidity_not_current` "Readings not confirmed", so the chip said "Market data
 * insufficient" beside a summary saying "Readings not confirmed". An unconfirmed reason's title is its own sentence.
 */
/*
 * A token no evaluation stamped (2026-11-30, state-machine words): one label on every surface, the scoring package's
 * `NOT_CLASSIFIED_YET_LABEL` ("Not measured — not classified yet"), as the API's `tokenMarketLabelOrNotClassified` says
 * it — never "Market data insufficient", the stored default the classifier never wrote.
 */
const NOT_CLASSIFIED_PRESENTATION = {
  label: NOT_CLASSIFIED_YET_LABEL,
  help: TOKEN_MARKET_HELP.notClassified,
  tone: 'muted' as MarketTone,
};

const marketPresentation = (status: TokenMarketStatusValue, reason?: string | null, classified?: boolean | null): { label: string; help: string; tone: MarketTone } => {
  if (status === 'TOKEN_NOT_LAUNCHED') return TOKEN_MARKET_PRESENTATION.TOKEN_NOT_LAUNCHED;
  if (classified === false || !Object.hasOwn(TOKEN_MARKET_PRESENTATION, status)) return NOT_CLASSIFIED_PRESENTATION;
  const base =
    reason === 'not_a_fungible_token'
      ? NOT_FUNGIBLE_PRESENTATION
      : reason === 'reading_not_current'
        ? READING_NOT_CURRENT_PRESENTATION
        : reason === 'liquidity_not_current'
          ? LIQUIDITY_NOT_CURRENT_PRESENTATION
          : isLaunchPoolOnlyMarket(status, reason)
            ? LAUNCH_POOL_ONLY_PRESENTATION
            : (TOKEN_MARKET_PRESENTATION[status] ?? TOKEN_MARKET_PRESENTATION.INSUFFICIENT_DATA);
  const unconfirmed = status === 'INSUFFICIENT_DATA' && isUnconfirmedMarketReason(reason) ? TOKEN_MARKET_REASON_HELP[reason] : undefined;
  return { ...base, label: tokenMarketStatusLabel(status, reason), help: unconfirmed ?? base.help };
};

/** `classified: false` (a token no evaluation stamped, `marketStatusClassified`) reads "Not measured — not classified yet". */
export function TokenMarketChip({ status, reason, classified, className }: { status: TokenMarketStatusValue; reason?: string | null; classified?: boolean | null | undefined; className?: string }) {
  const presentation = marketPresentation(status, reason, classified);
  const label = tokenMarketLabelIn(useStatesClient(), status, reason, classified);
  const help = tokenMarketChipHelpIn(useStatesServer(), status, reason, classified);
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-medium', TONE[presentation.tone], className)} title={help} data-testid="token-market-chip">
      {label}
    </span>
  );
}

export function tokenMarketLabel(status: TokenMarketStatusValue, reason?: string | null, classified?: boolean | null): string {
  return marketPresentation(status, reason, classified).label;
}

/*
 * Reasons whose sentence is more exact than the status's (2026-09-25): the
 * status alone said "has liquidity and traded" over a reading of $1, because
 * the market was in another pool the page did not name.
 */
/* Keyed by the scoring package's list (`state-words.ts`), so the summary's "Readings not confirmed" rule and these sentences cannot drift. */

export function tokenMarketHelp(status: TokenMarketStatusValue, reason?: string | null, classified?: boolean | null): string {
  if (classified === false) return NOT_CLASSIFIED_PRESENTATION.help;
  const exact = reason ? (TOKEN_MARKET_REASON_HELP as Readonly<Record<string, string>>)[reason] : undefined;
  if (exact) return exact;
  return marketPresentation(status, reason).help;
}

export const TOKEN_VERIFICATION_VALUES = ['VERIFIED', 'UNVERIFIED', 'MISMATCH'] as const;
export type TokenVerificationValue = (typeof TOKEN_VERIFICATION_VALUES)[number];

/** A stored token verification, or null for anything else. */
export function asTokenVerification(value: string | null | undefined): TokenVerificationValue | null {
  return typeof value === 'string' && (TOKEN_VERIFICATION_VALUES as readonly string[]).includes(value) ? (value as TokenVerificationValue) : null;
}

/* The words are the scoring package's one table (`TOKEN_VERIFICATION_WORDS`, 2026-10-28 simplicity study, CON-9); the tone is this file's. */
const TOKEN_VERIFICATION_TONE: Record<TokenVerificationValue, MarketTone> = { VERIFIED: 'neutral', UNVERIFIED: 'muted', MISMATCH: 'neutral' };
const TOKEN_VERIFICATION_PRESENTATION: Record<TokenVerificationValue, { label: string; help: string; tone: MarketTone }> = {
  VERIFIED: { ...TOKEN_VERIFICATION_WORDS.VERIFIED, tone: TOKEN_VERIFICATION_TONE.VERIFIED },
  UNVERIFIED: { ...TOKEN_VERIFICATION_WORDS.UNVERIFIED, tone: TOKEN_VERIFICATION_TONE.UNVERIFIED },
  MISMATCH: { ...TOKEN_VERIFICATION_WORDS.MISMATCH, tone: TOKEN_VERIFICATION_TONE.MISMATCH },
};

/** With its reason, where the reason decides the words (`tokenVerificationLabelFor`, R2 2026-10-28). */
/** A check that never ran (`not_checked`, 2026-11-30) reads "Not checked yet", muted, never "Not named by the project". */
export function TokenVerificationChip({ verification, reason, className }: { verification: TokenVerificationValue; reason?: string | null | undefined; className?: string }) {
  const presentation = TOKEN_VERIFICATION_PRESENTATION[verification] ?? TOKEN_VERIFICATION_PRESENTATION.UNVERIFIED;
  const t = useStatesClient();
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 text-sm font-medium', TONE[presentation.tone], className)}
      title={tokenVerificationHelpIn(t, verification, reason)}
      data-testid="token-verification-chip"
    >
      {tokenVerificationLabelIn(t, verification, reason)}
    </span>
  );
}

/** The label for one token's check with its reason (R2, 2026-10-28): the scoring package's `tokenVerificationLabelFor`. */
export { tokenVerificationLabelFor };

/** With its reason where one is known (`tokenVerificationLabelFor`): a check that never ran reads "Not checked yet" (2026-11-30). */
export function tokenVerificationLabel(verification: TokenVerificationValue, reason?: string | null): string {
  return reason ? tokenVerificationLabelFor(verification, reason) : (TOKEN_VERIFICATION_PRESENTATION[verification] ?? TOKEN_VERIFICATION_PRESENTATION.UNVERIFIED).label;
}

export function tokenVerificationHelp(verification: TokenVerificationValue, reason?: string | null): string {
  return reason ? tokenVerificationHelpFor(verification, reason) : (TOKEN_VERIFICATION_PRESENTATION[verification] ?? TOKEN_VERIFICATION_PRESENTATION.UNVERIFIED).help;
}

/** Where a launch stands (Market Lens, 2026-09-12): plain words for the page (`state-words.ts`). */
export { LAUNCH_STAGE_LABEL };

/**
 * Why there is no market data, in one sentence (Market Lens, 2026-09-12):
 * what the last refresh found and when. A refusal or an outage is never
 * read as "no pool", and an unchecked token says so.
 */
export function marketCheckSentence(input: { result?: 'READING' | 'NO_POOL' | 'PROVIDER_DOWN' | 'BUDGET' | 'PACED' | undefined; checkedAt?: Date | undefined; ago: (date: Date) => string }): string | undefined {
  const when = input.checkedAt ? ` ${input.ago(input.checkedAt)}` : '';
  switch (input.result) {
    case 'NO_POOL':
      return `Checked${when}: no pool listed on DEX Screener or GeckoTerminal for this contract. A launch that has not graduated has none yet.`;
    case 'PROVIDER_DOWN':
      return `The market providers could not be read at the last check${when}; HEY will ask again. This says nothing about the token.`;
    case 'BUDGET':
    case 'PACED':
      return `HEY held its own market reads at the last check${when} to stay inside the providers' limits; it will ask again.`;
    case 'READING':
      return undefined;
    default:
      return input.checkedAt ? undefined : 'HEY has not asked the market providers about this contract yet.';
  }
}

