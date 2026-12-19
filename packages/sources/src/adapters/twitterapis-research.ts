import { z } from 'zod';

import { errorResult, type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { performSourceFetch } from '../http/perform';
import {
  answeredByTwitterApis,
  boundedText,
  cleanUrl,
  contractAddressesIn,
  parseXDate,
  TWITTERAPIS_CALL_CREDITS,
  TWITTERAPIS_MIN_CREDITS,
  TWITTERAPIS_POSTS_PER_PAGE,
  TWITTERAPIS_QUERY_MAX_BYTES,
  TWITTERAPIS_THREAD_CREDITS,
  twitterApisBase,
  twitterApisHasMore,
  twitterApisHeaders,
  twitterApisNotAnswered,
  twitterApisOutcome,
  twitterApisPageSchema,
  twitterApisPostSchema,
  twitterApisWrongHost,
  X_POST_TEXT_MAX,
  type TwitterApisPost,
} from './twitterapis';

/**
 * Bounded X research reads (2026-10-20, founder; CLAUDE.md cost rule 7, the "bounded X research" amendment;
 * a private HEY record §1.3), through twitterapis.com since 2026-12-19. Three kinds of GET read:
 *
 *  - `GET /twitter/tweet/detail?id=<id>` (g): re-reads posts HEY already holds, one call a post (twitterapis has no
 *    batch read of posts). A 404 — the post deleted, made private, or its account gone; the provider does not say
 *    which — reports it `missing`, never with a guessed reason; any other failure fails the whole read;
 *  - `GET /twitter/tweet/advanced_search?query=…&product=Latest&cursor=` (a): the posts of the operator-verified
 *    ecosystem accounts, by `from:` groups. Each post carries its author's STABLE id so the caller drops any post not
 *    written by the allowlisted id (a renamed or reassigned handle can never inject another account);
 *  - `GET /twitter/tweet/replies?id=&sort=latest` (d), `GET /twitter/tweet/quotes?id=&product=Latest` (e) and
 *    `GET /twitter/tweet/thread?id=<conversation id>` (f, $0.004): one page each, for an opportunity a person
 *    shortlisted, never on a schedule of their own.
 *
 * What leaves this module of a post: its id, an id-only link (`https://x.com/i/status/<id>`), its date, at most 280
 * characters of text with control and direction-override characters removed, its expanded links, the 0x addresses
 * it names, the handles it mentions (lower-cased, for exact matching only), its author's stable id, and how it sits
 * in a conversation (original, quote or reply, and the ids it quotes or answers). Never a handle or name of its
 * author, never a follower, following, like, view, repost, quote, reply or bookmark count (`favorite_count`,
 * `view_count`, `retweet_count`, `reply_count`, `quote_count`, `bookmark_count` are never read), never an
 * engagement-ordered selection (`likes`, `relevance`, `Top`). Every answer is untrusted: validated with Zod, capped
 * in bytes and string length, read only from the API's own host. HEY never acts on X: no endpoint here writes.
 */

/** At most this many posts in one re-read call: each is its own `tweet/detail` request at $0.0008. */
export const TWITTERAPIS_TWEETS_BY_ID_MAX = 20;
/** The most a re-read of `asked` posts can be metered: one request each. */
export const postsByIdMaxCredits = (asked: number): number => Math.max(TWITTERAPIS_MIN_CREDITS, asked * TWITTERAPIS_CALL_CREDITS);
/** One page of replies or quotes: one call. */
export const TWITTERAPIS_CONVERSATION_PAGE_CREDITS = TWITTERAPIS_CALL_CREDITS;
/** A thread read is one `tweet/thread` call ($0.004); HEY reads at most a hundred posts of it (a longer one is refused whole). */
export const TWITTERAPIS_THREAD_PAGE_MAX = 100;
export const TWITTERAPIS_THREAD_PAGE_CREDITS = TWITTERAPIS_THREAD_CREDITS;
/** One page of the ecosystem watch's search: one call. */
export const TWITTERAPIS_WATCH_PAGE_CREDITS = TWITTERAPIS_CALL_CREDITS;

export type XResearchPostKind = 'ORIGINAL' | 'QUOTE' | 'REPLY';

export type XResearchPost = {
  id: string;
  /** Id-only: `https://x.com/i/status/<id>`. Never the author's handle. */
  url: string;
  createdAt: Date;
  text: string;
  expandedUrls: string[];
  contractAddresses: string[];
  /** Lower-cased handles the post mentions, for exact matching against a project's confirmed account. */
  mentionedHandles: string[];
  /** The author's stable X id; absent when the answer did not carry one. */
  authorId?: string;
  kind: XResearchPostKind;
  conversationId?: string;
  inReplyToPostId?: string;
  quotedPostId?: string;
};

export type XResearchPage = { posts: XResearchPost[]; returned: number; hasNextPage: boolean; nextCursor?: string };

const USER_ID = /^\d{1,25}$/;
const POST_ID = /^\d{1,25}$/;
const HANDLE = /^[A-Za-z0-9_]{1,15}$/;
const MAX_BYTES = 2 * 1024 * 1024;
const DETAIL_MAX_BYTES = 512 * 1024;
const MAX_URLS = 20;
const MAX_MENTIONS = 20;

const cleanId = (value: string | number | null | undefined): string | undefined => {
  if (value === null || value === undefined) return undefined;
  const id = String(value).trim();
  return POST_ID.test(id) ? id : undefined;
};

/**
 * A post as HEY keeps it, or undefined: a repost of another post is never kept — a repost says nothing of its own — nor
 * is one without a readable id or date.
 */
export function researchPostOf(raw: TwitterApisPost): XResearchPost | undefined {
  if (raw.is_retweet === true || (raw.retweeted_tweet !== null && raw.retweeted_tweet !== undefined)) return undefined;
  const id = cleanId(raw.id);
  const createdAt = parseXDate(raw.created_at);
  if (!id || !createdAt) return undefined;
  const expandedUrls: string[] = [];
  for (const entry of raw.entities?.urls ?? []) {
    const url = cleanUrl(entry.expanded_url);
    if (url && !expandedUrls.includes(url)) expandedUrls.push(url);
    if (expandedUrls.length >= MAX_URLS) break;
  }
  const mentionedHandles: string[] = [];
  for (const entry of raw.entities?.user_mentions ?? []) {
    const handle = entry.screen_name?.trim();
    if (handle && HANDLE.test(handle) && !mentionedHandles.includes(handle.toLowerCase())) mentionedHandles.push(handle.toLowerCase());
    if (mentionedHandles.length >= MAX_MENTIONS) break;
  }
  const authorId = raw.author?.id !== null && raw.author?.id !== undefined ? String(raw.author.id) : undefined;
  const quotedPostId = cleanId(raw.quoted_status_id) ?? cleanId(raw.quoted_tweet?.id);
  const inReplyToPostId = cleanId(raw.in_reply_to_status_id);
  const conversationId = cleanId(raw.conversation_id);
  const kind: XResearchPostKind = raw.is_reply === true || inReplyToPostId ? 'REPLY' : quotedPostId || raw.is_quote === true ? 'QUOTE' : 'ORIGINAL';
  return {
    id,
    url: `https://x.com/i/status/${id}`,
    createdAt,
    text: boundedText(raw.text, X_POST_TEXT_MAX) ?? '',
    expandedUrls,
    contractAddresses: contractAddressesIn(raw.text, expandedUrls),
    mentionedHandles,
    ...(authorId && USER_ID.test(authorId) ? { authorId } : {}),
    kind,
    ...(conversationId ? { conversationId } : {}),
    ...(inReplyToPostId ? { inReplyToPostId } : {}),
    ...(quotedPostId ? { quotedPostId } : {}),
  };
}

type ListRead = { url: string; base: string; apiKey: string; maxPosts: number; cost: number; cacheTtlSeconds: number; since?: Date | undefined };

/** One page: every request sent books the call's price (a refusal too: the meter errs high). */
async function readList(read: ListRead, ctx: SourceContext): Promise<SourceResult<XResearchPage>> {
  const result: SourceResult<XResearchPage> = await performSourceFetch(
    ctx,
    { url: read.url, headers: twitterApisHeaders(read.apiKey), conditional: false, allowedContentTypes: ['application/json'], maxBytes: MAX_BYTES },
    {
      schema: twitterApisPageSchema(read.maxPosts),
      parse: (body) => JSON.parse(body) as unknown,
      cacheTtlSeconds: read.cacheTtlSeconds,
      normalize: (raw, response) => {
        if (!answeredByTwitterApis(response, read.base)) throw twitterApisWrongHost();
        const page = raw.tweets ?? [];
        const posts: XResearchPost[] = [];
        for (const entry of page) {
          const post = researchPostOf(entry);
          // A window the endpoint cannot ask for is applied here: a post before it is not this read's.
          if (post && read.since && post.createdAt.getTime() < read.since.getTime()) continue;
          if (post && !posts.some((kept) => kept.id === post.id)) posts.push(post);
        }
        const hasNextPage = twitterApisHasMore(raw);
        return { posts, returned: page.length, hasNextPage, ...(hasNextPage && raw.next_cursor ? { nextCursor: raw.next_cursor } : {}) };
      },
    },
  );
  return { ...twitterApisOutcome(result), meteredUnits: Math.max(TWITTERAPIS_MIN_CREDITS, read.cost) * Math.max(1, result.attempts ?? 1) };
}

export type XPostsByIdInput = { apiKey: string; postIds: readonly string[]; baseUrl?: string };
export type XPostsById = {
  /** The posts the answers carried, matched to the ids asked: one nobody asked for is dropped. */
  found: XResearchPost[];
  /** Ids asked that answered 404: not returned, for a reason the provider does not give. */
  missing: string[];
};

const detailSchema = z.object({ id: z.union([z.string().max(30), z.number().int().nonnegative()]).nullish(), tweet: twitterApisPostSchema.nullish() }).passthrough();

export function createTwitterApisPostsByIdAdapter(): SourceAdapter<XPostsByIdInput, XPostsById> {
  return {
    name: 'twitterapis:posts-by-id',
    canHandle: (input) =>
      input.apiKey.length > 0 && input.postIds.length > 0 && input.postIds.length <= TWITTERAPIS_TWEETS_BY_ID_MAX && input.postIds.every((id) => POST_ID.test(id)),
    async fetch(input, ctx): Promise<SourceResult<XPostsById>> {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', `not 1–${TWITTERAPIS_TWEETS_BY_ID_MAX} X post ids, or no key; nothing was asked`);
      const base = twitterApisBase(input.baseUrl);
      const asked = [...new Set(input.postIds)];
      const found: XResearchPost[] = [];
      const missing: string[] = [];
      let attempts = 0;
      let last: SourceResult<XResearchPost | undefined> | undefined;
      for (const id of asked) {
        const read: SourceResult<XResearchPost | undefined> = await performSourceFetch(
          ctx,
          { url: `${base}/twitter/tweet/detail?id=${id}`, headers: twitterApisHeaders(input.apiKey), conditional: false, allowedContentTypes: ['application/json'], maxBytes: DETAIL_MAX_BYTES },
          {
            schema: detailSchema,
            parse: (body) => JSON.parse(body) as unknown,
            cacheTtlSeconds: 0,
            normalize: (raw, response) => {
              if (!answeredByTwitterApis(response, base)) throw twitterApisWrongHost();
              const post = raw.tweet ? researchPostOf(raw.tweet) : undefined;
              // An answer about another post is not this one's.
              return post && post.id === id ? post : undefined;
            },
          },
        );
        attempts += Math.max(1, read.attempts ?? 1);
        last = read;
        const outcome = twitterApisOutcome(read);
        if (outcome.status === 'fresh' && outcome.data) found.push(outcome.data);
        else if (outcome.status === 'fresh' || outcome.httpStatus === 404) missing.push(id);
        else if (!twitterApisNotAnswered(outcome)) {
          // An answer about this post alone that says neither (a 403, an answer HEY refused): unknown, left in neither list.
          continue;
        } else {
          // twitterapis answered nobody: the whole read fails, and nothing is withdrawn on it.
          const { data: _data, ...rest } = outcome;
          return { ...rest, attempts, meteredUnits: TWITTERAPIS_CALL_CREDITS * attempts } as SourceResult<XPostsById>;
        }
      }
      return {
        ...(last ?? errorResult(ctx, 'INVALID_RESPONSE', 'nothing was asked')),
        status: 'fresh',
        data: { found, missing },
        attempts,
        meteredUnits: TWITTERAPIS_CALL_CREDITS * attempts,
      } as SourceResult<XPostsById>;
    },
  };
}

export type XWatchSearchInput = { apiKey: string; query: string; cursor?: string; baseUrl?: string };

const queryFits = (query: string): boolean => new TextEncoder().encode(query).length <= TWITTERAPIS_QUERY_MAX_BYTES;

/** One page of an ecosystem watch query (`(from:a OR from:b) since_time:… -is:retweet`), newest first. */
export function createTwitterApisWatchSearchAdapter(): SourceAdapter<XWatchSearchInput, XResearchPage> {
  return {
    name: 'twitterapis:watch-search',
    canHandle: (input) => input.apiKey.length > 0 && input.query.trim().length > 0 && queryFits(input.query),
    async fetch(input, ctx) {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', 'no query, a query over 511 bytes, or no key; nothing was asked');
      const base = twitterApisBase(input.baseUrl);
      const cursor = input.cursor ? `&cursor=${encodeURIComponent(input.cursor)}` : '';
      return readList(
        {
          url: `${base}/twitter/tweet/advanced_search?query=${encodeURIComponent(input.query)}&product=Latest${cursor}`,
          base,
          apiKey: input.apiKey,
          // About twenty a page; a page past a hundred is refused whole.
          maxPosts: 100,
          cost: TWITTERAPIS_WATCH_PAGE_CREDITS,
          cacheTtlSeconds: 600,
        },
        ctx,
      );
    },
  };
}

export type XConversationRelation = 'replies' | 'quotes' | 'thread';
export type XConversationInput = {
  apiKey: string;
  postId: string;
  relation: XConversationRelation;
  /** The thread's first post (the post's `conversation_id`): `tweet/thread` reads forward from it. Defaults to `postId`. */
  conversationId?: string;
  sinceTime?: Date;
  cursor?: string;
  baseUrl?: string;
};

/** The most one page of a conversation read can cost, by relation. */
export const conversationPageCredits = (relation: XConversationRelation): number => (relation === 'thread' ? TWITTERAPIS_THREAD_PAGE_CREDITS : TWITTERAPIS_CONVERSATION_PAGE_CREDITS);

/**
 * One page of the replies to, the quotes of, or the thread around one post. Ordered by time (`latest`, `Latest`),
 * never by engagement: the replies endpoint's `relevance` and `likes` orders and the quotes' `Top` are never used.
 * twitterapis takes no time window, so `sinceTime` is applied to the page HEY read.
 */
export function createTwitterApisConversationAdapter(): SourceAdapter<XConversationInput, XResearchPage> {
  return {
    name: 'twitterapis:conversation',
    canHandle: (input) =>
      input.apiKey.length > 0 && POST_ID.test(input.postId) && ['replies', 'quotes', 'thread'].includes(input.relation) && (input.conversationId === undefined || POST_ID.test(input.conversationId)),
    async fetch(input, ctx) {
      if (!this.canHandle(input)) return errorResult(ctx, 'INVALID_RESPONSE', 'not an X post id, or no key; nothing was asked');
      const base = twitterApisBase(input.baseUrl);
      const cursor = input.cursor ? `&cursor=${encodeURIComponent(input.cursor)}` : '';
      const path =
        input.relation === 'replies'
          ? `/twitter/tweet/replies?id=${input.postId}&sort=latest${cursor}`
          : input.relation === 'quotes'
            ? `/twitter/tweet/quotes?id=${input.postId}&product=Latest${cursor}`
            : `/twitter/tweet/thread?id=${input.conversationId ?? input.postId}`;
      return readList(
        {
          url: `${base}${path}`,
          base,
          apiKey: input.apiKey,
          maxPosts: input.relation === 'thread' ? TWITTERAPIS_THREAD_PAGE_MAX : TWITTERAPIS_POSTS_PER_PAGE * 5,
          cost: conversationPageCredits(input.relation),
          cacheTtlSeconds: 600,
          ...(input.relation === 'thread' ? {} : { since: input.sinceTime }),
        },
        ctx,
      );
    },
  };
}
