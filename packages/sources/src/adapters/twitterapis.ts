import { z } from 'zod';

import { errorResult, type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { SourceError } from '../errors';
import type { HttpResponse } from '../http/client';
import { performSourceFetch } from '../http/perform';

/**
 * twitterapis.com (2026-12-19, founder's choice after twitterapi.io shut its API for every customer that day): an
 * independent, pay-per-call X data API, not affiliated with X. HEY reads, through it, the same few things it read
 * before and nothing else:
 *
 *  - `GET /twitter/user/info?username=<handle>`: the state of a project's OFFICIAL X account — its stable user id, the
 *    handle as read, the display name, when it was created, the verification flags, the links on its profile. A 404
 *    there collapses suspended, deleted and never-existed into one answer, so HEY then asks `GET /twitter/user/status`
 *    (`alive`, `suspended`, `not_found`, `unavailable`) and keeps what it says, never a guess;
 *  - `GET /twitter/user/tweets?user_id=<id>`: the newest page of that account's own posts;
 *  - the reads of the 2026-10-18 extension below (profiles by stable id, one page of a fixed discovery query, the
 *    accounts X returns for a project's name) and HEY's own balance (`GET /account/me`, free).
 *
 * Never anyone else's account, never followers, never mentions or a search of people. No follower, following or
 * engagement count leaves this adapter: popularity is not research. Every answer is untrusted: validated with Zod,
 * capped in size and string length, read only from the API's own host (an answer that redirected anywhere else is
 * refused whole), and refused when it answers a different question than the one asked. The key travels only in the
 * `Authorization: Bearer` header, which the HTTP client never carries to another host.
 *
 * Cost (provider's pricing, read 2026-12-19): $0.0008 a call whatever it returns (about twenty posts a page), $0.004 a
 * `tweet/thread`, $0.0008 an account of a batch; a 400, 503 or 504 is not billed. HEY meters it in its own credit, one
 * hundred-thousandth of a US dollar — the same value a twitterapi.io credit had — so a call books
 * {@link TWITTERAPIS_CALL_CREDITS} (80) and the 60,000-credit day is $0.60 as before. Every request sent is metered, a
 * timeout or a refusal too, because HEY cannot see what the provider billed: the meter errs high, never low.
 */
export const TWITTERAPIS_BASE_URL = 'https://api.twitterapis.com';

/** HEY's X credit: one hundred-thousandth of a US dollar (2026-12-19), the value a twitterapi.io credit had. */
export const TWITTERAPIS_CREDITS_PER_USD = 100_000;
/** One standard read call, $0.0008 (provider pricing, 2026-12-19). */
export const TWITTERAPIS_CALL_CREDITS = 80;
/** One `tweet/thread` call, $0.004. */
export const TWITTERAPIS_THREAD_CREDITS = 400;
/** The floor of any call HEY sends: one standard read. */
export const TWITTERAPIS_MIN_CREDITS = TWITTERAPIS_CALL_CREDITS;
/**
 * The most one profile read costs: `user/info`, and `user/status` after a 404 (two calls). A read that answered on the
 * first call books one.
 */
export const TWITTERAPIS_PROFILE_CREDITS = 2 * TWITTERAPIS_CALL_CREDITS;
/** One page of an account's posts is about twenty posts, and one call. */
export const TWITTERAPIS_POSTS_PER_PAGE = 20;
export const TWITTERAPIS_MAX_PAGE_CREDITS = TWITTERAPIS_CALL_CREDITS;

/** Dollars as HEY's X credits (whole credits, rounded down). */
export const twitterApisCreditsOfUsd = (usd: number): number => Math.floor(usd * TWITTERAPIS_CREDITS_PER_USD + 1e-9);
/** HEY's X credits as dollars, for a person to read. */
export const twitterApisUsdOfCredits = (credits: number): number => credits / TWITTERAPIS_CREDITS_PER_USD;

/** How much of a post's text HEY keeps. */
export const X_POST_TEXT_MAX = 280;

const HANDLE = /^[A-Za-z0-9_]{1,15}$/;
const USER_ID = /^\d{1,25}$/;
const PROFILE_MAX_BYTES = 64 * 1024;
const POSTS_MAX_BYTES = 2 * 1024 * 1024;
const MAX_PROFILE_URLS = 20;
const MAX_POST_URLS = 20;

export type XAccountReading =
  | {
      kind: 'ACTIVE';
      userId: string;
      /** The handle as X spells it now. */
      userName: string;
      displayName?: string;
      createdAt?: Date;
      isBlueVerified?: boolean;
      verifiedType?: string;
      /** The links on the profile: the bio's and the profile website's expanded URLs, http(s) only. */
      profileUrls: string[];
      /**
       * X's own short links (`https://t.co/…`) the answer gave with no expanded URL beside them (2026-11-08): the profile
       * website of some accounts reaches HEY only as a t.co link, its entities empty. Never a destination by themselves;
       * the sweep follows each one redirect (`resolveXShortLink`) to learn it.
       */
      profileShortLinks?: string[];
      /** The account's own profile picture at 400×400 (`xProfileImageUrl`); absent for X's default picture or none. */
      profileImageUrl?: string;
    }
  | { kind: 'SUSPENDED' | 'UNAVAILABLE'; reason?: string }
  | { kind: 'NOT_FOUND' };

export type XPost = {
  id: string;
  url: string;
  createdAt: Date;
  /** At most {@link X_POST_TEXT_MAX} characters, control characters removed. */
  text: string;
  expandedUrls: string[];
  /** Every 0x-prefixed 40-hex address in the full text or the URLs, lower-cased. */
  contractAddresses: string[];
};

export type XPostsPage = {
  posts: XPost[];
  /** Posts the page returned that HEY does not keep: retweets of others, replies, another author's. */
  skipped: number;
  /** Posts the page returned, kept or not. */
  returned: number;
  hasNextPage: boolean;
};

export type XUserInfoInput = { apiKey: string; userName: string; baseUrl?: string };
export type XLastPostsInput = { apiKey: string; userId: string; baseUrl?: string };

// A numeric id is read as written; one past the safe-integer range would have lost digits and is refused.
export const twitterApisIdSchema = z.union([z.string().regex(USER_ID), z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)]);
const idSchema = twitterApisIdSchema;
const idOf = (value: string | number): string => String(value);
const urlEntity = z.object({ expanded_url: z.string().max(4_096).nullish() }).passthrough();
const urlEntities = z.object({ urls: z.array(urlEntity).max(100).nullish() }).passthrough();
const profileEntities = z.object({ description: urlEntities.nullish(), url: urlEntities.nullish() }).passthrough();

/**
 * One user object as twitterapis answers it (`user/info`, `user/info_by_id`, `user/search`, a batch's `about`). The
 * profile's links sit in `profile_bio.entities` (read live on 2026-12-19: `profile_bio.entities.url.urls[]`, with the
 * website's plain `url` beside it); a top-level `entities` is read too, so either shape gives the same links.
 */
const userData = z
  .object({
    id: idSchema.nullish(),
    username: z.string().max(64).nullish(),
    name: z.string().max(500).nullish(),
    url: z.string().max(4_096).nullish(),
    entities: profileEntities.nullish(),
    profile_bio: z.object({ entities: profileEntities.nullish() }).passthrough().nullish(),
    created_at: z.string().max(64).nullish(),
    is_blue_verified: z.boolean().nullish(),
    verified_type: z.string().max(40).nullish(),
    profile_image_url: z.string().max(1_000).nullish(),
    unavailable: z.boolean().nullish(),
    unavailable_reason: z.string().max(500).nullish(),
    unavailable_message: z.string().max(2_000).nullish(),
  })
  .passthrough();

export type TwitterApisUser = z.infer<typeof userData>;
export const twitterApisUserSchema = userData;

const userInfoSchema = z.object({ user: userData.nullish() }).passthrough();
const userStatusSchema = z
  .object({
    status: z.string().max(40),
    id: z.union([z.string().max(30), z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)]).nullish(),
    reason: z.string().max(500).nullish(),
  })
  .passthrough();

/** One post as twitterapis answers it (snake_case, documented 2026-12-19). */
export const twitterApisPostSchema = z
  .object({
    id: z.union([z.string().max(30), z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)]),
    url: z.string().max(4_096).nullish(),
    text: z.string().max(50_000).nullish(),
    created_at: z.string().max(64).nullish(),
    entities: z
      .object({
        urls: z.array(urlEntity).max(100).nullish(),
        user_mentions: z.array(z.object({ screen_name: z.string().max(64).nullish() }).passthrough()).max(100).nullish(),
      })
      .passthrough()
      .nullish(),
    is_retweet: z.boolean().nullish(),
    is_reply: z.boolean().nullish(),
    is_quote: z.boolean().nullish(),
    retweeted_tweet: z.unknown().nullish(),
    quoted_tweet: z.object({ id: z.union([z.string().max(30), z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)]).nullish() }).passthrough().nullish(),
    quoted_status_id: z.union([z.string().max(30), z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)]).nullish(),
    in_reply_to_status_id: z.union([z.string().max(30), z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)]).nullish(),
    conversation_id: z.union([z.string().max(30), z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)]).nullish(),
    author: z.object({ id: idSchema.nullish() }).passthrough().nullish(),
  })
  .passthrough();

export type TwitterApisPost = z.infer<typeof twitterApisPostSchema>;

/** A page of posts: `tweets`, and `next_cursor` (with `has_more` on some endpoints) — no `has_next_page`. */
export const twitterApisPageSchema = (max: number) =>
  z
    .object({
      tweets: z.array(twitterApisPostSchema).max(max).nullish(),
      next_cursor: z.string().max(4_000).nullish(),
      has_more: z.boolean().nullish(),
    })
    .passthrough();

/**
 * Whether a page says more lies beyond it: a cursor, on a page that returned something, unless the answer says there is
 * no more. An empty page is the end (the provider's own rule: stop on an empty array).
 */
export const twitterApisHasMore = (raw: { tweets?: readonly unknown[] | null | undefined; next_cursor?: string | null | undefined; has_more?: boolean | null | undefined }): boolean =>
  (raw.tweets?.length ?? 0) > 0 && Boolean(raw.next_cursor) && raw.has_more !== false;

/** Control characters, zero-width marks and direction overrides: never part of a post HEY prints. */
const isHidden = (code: number): boolean =>
  code < 0x20 || code === 0x7f || (code >= 0x200b && code <= 0x200f) || (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);

/** Text with control and direction-override characters removed, trimmed to `max` characters. */
export function boundedText(value: string | null | undefined, max: number): string | undefined {
  if (!value) return undefined;
  const clean = Array.from(
    Array.from(value, (char) => (isHidden(char.codePointAt(0) ?? 0) ? ' ' : char))
      .join('')
      .replace(/\s+/g, ' ')
      .trim(),
  );
  if (clean.length === 0) return undefined;
  return clean.length > max ? `${clean.slice(0, max - 1).join('')}…` : clean.join('');
}

/** X's own short link (`https://t.co/<code>`), normalised, or undefined. */
export function xShortLinkOf(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    if (parsed.hostname.toLowerCase() !== 't.co' || !/^\/[A-Za-z0-9]{4,20}$/.test(parsed.pathname) || parsed.search || parsed.username || parsed.password) return undefined;
    return `https://t.co${parsed.pathname}`;
  } catch {
    return undefined;
  }
}

/**
 * Where one X short link leads, read from its redirect and never followed (2026-11-08). Only `https://t.co/<code>` is
 * ever asked, with HEAD and `redirect: 'manual'`, so HEY connects to X's link service alone and never to the
 * destination; the answer is the `Location` of a 301/302/307/308 when that is an http(s) URL, else undefined. A failed
 * or odd answer is undefined, never an error: the profile then reads as it did before, with no site link.
 */
export async function resolveXShortLink(
  url: string,
  options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<string | undefined> {
  const short = xShortLinkOf(url);
  if (!short) return undefined;
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(short, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(options.timeoutMs ?? 8_000) });
    if (![301, 302, 307, 308].includes(response.status)) return undefined;
    const location = response.headers.get('location');
    const target = cleanUrl(location);
    return target && xShortLinkOf(target) === undefined ? target : undefined;
  } catch {
    return undefined;
  }
}

/** An http(s) URL of sane length, or undefined; X's own short links are not a destination. */
export function cleanUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 2_048) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
  if (parsed.username || parsed.password) return undefined;
  if (parsed.hostname.toLowerCase() === 't.co') return undefined;
  return parsed.toString();
}

function uniqueUrls(values: readonly (string | null | undefined)[], max: number): string[] {
  const out: string[] = [];
  for (const value of values) {
    const url = cleanUrl(value);
    if (url && !out.includes(url)) out.push(url);
    if (out.length >= max) break;
  }
  return out;
}

const ADDRESS = /\b0x[0-9a-fA-F]{40}\b/g;

/**
 * Every 0x-prefixed 40-hex address in a post's text and links, lower-cased and once each. An address is a
 * string here: whether it is a contract (never an account) is the chain's to say, and nothing reads it as
 * one until the founder rules (`x_names_contract`, unused).
 */
export function contractAddressesIn(text: string | null | undefined, urls: readonly string[] = []): string[] {
  const found = new Set<string>();
  for (const source of [text ?? '', ...urls]) {
    for (const match of source.slice(0, 50_000).matchAll(ADDRESS)) found.add(match[0].toLowerCase());
    if (found.size >= 20) break;
  }
  return [...found].slice(0, 20);
}

export function parseXDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? undefined : at;
}

/** The answer must come from the API's own host: a redirect elsewhere is refused (credentials are dropped by the client; the answer is too). */
export function answeredByTwitterApis(response: HttpResponse, base: string): boolean {
  if (!response.url) return true;
  try {
    return new URL(response.url).host === new URL(base).host;
  } catch {
    return false;
  }
}

export const twitterApisWrongHost = (): SourceError => new SourceError('INVALID_RESPONSE', 'the answer came from another host than the API');

/** The request headers of every call: the key as a bearer token, JSON only. */
export const twitterApisHeaders = (apiKey: string): Record<string, string> => ({ authorization: `Bearer ${apiKey}`, accept: 'application/json' });

/** The API root without a trailing slash. */
export const twitterApisBase = (baseUrl: string | undefined): string => (baseUrl ?? TWITTERAPIS_BASE_URL).replace(/\/+$/, '');

/**
 * What a call cost: `perRequest` for every request sent — a timeout or a refusal too, since HEY cannot know whether
 * the provider billed it — so the meter errs high, never low.
 */
export const twitterApisMetered = <T>(result: SourceResult<T>, perRequest: number): SourceResult<T> => ({
  ...twitterApisOutcome(result),
  meteredUnits: Math.max(TWITTERAPIS_MIN_CREDITS, perRequest) * Math.max(1, result.attempts ?? 1),
});

/**
 * A 410 is the API gone for everyone (what twitterapi.io answered every customer from 19 Dec 2026), never "this account
 * or post is gone": the HTTP client reads 404, 410 and 451 alike as missing, so a twitterapis 410 is turned back into a
 * provider error here. It is then counted as an error on the meter and read as a source that did not answer
 * ({@link twitterApisNotAnswered}), never as an account or post that no longer exists.
 */
export function twitterApisOutcome<T>(result: SourceResult<T>): SourceResult<T> {
  if (result.status !== 'missing' || result.httpStatus !== 410) return result;
  const { data: _data, ...rest } = result;
  return { ...rest, status: 'error', errorCode: 'UPSTREAM_ERROR', errorMessage: 'twitterapis answered 410 Gone: the API did not answer, and nothing about what was asked is learned' } as SourceResult<T>;
}

/**
 * Whether a read failed because twitterapis did not answer for anyone (2026-12-19), not because of the one thing asked:
 * the key refused (401), the balance spent (402), the API gone (410, what twitterapi.io answered every customer when it
 * shut), the provider's own capacity (`503 no_capacity`, measured live on 2026-12-19, and every other 5xx), or no answer
 * at all (a timeout, the network, the name not resolving). A 404 is about the account or post asked, a 403 about a
 * protected one, and a 429 is the rate limit's own path. A sweep that meets such a read stops and waits: the source did
 * not answer, and nothing about any account, post or project is learned from it — never a run "completed" on nothing.
 */
export function twitterApisNotAnswered(result: Pick<SourceResult<unknown>, 'status' | 'errorCode' | 'httpStatus'>): boolean {
  if (result.status === 'fresh' || result.status === 'not_modified' || result.status === 'rate_limited') return false;
  const status = result.httpStatus;
  if (typeof status === 'number') return status === 401 || status === 402 || status === 410 || status >= 500;
  return result.errorCode === 'TIMEOUT' || result.errorCode === 'NETWORK' || result.errorCode === 'DNS_UNRESOLVED' || result.errorCode === 'UPSTREAM_ERROR';
}

/** One user object as a reading, whoever asked for it; a handle check is the caller's. */
export function readingOfTwitterApisUser(data: TwitterApisUser): XAccountReading | { error: string } {
  if (data.unavailable === true) {
    const words = `${data.unavailable_reason ?? ''} ${data.unavailable_message ?? ''}`;
    const reason = boundedText(data.unavailable_reason ?? data.unavailable_message, 120);
    return /suspend/i.test(words) ? { kind: 'SUSPENDED', ...(reason ? { reason } : {}) } : { kind: 'UNAVAILABLE', ...(reason ? { reason } : {}) };
  }
  if (data.id === null || data.id === undefined || !data.username) return { error: 'an account without an id or a handle' };
  if (!HANDLE.test(data.username)) return { error: 'a handle X would not allow' };
  const expanded = [data.entities, data.profile_bio?.entities].flatMap((entities) =>
    [...(entities?.url?.urls ?? []), ...(entities?.description?.urls ?? [])].map((entry) => entry.expanded_url),
  );
  const displayName = boundedText(data.name, 100);
  const createdAt = parseXDate(data.created_at);
  const verifiedType = boundedText(data.verified_type, 40);
  const profileImageUrl = xProfileImageUrl(data.profile_image_url);
  // A t.co link with nothing expanded beside it: kept apart, so the sweep can learn where it leads (2026-11-08).
  const shortLinks = expanded.some((url) => cleanUrl(url)) ? [] : [data.url].map(xShortLinkOf).filter((url): url is string => url !== undefined);
  return {
    kind: 'ACTIVE',
    userId: idOf(data.id),
    userName: data.username,
    ...(displayName ? { displayName } : {}),
    ...(createdAt ? { createdAt } : {}),
    ...(typeof data.is_blue_verified === 'boolean' ? { isBlueVerified: data.is_blue_verified } : {}),
    ...(verifiedType ? { verifiedType } : {}),
    profileUrls: uniqueUrls([...expanded, data.url], MAX_PROFILE_URLS),
    ...(shortLinks.length > 0 ? { profileShortLinks: shortLinks } : {}),
    ...(profileImageUrl ? { profileImageUrl } : {}),
  };
}

/**
 * An account's own profile picture, as HEY stores it (2026-10-31, founder: a confirmed account's X picture is the
 * project's logo): https on pbs.twimg.com under /profile_images/ only — never X's default picture, which lives on
 * abs.twimg.com, nor a post's media — with X's size suffix moved to 400×400 (`_normal`, `_bigger`, `_mini`,
 * `_200x200`), the largest square X serves. Undefined for anything else.
 */
export function xProfileImageUrl(raw: string | null | undefined): string | undefined {
  const value = raw?.trim();
  if (!value || value.length > 600) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:' || url.hostname !== 'pbs.twimg.com' || !url.pathname.startsWith('/profile_images/') || url.username || url.password) return undefined;
  url.search = '';
  url.hash = '';
  url.pathname = url.pathname.replace(/_(normal|bigger|mini|200x200|400x400)(\.[a-z0-9]+)$/i, '_400x400$2');
  return url.toString();
}

function normalizeUserInfo(raw: z.infer<typeof userInfoSchema>, asked: string): XAccountReading | { error: string } {
  const data = raw.user;
  if (!data) return { error: 'an answer without a user' };
  if (data.unavailable !== true && data.username && data.username.toLowerCase() !== asked.toLowerCase()) {
    return { error: `answered for @${boundedText(data.username, 20)} when @${asked} was asked` };
  }
  return readingOfTwitterApisUser(data);
}

/** `user/status`'s word, as a reading. `alive` beside a profile 404 is an account HEY cannot read (protected, or held back). */
export function readingOfTwitterApisStatus(status: string, reason: string | null | undefined): XAccountReading | { error: string } {
  const why = boundedText(reason, 120);
  switch (status.trim().toLowerCase()) {
    case 'suspended':
      return { kind: 'SUSPENDED', ...(why ? { reason: why } : {}) };
    case 'not_found':
      return { kind: 'NOT_FOUND' };
    case 'unavailable':
      return { kind: 'UNAVAILABLE', ...(why ? { reason: why } : {}) };
    case 'alive':
      return { kind: 'UNAVAILABLE', reason: why ?? 'the profile was not returned' };
    default:
      return { error: `an account status HEY does not know: ${boundedText(status, 40) ?? 'empty'}` };
  }
}

const isPostUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && /^(www\.)?(x|twitter)\.com$/i.test(parsed.hostname) && /^\/[A-Za-z0-9_]{1,15}\/status\/\d{1,25}\/?$/.test(parsed.pathname);
  } catch {
    return false;
  }
};

const isRepost = (raw: TwitterApisPost): boolean => raw.is_retweet === true || (raw.retweeted_tweet !== null && raw.retweeted_tweet !== undefined);

function normalizePost(raw: TwitterApisPost, userId: string): XPost | undefined {
  if (isRepost(raw)) return undefined;
  if (raw.is_reply === true || (raw.in_reply_to_status_id !== null && raw.in_reply_to_status_id !== undefined && String(raw.in_reply_to_status_id).trim() !== '')) return undefined;
  if (raw.author?.id !== null && raw.author?.id !== undefined && idOf(raw.author.id) !== userId) return undefined;
  const createdAt = parseXDate(raw.created_at);
  if (!createdAt) return undefined;
  const id = idOf(raw.id);
  if (!USER_ID.test(id)) return undefined;
  const url = raw.url && isPostUrl(raw.url) ? new URL(raw.url).toString() : `https://x.com/i/status/${id}`;
  const expandedUrls = uniqueUrls((raw.entities?.urls ?? []).map((entry) => entry.expanded_url), MAX_POST_URLS);
  return {
    id,
    url,
    createdAt,
    text: boundedText(raw.text, X_POST_TEXT_MAX) ?? '',
    expandedUrls,
    contractAddresses: contractAddressesIn(raw.text, expandedUrls),
  };
}

/** A result carrying an adapter's own refusal of the answer, as an error result with the meter kept. */
function refused<T>(result: SourceResult<unknown>, message: string): SourceResult<T> {
  const { data: _data, ...rest } = result;
  return { ...rest, status: 'error', errorCode: 'INVALID_RESPONSE', errorMessage: message } as SourceResult<T>;
}

export function createTwitterApisUserInfoAdapter(): SourceAdapter<XUserInfoInput, XAccountReading> {
  return {
    name: 'twitterapis:profile',
    canHandle: (input) => input.apiKey.length > 0 && HANDLE.test(input.userName),
    async fetch(input, ctx: SourceContext): Promise<SourceResult<XAccountReading>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', 'not an X handle, or no key; nothing was asked');
      const base = twitterApisBase(input.baseUrl);
      const handle = encodeURIComponent(input.userName);
      const info: SourceResult<XAccountReading | { error: string }> = await performSourceFetch(
        ctx,
        { url: `${base}/twitter/user/info?username=${handle}`, headers: twitterApisHeaders(input.apiKey), conditional: false, allowedContentTypes: ['application/json'], maxBytes: PROFILE_MAX_BYTES },
        {
          schema: userInfoSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 3_600,
          normalize: (raw, response) => {
            if (!answeredByTwitterApis(response, base)) throw twitterApisWrongHost();
            return normalizeUserInfo(raw, input.userName);
          },
        },
      );
      const infoCost = TWITTERAPIS_CALL_CREDITS * Math.max(1, info.attempts ?? 1);
      if (info.status === 'missing' && info.httpStatus === 410) return { ...twitterApisOutcome(info as SourceResult<XAccountReading>), meteredUnits: infoCost };
      if (info.status === 'fresh' && info.data && !('error' in info.data)) return { ...(info as SourceResult<XAccountReading>), meteredUnits: infoCost };
      if (info.data && 'error' in info.data) return { ...refused<XAccountReading>(info, info.data.error), meteredUnits: infoCost };
      if (info.httpStatus !== 404) return { ...(info as SourceResult<XAccountReading>), meteredUnits: infoCost };

      // A profile 404 is suspended, deleted or never existed alike: the status read says which, or nothing is learned.
      const status: SourceResult<XAccountReading | { error: string }> = await performSourceFetch(
        ctx,
        { url: `${base}/twitter/user/status?username=${handle}`, headers: twitterApisHeaders(input.apiKey), conditional: false, allowedContentTypes: ['application/json'], maxBytes: PROFILE_MAX_BYTES },
        {
          schema: userStatusSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 3_600,
          normalize: (raw, response) => {
            if (!answeredByTwitterApis(response, base)) throw twitterApisWrongHost();
            return readingOfTwitterApisStatus(raw.status, raw.reason);
          },
        },
      );
      const cost = infoCost + TWITTERAPIS_CALL_CREDITS * Math.max(1, status.attempts ?? 1);
      const attempts = Math.max(1, info.attempts ?? 1) + Math.max(1, status.attempts ?? 1);
      if (status.data && 'error' in status.data) return { ...refused<XAccountReading>(status, status.data.error), attempts, meteredUnits: cost };
      return { ...twitterApisOutcome(status as SourceResult<XAccountReading>), attempts, meteredUnits: cost };
    },
  };
}

export function createTwitterApisLastPostsAdapter(): SourceAdapter<XLastPostsInput, XPostsPage> {
  return {
    name: 'twitterapis:posts',
    canHandle: (input) => input.apiKey.length > 0 && USER_ID.test(input.userId),
    async fetch(input, ctx: SourceContext): Promise<SourceResult<XPostsPage>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', 'not an X user id, or no key; nothing was asked');
      const base = twitterApisBase(input.baseUrl);
      const result: SourceResult<XPostsPage> = await performSourceFetch(
        ctx,
        { url: `${base}/twitter/user/tweets?user_id=${encodeURIComponent(input.userId)}`, headers: twitterApisHeaders(input.apiKey), conditional: false, allowedContentTypes: ['application/json'], maxBytes: POSTS_MAX_BYTES },
        {
          schema: twitterApisPageSchema(100),
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 3_600,
          normalize: (raw, response) => {
            if (!answeredByTwitterApis(response, base)) throw twitterApisWrongHost();
            const page = raw.tweets ?? [];
            const posts: XPost[] = [];
            for (const entry of page) {
              const post = normalizePost(entry, input.userId);
              if (post && !posts.some((kept) => kept.id === post.id)) posts.push(post);
            }
            return { posts, skipped: page.length - posts.length, returned: page.length, hasNextPage: twitterApisHasMore(raw) };
          },
        },
      );
      return twitterApisMetered(result, TWITTERAPIS_CALL_CREDITS);
    },
  };
}

/*
 * The 2026-10-18 extension (founder: "ya" to the six X-data proposals). Three more reads, each keeping less than the
 * provider returns:
 *
 *  - `GET /twitter/user/info_by_id?user_id=<id>`, once per account HEY already holds by stable id, up to
 *    {@link TWITTERAPIS_BATCH_MAX} to a call: the same full user object as `user/info`, $0.0008 an account. twitterapis
 *    also sells `user/user_about/batch` at the same price an account, but its About object carries the profile website
 *    alone, never the links in the bio, so an account that links its project only from its bio would read as linking
 *    nothing; one profile an account costs the same and keeps every link. An account the answer does not carry (a 404,
 *    or a user object for another id) is reported as missing, never as gone;
 *  - `GET /twitter/tweet/advanced_search?query=…&product=Latest`: one page (about 20) of public posts matching one of
 *    HEY's fixed discovery queries. Only each post's id, date, expanded links and the addresses in its text leave this
 *    adapter — never its text, its author or any count: a post is where a link was found, not a person;
 *  - `GET /twitter/user/search?query=<name>`: the stable ids of the accounts X returns for a project's name and, since
 *    twitterapis answers whole user objects, their profile readings — the caller keeps only one whose profile links the
 *    project's own site, and asks no second call for profiles it already holds.
 */
export const TWITTERAPIS_BATCH_MAX = 20;
export const TWITTERAPIS_SEARCH_PAGE_CREDITS = TWITTERAPIS_CALL_CREDITS;
export const TWITTERAPIS_USER_SEARCH_MAX = 20;
export const TWITTERAPIS_USER_SEARCH_CREDITS = TWITTERAPIS_CALL_CREDITS;

/** What a batch of `accounts` costs at most: every account asked, billed. */
export const batchCredits = (accounts: number): number => Math.max(TWITTERAPIS_MIN_CREDITS, accounts * TWITTERAPIS_CALL_CREDITS);

export type XBatchUsersInput = { apiKey: string; userIds: readonly string[]; baseUrl?: string };
export type XBatchUsers = {
  /** One reading per account the answers carried, keyed by the id asked. */
  accounts: { userId: string; reading: XAccountReading }[];
  /** Ids asked that no answer carried (a 404, an answer about another account): unknown, never read as gone. */
  missing: string[];
};

export function createTwitterApisBatchUsersAdapter(): SourceAdapter<XBatchUsersInput, XBatchUsers> {
  return {
    name: 'twitterapis:profiles-by-id',
    canHandle: (input) =>
      input.apiKey.length > 0 && input.userIds.length > 0 && input.userIds.length <= TWITTERAPIS_BATCH_MAX && input.userIds.every((id) => USER_ID.test(id)),
    async fetch(input, ctx: SourceContext): Promise<SourceResult<XBatchUsers>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', `not 1–${TWITTERAPIS_BATCH_MAX} X user ids, or no key; nothing was asked`);
      const base = twitterApisBase(input.baseUrl);
      const asked = [...new Set(input.userIds)];
      const accounts: XBatchUsers['accounts'] = [];
      const missing: string[] = [];
      let attempts = 0;
      let last: SourceResult<XAccountReading | { error: string } | undefined> | undefined;
      for (const userId of asked) {
        const read: SourceResult<XAccountReading | { error: string } | undefined> = await performSourceFetch(
          ctx,
          { url: `${base}/twitter/user/info_by_id?user_id=${userId}`, headers: twitterApisHeaders(input.apiKey), conditional: false, allowedContentTypes: ['application/json'], maxBytes: PROFILE_MAX_BYTES },
          {
            schema: userInfoSchema,
            parse: (body) => JSON.parse(body) as unknown,
            cacheTtlSeconds: 3_600,
            normalize: (raw, response) => {
              if (!answeredByTwitterApis(response, base)) throw twitterApisWrongHost();
              const user = raw.user;
              // An answer about another account is not this one's.
              if (!user || (user.id !== null && user.id !== undefined && idOf(user.id) !== userId)) return undefined;
              return readingOfTwitterApisUser({ ...user, id: user.id ?? userId });
            },
          },
        );
        attempts += Math.max(1, read.attempts ?? 1);
        last = read;
        const outcome = twitterApisOutcome(read);
        if (outcome.status === 'fresh' && outcome.data && !('error' in outcome.data)) accounts.push({ userId, reading: outcome.data });
        else if (!twitterApisNotAnswered(outcome)) {
          // An answer about this account alone (a 404, a 403, an answer HEY refused): it is read again by its handle.
          missing.push(userId);
        } else {
          // twitterapis answered nobody: the whole read fails, and nothing is learned from it.
          const { data: _data, ...rest } = outcome;
          return { ...rest, attempts, meteredUnits: TWITTERAPIS_CALL_CREDITS * attempts } as SourceResult<XBatchUsers>;
        }
      }
      return {
        ...(last ?? errorResult(ctx, 'INVALID_RESPONSE', 'nothing was asked')),
        status: 'fresh',
        data: { accounts, missing },
        attempts,
        meteredUnits: TWITTERAPIS_CALL_CREDITS * attempts,
      } as SourceResult<XBatchUsers>;
    },
  };
}

export type XSearchPostsInput = { apiKey: string; query: string; cursor?: string; baseUrl?: string };
/** A public post as HEY keeps it from a search: where a link was found, never who wrote it or what it said. */
export type XFoundPost = { id: string; url: string; createdAt: Date; expandedUrls: string[]; contractAddresses: string[] };
export type XSearchPostsPage = { posts: XFoundPost[]; returned: number; hasNextPage: boolean; nextCursor?: string };

/** The provider refuses a query over 511 bytes (400 `query_too_long`, not billed); HEY never sends one. */
export const TWITTERAPIS_QUERY_MAX_BYTES = 511;
const queryFits = (query: string): boolean => new TextEncoder().encode(query).length <= TWITTERAPIS_QUERY_MAX_BYTES;

export function createTwitterApisSearchPostsAdapter(): SourceAdapter<XSearchPostsInput, XSearchPostsPage> {
  return {
    name: 'twitterapis:search-posts',
    canHandle: (input) => input.apiKey.length > 0 && input.query.trim().length > 0 && queryFits(input.query),
    async fetch(input, ctx: SourceContext): Promise<SourceResult<XSearchPostsPage>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', 'no query, a query over 511 bytes, or no key; nothing was asked');
      const base = twitterApisBase(input.baseUrl);
      const cursor = input.cursor ? `&cursor=${encodeURIComponent(input.cursor)}` : '';
      const result: SourceResult<XSearchPostsPage> = await performSourceFetch(
        ctx,
        { url: `${base}/twitter/tweet/advanced_search?query=${encodeURIComponent(input.query)}&product=Latest${cursor}`, headers: twitterApisHeaders(input.apiKey), conditional: false, allowedContentTypes: ['application/json'], maxBytes: POSTS_MAX_BYTES },
        {
          schema: twitterApisPageSchema(100),
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 600,
          normalize: (raw, response) => {
            if (!answeredByTwitterApis(response, base)) throw twitterApisWrongHost();
            const page = raw.tweets ?? [];
            const posts: XFoundPost[] = [];
            for (const entry of page) {
              if (isRepost(entry)) continue;
              const createdAt = parseXDate(entry.created_at);
              if (!createdAt) continue;
              const id = idOf(entry.id);
              if (!USER_ID.test(id) || posts.some((kept) => kept.id === id)) continue;
              const expandedUrls = uniqueUrls((entry.entities?.urls ?? []).map((link) => link.expanded_url), MAX_POST_URLS);
              // The author's handle is never kept: the post is addressed by id alone.
              posts.push({ id, url: `https://x.com/i/status/${id}`, createdAt, expandedUrls, contractAddresses: contractAddressesIn(entry.text, expandedUrls) });
            }
            const hasNextPage = twitterApisHasMore(raw);
            return { posts, returned: page.length, hasNextPage, ...(hasNextPage && raw.next_cursor ? { nextCursor: raw.next_cursor } : {}) };
          },
        },
      );
      return twitterApisMetered(result, TWITTERAPIS_SEARCH_PAGE_CREDITS);
    },
  };
}

export type XSearchUsersInput = { apiKey: string; query: string; baseUrl?: string };
/**
 * The stable ids X returned for a name, in its order, and the profile readings the answer carried for them (keyed by
 * id): the caller reads by id only the profiles the answer did not carry. Nothing else about the accounts leaves.
 */
export type XSearchUsers = { userIds: string[]; readings?: { userId: string; reading: XAccountReading }[] };

const userSearchSchema = z
  .object({
    users: z.array(userData).max(100).nullish(),
    next_cursor: z.string().max(4_000).nullish(),
  })
  .passthrough();

const USER_SEARCH_MAX_BYTES = 1024 * 1024;

export function createTwitterApisSearchUsersAdapter(): SourceAdapter<XSearchUsersInput, XSearchUsers> {
  return {
    name: 'twitterapis:search-accounts',
    canHandle: (input) => input.apiKey.length > 0 && input.query.trim().length >= 2 && input.query.length <= 80,
    async fetch(input, ctx: SourceContext): Promise<SourceResult<XSearchUsers>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', 'no name, or no key; nothing was asked');
      const base = twitterApisBase(input.baseUrl);
      const result: SourceResult<XSearchUsers> = await performSourceFetch(
        ctx,
        { url: `${base}/twitter/user/search?query=${encodeURIComponent(input.query.trim())}&count=${TWITTERAPIS_USER_SEARCH_MAX}`, headers: twitterApisHeaders(input.apiKey), conditional: false, allowedContentTypes: ['application/json'], maxBytes: USER_SEARCH_MAX_BYTES },
        {
          schema: userSearchSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 3_600,
          normalize: (raw, response) => {
            if (!answeredByTwitterApis(response, base)) throw twitterApisWrongHost();
            const userIds: string[] = [];
            const readings: { userId: string; reading: XAccountReading }[] = [];
            for (const user of raw.users ?? []) {
              if (user.id === null || user.id === undefined) continue;
              const id = idOf(user.id);
              if (!USER_ID.test(id) || userIds.includes(id)) continue;
              userIds.push(id);
              // Only a whole profile is a reading: the documented example answers a search with a short user object (no
              // website, no bio links), and a profile read without its links would read as linking nothing. One that
              // carries neither field is read by id instead.
              const whole = user.url !== undefined || user.profile_bio !== undefined || user.entities !== undefined || user.unavailable === true;
              const reading = whole ? readingOfTwitterApisUser(user) : { error: 'a short user object' };
              if (!('error' in reading)) readings.push({ userId: id, reading });
              if (userIds.length >= TWITTERAPIS_USER_SEARCH_MAX) break;
            }
            return { userIds, readings };
          },
        },
      );
      return twitterApisMetered(result, TWITTERAPIS_USER_SEARCH_CREDITS);
    },
  };
}

/*
 * HEY's own twitterapis balance (2026-11-08 for the provider before it; `GET /account/me` since 2026-12-19, free and not
 * metered by the provider). Plumbing, never research: it reads nothing about X or a project, only how much HEY can still
 * spend, so the ops chat hears before every X read stops on an empty balance. The answer states the balance in US
 * dollars (`credits_remaining`, read live on 2026-12-19); HEY keeps it in its own X credits (a hundred-thousandth of a
 * dollar), so the alert floor and the days-left figure read against HEY's own meter in one unit.
 */
export type XAccountInfoInput = { apiKey: string; baseUrl?: string };
export type XAccountBalance = {
  /** The balance left, in HEY's X credits (a hundred-thousandth of a dollar), from the provider's dollars. */
  rechargeCredits: number;
  /** A bonus figure, as a provider states one; twitterapis states none. */
  bonusCredits?: number;
};

/** Far above any balance HEY would buy: a figure past it is not one HEY believes. */
const MAX_BALANCE_USD = 1_000_000;
const ACCOUNT_INFO_MAX_BYTES = 16 * 1024;
const accountInfoSchema = z.object({ credits_remaining: z.number().min(-MAX_BALANCE_USD).max(MAX_BALANCE_USD) }).passthrough();

export function createTwitterApisAccountInfoAdapter(): SourceAdapter<XAccountInfoInput, XAccountBalance> {
  return {
    name: 'twitterapis:account-info',
    canHandle: (input) => input.apiKey.length > 0,
    async fetch(input, ctx: SourceContext): Promise<SourceResult<XAccountBalance>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', 'no key; nothing was asked');
      const base = twitterApisBase(input.baseUrl);
      const result: SourceResult<XAccountBalance> = await performSourceFetch(
        ctx,
        { url: `${base}/account/me`, headers: twitterApisHeaders(input.apiKey), conditional: false, allowedContentTypes: ['application/json'], maxBytes: ACCOUNT_INFO_MAX_BYTES },
        {
          schema: accountInfoSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 3_600,
          // Only the balance: the account's email and name in the same answer are never kept.
          normalize: (raw, response): XAccountBalance => {
            if (!answeredByTwitterApis(response, base)) throw twitterApisWrongHost();
            return { rechargeCredits: twitterApisCreditsOfUsd(raw.credits_remaining) };
          },
        },
      );
      return twitterApisOutcome(result);
    },
  };
}
