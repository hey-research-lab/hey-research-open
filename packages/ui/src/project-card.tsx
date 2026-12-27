import type { ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { localizedHref, type Locale } from '@hey/config/locales';

import { cn } from './cn';
import { emailSafe } from './email-safe';
import {
  formatMarketSource,
  formatProjectKind,
  formatRelativeTime,
  formatUsdCompact,
  formatVerification,
  oneLineDescription,
  projectDisplayName,
  shipKindLabel,
  staleReadingAge,
  tickerLabel,
} from './format';
import { builderSourcesGoneLine, ownAccountsGoneHolds, type BuilderSourcesUnavailable, type OwnAccountsGone } from '@hey/scoring/activity-words';
import { discoveryGapMarketMeasurable, isTokenMarketReason, marketVolumeTooThin, type TokenMarketReason } from '@hey/scoring/token-market';
import { valuationDisplay, valuationDisplayLabel, valuationHiddenCardWords, valuationHiddenSentence } from '@hey/scoring/valuation-display';
import type { OfficialXLinkHeld } from '@hey/scoring/x-account-words';
import { LAUNCH_NOT_OBSERVED_WORDS, launchOriginOf, launchOriginWords } from '@hey/scoring/launch-origin-words';
import { RECORD_AGE_DEFINITION, recordAgeWords } from '@hey/scoring/record-age-words';
import { projectCategory } from './project-category';
import { ProjectLogo } from './project-logo';
import { cardShipPhrase, displayShipTitle } from './ship-phrase';
import { ActivityChip, activityPresentation, type ActivityStatusValue, isLaunchPoolOnlyMarket, LAUNCH_POOL_ONLY_PRESENTATION, unknownActivityReason, StillBuildingBadge, TokenVerificationChip, tokenMarketLabel, tokenVerificationHelp, tokenVerificationLabel, tokenVerificationLabelFor, useStateWords } from './status';
import { ContractAddress, ExternalRef } from './token-identity';
import { cardTokenLock, TokenLockChip, type TokenLockFacts } from './token-lock';
import { BrandNotice, type BrandNoticeData } from './brand-notice';
import { RelativeTimeText } from './relative-time';

/**
 * Project card (Card V7, 2026-09-03; recomposed in the public IA pass,
 * 2026-09-28). The public discovery primitive: card = discovery, project page
 * = understanding, Terminal = deep research.
 *
 *   [LOGO] NAME
 *          $TICKER · Narrative
 *   [● Shipping]  SDK v0.4 · 2d ago                ← builder state + latest signal
 *   One or two lines about what it is.
 *   ─────────────────────────────────────────
 *   Market cap                         $1.24M      ← market context
 *   0x82ae…91bf  [copy]                            ← reference
 *   via Pons                           @project    ← origin
 *
 * One link, one action (2026-10-28 simplicity study, DISC-7): the card is one link to the project — the name, whose
 * stretched target covers the card — and one button, copy the contract, with a 44px target. The launch page, the
 * explorer and the X account are named here as text and linked on the project page: a card carried seven tab stops
 * (24 cards made 168 of Explore's 229 interactive elements) with targets of 20–28px. The facts are unchanged.
 *
 * The order is the reading order a first-time visitor needs: who it is, is it
 * building, what did it ship, what is it, what is the market, how do I check
 * it. The status leads the body at its own size (UI rule 4); the latest
 * signal is one line from the canonical latest meaningful ship; the market
 * row reads `valuationDisplay` and nothing else. A project with no token HEY
 * tracks says "No token tracked" in the market slot and links its own site there.
 *
 * What is deliberately absent: momentum and gap scores, ship counts, commit
 * strips, holder / volume / liquidity figures, wallet analytics and second
 * source links. The project page carries all of that behind the card; the
 * card is for recognising a project, not researching it.
 *
 * Every fact is shown only when HEY holds it. Nothing here is inferred from a
 * name or a ticker — the token's identity is its chain id and contract
 * address — and nothing here is derived: every value is a canonical card fact.
 */
/**
 * A token the project's own site does not stand behind (2026-10-24 full audit INV-1): MISMATCH — the site names
 * another contract — or one the site names and disowns (`site_disclaims_contract`). The share line's rule
 * (`shareSymbolOf`, founder F7): the card prints neither its ticker beside the project's name nor its valuation as
 * the project's, on any card. The contract row and its chip still say which token HEY tracks.
 */
export function cardTokenNotTheProjects(project: Pick<ProjectCardData, 'tokenVerification' | 'tokenVerificationReason'>): boolean {
  return project.tokenVerification === 'MISMATCH' || project.tokenVerificationReason === 'site_disclaims_contract';
}

/**
 * Whether a card prints a valuation at all (display only, never a score or an order input).
 *
 * 2026-10-24 full audit UI-7 (founder delegation): a default card — every card but the Token Projects view, where the
 * reader asked for market context — printed one only when the tracked token is VERIFIED, or its market is
 * ACTIVE_MARKET and its ticker is not contested. A token that is not the project's (INV-1) prints none on any card.
 *
 * 2026-10-28 simplicity study, ruling R5 (founder "semua R ya", DATA-6, DISC-15): a default card also prints one only
 * on a market HEY measures — the Discovery Gap's own measured-market test (`discoveryGapMarketMeasurable`: an
 * ACTIVE_MARKET that is more than a launch curve or a launch pool, hbm-v18/v22; `marketVolumeTooThin`: a measured 24 h
 * volume of $1,000 or more, hbm-v31) — and only when the figure is shown (`valuationDisplay`). Otherwise no valuation
 * row and no placeholder: the project page says why. "Valuation $24M" beside "No trades in 24 h" was the largest
 * figure on a card whose own page declined to measure its market (172 cards on 2026-10-28).
 */
export function cardShowsValuation(
  project: Pick<
    ProjectCardData,
    | 'tokenVerification'
    | 'tokenVerificationReason'
    | 'tokenMarketStatus'
    | 'tokenMarketReason'
    | 'tokenTickerContested'
    | 'launchStage'
    | 'volume24hUsd'
    | 'marketCapUsd'
    | 'fdvUsd'
    | 'valuationImplausible'
  >,
  options: { marketLens?: boolean } = {},
): boolean {
  if (cardTokenNotTheProjects(project)) return false;
  if (options.marketLens) return true;
  if (!cardMarketMeasured(project)) return false;
  if (project.tokenVerification !== 'VERIFIED' && project.tokenTickerContested === true) return false;
  return valuationDisplay({
    valueUsd: project.marketCapUsd,
    fdvUsd: project.fdvUsd,
    marketStatus: project.tokenMarketStatus,
    marketReason: project.tokenMarketReason,
    valuationImplausible: project.valuationImplausible,
  }).shown;
}

/**
 * Whether the card's tracked market is one HEY measures (R5, 2026-10-28): the Discovery Gap's test, read, never
 * restated — `discoveryGapMarketMeasurable` on the status, launch stage and reason, and `marketVolumeTooThin` on the
 * reading's 24 h volume (a volume HEY does not hold never trips it: unknown is not thin).
 */
export function cardMarketMeasured(project: Pick<ProjectCardData, 'tokenMarketStatus' | 'tokenMarketReason' | 'launchStage' | 'volume24hUsd'>): boolean {
  return discoveryGapMarketMeasurable(project.tokenMarketStatus, project.launchStage, project.tokenMarketReason) && !marketVolumeTooThin(project.volume24hUsd);
}

/** What "Valuation" means on a card when the figure is a fully diluted valuation: the card's title and the glossary read it. */
export const FDV_HELP = 'Fully diluted valuation: the provider reports no circulating supply, so this is price × total supply.';

/**
 * How old HEY's record of the project's building is (founder ruling 2026-12-14), in the one word module's words: "First
 * counted ship 29 Nov 2026 · 15 days of record", and "15d record" in a list row's cell beside "2d ago". Null when the
 * card carries no record start (no counted ship, or not read): the card then says nothing, never 0 days. Neutral by
 * construction: the same muted words for a record of days or of years, no colour, no icon. Display only.
 */
export function cardRecordAge(project: Pick<ProjectCardData, 'recordStartedAt'>, now?: Date): { line: string; compact: string; short: string; title: string } | null {
  if (!project.recordStartedAt) return null;
  const words = recordAgeWords({ startedAt: project.recordStartedAt, now: now ?? new Date() });
  return { line: words.line, compact: words.compact, short: words.short, title: `${words.line}. ${RECORD_AGE_DEFINITION}` };
}

/**
 * The card's and the list row's short dated line (2026-11-11, Rule B): "Repository not answering since 3 Dec"; since
 * 2026-12-14 also the team's own X account or website gone ("X account not found since 14 Dec"). Null when nothing holds.
 */
export function cardBuildersGoneLine(project: Pick<ProjectCardData, 'builderSourcesUnavailable' | 'ownAccountsGone'>, now?: Date): string | null {
  if (!project.builderSourcesUnavailable && !ownAccountsGoneHolds(project.ownAccountsGone)) return null;
  return builderSourcesGoneLine({ gone: project.builderSourcesUnavailable ?? null, accounts: project.ownAccountsGone ?? null, form: 'short', ...(now ? { now } : {}) });
}

export type ProjectCardData = {
  slug: string;
  name: string;
  symbol?: string;
  logoUrl?: string | null;
  projectKind: string;
  activityStatus: ActivityStatusValue;
  marketCapUsd?: number;
  /** The reading's fully diluted valuation; equal to `marketCapUsd` when it stands in for one, and then the card says so. */
  fdvUsd?: number;
  /** The tracked token's market state (2026-09-11); a dead pool shows "No active market" instead of a cap. */
  tokenMarketStatus?: string;
  tokenMarketReason?: string;
  /** The valuation gate's reason when the reading's valuation is not plausible (round 4, 2026-09-30); the card then says it is withheld, in the gate's own phrase (2026-10-17). */
  valuationImplausible?: string;
  /** Which provider the reading came from; shown as a title, never as layout. */
  marketCapSource?: string;
  /** When the reading was taken: a figure older than a day says its age beside it (2026-09-28). */
  marketCapObservedAt?: Date;
  /** Whether the project itself ties the contract to the project: a mismatch is the page's chip, an unverified token quiet text (2026-10-09). */
  tokenVerification?: string;
  /** Why: `site_disclaims_contract` is a token the project's own site names and disowns (INV-1, 2026-10-24). */
  tokenVerificationReason?: string;
  /** An UNVERIFIED token whose ticker another published project's token carries (hbm-v30): no valuation on a default card (UI-7). */
  tokenTickerContested?: boolean;
  /*
   * Market Lens (2026-09-12): the same reading's liquidity and 24 h volume,
   * and the token's launch stage. Drawn only when the reader chose the Token
   * Projects view (`marketLens`); the eight facts of Card V7 do not change.
   */
  liquidityUsd?: number;
  volume24hUsd?: number;
  launchStage?: 'CURVE' | 'GRADUATED' | 'DEX';
  /** The pool the current reading came from, in words; names where the token trades when no launch record says where it launched (2026-09-13). */
  marketVenue?: string;
  /** Trades in the reading's last day and the price move over it, in percent (2026-09-13): counts and context, never a rank. */
  buys24h?: number;
  sells24h?: number;
  priceChange24hPct?: number;
  /** False when HEY holds no repository, changelog or feed: the status chip then says "No builder signal yet". */
  hasBuilderSource?: boolean;
  /**
   * Every builder source HEY read stopped answering, and since when (2026-11-11, Rule B): the chip names why an
   * UNKNOWN is unknown, and the card prints the short dated line ("Repository not answering since 3 Dec"). Display only.
   */
  builderSourcesUnavailable?: BuilderSourcesUnavailable;
  /** The team's own X account or website HEY can no longer read, each dated (2026-12-14): the same short line. Display only. */
  ownAccountsGone?: OwnAccountsGone;
  /** The token contract's events in its latest watched day: on-chain context, never a status input. */
  onchainEvents24h?: number;
  /** Canonical token identity. Absent for a project without a token. */
  token?: { chainId: number; contractAddress: string };
  /** "No known affiliation with Robinhood — HEY holds no evidence of one." (2026-10-02): drawn first, above every badge. */
  brandNotice?: BrandNoticeData;
  /**
   * "An independent project. Not affiliated with or endorsed by Robinhood." (founder ruling 2026-11-09, UI rule 16):
   * the domain's `ROBINHOOD_NAME_DISCLAIMER`, set by `nameNeedsRobinhoodDisclaimer` when the name carries "Robinhood"
   * on a page that is not a Robinhood Stock Token's own. Drawn small and muted directly under the name; display only.
   */
  nameDisclaimer?: string;
  /**
   * Supply held at HoodLock, when HEY found a live lock. Absent is the
   * ordinary case and is never drawn as a failing check — context, never a
   * verdict (CLAUDE.md product rule 3).
   */
  tokenLock?: TokenLockFacts;
  launchedVia?: { name: string; url?: string };
  /**
   * The project's official X account. `withheldLine` (2026-10-18) is set when HEY's last read found the
   * account suspended, unavailable or gone: the card prints that muted, dated fact instead of a live link.
   * On the card it is a short state (`officialXCardState`, 2026-10-19) — "X held", "X suspended" — and the
   * full dated sentence stays on the project page and in the card's title.
   */
  officialX?: {
    handle: string;
    url: string;
    withheldLine?: string | undefined;
    status?: 'ACTIVE' | 'SUSPENDED' | 'UNAVAILABLE' | 'NOT_FOUND' | null | undefined;
    linkHeld?: OfficialXLinkHeld | undefined;
  };
  websiteUrl?: string;
  /** When HEY's record of the building starts: the earliest counted ship (2026-12-14). Absent or null: no line. */
  recordStartedAt?: Date | null;
  /** Kept for callers that still pass the fuller domain shape. */
  primaryNarrative?: { slug: string; name: string };
  shortDescription?: string;
  lastMeaningfulShipAt?: Date;
  /**
   * The latest meaningful ship (public IA pass, 2026-09-28): the event the
   * scorer counts as building, newest first — what the card's one evidence
   * line names. Always corroborated, so it needs no verification word.
   */
  /** `repository`: a code week's `owner/repo` (additive, 2026-10-30), so a list of code weeks names what differs. */
  latestShip?: { id: string; title: string; eventType: string; publishedAt: Date; repository?: string };
  stillBuilding?: boolean;
  researchLevel?: 'INDEXED' | 'RESEARCHED' | 'VERIFIED_BUILDER';
};

/**
 * What a card hands its Preview control (V2 phase 2, `docs/V2_PLAN.md` §4.2): the facts the card itself printed, in
 * the card's own words, so the preview drawer opens on exactly what the reader just read and never composes a second
 * version of it. Plain strings and an ISO date only: it crosses to a client component. Development, the token market
 * and the token check stay three separate fields, as on the card and the project page.
 */
export type CardPreviewFacts = {
  slug: string;
  name: string;
  ticker?: string;
  logoUrl?: string | null;
  narrative?: string;
  description?: string;
  activityStatus: ActivityStatusValue;
  unknownReason?: ReturnType<typeof unknownActivityReason>;
  /** The short dated line when every builder source stopped answering (`builderSourcesGoneLine`, 2026-11-11). */
  buildersGone?: string;
  /** The latest meaningful ship as the card phrased it; `what` is absent when only its date is known. */
  /**
   * `live` (2026-11-03 full audit, F12): when `when` is `live` followed by the age, the browser keeps the age true in a
   * stored page (`RelativeTimeText`); absent for a code week, whose words are the week's.
   */
  latest?: { id?: string; what?: string; when: string; at: string; live?: string };
  /** How old HEY's record of the building is (2026-12-14, `cardRecordAge`); absent with no counted ship. Display only. */
  record?: { line: string; compact: string; short: string; title: string };
  /** The market as the card may print it: a valuation only where `cardShowsValuation` holds, else the status in words. */
  market: { label: string; value?: string; note?: string };
  /** The token check in the R2 words; absent for a project with no tracked token or an unread check. */
  verification?: { value: string; label: string };
  token?: { chainId: number; contractAddress: string };
  launchedVia?: string;
  /** The launch cell as printed: "via Pons", "Launch not observed", "Independent" (additive, 2026-11-12, audit F5). */
  launchedViaWords?: string;
  officialX?: string;
  disclosure?: string;
};

/**
 * One ship event, shown inside the card as its "Latest ship" (ships feed,
 * 2026-09-03). The card's eight facts do not change; the ship is the reason
 * this card is on the page, so it sits right under the identity.
 */
export type ProjectCardShip = {
  id: string;
  eventType: string;
  title: string;
  publishedAt: Date;
  /** `PUBLICLY_VERIFIED`, `SELF_REPORTED`, … — shown as text, never inferred. */
  verificationStatus: string;
  /** The public source behind the claim; the card links it when there is one. */
  sourceUrl?: string;
  /** Where the evidence came from; it decides the kind's word for a verified contract (`shipKindLabel`). */
  sourceKind?: string;
};

/**
 * The states a reader may take as "HEY checked this". Everything else — a
 * self-report, a dispute, a retraction — is shown in the muted tone so the
 * two kinds of claim never look alike.
 */
const VERIFIED_STATES = new Set(['PUBLICLY_VERIFIED', 'ADMIN_VERIFIED', 'SOURCE_LINKED']);

/**
 * Where a token launched, when HEY holds no launch record (2026-10-12, audit
 * RD-10): the homepage and search printed "via Unknown". A card and a launch
 * record row say this instead, with no "via". The words live in `@hey/scoring`
 * `launch-origin-words.ts` (2026-11-12, audit F5).
 */
export const LAUNCH_NOT_OBSERVED = LAUNCH_NOT_OBSERVED_WORDS;

/** No launch origin HEY can name: none recorded, or the domain's "Unknown" placeholder (`launchOriginOf`). */
export const launchNotObserved = (name: string | null | undefined): boolean => launchOriginOf(name).kind === 'not_observed';

/**
 * The card's launch cell as one phrase (2026-11-12, audit F5): "via Pons", "via DEX (Uniswap v4)" for a token whose
 * launch HEY did not observe but whose pool it reads, "Launch not observed", or "Independent" for a project with no
 * token — never "via Unknown" or "via Independent".
 */
export function cardLaunchWords(project: Pick<ProjectCardData, 'launchedVia' | 'marketVenue'>): { label: string; takesVia: boolean; kind: 'launchpad' | 'venue' | 'not_observed' | 'no_token' } {
  const origin = launchOriginOf(project.launchedVia);
  if (origin.kind === 'not_observed' && project.marketVenue) {
    // A venue HEY cannot name is "DEX" already (`venueLabel`): print it once, never "DEX (DEX)" (full audit, 2026-10-03).
    return { label: project.marketVenue === 'DEX' ? 'DEX' : `DEX (${project.marketVenue})`, takesVia: true, kind: 'venue' };
  }
  const words = launchOriginWords(origin);
  return { label: words.label, takesVia: words.via !== null, kind: origin.kind };
}

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/**
 * A withheld official X account on a card, in a few words (2026-10-19): a held link says "X held", a dead
 * account its state. The full dated sentence (`withheldLine`) is the project page's.
 */
export function officialXCardState(officialX: Pick<NonNullable<ProjectCardData['officialX']>, 'status' | 'linkHeld'>): string {
  if (officialX.linkHeld) return 'X held';
  if (officialX.status === 'SUSPENDED') return 'X suspended';
  if (officialX.status === 'NOT_FOUND') return 'X not found';
  if (officialX.status === 'UNAVAILABLE') return 'X unavailable';
  return 'X held';
}

/**
 * The card's identity line, in its parts (V2 builder list, 2026-10-29): the ticker only when the token is the
 * project's (`cardTokenNotTheProjects`), the narrative, and the kind where the narrative does not already name it.
 * One rule for the card and the list row, so both print the same identity.
 */
export function cardIdentity(project: ProjectCardData): { name: string; ticker?: string; narrative?: string; kind?: string } {
  const notTheProjects = cardTokenNotTheProjects(project);
  const name = projectDisplayName({ name: project.name, slug: project.slug, symbol: notTheProjects ? undefined : project.symbol });
  const category = projectCategory(project);
  const narrative = category.narrative;
  const showKind = category.kindLabel !== undefined || (project.projectKind === 'OTHER' && !project.symbol && !narrative);
  return {
    name,
    ...(project.symbol && !notTheProjects ? { ticker: tickerLabel(project.symbol) } : {}),
    ...(narrative ? { narrative: narrative.name } : {}),
    ...(showKind ? { kind: formatProjectKind(project.projectKind) } : {}),
  };
}

/**
 * The launchpad the project's own token launched on, for the builder list's "via Pons" tag (founder, 2026-12-28; UI rule
 * 14 as amended that day). Only a launchpad HEY read the launch from (`launchOriginOf`): a launch not observed, a project
 * with no token and a trading venue give none, and neither does a token that is not the project's
 * (`cardTokenNotTheProjects`). Origin only: it is never a status, a badge or an order.
 */
export function cardLaunchpad(project: Pick<ProjectCardData, 'token' | 'launchedVia' | 'tokenVerification' | 'tokenVerificationReason'>): string | undefined {
  if (!project.token || cardTokenNotTheProjects(project)) return undefined;
  const origin = launchOriginOf(project.launchedVia);
  return origin.kind === 'launchpad' ? origin.name : undefined;
}

/**
 * The facts a card prints, in the card's own words (`CardPreviewFacts`): what the Preview drawer opens on, and since
 * the V2 builder list (2026-10-29) what a list row prints in its cells — development, the latest ship, the token check
 * and the market, each from the same rule as the card (`cardShowsValuation` for a valuation, R5). One builder, so the
 * row, the card and the drawer can never phrase one fact two ways.
 */
export function cardPreviewFacts(
  project: ProjectCardData,
  options: { now?: Date; marketLens?: boolean; disclosure?: string; /** A ship card names its ship, not the latest one. */ shipCard?: boolean } = {},
): CardPreviewFacts {
  const { now, marketLens = false, disclosure, shipCard = false } = options;
  const identity = cardIdentity(project);
  const valuation = valuationDisplay({
    valueUsd: project.marketCapUsd,
    fdvUsd: project.fdvUsd,
    marketStatus: project.tokenMarketStatus,
    marketReason: project.tokenMarketReason,
    valuationImplausible: project.valuationImplausible,
  });
  const launchPoolOnly = isLaunchPoolOnlyMarket(project.tokenMarketStatus, project.tokenMarketReason);
  const staleAge = valuation.shown ? staleReadingAge(project.marketCapObservedAt, now) : undefined;
  const hasToken = Boolean(project.token);
  const showValuation = cardShowsValuation(project, { marketLens });
  const description = oneLineDescription(project.shortDescription, 220);
  const latest = shipCard ? undefined : project.latestShip;
  const latestPhrase = latest
    ? cardShipPhrase(latest, { ...(now ? { now } : {}), statusLabel: activityPresentation(project.activityStatus, unknownActivityReason(project)).label })
    : undefined;
  const lastShipAt = latest?.publishedAt ?? project.lastMeaningfulShipAt;
  const launchUnobserved = launchNotObserved(project.launchedVia?.name) && !project.marketVenue;
  return {
    slug: project.slug,
    name: identity.name,
    ...(identity.ticker ? { ticker: identity.ticker } : {}),
    ...(project.logoUrl ? { logoUrl: project.logoUrl } : {}),
    ...(identity.narrative ? { narrative: identity.narrative } : {}),
    ...(description ? { description } : {}),
    activityStatus: project.activityStatus,
    ...(unknownActivityReason(project) ? { unknownReason: unknownActivityReason(project) } : {}),
    ...((): { buildersGone?: string } => {
      const line = cardBuildersGoneLine(project, now);
      return line ? { buildersGone: line } : {};
    })(),
    ...(latest && latestPhrase
      ? { latest: { id: latest.id, what: latestPhrase.what, when: latestPhrase.when, at: latest.publishedAt.toISOString(), ...(latest.eventType === 'CODE_ACTIVITY' ? {} : { live: '' }) } }
      : lastShipAt
        ? { latest: { when: `Shipped ${formatRelativeTime(lastShipAt, now)}`, at: lastShipAt.toISOString(), live: 'Shipped ' } }
        : {}),
    ...((): { record?: NonNullable<CardPreviewFacts['record']> } => {
      const record = cardRecordAge(project, now);
      return record ? { record } : {};
    })(),
    market: !hasToken
      ? { label: 'No token tracked' }
      : showValuation && valuation.shown
        ? {
            label: launchPoolOnly ? 'Valuation' : valuationDisplayLabel(valuation, 'card'),
            value: formatUsdCompact(valuation.usd) ?? '',
            ...(launchPoolOnly ? { note: `launch pool${staleAge ? ` · ${staleAge} old` : ''}` } : staleAge ? { note: `${staleAge} old` } : {}),
          }
        : project.tokenMarketStatus
          ? { label: launchPoolOnly ? LAUNCH_POOL_ONLY_PRESENTATION.label : tokenMarketLabel(project.tokenMarketStatus as Parameters<typeof tokenMarketLabel>[0], project.tokenMarketReason) }
          : { label: 'Market not read' },
    ...(hasToken && project.tokenVerification
      ? {
          verification: {
            value: project.tokenVerification,
            label: project.tokenVerificationReason
              ? tokenVerificationLabelFor(project.tokenVerification as Parameters<typeof tokenVerificationLabelFor>[0], project.tokenVerificationReason)
              : tokenVerificationLabel(project.tokenVerification as Parameters<typeof tokenVerificationLabel>[0]),
          },
        }
      : {}),
    ...(project.token ? { token: project.token } : {}),
    ...(launchUnobserved ? { launchedVia: LAUNCH_NOT_OBSERVED } : project.launchedVia?.name && !launchNotObserved(project.launchedVia.name) ? { launchedVia: project.launchedVia.name } : project.marketVenue ? { launchedVia: project.marketVenue === 'DEX' ? 'DEX' : `DEX (${project.marketVenue})` } : {}),
    ...(launchUnobserved || project.launchedVia?.name || project.marketVenue ? { launchedViaWords: launchCellPhrase(cardLaunchWords(project)) } : {}),
    ...(project.officialX ? { officialX: project.officialX.withheldLine ? officialXCardState(project.officialX) : `@${project.officialX.handle}` } : {}),
    ...(disclosure ? { disclosure } : {}),
  };
}

export function ProjectCard({
  project,
  ship,
  now,
  showStillBuilding = false,
  marketLens = false,
  disclosure,
  terms,
  preview,
  className,
}: {
  project: ProjectCardData;
  /** When set, the card is one ship event of this project (the ships feed). */
  ship?: ProjectCardShip;
  now?: Date;
  /**
   * Say why the project is on a Still Building surface (Radar). Off
   * elsewhere: the card carries one status, and a second badge on every
   * card is the badge wall the design contract rules out.
   */
  showStillBuilding?: boolean;
  /**
   * The Token Projects view (Market Lens, 2026-09-12): one extra muted line
   * under the market cap with the reading's liquidity, 24 h volume and the
   * launch stage — the reader asked for market context, so the card gives
   * it. Off on Home, Radar and the Builders view (docs/PROJECT_CARD_V7.md §8).
   */
  marketLens?: boolean;
  /**
   * One line of disclosure under the identity (round 4, 2026-09-30): on
   * `$HEY`'s own card, "HEY’s own token — researched by the same rules". The
   * words come from the caller (`HEYS_OWN_TOKEN_DISCLOSURE` in the domain);
   * the card only prints them, and they change nothing else on it.
   */
  disclosure?: string;
  /**
   * Definitions one press away (outsider audit, 2026-10-02): the caller wraps
   * the status chip and the valuation label in its glossary control. The card
   * only hands over what it drew and the facts it drew it from; the words
   * live in the app's glossary. Absent, the card renders as before.
   */
  terms?: {
    status?: (chip: ReactNode, status: ActivityStatusValue) => ReactNode;
    valuation?: (label: ReactNode, kind: 'marketCap' | 'fdv' | undefined) => ReactNode;
  };
  /**
   * The explicit Preview control (V2 phase 2): drawn at the card's top right, above the name's stretched target, only
   * where the surface mounts a preview drawer. The card hands it the facts it printed (`CardPreviewFacts`). Absent,
   * the card is unchanged: one link and one action (DISC-7).
   */
  preview?: (facts: CardPreviewFacts) => ReactNode;
  className?: string;
}) {
  // The card's own words in the reader's language (`ui.card`); a project's page link keeps the reader in it.
  const t = useTranslations('ui');
  // Relative ages and the record-age line in the reader's words (`states`, `statesClient`).
  const words = useStateWords();
  const states = useTranslations('states');
  const projectHref = localizedHref(useLocale() as Locale, `/project/${project.slug}`);
  const marketSource = formatMarketSource(project.marketCapSource);
  /*
   * Whether a figure is printed and under which name, from one rule
   * (`valuationDisplay`, 2026-09-28). A cap printed for a pool with no
   * liquidity, a removed market or a launch pool nobody traded is a number
   * about nothing (2026-09-11); readings that disagree, or one HEY does not
   * believe, print no figure and claim no dead market either (2026-09-25).
   * The label comes from the same display, so a hidden figure never lends
   * its kind to the empty state beside it.
   */
  const valuation = valuationDisplay({
    valueUsd: project.marketCapUsd,
    fdvUsd: project.fdvUsd,
    marketStatus: project.tokenMarketStatus,
    marketReason: project.tokenMarketReason,
    valuationImplausible: project.valuationImplausible,
  });
  /*
   * A launch pool that traded (`launch_pool_trading`, 2026-10-09 red team
   * RT2-01): the classifier calls it ACTIVE_MARKET, so `valuationDisplay`
   * shows its figure, and the card printed "Market cap $X" over the token's
   * own supply at its last price on the homepage, Explore and the token view.
   * The card names it "Launch pool only", as the chip and the page do.
   *
   * Founder ruling 2026-10-11: the project page already printed the figure
   * beside that label ("Launch pool only · $43K fully diluted valuation"), so
   * a card that printed none disagreed with its own page. The card now prints
   * the valuation with "launch pool" beside it, named "Valuation" (never a
   * market cap); the pool's "liquidity" still stays off (it is the token's own
   * supply), and the Discovery Gap, Under the Radar and Still Building stay
   * unmeasured on it (hbm-v22).
   */
  const launchPoolOnly = isLaunchPoolOnlyMarket(project.tokenMarketStatus, project.tokenMarketReason);
  const staleAge = valuation.shown ? staleReadingAge(project.marketCapObservedAt, now) : undefined;
  const hasToken = Boolean(project.token);
  // What HEY does know about a token it cannot read building from (2026-09-13): trades and on-chain events, as context under the cap.
  const contextLine = hasToken && project.activityStatus === 'UNKNOWN' ? tradeContextLine(project) : undefined;
  // A lock below a meaningful share is no chip on a card (persona audit PB-10); the project page keeps the exact figure.
  const lockChip = cardTokenLock(project.tokenLock);
  const shipVerified = ship ? VERIFIED_STATES.has(ship.verificationStatus) : false;
  // Source text as words: launchpad descriptions arrive with Markdown in them (QA sweep 2026-09-04).
  // A line, not a pasted README (2026-10-01): the two-line clamp hid the rest on screen, never from a screen reader.
  const description = oneLineDescription(project.shortDescription, 220);
  // A code week by its fixed week, never the rolling "100+ commits since …" (2026-10-02, `displayShipTitle`).
  const shipTitle = ship ? displayShipTitle(ship) : '';
  /*
   * The one latest-evidence line (public IA pass, 2026-09-28): what shipped
   * and when, from the canonical latest meaningful ship. A card used to say
   * "Shipped 13h ago" and never what; the title now carries the "what" and
   * the date the "when". Without a counted ship HEY still knows the date the
   * scorer holds, and says only that.
   */
  const latest = ship ? undefined : project.latestShip;
  const latestTitle = latest ? displayShipTitle(latest) : '';
  /*
   * The line's words come from one formatter (`cardShipPhrase`, public UX
   * review 2026-09-28): short by construction and never cut mid-word by CSS.
   * When all it could say is the status the chip already shows, it says
   * nothing and the date stands alone.
   */
  const latestPhrase = latest
    ? cardShipPhrase(latest, { ...(now ? { now } : {}), statusLabel: activityPresentation(project.activityStatus, unknownActivityReason(project)).label })
    : undefined;
  const lastShipAt = latest?.publishedAt ?? project.lastMeaningfulShipAt;
  // "Infrastructure · Infrastructure" says it once: the kind is dropped when
  // the narrative already names it. "Uncategorised" (kind OTHER) is a data
  // state, not a fact about the project; it is shown only when the line
  // would otherwise be empty, never beside a ticker or a narrative.
  // The catch-all narrative "Other" is a data state too (ux-data audit, 2026-10-01): "$CHIT · Other · Infrastructure" named no category.
  // One rule with the compare page and `/api/compare` (`projectCategory`, OA-G 2026-10-02).
  const category = projectCategory(project);
  const kindLabel = formatProjectKind(project.projectKind);
  const narrative = category.narrative;
  const showKind = category.kindLabel !== undefined || (project.projectKind === 'OTHER' && !project.symbol && !narrative);
  const identityParts: ReactNode[] = [];
  const showValuation = cardShowsValuation(project, { marketLens });
  // A name a reader can read (DATA-9), never a disowned token's ticker in its place (the 2026-10-24 card rule).
  const name = projectDisplayName({ name: project.name, slug: project.slug, symbol: cardTokenNotTheProjects(project) ? undefined : project.symbol });
  if (project.symbol && !cardTokenNotTheProjects(project))
    identityParts.push(
      <span key="ticker" data-testid="ticker" className="font-medium text-hey-ink/80 [font-family:var(--font-mono)] text-t-meta tracking-[0.02em]">
        {tickerLabel(project.symbol)}
      </span>,
    );
  if (narrative)
    identityParts.push(
      <span key="narrative" data-testid="card-narrative">
        {narrative.name}
      </span>,
    );
  if (showKind)
    identityParts.push(
      <span key="kind" data-testid="project-kind">
        {kindLabel}
      </span>,
    );

  // REFERENCE: launch origin and official X, the card's last line on every variant.
  const launchUnobserved = launchNotObserved(project.launchedVia?.name) && !project.marketVenue;
  const launch = cardLaunchWords(project);
  const origin = (
    <div className="flex items-center justify-between gap-3 text-t-ui">
      <span className="flex min-w-0 shrink-0 items-center gap-1.5" data-testid="launched-via">
        {/* No launch record and no pool: say so, never "via Unknown" (2026-10-12, audit RD-10), nor "via Independent" (F5). */}
        {launch.takesVia ? <span className="text-hey-muted">{t('card.via')}</span> : null}
        {launchUnobserved ? (
          <span className="truncate text-hey-muted" title={t('card.launchNotObservedTitle')}>
            {LAUNCH_NOT_OBSERVED}
          </span>
        ) : project.launchedVia?.url ? (
          // Named, not linked (DISC-7): the launch page is one press away on the project page.
          <span className="truncate text-hey-secondary" title={t('card.launchedOn', { name: project.launchedVia.name })}>
            {project.launchedVia.name}
          </span>
        ) : launchNotObserved(project.launchedVia?.name) && project.marketVenue ? (
          // No launch record, but a pool: say where the token trades, never where it launched.
          <span className="truncate text-hey-secondary" title={t('card.tradesOnTitle', { venue: project.marketVenue })}>
            {/* A venue HEY cannot name is "DEX" already (`venueLabel`): print it once, never "DEX (DEX)" (full audit, 2026-10-03). */}
            {project.marketVenue === 'DEX' ? 'DEX' : t('card.dexVenue', { venue: project.marketVenue })}
          </span>
        ) : (
          <span className="truncate text-hey-secondary">{launch.label}</span>
        )}
      </span>
      {project.officialX?.withheldLine ? (
        // A suspended or missing account is a fact, never a live link (2026-10-18); on the card a short state, the
        // dated sentence in the title and for screen readers (2026-10-19).
        <span className="min-w-0 truncate text-hey-muted" data-testid="official-x-withheld" title={project.officialX.withheldLine}>
          <span aria-hidden="true">{officialXCardState(project.officialX)}</span>
          <span className="sr-only">{project.officialX.withheldLine}</span>
        </span>
      ) : project.officialX ? (
        // The account HEY reads as the project's, named as text (DISC-7); the project page links it.
        <span className="min-w-0 shrink-0 truncate text-hey-secondary" data-testid="official-x" title={t('card.onX', { name })}>
          @{project.officialX.handle}
        </span>
      ) : null}
    </div>
  );

  const previewControl = preview ? preview(cardPreviewFacts(project, { ...(now ? { now } : {}), marketLens, shipCard: Boolean(ship), ...(disclosure ? { disclosure } : {}) })) : null;

  return (
    <article
      data-testid="project-card"
      data-slug={project.slug}
      data-has-token={hasToken ? 'true' : 'false'}
      // The whole card is one target (the name's link covers it), so on glass it lifts 1px on hover.
      data-interactive=""
      className={cn(
        // min-w-0 matters: a grid item defaults to its min-content width, and a
        // long name or a 32-character ticker would otherwise push the card wider
        // than its track and scroll the whole page sideways on mobile.
        //
        // `lg-card` (Luminous Glass, 2026-09-30): the level-2 card material —
        // translucent fill, edge, specular highlight, radius, and on hover a
        // 1px lift and a firmer edge — glass by translucency, never by blur.
        // Every place a card is drawn (the public site, the Terminal) is a
        // `[data-lg]` scope, so the card carries no surface of its own.
        'lg-card p-4 sm:p-5 group relative flex h-full min-w-0 flex-col gap-3 ',
        className,
      )}
    >
      {/* A name that borrows Robinhood's brand or a stock ticker says so before anything else (2026-10-02). */}
      {project.brandNotice ? <BrandNotice notice={project.brandNotice} /> : null}

      {/* IDENTITY — logo, name, ticker · narrative · kind */}
      <div className="flex items-start gap-3">
        <ProjectLogo
          name={name}
          slug={project.slug}
          logoUrl={project.logoUrl}
          size={44}
          className="rounded-card ring-1 ring-inset ring-hey-border"
        />
        <div className="min-w-0 flex-1 pt-0.5">
          <h3 className={cn('text-t-lead font-semibold leading-[1.25] tracking-[-0.01em] text-hey-ink', previewControl && !project.brandNotice ? 'pr-9 sm:pr-24' : undefined)}>
            {/*
             * The whole card is the target; the link stays the accessible one.
             * Two lines, not one: a name is the identity, and a single
             * truncated line lost it (UI/UX audit U19). The name now has the
             * full width: the status moved to its own line below.
             */}
            <a
              href={projectHref}
              className="line-clamp-2 [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-hey-ink/30"
            >
              {name}
            </a>
          </h3>
          {/* Under the name (2026-11-09): a name carrying "Robinhood" is an independent project's, never Robinhood's. */}
          {project.nameDisclaimer ? (
            <p className="mt-0.5 text-t-meta leading-4 text-hey-muted [overflow-wrap:anywhere]" data-testid="name-disclaimer">
              {project.nameDisclaimer}
            </p>
          ) : null}
          {identityParts.length > 0 ? (
            <p className="mt-1 truncate text-t-ui leading-5 text-hey-secondary">
              {identityParts.map((part, index) => (index === 0 ? part : [<span key={`sep-${index}`} aria-hidden="true"> · </span>, part]))}
            </p>
          ) : null}
          {disclosure ? (
            <p className="mt-1 text-t-meta leading-5 text-hey-secondary [overflow-wrap:anywhere]" data-testid="heys-own-token">
              {disclosure}
            </p>
          ) : null}
        </div>
        {/*
         * Above the name's stretched target (z-10), so it is its own control, never nested in the link. Placed against
         * the card (the stretched link's own box, so the whole card stays the link) over the name's first line only —
         * the name keeps room for it and the ticker line below keeps the full width. Under a brand notice it stays in
         * the identity row instead, so it never sits on the notice.
         */}
        {previewControl ? (
          <div className={project.brandNotice ? 'relative z-10 -mr-1.5 -mt-1 shrink-0' : 'absolute right-2.5 top-3 z-10 sm:right-3.5 sm:top-4'}>{previewControl}</div>
        ) : null}
      </div>

      {/*
       * BUILDER STATE, then the LATEST SIGNAL, on one line (public IA pass,
       * 2026-09-28). The status is the card's most important fact (UI rule 4),
       * so it leads the body at its own size rather than sitting as a small
       * pill beside the name; the evidence that earned it follows it. The
       * line wraps under the chip on a narrow card instead of squeezing.
       */}
      <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5" data-testid="card-builder">
        {(() => {
          const chip = <ActivityChip status={project.activityStatus} variant="surface" unknownReason={unknownActivityReason(project)} className="shrink-0" />;
          return terms?.status ? terms.status(chip, project.activityStatus) : chip;
        })()}
        {/* Every builder source stopped answering (2026-11-11, Rule B): the short dated line, muted, its own line. */}
        {(() => {
          const gone = cardBuildersGoneLine(project, now);
          return gone ? (
            <p className="basis-full text-t-meta leading-5 text-hey-muted" data-testid="card-builder-sources-gone">
              {gone}
            </p>
          ) : null;
        })()}
        {!ship && latest && latestPhrase ? (
          <p
            className="min-w-0 grow basis-[9rem] text-t-ui leading-5"
            data-testid="card-latest-signal"
            data-ship-id={latest.id}
            title={`${shipKindLabel(latest)}: ${latestTitle}`}
          >
            {/* Wraps at a word when the card is narrow; never an ellipsis in the middle of one. */}
            <span className="font-medium text-hey-ink">{emailSafe(latestPhrase.what)}</span>{' '}
            <time
              dateTime={latest.publishedAt.toISOString()}
              data-testid="card-last-ship"
              className="whitespace-nowrap tabular-nums text-hey-muted"
            >
              · {latest.eventType === 'CODE_ACTIVITY' ? latestPhrase.when : <RelativeTimeText at={latest.publishedAt.toISOString()} initial={words.relativeTime(latest.publishedAt, now)} />}
            </time>
          </p>
        ) : !ship && lastShipAt ? (
          <time
            dateTime={lastShipAt.toISOString()}
            data-testid="card-last-ship"
            className="text-t-ui leading-5 tabular-nums text-hey-muted"
          >
            {t.rich('card.shipped', { time: () => <RelativeTimeText at={lastShipAt.toISOString()} initial={words.relativeTime(lastShipAt, now)} /> })}
          </time>
        ) : null}
        {/* How old HEY's record of the building is (2026-12-14): one muted line, the same words for days or years. */}
        {(() => {
          const record = ship || !project.recordStartedAt ? null : words.recordAge({ startedAt: project.recordStartedAt, now: now ?? new Date() });
          return record ? (
            <p className="basis-full text-t-meta leading-5 tabular-nums text-hey-muted" data-testid="card-record-age" title={`${record.line}. ${states('recordAge.definition')}`}>
              {record.line}
            </p>
          ) : null;
        })()}
      </div>

      {showStillBuilding && project.stillBuilding ? (
        <p className="flex items-center gap-2 text-t-ui text-hey-secondary" data-testid="card-still-building">
          <StillBuildingBadge />
          <span>{t('card.stillBuilding')}</span>
        </p>
      ) : null}

      {ship ? (
        /*
         * The ship this card stands for: type, title, age and how well it is
         * backed. Between the identity and the facts, in the same subtle
         * surface the address uses, so it reads as context rather than as
         * a ninth fact. The source link is a nested target like the copy
         * and explorer controls: it opens the source, never the project.
         */
        <div
          data-testid="latest-ship"
          data-ship-id={ship.id}
          data-verification={ship.verificationStatus}
          className="min-w-0 rounded-control bg-hey-row-hover px-3 py-2.5 ring-1 ring-inset ring-hey-border"
        >
          <p className="flex items-baseline justify-between gap-3 text-t-meta text-hey-muted">
            {/*
              * "Ship", not "Latest ship" (2026-09-06). This block renders
              * whichever event the surface handed it, and on Ships that is one
              * row of a history.
              */}
            <span>{t('card.ship')}</span>
            <time dateTime={ship.publishedAt.toISOString()} className="shrink-0 tabular-nums">
              {words.relativeTime(ship.publishedAt, now)}
            </time>
          </p>
          <p className="mt-1 line-clamp-2 break-words text-t-body font-medium text-hey-ink" title={shipTitle} data-testid="ship-title">
            {emailSafe(shipTitle)}
          </p>
          <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-t-meta">
            <span className="text-hey-secondary" data-testid="ship-type">
              {shipKindLabel(ship)}
            </span>
            <span
              data-testid="ship-verification"
              className={shipVerified ? 'text-hey-secondary' : 'italic text-hey-muted'}
            >
              {formatVerification(ship.verificationStatus)}
            </span>
            {ship.sourceUrl ? (
              <ExternalRef
                href={ship.sourceUrl}
                label={t('card.sourceLabel', { title: shipTitle })}
                className="ml-auto text-t-meta"
                data-testid="ship-source"
              >
                {t('card.source')}
              </ExternalRef>
            ) : null}
          </p>
        </div>
      ) : description ? (
        /* What the project is, in its own words: two lines, secondary, after the builder line. */
        <p className="line-clamp-2 text-t-ui leading-[1.5] text-hey-secondary" data-testid="description">
          {description}
        </p>
      ) : null}

      {/*
       * MARKET CONTEXT, REFERENCE, ORIGIN — one quiet block at the foot of
       * the card, so the facts line up across a row of cards whatever the
       * description's length. A ship card stops at the ship (UI/UX audit
       * U11): on the feed the same project's market cap and contract were
       * printed for every event.
       */}
      {ship ? (
        <div className="mt-auto border-t border-hey-border pt-3">{origin}</div>
      ) : (
        <div className="mt-auto space-y-2.5 border-t border-hey-border pt-3">
        {hasToken ? (
          <>
            {/* Market context: valuation kind + value, from stored snapshots only; only where the card may print one (UI-7, INV-1). */}
            {showValuation ? (
            <p className="flex items-baseline justify-between gap-3 text-t-ui" data-testid="market-cap">
              {/*
                Named for what it is (parity audit, 2026-09-25): a figure equal to
                the FDV is not called a market cap. The card stays inside its
                information budget (PRD V4 16.0 D: no FDV on a card), so it says
                "Valuation" and the tooltip names the measure.
              */}
              <span
                className="text-hey-secondary"
                {...(valuation.shown && valuation.kind === 'fdv'
                  ? { title: FDV_HELP }
                  : {})}
              >
                {terms?.valuation
                  ? terms.valuation(launchPoolOnly ? t('card.valuation') : valuationDisplayLabel(valuation, 'card'), valuation.shown ? valuation.kind : undefined)
                  : launchPoolOnly
                    ? t('card.valuation')
                    : valuationDisplayLabel(valuation, 'card')}
              </span>
              {launchPoolOnly && valuation.shown ? (
                <span className="font-semibold tabular-nums text-hey-ink" data-valuation-state="launch_pool_only" title={LAUNCH_POOL_ONLY_PRESENTATION.help}>
                  {formatUsdCompact(valuation.usd)}
                  <span className="ml-1 font-normal text-hey-muted">{staleAge ? t('card.launchPoolAge', { age: staleAge }) : t('card.launchPool')}</span>
                </span>
              ) : launchPoolOnly ? (
                <span className="text-hey-muted" data-valuation-state="launch_pool_only" title={LAUNCH_POOL_ONLY_PRESENTATION.help}>
                  {LAUNCH_POOL_ONLY_PRESENTATION.label}
                </span>
              ) : valuation.shown ? (
                <span className="font-semibold tabular-nums text-hey-ink" {...(marketSource ? { title: t('card.viaSource', { source: marketSource }) } : {})}>
                  {formatUsdCompact(valuation.usd)}
                  {/* Stale is not current (2026-09-28): a reading older than a day says how old, as the Terminal does. */}
                  {staleAge ? (
                    <span className="ml-1 font-normal text-hey-muted" data-testid="valuation-age">
                      {t('card.valuationAge', { age: staleAge })}
                    </span>
                  ) : null}
                </span>
              ) : (
                <span className="text-right text-hey-muted" data-valuation-state={valuation.state} title={valuationHiddenSentence(valuation)}>
                  {valuationHiddenCardWords(valuation.state)}
                </span>
              )}
            </p>
            ) : null}

            {marketLens ? (
              <p className="-mt-1 text-t-meta leading-[1.5] text-hey-muted" data-testid="market-lens-line">
                {marketLensLine(project, now)}
              </p>
            ) : contextLine ? (
              <p className="-mt-1 text-t-meta leading-[1.5] text-hey-muted" data-testid="card-context-line">
                {contextLine}
              </p>
            ) : null}

            {/* Reference: the contract — identity, never a ticker — with its lock and any contradiction beside it. */}
            <div className="-ml-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <ContractAddress address={project.token!.contractAddress} chainId={project.token!.chainId} explorer={false} />
              {lockChip ? <TokenLockChip lock={lockChip} /> : null}
              {/*
                Token is not project (data-correctness pass, 2026-09-28): where
                the project's own site names a different contract, the page and
                the API say "Contract mismatch"; the card carries the page's chip.
              */}
              {project.tokenVerification === 'MISMATCH' ? (
                <TokenVerificationChip verification="MISMATCH" className="text-t-meta" />
              ) : project.tokenVerification === 'UNVERIFIED' ? (
                /*
                 * Quiet text, not a chip (outsider audit AOP-09, 2026-10-09):
                 * 82% of published tokens are unverified, and a card's
                 * valuation read as the project's own token's — the page said
                 * "Token unverified", the card nothing. Unknown verification
                 * (no field) prints nothing; VERIFIED stays the quiet default.
                 */
                <span className="text-t-meta text-hey-muted" title={tokenVerificationHelp('UNVERIFIED')} data-testid="token-unverified">
                  {tokenVerificationLabel('UNVERIFIED')}
                </span>
              ) : null}
            </div>
          </>
        ) : (
          /*
           * No token: said once, in the slot a market would take, with the
           * project's own site as its reference — a builder without a token
           * is a complete card, not an empty one. "No token tracked", the
           * market status's own words (2026-10-03, full audit): USDBT's card
           * read "No token" under its own "The first community token you can
           * actually spend" — HEY links none of the launch records carrying its
           * ticker, which says what HEY tracks, not that no token exists.
           */
          <p className="flex min-w-0 items-baseline justify-between gap-3 text-t-ui" data-testid="no-token">
            <span className="shrink-0 text-hey-secondary" title={t('card.noTokenTitle')}>
              {t('card.noToken')}
            </span>
            {project.websiteUrl ? (
              <span className="min-w-0 truncate text-hey-secondary" data-testid="website" title={project.websiteUrl}>
                {hostOf(project.websiteUrl)}
              </span>
            ) : null}
          </p>
        )}

        {origin}
        </div>
      )}
    </article>
  );
}

/**
 * Responsive grid: one column on a phone, two on a tablet, three across the
 * 1280px shell, where each card keeps well over 300px.
 *
 * `auto-fill`, not `auto-fit`: auto-fit collapses the empty tracks, so a row
 * holding a single project would stretch that one card across the whole page.
 * Keeping the tracks means one card stays one column wide and the row simply
 * looks short, which is the honest shape of the data.
 */
export function CardGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))]',
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Helpful empty states rather than blank screens (UI/UX V2 section 39).
 *
 * `align="start"` is a page's own empty or signed-out state (design audit 2026-12-11, F10): a panel at most 560 px wide on
 * the page's left edge under its head, an optional icon, one sentence of why, the one action and one quiet link back —
 * so a sign-in page or a closed form reads as a designed state, not a heading floating over empty ground. The centred
 * form stays for an empty list inside a page.
 */
export function EmptyState({
  title,
  hint,
  icon,
  action,
  back,
  align = 'center',
  testId,
  className,
}: {
  title: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  back?: ReactNode;
  align?: 'center' | 'start';
  testId?: string;
  className?: string;
}) {
  if (align === 'start') {
    return (
      <div className={cn('lg-panel mt-6 max-w-[560px] p-4 sm:p-5', className)} data-testid={testId}>
        <div className="flex items-start gap-3">
          {icon ? (
            <span aria-hidden="true" className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-control border border-hey-border bg-hey-subtle text-hey-secondary">
              {icon}
            </span>
          ) : null}
          <div className="min-w-0">
            <p className="text-t-section font-semibold text-hey-ink">{title}</p>
            {hint ? <div className="mt-1 text-t-body text-hey-secondary">{hint}</div> : null}
            {action || back ? (
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                {action}
                {back ? <div className="text-t-ui text-hey-secondary">{back}</div> : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className={cn('lg-panel p-12 text-center', className)} data-variant="empty" data-testid={testId}>
      <p className="text-t-prose font-medium">{title}</p>
      {hint ? <p className="mt-1.5 text-t-prose text-hey-secondary">{hint}</p> : null}
    </div>
  );
}

/*
 * `launch_pool_no_trades` means nothing traded in the launch pool in the last
 * day (`TOKEN_MARKET_REASON_WORDS`), not that it never traded (2026-10-09, red
 * team RT2-06): the card said "no trades yet" over a pool with a trade history.
 */
const LAUNCH_POOL_NO_TRADES_WORDS = 'Launch pool, no trades in the last day';

const STAGE_WORDS: Record<NonNullable<ProjectCardData['launchStage']>, string> = {
  CURVE: 'on the launch curve',
  GRADUATED: 'graduated from its curve',
  DEX: 'in a DEX pool',
};

/**
 * What the Market Lens line prints for each classifier reason (2026-11-12, state-machine audit F7): one exhaustive table,
 * so a reason added to `TOKEN_MARKET_REASONS` without a rule here fails the type check. Before it an if-chain named five
 * of the eight unconfirmed reasons, and `liquidity_not_current` printed a liquidity figure with no age.
 *  - `figures`: the reading's liquidity, volume, trades and move (with a clause when the volume is not reported);
 *  - `dated_liquidity`: the same, the liquidity figure only beside its age, which the reason says is over a week;
 *  - `words`: the sentence alone, no figure (the reading's figures are what is not confirmed);
 *  - `launch_pool`: the launch pool's own presentation (its "liquidity" is the token's own supply).
 * A launch pool is decided by `isLaunchPoolOnlyMarket` first, since it reads the status beside the reason.
 */
type LensRule =
  | { kind: 'figures'; volumeMissing?: string }
  | { kind: 'dated_liquidity'; minDays: number; undated: string }
  | { kind: 'words'; words: string }
  | { kind: 'launch_pool' };

const FIGURES: LensRule = { kind: 'figures' };

export const LENS_WORDS: Readonly<Record<TokenMarketReason, LensRule>> = {
  trades_observed: FIGURES,
  no_trades_24h: FIGURES,
  no_liquidity_reading: FIGURES,
  no_recent_reading_after_market: FIGURES,
  readings_stale: FIGURES,
  no_readings: FIGURES,
  liquidity_reading_stale_after_market: FIGURES,
  launch_pool_trading: { kind: 'launch_pool' },
  launch_pool_volume_unknown: { kind: 'words', words: 'Launch pool, trading unknown' },
  launch_pool_no_trades: { kind: 'words', words: LAUNCH_POOL_NO_TRADES_WORDS },
  readings_implausible: { kind: 'words', words: 'Reported liquidity not confirmed' },
  // The reading's own pool is nearly empty while another pool holds the liquidity: neither figure is this pool's market.
  liquidity_in_another_pool: { kind: 'words', words: 'Liquidity read in another pool' },
  no_volume_24h: FIGURES,
  pool_readings_disagree: { kind: 'words', words: 'Pool readings disagree' },
  removal_unconfirmed: { kind: 'words', words: 'Liquidity fall not confirmed' },
  liquidity_gone_after_market: FIGURES,
  no_liquidity: FIGURES,
  liquidity_far_below_peak: FIGURES,
  liquidity_below_threshold: FIGURES,
  liquidity_below_exit_threshold: FIGURES,
  liquidity_and_volume: FIGURES,
  not_a_fungible_token: FIGURES,
  reading_not_current: FIGURES,
  // A liquid pool no reading of the last 36 hours measured a volume for (2026-10-12, DI-4).
  volume_unknown: { kind: 'figures', volumeMissing: '24 h volume not reported' },
  // A traded market whose depth reading is over a week old (2026-10-16, #139): the figure only beside its age.
  liquidity_not_current: { kind: 'dated_liquidity', minDays: 7, undated: 'Liquidity last read more than 7 days ago' },
  // The pool is almost all the token itself (2026-11-10): its "liquidity" is never printed as a depth figure.
  liquidity_quote_side_thin: { kind: 'words', words: 'Reported liquidity is mostly the token itself' },
};

function lensRuleFor(project: ProjectCardData): LensRule {
  if (project.tokenMarketStatus === 'TRADING_INACTIVE' && project.tokenMarketReason === 'launch_pool_no_trades') return LENS_WORDS.launch_pool_no_trades;
  if (project.tokenMarketReason === 'launch_pool_volume_unknown') return LENS_WORDS.launch_pool_volume_unknown;
  if (isLaunchPoolOnlyMarket(project.tokenMarketStatus, project.tokenMarketReason)) return { kind: 'launch_pool' };
  if (!isTokenMarketReason(project.tokenMarketReason)) return FIGURES;
  const rule = LENS_WORDS[project.tokenMarketReason];
  // `launch_pool_trading` beside a status the launch-pool test did not take prints the figures, as before.
  return rule.kind === 'launch_pool' || (rule.kind === 'words' && project.tokenMarketReason === 'launch_pool_no_trades') ? FIGURES : rule;
}

const tradesPhrase = (project: ProjectCardData): string | undefined =>
  project.buys24h !== undefined && project.sells24h !== undefined ? `${project.buys24h.toLocaleString('en-US')} buys · ${project.sells24h.toLocaleString('en-US')} sells` : undefined;

/** Whole days since the reading, or undefined when its time is not held. */
function readingAgeDays(observedAt: Date | undefined, now: Date): number | undefined {
  if (!observedAt) return undefined;
  const days = Math.floor((now.getTime() - observedAt.getTime()) / 86_400_000);
  return Number.isFinite(days) ? days : undefined;
}

/**
 * The Market Lens line: what the reading says about the pool, in words, with
 * nothing invented. A launch pool nobody traded says so; a reading without a
 * liquidity figure says which stage the token is in instead of printing a
 * dash; no reading at all names the stage or says the market is unread.
 */
export function marketLensLine(project: ProjectCardData, now: Date = new Date()): string {
  const parts: string[] = [];
  const liquidity = formatUsdCompact(project.liquidityUsd);
  const volume = formatUsdCompact(project.volume24hUsd);
  const rule = lensRuleFor(project);
  if (rule.kind === 'words') {
    parts.push(rule.words);
  } else if (rule.kind === 'launch_pool') {
    // The pool's "liquidity" is the token's own supply, never a depth figure (RT2-01); its trades are real and stay.
    parts.push(LAUNCH_POOL_ONLY_PRESENTATION.label);
    if (volume) parts.push(`24 h volume ${volume}`);
    const trades = tradesPhrase(project);
    if (trades) parts.push(trades);
  } else {
    if (rule.kind === 'dated_liquidity') {
      // Never a liquidity figure without its age: printed only when the reading's own date shows the age the reason says.
      const days = readingAgeDays(project.marketCapObservedAt, now);
      parts.push(liquidity && days !== undefined && days >= rule.minDays ? `Liquidity ${liquidity}, read ${days} days ago` : rule.undated);
    } else if (liquidity) {
      parts.push(`Liquidity ${liquidity}`);
    }
    if (volume) parts.push(`24 h volume ${volume}`);
    else if (rule.kind === 'figures' && rule.volumeMissing) parts.push(rule.volumeMissing);
    const trades = tradesPhrase(project);
    if (trades) parts.push(trades);
    const move = formatPercentChange(project.priceChange24hPct);
    if (move) parts.push(`${move} / 24 h`);
  }
  if (project.launchStage === 'DEX' && project.marketVenue) parts.push(`in a ${project.marketVenue} pool`);
  else if (project.launchStage) parts.push(STAGE_WORDS[project.launchStage]);
  if (project.onchainEvents24h !== undefined) parts.push(eventsPhrase(project.onchainEvents24h));
  if (parts.length === 0) return project.marketCapUsd === undefined ? 'No market reading yet' : 'No liquidity figure from this source';
  return parts.join(' · ');
}

/** A price move as "+4.2%" / "−12.0%"; nothing for an absent figure. */
export function formatPercentChange(pct: number | undefined): string | undefined {
  if (pct === undefined || !Number.isFinite(pct)) return undefined;
  const rounded = Math.abs(pct) >= 100 ? Math.round(Math.abs(pct)).toLocaleString('en-US') : Math.abs(pct).toFixed(1);
  return `${pct < 0 ? '−' : '+'}${rounded}%`;
}

const eventsPhrase = (count: number): string => `${count.toLocaleString('en-US')} on-chain event${count === 1 ? '' : 's'} / 24 h`;

/**
 * What the context line says about trading for each classifier reason (2026-11-12, state-machine audit F7): exhaustive,
 * so a new reason must be placed. A reason whose clause says whether the token traded in the last day gives its words;
 * The status speaks first (an active market traded, an inactive one did not); a reason's words answer for any other
 * status, and null says nothing — never a guess.
 */
export const TRADE_CONTEXT_WORDS: Readonly<Record<TokenMarketReason, string | null>> = {
  trades_observed: 'Traded in the last 24 h',
  no_trades_24h: 'No trades in 24 h',
  no_liquidity_reading: null,
  no_recent_reading_after_market: null,
  readings_stale: null,
  no_readings: null,
  liquidity_reading_stale_after_market: null,
  launch_pool_trading: null,
  launch_pool_volume_unknown: 'Launch pool, trading unknown',
  launch_pool_no_trades: LAUNCH_POOL_NO_TRADES_WORDS,
  readings_implausible: null,
  liquidity_in_another_pool: null,
  no_volume_24h: 'No trades in 24 h',
  pool_readings_disagree: null,
  removal_unconfirmed: null,
  liquidity_gone_after_market: null,
  no_liquidity: null,
  liquidity_far_below_peak: null,
  liquidity_below_threshold: null,
  liquidity_below_exit_threshold: null,
  liquidity_and_volume: 'Traded in the last 24 h',
  not_a_fungible_token: null,
  reading_not_current: null,
  volume_unknown: 'Trading in the last 24 h not reported',
  // "the token traded in the last day, but the newest reading of its pool's liquidity is more than 7 days old".
  liquidity_not_current: 'Traded in the last 24 h',
  liquidity_quote_side_thin: null,
};

/**
 * The context line under an UNKNOWN token card (2026-09-13): what HEY does
 * know when it has nothing to read building from — whether the token traded
 * in the last 24 hours and how many events its contract emitted. Context, never a status;
 * nothing invented, so a card with neither fact gets no line.
 */
export function tradeContextLine(project: ProjectCardData): string | undefined {
  const parts: string[] = [];
  const reasonWords = isTokenMarketReason(project.tokenMarketReason) ? TRADE_CONTEXT_WORDS[project.tokenMarketReason] : null;
  if (isLaunchPoolOnlyMarket(project.tokenMarketStatus, project.tokenMarketReason)) parts.push(`${LAUNCH_POOL_ONLY_PRESENTATION.label} · traded in the last 24 h`);
  else if (project.tokenMarketStatus === 'TRADING_INACTIVE' && project.tokenMarketReason === 'launch_pool_no_trades') parts.push(LAUNCH_POOL_NO_TRADES_WORDS);
  else if (project.tokenMarketStatus === 'ACTIVE_MARKET') parts.push('Traded in the last 24 h');
  else if (project.tokenMarketStatus === 'TRADING_INACTIVE') parts.push('No trades in 24 h');
  else if (reasonWords) parts.push(reasonWords);
  if (project.onchainEvents24h !== undefined) parts.push(eventsPhrase(project.onchainEvents24h));
  return parts.length > 0 ? parts.join(' · ') : undefined;
}


/** "via Pons", "Launch not observed", "Independent": the launch cell as one phrase (the preview's `launchedViaWords`). */
export const launchCellPhrase = (words: ReturnType<typeof cardLaunchWords>): string => (words.takesVia ? `via ${words.label}` : words.label);
