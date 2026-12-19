import { z } from 'zod';

import { errorResult, type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { SourceError } from '../errors';
import { performSourceFetch } from '../http/perform';
import { boundedText, cleanUrl, contractAddressesIn, parseXDate, X_POST_TEXT_MAX } from './twitterapis';
import {
  answeredByTweetApi,
  TWEETAPI_CALL_CREDITS,
  TWEETAPI_MIN_CREDITS,
  TWEETAPI_POSTS_PER_PAGE,
  TWEETAPI_QUERY_MAX_CHARS,
  tweetApiBase,
  tweetApiHasMore,
  tweetApiOutcome,
  tweetApiPageSchema,
  tweetApiPostSchema,
  tweetApiRequest,
  tweetApiWrongHost,
  type TweetApiPost,
} from './tweetapi';
import type { XConversationInput, XConversationRelation, XPostsById, XPostsByIdInput, XResearchPage, XResearchPost, XResearchPostKind, XWatchSearchInput } from './twitterapis-research';

/**
 * Bounded X research reads (2026-10-20, founder; CLAUDE.md cost rule 7, the "bounded X research" amendment), through
 * TweetAPI since 2026-12-19 (COST-7.A15). Three kinds of GET read, one unit each:
 *
 *  - `GET /tw-v2/tweet/details-by-ids?ids=` (g): re-reads posts HEY already holds, up to {@link TWEETAPI_TWEETS_BY_ID_MAX}
 *    to a call. A post deleted, made private or withheld answers `null` in its place — the provider does not say which —
 *    and is reported `missing`, never with a guessed reason; a failed call fails the whole read;
 *  - `GET /tw-v2/search?type=Latest&cursor=` (a): the posts of the operator-verified ecosystem accounts, by `from:` groups.
 *    Each post carries its author's STABLE id so the caller drops any post not written by the allowlisted id;
 *  - `GET /tw-v2/tweet/details?tweetId=&sortBy=Recency` (d: the replies; f: the thread above the post and the post) and
 *    `GET /tw-v2/tweet/quotes?tweetId=` (e): one page each, for an opportunity a person shortlisted.
 *
 * What leaves this module of a post is what left the twitterapis reader: id, an id-only link, date, at most 280 characters
 * of text, expanded links, 0x addresses, mentioned handles (lower-cased), the author's stable id and how it sits in a
 * conversation. Never a handle or name of its author, never a count (`likeCount`, `viewCount`, … are never read), never an
 * engagement order (`Relevance`, `Likes`, `Top`). HEY never acts on X: nothing here writes.
 */

/** At most this many posts in one re-read call (TweetAPI takes 200; HEY's readers ask twenty at most). */
export const TWEETAPI_TWEETS_BY_ID_MAX = 20;
/** A re-read is one call, whatever it asks. */
export const tweetApiPostsByIdMaxCredits = (_asked: number): number => TWEETAPI_MIN_CREDITS;
/** One page of replies, quotes or a thread: one call. */
export const TWEETAPI_CONVERSATION_PAGE_CREDITS = TWEETAPI_CALL_CREDITS;
/** One page of the ecosystem watch's search: one call. */
export const TWEETAPI_WATCH_PAGE_CREDITS = TWEETAPI_CALL_CREDITS;
/** The most one page of a conversation read can cost, by relation: one call for each. */
export const tweetApiConversationPageCredits = (_relation: XConversationRelation): number => TWEETAPI_CONVERSATION_PAGE_CREDITS;

const POST_ID = /^\d{1,25}$/;
const HANDLE = /^[A-Za-z0-9_]{1,15}$/;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_URLS = 20;
const MAX_MENTIONS = 20;

const cleanId = (value: string | number | null | undefined): string | undefined => {
  if (value === null || value === undefined) return undefined;
  const id = String(value).trim();
  return POST_ID.test(id) ? id : undefined;
};

/** A post as HEY keeps it, or undefined: a repost says nothing of its own, and one without an id or date is not read. */
export function tweetApiResearchPostOf(raw: TweetApiPost): XResearchPost | undefined {
  if (raw.type === 'retweet' || raw.isRetweet === true || (raw.retweetedTweet !== null && raw.retweetedTweet !== undefined)) return undefined;
  const id = cleanId(raw.id);
  const createdAt = parseXDate(raw.createdAt);
  if (!id || !createdAt) return undefined;
  const expandedUrls: string[] = [];
  for (const value of raw.urls ?? []) {
    const url = cleanUrl(value);
    if (url && !expandedUrls.includes(url)) expandedUrls.push(url);
    if (expandedUrls.length >= MAX_URLS) break;
  }
  const mentionedHandles: string[] = [];
  for (const entry of raw.mentions ?? []) {
    const handle = entry.username?.trim();
    if (handle && HANDLE.test(handle) && !mentionedHandles.includes(handle.toLowerCase())) mentionedHandles.push(handle.toLowerCase());
    if (mentionedHandles.length >= MAX_MENTIONS) break;
  }
  const authorId = cleanId(raw.author?.id);
  const quotedPostId = cleanId(raw.quotedTweet?.id);
  const inReplyToPostId = cleanId(raw.replyTo?.tweetId);
  const conversationId = cleanId(raw.conversationId);
  const kind: XResearchPostKind = raw.type === 'reply' || raw.isReply === true || inReplyToPostId ? 'REPLY' : raw.type === 'quote' || raw.isQuote === true || quotedPostId ? 'QUOTE' : 'ORIGINAL';
  return {
    id,
    url: `https://x.com/i/status/${id}`,
    createdAt,
    text: boundedText(raw.text, X_POST_TEXT_MAX) ?? '',
    expandedUrls,
    contractAddresses: contractAddressesIn(raw.text, expandedUrls),
    mentionedHandles,
    ...(authorId ? { authorId } : {}),
    kind,
    ...(conversationId ? { conversationId } : {}),
    ...(inReplyToPostId ? { inReplyToPostId } : {}),
    ...(quotedPostId ? { quotedPostId } : {}),
  };
}

const keep = (posts: XResearchPost[], post: XResearchPost | undefined, since?: Date): void => {
  // A window the endpoint cannot ask for is applied here: a post before it is not this read's.
  if (!post || (since && post.createdAt.getTime() < since.getTime())) return;
  if (!posts.some((kept) => kept.id === post.id)) posts.push(post);
};

const meter = <T>(result: SourceResult<T>): SourceResult<T> => ({ ...tweetApiOutcome(result), meteredUnits: TWEETAPI_CALL_CREDITS * Math.max(1, result.attempts ?? 1) });

const detailsByIdsSchema = z.object({ data: z.object({ tweets: z.array(tweetApiPostSchema.nullable()).max(200) }).passthrough() }).passthrough();

export function createTweetApiPostsByIdAdapter(): SourceAdapter<XPostsByIdInput, XPostsById> {
  return {
    name: 'tweetapi:posts-by-id',
    canHandle: (input) =>
      input.apiKey.length > 0 && input.postIds.length > 0 && input.postIds.length <= TWEETAPI_TWEETS_BY_ID_MAX && input.postIds.every((id) => POST_ID.test(id)),
    async fetch(input, ctx): Promise<SourceResult<XPostsById>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', `not 1–${TWEETAPI_TWEETS_BY_ID_MAX} X post ids, or no key; nothing was asked`);
      const base = tweetApiBase(input.baseUrl);
      const asked = [...new Set(input.postIds)];
      const result: SourceResult<XPostsById> = await performSourceFetch(
        ctx,
        tweetApiRequest(`${base}/tweet/details-by-ids?ids=${asked.join(',')}`, input.apiKey, MAX_BYTES),
        {
          schema: detailsByIdsSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 0,
          normalize: (raw, response) => {
            if (!answeredByTweetApi(response, base)) throw tweetApiWrongHost();
            const tweets = raw.data.tweets;
            // The answer follows the order of the ids asked, a null in place of a post X did not give.
            if (tweets.length !== asked.length) throw new SourceError('INVALID_RESPONSE', `asked ${asked.length} posts, the answer holds ${tweets.length}`);
            const found: XResearchPost[] = [];
            const missing: string[] = [];
            asked.forEach((id, index) => {
              const entry = tweets[index];
              if (entry === null || entry === undefined) {
                missing.push(id);
                return;
              }
              const post = tweetApiResearchPostOf(entry);
              // An answer about another post is not this one's; a post HEY cannot read is in neither list.
              if (post && post.id === id) found.push(post);
            });
            return { found, missing };
          },
        },
      );
      return meter(result);
    },
  };
}

const queryFits = (query: string): boolean => query.length <= TWEETAPI_QUERY_MAX_CHARS;

/** One page of an ecosystem watch query (`(from:a OR from:b) since_time:… -is:retweet`), newest first. */
export function createTweetApiWatchSearchAdapter(): SourceAdapter<XWatchSearchInput, XResearchPage> {
  return {
    name: 'tweetapi:watch-search',
    canHandle: (input) => input.apiKey.length > 0 && input.query.trim().length > 0 && queryFits(input.query),
    async fetch(input, ctx) {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', `no query, a query over ${TWEETAPI_QUERY_MAX_CHARS} characters, or no key; nothing was asked`);
      const base = tweetApiBase(input.baseUrl);
      const cursor = input.cursor ? `&cursor=${encodeURIComponent(input.cursor)}` : '';
      const result: SourceResult<XResearchPage> = await performSourceFetch(
        ctx,
        tweetApiRequest(`${base}/search?query=${encodeURIComponent(input.query)}&type=Latest${cursor}`, input.apiKey, MAX_BYTES),
        {
          schema: tweetApiPageSchema(100),
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 600,
          normalize: (raw, response) => {
            if (!answeredByTweetApi(response, base)) throw tweetApiWrongHost();
            const page = raw.data ?? [];
            const posts: XResearchPost[] = [];
            for (const entry of page) keep(posts, tweetApiResearchPostOf(entry));
            const hasNextPage = tweetApiHasMore(raw);
            return { posts, returned: page.length, hasNextPage, ...(hasNextPage && raw.pagination?.nextCursor ? { nextCursor: raw.pagination.nextCursor } : {}) };
          },
        },
      );
      return meter(result);
    },
  };
}

const conversationSchema = z
  .object({
    data: z
      .object({
        tweet: tweetApiPostSchema.nullish(),
        ancestors: z.array(tweetApiPostSchema).max(200).nullish(),
        replies: z.array(tweetApiPostSchema).max(200).nullish(),
        nextCursor: z.string().max(4_000).nullish(),
      })
      .passthrough(),
  })
  .passthrough();

/**
 * One page of the replies to, the quotes of, or the thread around one post. Ordered by time (`Recency`), never by
 * engagement: `Relevance` and `Likes` are never asked. The thread is the post's own `tweet/details` answer: the posts
 * above it, oldest first (the post itself and its replies are the replies read's). TweetAPI takes no time window, so `sinceTime` is applied to the page.
 */
export function createTweetApiConversationAdapter(): SourceAdapter<XConversationInput, XResearchPage> {
  return {
    name: 'tweetapi:conversation',
    canHandle: (input) =>
      input.apiKey.length > 0 && POST_ID.test(input.postId) && ['replies', 'quotes', 'thread'].includes(input.relation) && (input.conversationId === undefined || POST_ID.test(input.conversationId)),
    async fetch(input, ctx: SourceContext): Promise<SourceResult<XResearchPage>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', 'not an X post id, or no key; nothing was asked');
      const base = tweetApiBase(input.baseUrl);
      const cursor = input.cursor ? `&cursor=${encodeURIComponent(input.cursor)}` : '';
      if (input.relation === 'quotes') {
        const result: SourceResult<XResearchPage> = await performSourceFetch(
          ctx,
          tweetApiRequest(`${base}/tweet/quotes?tweetId=${input.postId}${cursor}`, input.apiKey, MAX_BYTES),
          {
            schema: tweetApiPageSchema(TWEETAPI_POSTS_PER_PAGE * 5),
            parse: (body) => JSON.parse(body) as unknown,
            cacheTtlSeconds: 600,
            normalize: (raw, response) => {
              if (!answeredByTweetApi(response, base)) throw tweetApiWrongHost();
              const page = raw.data ?? [];
              const posts: XResearchPost[] = [];
              for (const entry of page) keep(posts, tweetApiResearchPostOf(entry), input.sinceTime);
              const hasNextPage = tweetApiHasMore(raw);
              return { posts, returned: page.length, hasNextPage, ...(hasNextPage && raw.pagination?.nextCursor ? { nextCursor: raw.pagination.nextCursor } : {}) };
            },
          },
        );
        return meter(result);
      }
      const thread = input.relation === 'thread';
      const result: SourceResult<XResearchPage> = await performSourceFetch(
        ctx,
        tweetApiRequest(`${base}/tweet/details?tweetId=${input.postId}&sortBy=Recency${thread ? '' : cursor}`, input.apiKey, MAX_BYTES),
        {
          schema: conversationSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: 600,
          normalize: (raw, response) => {
            if (!answeredByTweetApi(response, base)) throw tweetApiWrongHost();
            const posts: XResearchPost[] = [];
            if (thread) {
              // The posts above the one asked, oldest first; the post itself and what answers it are the replies read's.
              const page = raw.data.ancestors ?? [];
              for (const entry of page) keep(posts, tweetApiResearchPostOf(entry));
              return { posts, returned: page.length, hasNextPage: false };
            }
            const page = raw.data.replies ?? [];
            for (const entry of page) keep(posts, tweetApiResearchPostOf(entry), input.sinceTime);
            const hasNextPage = page.length > 0 && Boolean(raw.data.nextCursor);
            return { posts, returned: page.length, hasNextPage, ...(hasNextPage && raw.data.nextCursor ? { nextCursor: raw.data.nextCursor } : {}) };
          },
        },
      );
      return meter(result);
    },
  };
}
