/**
 * The languages heyresearch.xyz reads in (founder, 2026-12-19: "ya setuju plan multi bahasa 7 bahasa tu"; 2026-12-20: "Lagi
 * satu kau patut tambah bahasa bahasa major dunia" added Japanese, Korean, French, German, Russian, Turkish and Thai).
 *
 * English is the default and keeps every URL it had: no prefix, no redirect, no link anywhere breaks. Every other
 * language lives under its own lower-case prefix (`/zh-cn/…`, `/pt-br/…`), because the edge caches a page by its URL
 * alone: a language read from a cookie or `Accept-Language` would serve one reader's language to the next.
 *
 * Only the surfaces translated so far answer under a prefix (`TRANSLATED_PATHS`). Any other prefixed address goes to
 * its English page, so no half-English copy of a page is ever indexed. Phase 2 widens the list; nothing else changes.
 *
 * This module has no React and no Next import: the middleware, the request config, the switcher and the tests share it.
 */
export const LOCALES = ['en', 'zh-CN', 'es', 'pt-BR', 'vi', 'id', 'ms', 'ja', 'ko', 'fr', 'de', 'ru', 'tr', 'th'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE = 'en' satisfies Locale;

/** The request header the middleware sets for a prefixed page. A reader's own copy of it is always dropped first. */
export const LOCALE_HEADER = 'x-hey-locale';

/** The URL segment for each language other than English: lower case, so it sits beside the lower-case project paths. */
export const LOCALE_SEGMENTS: Readonly<Record<Exclude<Locale, 'en'>, string>> = {
  'zh-CN': 'zh-cn',
  es: 'es',
  'pt-BR': 'pt-br',
  vi: 'vi',
  id: 'id',
  ms: 'ms',
  ja: 'ja',
  ko: 'ko',
  fr: 'fr',
  de: 'de',
  ru: 'ru',
  tr: 'tr',
  th: 'th',
};

/** Each language in its own words, as the switcher lists it. Never translated: a reader looks for their own name. */
export const LOCALE_NATIVE_NAMES: Readonly<Record<Locale, string>> = {
  en: 'English',
  'zh-CN': '简体中文',
  es: 'Español',
  'pt-BR': 'Português (Brasil)',
  vi: 'Tiếng Việt',
  id: 'Bahasa Indonesia',
  ms: 'Bahasa Melayu',
  ja: '日本語',
  ko: '한국어',
  fr: 'Français',
  de: 'Deutsch',
  ru: 'Русский',
  tr: 'Türkçe',
  th: 'ไทย',
};

/** The `hreflang` value for each language (BCP 47). `x-default` is English, the unprefixed page. */
export const LOCALE_HREFLANG: Readonly<Record<Locale, string>> = {
  en: 'en',
  'zh-CN': 'zh-CN',
  es: 'es',
  'pt-BR': 'pt-BR',
  vi: 'vi',
  id: 'id',
  ms: 'ms',
  ja: 'ja',
  ko: 'ko',
  fr: 'fr',
  de: 'de',
  ru: 'ru',
  tr: 'tr',
  th: 'th',
};

/** The Open Graph `og:locale` value (language_TERRITORY). */
export const LOCALE_OG: Readonly<Record<Locale, string>> = {
  en: 'en_US',
  'zh-CN': 'zh_CN',
  es: 'es_ES',
  'pt-BR': 'pt_BR',
  vi: 'vi_VN',
  id: 'id_ID',
  ms: 'ms_MY',
  ja: 'ja_JP',
  ko: 'ko_KR',
  fr: 'fr_FR',
  de: 'de_DE',
  ru: 'ru_RU',
  tr: 'tr_TR',
  th: 'th_TH',
};

/**
 * The pages that answer in every language (phase 1): the homepage and a project's page. A path here is the English
 * path, without its prefix. Each pattern is anchored; a query string is not part of the path.
 */
export const TRANSLATED_PATHS: readonly RegExp[] = [/^\/$/, /^\/project\/[A-Za-z0-9-][A-Za-z0-9.-]*\/?$/];

const SEGMENT_TO_LOCALE: ReadonlyMap<string, Exclude<Locale, 'en'>> = new Map(
  (Object.entries(LOCALE_SEGMENTS) as [Exclude<Locale, 'en'>, string][]).map(([locale, segment]) => [segment, locale]),
);

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** The locale a header value names, or English for anything else. */
export function localeOrDefault(value: string | null | undefined): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export function isTranslatedPath(path: string): boolean {
  return TRANSLATED_PATHS.some((pattern) => pattern.test(path));
}

export type LocalePath = {
  locale: Exclude<Locale, 'en'>;
  /** The English path under the prefix: `/zh-cn/project/x` → `/project/x`, `/zh-cn` → `/`. */
  path: string;
  /** The segment as asked. Differs from `LOCALE_SEGMENTS[locale]` only by case (`/zh-CN/…`). */
  segment: string;
};

/**
 * The language a path's first segment names, and the English path under it; undefined for an unprefixed path. The
 * segment is matched without regard to case, so `/zh-CN` is found and the middleware can send it to `/zh-cn`.
 */
export function splitLocalePath(pathname: string): LocalePath | undefined {
  const match = /^\/([A-Za-z-]{2,5})(\/.*)?$/.exec(pathname);
  if (!match) return undefined;
  const segment = match[1]!;
  const locale = SEGMENT_TO_LOCALE.get(segment.toLowerCase());
  if (!locale) return undefined;
  const rest = match[2];
  return { locale, path: rest === undefined || rest === '/' ? '/' : rest, segment };
}

/**
 * The address of an English path in a language: prefixed when the page answers in that language, the English path
 * otherwise (no hop through a redirect). A query string and a fragment are kept. An absolute URL, a protocol-relative
 * one and anything that is not a path pass through unchanged.
 */
export function localizedHref(locale: Locale, href: string): string {
  if (locale === DEFAULT_LOCALE || !href.startsWith('/') || href.startsWith('//')) return href;
  const cut = href.search(/[?#]/);
  const path = cut === -1 ? href : href.slice(0, cut);
  const tail = cut === -1 ? '' : href.slice(cut);
  if (splitLocalePath(path)) return href;
  if (!isTranslatedPath(path)) return href;
  const segment = LOCALE_SEGMENTS[locale];
  return `/${segment}${path === '/' ? '' : path}${tail}`;
}

/** Every language's address for one English path that is translated: `hreflang` alternates and the sitemap read it. */
export function localeAlternates(path: string): Record<Locale, string> {
  return Object.fromEntries(LOCALES.map((locale) => [locale, localizedHref(locale, path)])) as Record<Locale, string>;
}
