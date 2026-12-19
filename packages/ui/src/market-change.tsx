import { useTranslations } from 'next-intl';
import type { JSX } from 'react';

import { cn } from './cn';
import { MARKET_WINDOW_KEYS, MARKET_WINDOW_WORDS, type StatesTranslator } from './state-words';

/**
 * A measured price move, printed one way everywhere (Terminal redesign,
 * 2026-09-26; CLAUDE.md UI rule 13).
 *
 * Market direction may be green and red, but only for a direction HEY
 * measured, and never by colour alone: up carries ▲ and a plus, down carries
 * ▼ and a true minus (U+2212), and every case has a sentence for a screen
 * reader. A move that rounds to zero is flat and uncoloured; a missing figure
 * is a dash, never 0; a stale reading keeps its arrow and sign but loses its
 * colour, because an old move is not the current one.
 *
 * Server-safe: no state, no effects, no `'use client'`. Every surface other
 * than the chart prints a move through this component rather than reaching
 * for a `text-market-*` class itself.
 *
 * Its words — the screen reader's sentence and "· 3d old" — are in the reader's language (multi-language phase 1,
 * 2026-12-19), read from `statesClient.marketChange` (the chart is a client component). `describeMarketChange` keeps
 * the English for a caption, an `aria-label` or a sentence composed elsewhere.
 */
export type MarketDirection = 'up' | 'down' | 'flat' | 'unknown';

export type MarketChangeSize = 'meta' | 'ui' | 'title';

export type MarketChangeProps = {
  /** The move in per cent (4.2 means +4.2%). Absent or not finite prints a dash. */
  pct?: number | undefined;
  /** '24h' | '1D' | '7D' | '30D' | '90D' | '1Y' | 'All' | 'since event' */
  window: string;
  /** An old reading, e.g. `{ age: '3d' }`: no colour, then "· 3d old". */
  stale?: { age: string } | undefined;
  /** Print the window label after the figure. Default true. */
  showWindow?: boolean | undefined;
  /**
   * The window as printed, when the short label would mislead (full audit, 2026-10-03): a 90D range
   * over 24 days of history prints "over 24 days (all HEY holds)", never a bare "24D".
   */
  windowLabel?: string | undefined;
  /** Type step for the figure. Default 'ui'. */
  size?: MarketChangeSize | undefined;
  /** A move at or past this many per cent prints ">1,000%" (`describeMarketChange`); absent, every figure prints as measured. */
  ceiling?: number | undefined;
  className?: string | undefined;
};

const MINUS = '−';

const measured = (pct: number | undefined): pct is number => pct !== undefined && Number.isFinite(pct);

/** The magnitude as printed: grouped integer from 100, else `decimals` places. */
const magnitude = (abs: number, decimals: number): string =>
  abs >= 100 ? Math.round(abs).toLocaleString('en-US') : abs.toFixed(decimals);

/**
 * The direction of a move, decided after rounding to what is printed: a move
 * of −0.04% prints `0.0%`, so it is flat, never a red "down 0.0".
 */
export function changeDirection(pct: number | undefined, decimals = 1): MarketDirection {
  if (!measured(pct)) return 'unknown';
  if (Number(magnitude(Math.abs(pct), decimals).replace(/,/g, '')) === 0) return 'flat';
  return pct > 0 ? 'up' : 'down';
}

/** The window as a spoken phrase: "over 24 hours", "since the event". */
export function marketWindowPhrase(window: string): string {
  const days = /^(\d+)D$/.exec(window);
  if (!MARKET_WINDOW_WORDS[window] && days) return `over ${days[1]} day${days[1] === '1' ? '' : 's'}`;
  return MARKET_WINDOW_WORDS[window] ?? `over ${window}`;
}

/** The window phrase in the reader's words: the same three cases, read by key. */
function marketWindowPhraseIn(t: StatesTranslator, window: string): string {
  const key = MARKET_WINDOW_KEYS[window];
  if (key) return t(`marketChange.window.${key}`);
  const days = /^(\d+)D$/.exec(window);
  if (days) return t('marketChange.overDays', { count: Number(days[1]) });
  return t('marketChange.overWindow', { window });
}

export type MarketChangeText = {
  direction: MarketDirection;
  /** What is printed: `▲ +4.2%`, `▼ −4.2%`, `0.0%` or `—`. */
  text: string;
  /** What a screen reader hears: "up 4.2 percent over 24 hours". */
  spoken: string;
};

/** What a screen reader hears, as parts: one rule for the English and the reader's words. */
type SpokenParts =
  | { kind: 'notReported'; window: string }
  | { kind: 'notReportedSinceEvent' }
  | { kind: 'unchanged' | 'up' | 'down' | 'upMore' | 'downMore'; value?: string; window: string; staleAge?: string | undefined };

function marketChangeParts(
  pct: number | undefined,
  window: string,
  options: { stale?: { age: string } | undefined; decimals?: number; ceiling?: number | undefined },
): { direction: MarketDirection; text: string; spoken: SpokenParts } {
  const decimals = options.decimals ?? 1;
  const direction = changeDirection(pct, decimals);
  const staleAge = options.stale?.age;
  if (direction === 'unknown' || !measured(pct)) {
    return { direction: 'unknown', text: '—', spoken: window === 'since event' ? { kind: 'notReportedSinceEvent' } : { kind: 'notReported', window } };
  }
  if (direction === 'flat') return { direction, text: `${(0).toFixed(decimals)}%`, spoken: { kind: 'unchanged', window, staleAge } };
  const ceiling = options.ceiling;
  if (ceiling !== undefined && Math.abs(pct) >= ceiling) {
    const value = ceiling.toLocaleString('en-US');
    return direction === 'up'
      ? { direction, text: `▲ +>${value}%`, spoken: { kind: 'upMore', value, window, staleAge } }
      : { direction, text: `▼ ${MINUS}>${value}%`, spoken: { kind: 'downMore', value, window, staleAge } };
  }
  const value = magnitude(Math.abs(pct), decimals);
  return direction === 'up'
    ? { direction, text: `▲ +${value}%`, spoken: { kind: 'up', value, window, staleAge } }
    : { direction, text: `▼ ${MINUS}${value}%`, spoken: { kind: 'down', value, window, staleAge } };
}

const SPOKEN_ENGLISH: Readonly<Record<'unchanged' | 'up' | 'down' | 'upMore' | 'downMore', (value: string, window: string) => string>> = {
  unchanged: (_value, window) => `unchanged ${window}`,
  up: (value, window) => `up ${value} percent ${window}`,
  down: (value, window) => `down ${value} percent ${window}`,
  upMore: (value, window) => `up more than ${value} percent ${window}`,
  downMore: (value, window) => `down more than ${value} percent ${window}`,
};

function spokenEnglish(parts: SpokenParts): string {
  if (parts.kind === 'notReportedSinceEvent') return 'change since the event not reported';
  if (parts.kind === 'notReported') return `${parts.window} change not reported`;
  const sentence = SPOKEN_ENGLISH[parts.kind](parts.value ?? '', marketWindowPhrase(parts.window));
  return parts.staleAge !== undefined ? `${sentence}, reading ${parts.staleAge} old` : sentence;
}

function spokenIn(t: StatesTranslator, parts: SpokenParts): string {
  if (parts.kind === 'notReportedSinceEvent') return t('marketChange.notReportedSinceEvent');
  if (parts.kind === 'notReported') return t('marketChange.notReported', { window: parts.window });
  const sentence = t(`marketChange.${parts.kind}`, { value: parts.value ?? '', window: marketWindowPhraseIn(t, parts.window) });
  return parts.staleAge !== undefined ? t('marketChange.staleReading', { sentence, age: parts.staleAge }) : sentence;
}

/**
 * The words of a move without the markup, for a caption, an `aria-label` or
 * a sentence. `MarketChange` renders exactly this.
 */
export function describeMarketChange(
  pct: number | undefined,
  window: string,
  /** `ceiling` (UI audit 2026-10-30): a move at or past it prints ">1,000%" and is spoken "more than 1,000 percent"; the figure is unchanged. */
  options: { stale?: { age: string } | undefined; decimals?: number; ceiling?: number | undefined } = {},
): MarketChangeText {
  const { direction, text, spoken } = marketChangeParts(pct, window, options);
  return { direction, text, spoken: spokenEnglish(spoken) };
}

const TONE: Readonly<Record<MarketDirection, string>> = {
  up: 'text-market-up',
  down: 'text-market-down',
  flat: 'text-market-flat',
  unknown: 'text-hey-unavailable',
};

const SIZE: Readonly<Record<MarketChangeSize, string>> = {
  meta: 'text-t-meta',
  ui: 'text-t-ui',
  title: 'text-t-title',
};

export function MarketChange({
  pct,
  window,
  stale,
  showWindow = true,
  windowLabel,
  size = 'ui',
  ceiling,
  className,
}: MarketChangeProps): JSX.Element {
  const t = useTranslations('statesClient') as unknown as StatesTranslator;
  const parts = marketChangeParts(pct, window, { stale, ceiling });
  const { direction, text } = parts;
  const spoken = spokenIn(t, parts.spoken);
  const isStale = stale !== undefined && direction !== 'unknown';
  return (
    <span
      data-direction={direction}
      {...(isStale ? { 'data-stale': 'true' } : {})}
      className={cn('inline-flex items-baseline gap-1 whitespace-nowrap tabular-nums', className)}
    >
      <span aria-hidden="true" className={cn(SIZE[size], 'font-medium', isStale ? 'text-hey-unavailable' : TONE[direction])}>
        {text}
      </span>
      {showWindow ? (
        <span aria-hidden="true" className="text-t-meta text-hey-secondary">
          {windowLabel ?? window}
        </span>
      ) : null}
      {isStale ? (
        <span aria-hidden="true" className="text-t-meta text-hey-unavailable">
          {t('marketChange.old', { age: stale.age })}
        </span>
      ) : null}
      <span className="sr-only">{spoken}</span>
    </span>
  );
}
