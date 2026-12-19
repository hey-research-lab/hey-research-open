import { z } from 'zod';

import { errorResult, type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { SourceError } from '../errors';
import type { HttpResponse } from '../http/client';
import { performSourceFetch } from '../http/perform';
import {
  boundedText,
  cleanUrl,
  contractAddressesIn,
  parseXDate,
  X_POST_TEXT_MAX,
  xProfileImageUrl,
  xShortLinkOf,
  type XAccountBalance,
  type XAccountInfoInput,
  type XAccountReading,
  type XBatchUsers,
  type XBatchUsersInput,
  type XFoundPost,
  type XLastPostsInput,
  type XPost,
  type XPostsPage,
  type XSearchPostsInput,
  type XSearchPostsPage,
  type XSearchUsers,
  type XSearchUsersInput,
  type XUserInfoInput,
} from './twitterapis';

/**
 * TweetAPI (tweetapi.com, 2026-12-19, the founder's choice the same day twitterapis.com could not answer for capacity):
 * an independent X data API, not affiliated with X. HEY reads, through it, exactly what it read through twitterapis and
 * nothing else (COST-7.A15):
 *
 *  - `GET /tw-v2/user/by-username?username=<handle>`: the state of a project's OFFICIAL X account — its stable id, the
 *    handle as read, display name, created date, verification flags, profile links. TweetAPI answers a suspended account
 *    `403 {"message":"User is suspended"}` and a missing one `404 {"message":"User not found"}` (read live on
 *    2026-12-19); only those words, read from the refusal's body, make a reading — a bare 403 or 404 says nothing;
 *  - profiles by stable id, a hundred to two calls: `GET /tw-v2/user/by-ids` (X's short objects: the handle each id
 *    holds now, no links) and then `GET /tw-v2/user/by-usernames` for those handles (whole profiles). Both leave a
 *    suspended or missing account out of their answer; such an id is reported missing and read by handle;
 *  - `GET /tw-v2/user/tweets?userId=<id>`: the newest page of the account's own posts (retweets dropped here);
 *  - one page of a fixed discovery query (`/tw-v2/search?type=Latest`), the accounts X returns for a project's name
 *    (`type=People`), and HEY's own unit balance (`GET /tw-v2/account/usage`, free).
 *
 * Never anyone else's account, never followers, never mentions or a search of people beyond a project's own name, and
 * no follower, following or engagement count leaves this module. Every answer is untrusted: validated with Zod, capped
 * in size and string length, read only from the API's own host, refused when it answers another question than the one
 * asked. The key travels only in the `X-API-Key` header, which the HTTP client never carries to another host.
 *
 * Cost (tweetapi.com/docs, 2026-12-19): one unit a call whatever it returns, billed for 200–499 except 400, 401, 403,
 * 409, 422 and 429; the pay-as-you-go price is $5 for 10,000 units, $0.0005 a unit (a monthly plan is cheaper). HEY
 * meters it in its own X credit, a hundred-thousandth of a dollar at that list price, so a call books
 * {@link TWEETAPI_CALL_CREDITS} (50) and the 115,000-credit day (`x-accounts/budget.ts`) is at most 2,300 calls. Every request sent is metered, a
 * timeout or a refusal too: the meter errs high, never low.
 */
export const TWEETAPI_BASE_URL = 'https://api.tweetapi.com/tw-v2';

/** HEY's X credit: one hundred-thousandth of a US dollar, as since 2026-10-18. */
export const TWEETAPI_CREDITS_PER_USD = 100_000;
/** One unit at the pay-as-you-go list price ($5 for 10,000 units, read 2026-12-19). */
export const TWEETAPI_UNIT_USD = 0.0005;
/** One call: one unit. */
export const TWEETAPI_CALL_CREDITS = Math.round(TWEETAPI_UNIT_USD * TWEETAPI_CREDITS_PER_USD);
/** The floor of any call HEY sends. */
export const TWEETAPI_MIN_CREDITS = TWEETAPI_CALL_CREDITS;
/** One profile read is one call: TweetAPI says suspended or missing in the same answer. */
export const TWEETAPI_PROFILE_CREDITS = TWEETAPI_CALL_CREDITS;
/** One page of an account's posts is up to twenty posts, and one call. */
export const TWEETAPI_POSTS_PER_PAGE = 20;
export const TWEETAPI_MAX_PAGE_CREDITS = TWEETAPI_CALL_CREDITS;
/** Profiles by stable id: at most a hundred to a batch, two calls (ids to handles, then the whole profiles). */
export const TWEETAPI_BATCH_MAX = 100;
export const TWEETAPI_SEARCH_PAGE_CREDITS = TWEETAPI_CALL_CREDITS;
export const TWEETAPI_USER_SEARCH_MAX = 20;
export const TWEETAPI_USER_SEARCH_CREDITS = TWEETAPI_CALL_CREDITS;
/** TweetAPI takes a query of 1–512 characters. */
export const TWEETAPI_QUERY_MAX_CHARS = 512;

/** What a batch of `accounts` costs at most: the two calls, whatever the count. */
export const tweetApiBatchCredits = (accounts: number): number => (accounts > 0 ? 2 * TWEETAPI_CALL_CREDITS : TWEETAPI_MIN_CREDITS);
/** Units as HEY's X credits. */
export const tweetApiCreditsOfUnits = (units: number): number => Math.floor(units * TWEETAPI_CALL_CREDITS);
/** HEY's X credits as TweetAPI units, for a person to read. */
export const tweetApiUnitsOfCredits = (credits: number): number => credits / TWEETAPI_CALL_CREDITS;

const HANDLE = /^[A-Za-z0-9_]{1,15}$/;
const NUMERIC_ID = /^\d{1,25}$/;
const PROFILE_MAX_BYTES = 64 * 1024;
const BATCH_MAX_BYTES = 1024 * 1024;
const POSTS_MAX_BYTES = 2 * 1024 * 1024;
const MAX_PROFILE_URLS = 20;
const MAX_POST_URLS = 20;
/** How much of a refusal's body HEY reads: TweetAPI says why in a short `{statusCode, message}`. */
export const TWEETAPI_ERROR_BODY_BYTES = 512;

const idSchema = z.union([z.string().regex(NUMERIC_ID), z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)]);
const idOf = (value: string | number): string => String(value);
const cleanId = (value: string | number | null | undefined): string | undefined => {
  if (value === null || value === undefined) return undefined;
  const id = String(value).trim();
  return NUMERIC_ID.test(id) ? id : undefined;
};

/** One user object as TweetAPI answers it (`user/by-username`, `user/by-id`, `user/by-usernames`, a People search). */
export const tweetApiUserSchema = z
  .object({
    id: idSchema.nullish(),
    username: z.string().max(64).nullish(),
    name: z.string().max(500).nullish(),
    website: z.string().max(4_096).nullish(),
    bioUrls: z
      .array(z.object({ url: z.string().max(4_096).nullish(), expandedUrl: z.string().max(4_096).nullish() }).passthrough())
      .max(100)
      .nullish(),
    createdAt: z.string().max(64).nullish(),
    isBlueVerified: z.boolean().nullish(),
    verifiedType: z.string().max(40).nullish(),
    avatar: z.string().max(1_000).nullish(),
    isUnavailable: z.boolean().nullish(),
    unavailableReason: z.string().max(500).nullish(),
  })
  .passthrough();
export type TweetApiUser = z.infer<typeof tweetApiUserSchema>;

/** One post as TweetAPI answers it (camelCase, ISO dates; read live on 2026-12-19). */
export const tweetApiPostSchema = z
  .object({
    id: idSchema,
    type: z.string().max(20).nullish(),
    text: z.string().max(50_000).nullish(),
    createdAt: z.string().max(64).nullish(),
    conversationId: idSchema.nullish(),
    urls: z.array(z.string().max(4_096)).max(100).nullish(),
    mentions: z.array(z.object({ id: idSchema.nullish(), username: z.string().max(64).nullish() }).passthrough()).max(100).nullish(),
    replyTo: z.object({ tweetId: idSchema.nullish(), userId: idSchema.nullish() }).passthrough().nullish(),
    quotedTweet: z.object({ id: idSchema.nullish() }).passthrough().nullish(),
    retweetedTweet: z.unknown().nullish(),
    isRetweet: z.boolean().nullish(),
    isReply: z.boolean().nullish(),
    isQuote: z.boolean().nullish(),
    author: z.object({ id: idSchema.nullish() }).passthrough().nullish(),
  })
  .passthrough();
export type TweetApiPost = z.infer<typeof tweetApiPostSchema>;

/** A page of posts: `data[]` and `pagination.nextCursor` (null at the end). */
export const tweetApiPageSchema = (max: number) =>
  z
    .object({
      data: z.array(tweetApiPostSchema).max(max).nullish(),
      pagination: z.object({ nextCursor: z.string().max(4_000).nullish() }).passthrough().nullish(),
    })
    .passthrough();

/**
 * Whether a page says more lies beyond it: a cursor on a page that returned something. TweetAPI says a short page is
 * not the end, but an empty one is where HEY stops (one page a run is all any HEY reader asks).
 */
export const tweetApiHasMore = (raw: { data?: readonly unknown[] | null | undefined; pagination?: { nextCursor?: string | null | undefined } | null | undefined }): boolean =>
  (raw.data?.length ?? 0) > 0 && Boolean(raw.pagination?.nextCursor);

/** The answer must come from the API's own host: a redirect elsewhere is refused. */
export function answeredByTweetApi(response: HttpResponse, base: string): boolean {
  if (!response.url) return true;
  try {
    return new URL(response.url).host === new URL(base).host;
  } catch {
    return false;
  }
}

export const tweetApiWrongHost = (): SourceError => new SourceError('INVALID_RESPONSE', 'the answer came from another host than the API');

/** The request headers of every call: the key in `X-API-Key`, JSON only. */
export const tweetApiHeaders = (apiKey: string): Record<string, string> => ({ 'x-api-key': apiKey, accept: 'application/json' });

/** The API root without a trailing slash. */
export const tweetApiBase = (baseUrl: string | undefined): string => (baseUrl ?? TWEETAPI_BASE_URL).replace(/\/+$/, '');

/** A GET of the API, reading the refusal's own words when there is one. */
export const tweetApiRequest = (url: string, apiKey: string, maxBytes: number) =>
  ({ url, headers: tweetApiHeaders(apiKey), conditional: false, allowedContentTypes: ['application/json'], maxBytes, errorBodyBytes: TWEETAPI_ERROR_BODY_BYTES }) as const;

/**
 * TweetAPI's refusals that are about HEY's own account or the provider, never about the thing asked (tweetapi.com/docs,
 * 2026-12-19): the units or the subscription spent (429 `QUOTA_EXHAUSTED`, `SUBSCRIPTION_INACTIVE`,
 * `API_KEY_QUOTA_EXHAUSTED` — billing, never retried soon) and the provider's own X accounts or proxies failing
 * (`ACCOUNT_SUSPENDED`, `ACCOUNT_LOCKED`, `PROXY_ERROR`, `PROXY_TIMEOUT`). Read from the refusal's body.
 */
const BILLING_REFUSAL = /\b(QUOTA_EXHAUSTED|SUBSCRIPTION_INACTIVE|API_KEY_QUOTA_EXHAUSTED)\b/;
const PROVIDER_REFUSAL = /\b(ACCOUNT_SUSPENDED|ACCOUNT_LOCKED|PROXY_ERROR|PROXY_TIMEOUT)\b/;

/**
 * One outcome, as HEY must read it:
 *  - a 410 is the API gone for everyone, never "this account or post is gone" (the client reads 404, 410 and 451 alike
 *    as missing), so it becomes a provider error;
 *  - a spent balance or subscription (a 429 that names it) is a refused balance, read like a 402: no answer for anyone
 *    until a person tops up, never a rate limit that a minute's wait clears;
 *  - the provider's own account or proxy failing is the provider not answering, whatever its status.
 */
export function tweetApiOutcome<T>(result: SourceResult<T>): SourceResult<T> {
  const words = result.errorMessage ?? '';
  if (result.status === 'missing' && result.httpStatus === 410) {
    const { data: _data, ...rest } = result;
    return { ...rest, status: 'error', errorCode: 'UPSTREAM_ERROR', errorMessage: 'TweetAPI answered 410 Gone: the API did not answer, and nothing about what was asked is learned' } as SourceResult<T>;
  }
  if (result.status !== 'fresh' && result.status !== 'not_modified' && BILLING_REFUSAL.test(words)) {
    const { data: _data, ...rest } = result;
    return { ...rest, status: 'error', errorCode: 'UPSTREAM_ERROR', httpStatus: 402, errorMessage: `TweetAPI refused for HEY's units or subscription (answered ${result.httpStatus ?? 'no status'}): ${words}` } as SourceResult<T>;
  }
  if (result.status !== 'fresh' && result.status !== 'not_modified' && PROVIDER_REFUSAL.test(words)) {
    const { data: _data, ...rest } = result;
    return { ...rest, status: 'error', errorCode: 'UPSTREAM_ERROR', httpStatus: 503, errorMessage: `TweetAPI's own X access failed (answered ${result.httpStatus ?? 'no status'}): ${words}` } as SourceResult<T>;
  }
  return result;
}

/**
 * Whether a read failed because TweetAPI did not answer for anyone, not because of the one thing asked: the key refused
 * (401), the units spent (402 as {@link tweetApiOutcome} reads it), the API gone (410), the provider's own failure (any
 * 5xx, its own account or proxy), or no answer at all (a timeout, the network, the name not resolving). A 404 or 403 is
 * about what was asked, and a plain 429 is the rate limit's own path. A sweep that meets such a read stops and waits.
 */
export function tweetApiNotAnswered(result: Pick<SourceResult<unknown>, 'status' | 'errorCode' | 'httpStatus'> & { errorMessage?: string | undefined }): boolean {
  if (result.status === 'fresh' || result.status === 'not_modified') return false;
  const words = result.errorMessage ?? '';
  if (BILLING_REFUSAL.test(words) || PROVIDER_REFUSAL.test(words)) return true;
  if (result.status === 'rate_limited') return false;
  const status = result.httpStatus;
  if (typeof status === 'number') return status === 401 || status === 402 || status === 410 || status >= 500;
  return result.errorCode === 'TIMEOUT' || result.errorCode === 'NETWORK' || result.errorCode === 'DNS_UNRESOLVED' || result.errorCode === 'UPSTREAM_ERROR';
}

/** Every request sent books `perRequest` (a refusal too): the meter errs high, never low. */
export const tweetApiMetered = <T>(result: SourceResult<T>, perRequest: number): SourceResult<T> => ({
  ...tweetApiOutcome(result),
  meteredUnits: Math.max(TWEETAPI_MIN_CREDITS, perRequest) * Math.max(1, result.attempts ?? 1),
});

function uniqueUrls(values: readonly (string | null | undefined)[], max: number): string[] {
  const out: string[] = [];
  for (const value of values) {
    const url = cleanUrl(value);
    if (url && !out.includes(url)) out.push(url);
    if (out.length >= max) break;
  }
  return out;
}

/** One user object as a reading; a handle check is the caller's. */
export function readingOfTweetApiUser(data: TweetApiUser): XAccountReading | { error: string } {
  if (data.isUnavailable === true) {
    const reason = boundedText(data.unavailableReason, 120);
    return /suspend/i.test(data.unavailableReason ?? '') ? { kind: 'SUSPENDED', ...(reason ? { reason } : {}) } : { kind: 'UNAVAILABLE', ...(reason ? { reason } : {}) };
  }
  if (data.id === null || data.id === undefined || !data.username) return { error: 'an account without an id or a handle' };
  if (!HANDLE.test(data.username)) return { error: 'a handle X would not allow' };
  // The profile website arrives expanded (read live: "http://tango.fun"), the bio's links as {url, expandedUrl}.
  const expanded = [data.website, ...(data.bioUrls ?? []).map((entry) => entry.expandedUrl)];
  const displayName = boundedText(data.name, 100);
  const createdAt = parseXDate(data.createdAt);
  const verifiedType = boundedText(data.verifiedType, 40);
  const profileImageUrl = xProfileImageUrl(data.avatar);
  // A t.co link with nothing expanded beside it is kept apart, so the sweep can learn where it leads (2026-11-08).
  const shortLinks = expanded.some((url) => cleanUrl(url))
    ? []
    : [data.website, ...(data.bioUrls ?? []).map((entry) => entry.url)].map(xShortLinkOf).filter((url): url is string => url !== undefined);
  return {
    kind: 'ACTIVE',
    userId: idOf(data.id),
    userName: data.username,
    ...(displayName ? { displayName } : {}),
    ...(createdAt ? { createdAt } : {}),
    ...(typeof data.isBlueVerified === 'boolean' ? { isBlueVerified: data.isBlueVerified } : {}),
    ...(verifiedType ? { verifiedType } : {}),
    profileUrls: uniqueUrls(expanded, MAX_PROFILE_URLS),
    ...(shortLinks.length > 0 ? { profileShortLinks: [...new Set(shortLinks)] } : {}),
    ...(profileImageUrl ? { profileImageUrl } : {}),
  };
}

/**
 * A refusal that is itself an answer about the account asked, read from TweetAPI's own words (2026-12-19, live): `403
 * "User is suspended"` and `404 "User not found"`. Any other refusal is undefined — nothing about the account is learned.
 */
export function readingOfTweetApiRefusal(result: Pick<SourceResult<unknown>, 'httpStatus' | 'errorMessage'>): XAccountReading | undefined {
  const words = result.errorMessage ?? '';
  if (result.httpStatus === 403 && /user is suspended/i.test(words)) return { kind: 'SUSPENDED', reason: 'Suspended' };
  if (result.httpStatus === 404 && /user not found/i.test(words)) return { kind: 'NOT_FOUND' };
  return undefined;
}

/** A result carrying an adapter's own refusal of the answer, as an error result with the meter kept. */
function refused<T>(result: SourceResult<unknown>, message: string): SourceResult<T> {
  const { data: _data, ...rest } = result;
  return { ...rest, status: 'error', errorCode: 'INVALID_RESPONSE', errorMessage: message } as SourceResult<T>;
}

const singleUserSchema = z.object({ data: tweetApiUserSchema.nullish() }).passthrough();
const userListSchema = z.object({ data: z.array(tweetApiUserSchema).max(200).nullish() }).passthrough();

export function createTweetApiUserInfoAdapter(): SourceAdapter<XUserInfoInput, XAccountReading> {
  return {
    name: 'tweetapi:profile',
    canHandle: (input) => input.apiKey.length > 0 && HANDLE.test(input.userName),
    async fetch(input, ctx: SourceContext): Promise<SourceResult<XAccountReading>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', 'not an X handle, or no key; nothing was asked');
      const base = tweetApiBase(input.baseUrl);
      const read: SourceResult<XAccountReading | { error: string }> = await performSourceFetch(
        ctx,
        tweetApiRequest(`${base}/user/by-username?username=${encodeURIComponent(input.userName)}`, input.apiKey, PROFILE_MAX_BYTES),
        {
          schema: singleUserSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 3_600,
          normalize: (raw, response) => {
            if (!answeredByTweetApi(response, base)) throw tweetApiWrongHost();
            const data = raw.data;
            if (!data) return { error: 'an answer without a user' };
            if (data.isUnavailable !== true && data.username && data.username.toLowerCase() !== input.userName.toLowerCase()) {
              return { error: `answered for @${boundedText(data.username, 20)} when @${input.userName} was asked` };
            }
            return readingOfTweetApiUser(data);
          },
        },
      );
      const cost = TWEETAPI_PROFILE_CREDITS * Math.max(1, read.attempts ?? 1);
      if (read.status === 'fresh' && read.data && !('error' in read.data)) return { ...(read as SourceResult<XAccountReading>), meteredUnits: cost };
      if (read.data && 'error' in read.data) return { ...refused<XAccountReading>(read, read.data.error), meteredUnits: cost };
      const answer = readingOfTweetApiRefusal(read);
      if (answer) {
        const { errorCode: _code, errorMessage: _message, ...rest } = read;
        return { ...rest, status: 'fresh', data: answer, meteredUnits: cost } as SourceResult<XAccountReading>;
      }
      return { ...tweetApiOutcome(read as SourceResult<XAccountReading>), meteredUnits: cost };
    },
  };
}

const isRepost = (raw: TweetApiPost): boolean => raw.type === 'retweet' || raw.isRetweet === true || (raw.retweetedTweet !== null && raw.retweetedTweet !== undefined);
const isReplyPost = (raw: TweetApiPost): boolean => raw.type === 'reply' || raw.isReply === true || cleanId(raw.replyTo?.tweetId) !== undefined;

function normalizePost(raw: TweetApiPost, userId: string): XPost | undefined {
  if (isRepost(raw) || isReplyPost(raw)) return undefined;
  const authorId = cleanId(raw.author?.id);
  if (authorId !== undefined && authorId !== userId) return undefined;
  const createdAt = parseXDate(raw.createdAt);
  if (!createdAt) return undefined;
  const id = cleanId(raw.id);
  if (!id) return undefined;
  const expandedUrls = uniqueUrls(raw.urls ?? [], MAX_POST_URLS);
  return {
    id,
    url: `https://x.com/i/status/${id}`,
    createdAt,
    text: boundedText(raw.text, X_POST_TEXT_MAX) ?? '',
    expandedUrls,
    contractAddresses: contractAddressesIn(raw.text, expandedUrls),
  };
}

export function createTweetApiLastPostsAdapter(): SourceAdapter<XLastPostsInput, XPostsPage> {
  return {
    name: 'tweetapi:posts',
    canHandle: (input) => input.apiKey.length > 0 && NUMERIC_ID.test(input.userId),
    async fetch(input, ctx: SourceContext): Promise<SourceResult<XPostsPage>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', 'not an X user id, or no key; nothing was asked');
      const base = tweetApiBase(input.baseUrl);
      const result: SourceResult<XPostsPage> = await performSourceFetch(
        ctx,
        tweetApiRequest(`${base}/user/tweets?userId=${encodeURIComponent(input.userId)}`, input.apiKey, POSTS_MAX_BYTES),
        {
          schema: tweetApiPageSchema(100),
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 3_600,
          normalize: (raw, response) => {
            if (!answeredByTweetApi(response, base)) throw tweetApiWrongHost();
            const page = raw.data ?? [];
            const posts: XPost[] = [];
            for (const entry of page) {
              const post = normalizePost(entry, input.userId);
              if (post && !posts.some((kept) => kept.id === post.id)) posts.push(post);
            }
            // The pinned post comes first whatever its date: the newest first, as the readers expect.
            posts.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
            return { posts, skipped: page.length - posts.length, returned: page.length, hasNextPage: tweetApiHasMore(raw) };
          },
        },
      );
      return tweetApiMetered(result, TWEETAPI_CALL_CREDITS);
    },
  };
}

/**
 * Profiles by stable id (2026-10-18 extension, through TweetAPI since 2026-12-19): `user/by-ids` names the handle each id
 * holds now — X's short objects, no links, so never a reading by themselves — and `user/by-usernames` then reads those
 * handles whole, matched back by id. Both leave a suspended or missing account out of the answer: such an id is reported
 * missing, never gone, and the caller reads it by its handle, which says which.
 */
export function createTweetApiBatchUsersAdapter(): SourceAdapter<XBatchUsersInput, XBatchUsers> {
  return {
    name: 'tweetapi:profiles-by-id',
    canHandle: (input) =>
      input.apiKey.length > 0 && input.userIds.length > 0 && input.userIds.length <= TWEETAPI_BATCH_MAX && input.userIds.every((id) => NUMERIC_ID.test(id)),
    async fetch(input, ctx: SourceContext): Promise<SourceResult<XBatchUsers>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', `not 1–${TWEETAPI_BATCH_MAX} X user ids, or no key; nothing was asked`);
      const base = tweetApiBase(input.baseUrl);
      const asked = [...new Set(input.userIds)];
      const handles: SourceResult<Map<string, string>> = await performSourceFetch(
        ctx,
        tweetApiRequest(`${base}/user/by-ids?userIds=${asked.join(',')}`, input.apiKey, BATCH_MAX_BYTES),
        {
          schema: userListSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 3_600,
          normalize: (raw, response) => {
            if (!answeredByTweetApi(response, base)) throw tweetApiWrongHost();
            const byId = new Map<string, string>();
            for (const user of raw.data ?? []) {
              const id = cleanId(user.id);
              if (id && asked.includes(id) && user.username && HANDLE.test(user.username)) byId.set(id, user.username);
            }
            return byId;
          },
        },
      );
      let attempts = Math.max(1, handles.attempts ?? 1);
      if (handles.status !== 'fresh' || !handles.data) {
        const { data: _data, ...rest } = tweetApiOutcome(handles);
        return { ...rest, attempts, meteredUnits: TWEETAPI_CALL_CREDITS * attempts } as SourceResult<XBatchUsers>;
      }
      const current = handles.data;
      if (current.size === 0) {
        return { ...handles, data: { accounts: [], missing: asked }, attempts, meteredUnits: TWEETAPI_CALL_CREDITS * attempts } as SourceResult<XBatchUsers>;
      }
      const profiles: SourceResult<{ userId: string; reading: XAccountReading }[]> = await performSourceFetch(
        ctx,
        tweetApiRequest(`${base}/user/by-usernames?usernames=${[...current.values()].map(encodeURIComponent).join(',')}`, input.apiKey, BATCH_MAX_BYTES),
        {
          schema: userListSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 3_600,
          normalize: (raw, response) => {
            if (!answeredByTweetApi(response, base)) throw tweetApiWrongHost();
            const accounts: { userId: string; reading: XAccountReading }[] = [];
            for (const user of raw.data ?? []) {
              const id = cleanId(user.id);
              // Only an id that was asked, once: an answer about another account is not this one's.
              if (!id || !current.has(id) || accounts.some((kept) => kept.userId === id)) continue;
              const reading = readingOfTweetApiUser(user);
              if (!('error' in reading)) accounts.push({ userId: id, reading });
            }
            return accounts;
          },
        },
      );
      attempts += Math.max(1, profiles.attempts ?? 1);
      if (profiles.status !== 'fresh' || !profiles.data) {
        const { data: _data, ...rest } = tweetApiOutcome(profiles);
        return { ...rest, attempts, meteredUnits: TWEETAPI_CALL_CREDITS * attempts } as SourceResult<XBatchUsers>;
      }
      const read = new Set(profiles.data.map((entry) => entry.userId));
      return {
        ...profiles,
        status: 'fresh',
        data: { accounts: profiles.data, missing: asked.filter((id) => !read.has(id)) },
        attempts,
        meteredUnits: TWEETAPI_CALL_CREDITS * attempts,
      } as SourceResult<XBatchUsers>;
    },
  };
}

const queryFits = (query: string): boolean => query.length <= TWEETAPI_QUERY_MAX_CHARS;

/** One page of a fixed discovery query, newest first: only each post's id, date, links and the addresses it names. */
export function createTweetApiSearchPostsAdapter(): SourceAdapter<XSearchPostsInput, XSearchPostsPage> {
  return {
    name: 'tweetapi:search-posts',
    canHandle: (input) => input.apiKey.length > 0 && input.query.trim().length > 0 && queryFits(input.query),
    async fetch(input, ctx: SourceContext): Promise<SourceResult<XSearchPostsPage>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', `no query, a query over ${TWEETAPI_QUERY_MAX_CHARS} characters, or no key; nothing was asked`);
      const base = tweetApiBase(input.baseUrl);
      const cursor = input.cursor ? `&cursor=${encodeURIComponent(input.cursor)}` : '';
      const result: SourceResult<XSearchPostsPage> = await performSourceFetch(
        ctx,
        tweetApiRequest(`${base}/search?query=${encodeURIComponent(input.query)}&type=Latest${cursor}`, input.apiKey, POSTS_MAX_BYTES),
        {
          schema: tweetApiPageSchema(100),
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 600,
          normalize: (raw, response) => {
            if (!answeredByTweetApi(response, base)) throw tweetApiWrongHost();
            const page = raw.data ?? [];
            const posts: XFoundPost[] = [];
            for (const entry of page) {
              if (isRepost(entry)) continue;
              const createdAt = parseXDate(entry.createdAt);
              const id = cleanId(entry.id);
              if (!createdAt || !id || posts.some((kept) => kept.id === id)) continue;
              const expandedUrls = uniqueUrls(entry.urls ?? [], MAX_POST_URLS);
              // The author is never kept: the post is addressed by id alone.
              posts.push({ id, url: `https://x.com/i/status/${id}`, createdAt, expandedUrls, contractAddresses: contractAddressesIn(entry.text, expandedUrls) });
            }
            const hasNextPage = tweetApiHasMore(raw);
            return { posts, returned: page.length, hasNextPage, ...(hasNextPage && raw.pagination?.nextCursor ? { nextCursor: raw.pagination.nextCursor } : {}) };
          },
        },
      );
      return tweetApiMetered(result, TWEETAPI_SEARCH_PAGE_CREDITS);
    },
  };
}

/**
 * The stable ids X returns for a project's name (`search?type=People`), in its order, with the whole profiles the answer
 * carried: the caller keeps only one whose profile links the project's own site.
 */
export function createTweetApiSearchUsersAdapter(): SourceAdapter<XSearchUsersInput, XSearchUsers> {
  return {
    name: 'tweetapi:search-accounts',
    canHandle: (input) => input.apiKey.length > 0 && input.query.trim().length >= 2 && input.query.length <= 80,
    async fetch(input, ctx: SourceContext): Promise<SourceResult<XSearchUsers>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', 'no name, or no key; nothing was asked');
      const base = tweetApiBase(input.baseUrl);
      const result: SourceResult<XSearchUsers> = await performSourceFetch(
        ctx,
        tweetApiRequest(`${base}/search?query=${encodeURIComponent(input.query.trim())}&type=People`, input.apiKey, BATCH_MAX_BYTES),
        {
          schema: userListSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 3_600,
          normalize: (raw, response) => {
            if (!answeredByTweetApi(response, base)) throw tweetApiWrongHost();
            const userIds: string[] = [];
            const readings: { userId: string; reading: XAccountReading }[] = [];
            for (const user of raw.data ?? []) {
              const id = cleanId(user.id);
              if (!id || userIds.includes(id)) continue;
              userIds.push(id);
              // A People result is a whole profile (website, bio links, created date: read live on 2026-12-19).
              const reading = readingOfTweetApiUser(user);
              if (!('error' in reading)) readings.push({ userId: id, reading });
              if (userIds.length >= TWEETAPI_USER_SEARCH_MAX) break;
            }
            return { userIds, readings };
          },
        },
      );
      return tweetApiMetered(result, TWEETAPI_USER_SEARCH_CREDITS);
    },
  };
}

/*
 * HEY's own TweetAPI units (`GET /tw-v2/account/usage`, free: it uses no unit, read live on 2026-12-19). Plumbing, never
 * research: only how much HEY can still spend, so the ops chat hears before every X read stops on an empty balance.
 * `data.availableUnits` is the plan's remaining units and the pay-as-you-go units together; HEY keeps it in its own X
 * credits (50 a unit), so the alert floor and days-left figure read against HEY's own meter in one unit.
 */
const MAX_UNITS = 1_000_000_000;
const USAGE_MAX_BYTES = 16 * 1024;
const usageSchema = z
  .object({ data: z.object({ availableUnits: z.number().min(-MAX_UNITS).max(MAX_UNITS) }).passthrough() })
  .passthrough();

export function createTweetApiAccountInfoAdapter(): SourceAdapter<XAccountInfoInput, XAccountBalance> {
  return {
    name: 'tweetapi:account-usage',
    canHandle: (input) => input.apiKey.length > 0,
    async fetch(input, ctx: SourceContext): Promise<SourceResult<XAccountBalance>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', 'no key; nothing was asked');
      const base = tweetApiBase(input.baseUrl);
      const result: SourceResult<XAccountBalance> = await performSourceFetch(
        ctx,
        tweetApiRequest(`${base}/account/usage`, input.apiKey, USAGE_MAX_BYTES),
        {
          schema: usageSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 3_600,
          // Only the units left: the plan's dates and limits in the same answer are never kept.
          normalize: (raw, response): XAccountBalance => {
            if (!answeredByTweetApi(response, base)) throw tweetApiWrongHost();
            return { rechargeCredits: tweetApiCreditsOfUnits(raw.data.availableUnits) };
          },
        },
      );
      return tweetApiOutcome(result);
    },
  };
}
