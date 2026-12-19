import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { readFixture, stubFetch, testContext } from '../testing';
import { MAX_ATTEMPTS_IN_PROCESS } from '../http/client';
import { TWITTERAPIS_BASE_URL, TWITTERAPIS_CALL_CREDITS, twitterApisNotAnswered } from './twitterapis';
import {
  conversationPageCredits,
  createTwitterApisConversationAdapter,
  createTwitterApisPostsByIdAdapter,
  createTwitterApisWatchSearchAdapter,
  postsByIdMaxCredits,
  TWITTERAPIS_THREAD_PAGE_CREDITS,
  TWITTERAPIS_TWEETS_BY_ID_MAX,
  TWITTERAPIS_WATCH_PAGE_CREDITS,
} from './twitterapis-research';

/**
 * Bounded X research reads (2026-10-20), through twitterapis.com since 2026-12-19. FIXTURES in the shapes the provider
 * documents (openapi.json, read 2026-12-19) — the live API was answering most calls with its own capacity 503 that day,
 * so none of these endpoints has a recorded live answer yet. No live network: `vitest.setup.ts` fails any real fetch.
 */
const json = (body: string, status = 200, extra: Record<string, string> = {}) => ({ status, body, headers: { 'content-type': 'application/json', ...extra } });
const KEY = 'test-key-not-a-secret';
const ENGAGEMENT = /favorite_count|view_count|retweet_count|reply_count|quote_count|bookmark_count|followers|following|"likes"|"views"/i;

describe('twitterapis posts by id (re-check)', () => {
  const adapter = createTwitterApisPostsByIdAdapter();
  const asked = ['1846000000000000005', '1846000000000000004', '1846000000000000003'];

  it('reads one post a call: a 404 is missing, an answer about another post is not this one’s', async () => {
    const stub = stubFetch([json(readFixture('twitterapis-tweet-detail.json')), json(readFixture('twitterapis-tweet-detail-edited.json')), json(readFixture('twitterapis-tweet-not-found.json'), 404)]);
    const result = await adapter.fetch({ apiKey: KEY, postIds: asked }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests.map((request) => request.url)).toEqual(asked.map((id) => `${TWITTERAPIS_BASE_URL}/twitter/tweet/detail?id=${id}`));
    expect(result.status).toBe('fresh');
    expect(result.data!.found.map((post) => post.id)).toEqual(['1846000000000000005', '1846000000000000004']);
    // Not returned, for a reason the provider does not give: never "deleted", never guessed.
    expect(result.data!.missing).toEqual(['1846000000000000003']);
    expect(JSON.stringify(result.data)).not.toMatch(ENGAGEMENT);
    expect(result.meteredUnits).toBe(3 * TWITTERAPIS_CALL_CREDITS);

    const other = await adapter.fetch({ apiKey: KEY, postIds: ['1846000000000000003'] }, testContext({ fetchImpl: stubFetch(json(readFixture('twitterapis-tweet-detail-other.json'))).fetchImpl }));
    expect(other.data).toEqual({ found: [], missing: ['1846000000000000003'] });
  });

  it('leaves a post it could not read in neither list, and fails the whole read when twitterapis answers nobody', async () => {
    const forbidden = await adapter.fetch({ apiKey: KEY, postIds: ['1846000000000000003', '1846000000000000005'] }, testContext({ fetchImpl: stubFetch([json('{"error":"forbidden"}', 403), json(readFixture('twitterapis-tweet-detail.json'))]).fetchImpl }));
    expect(forbidden.data).toEqual({ found: [expect.objectContaining({ id: '1846000000000000005' })], missing: [] });

    const capacity = json(readFixture('twitterapis-error-503.json'), 503, { 'retry-after': '120' });
    const down = await adapter.fetch({ apiKey: KEY, postIds: asked }, testContext({ fetchImpl: stubFetch([capacity, capacity]).fetchImpl }));
    expect(down.status).toBe('error');
    expect(down.data).toBeUndefined();
    expect(twitterApisNotAnswered(down)).toBe(true);
    const credits = await adapter.fetch({ apiKey: KEY, postIds: asked }, testContext({ fetchImpl: stubFetch(json('{"error":"insufficient_credits"}', 402)).fetchImpl }));
    expect(credits.status).toBe('error');
    expect(credits.httpStatus).toBe(402);
  });

  it('asks nothing for more than twenty ids, a non-numeric id or no key', async () => {
    const stub = stubFetch(json('{}'));
    const ctx = testContext({ fetchImpl: stub.fetchImpl });
    expect((await adapter.fetch({ apiKey: KEY, postIds: Array.from({ length: TWITTERAPIS_TWEETS_BY_ID_MAX + 1 }, (_, i) => String(i + 1)) }, ctx)).status).toBe('error');
    expect((await adapter.fetch({ apiKey: KEY, postIds: ['abc'] }, ctx)).status).toBe('error');
    expect((await adapter.fetch({ apiKey: '', postIds: ['1'] }, ctx)).status).toBe('error');
    expect(stub.requests).toHaveLength(0);
  });
});

describe('twitterapis ecosystem watch search', () => {
  const adapter = createTwitterApisWatchSearchAdapter();

  it('keeps the author’s stable id, the kind and the links; drops reposts, hostile links and every count', async () => {
    const stub = stubFetch(json(readFixture('twitterapis-watch-search.json')));
    const query = '(from:chain_dev OR from:grants_prog) -is:retweet since_time:1792454400';
    const result = await adapter.fetch({ apiKey: KEY, query }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]!.url).toBe(`${TWITTERAPIS_BASE_URL}/twitter/tweet/advanced_search?query=${encodeURIComponent(query)}&product=Latest`);
    const posts = result.data!.posts;
    // The repost is gone; the impostor's post is still here with its own id — the caller drops it by id.
    expect(posts.map((post) => post.id)).toEqual(['1980000000000000010', '1980000000000000011', '1980000000000000012', '1980000000000000014', '1980000000000000015']);
    expect(posts.find((post) => post.id === '1980000000000000012')!.authorId).toBe('3000000000000000003');
    expect(posts[0]).toMatchObject({ authorId: '2000000000000000001', kind: 'ORIGINAL', url: 'https://x.com/i/status/1980000000000000010', mentionedHandles: ['agentos_hq'] });
    expect(posts.find((post) => post.id === '1980000000000000014')).toMatchObject({ kind: 'QUOTE', quotedPostId: '1979000000000000001' });
    expect(posts.find((post) => post.id === '1980000000000000015')).toMatchObject({ kind: 'REPLY', inReplyToPostId: '1970000000000000001', conversationId: '1970000000000000001' });
    // Hostile text is data: control and direction characters stripped; a javascript: or credentialed link is never kept.
    const hostile = posts.find((post) => post.id === '1980000000000000014')!;
    expect(hostile.text).not.toMatch(new RegExp('[\\u202e\\u200b]'));
    expect(hostile.expandedUrls).toEqual(['https://github.com/chain/sdk/releases/tag/v3.0.0']);
    // The id-only link never names the author.
    for (const post of posts) expect(post.url).toMatch(/^https:\/\/x\.com\/i\/status\/\d+$/);
    expect(JSON.stringify(result.data)).not.toMatch(ENGAGEMENT);
    expect(JSON.stringify(result.data)).not.toMatch(/chain_dev_|username/);
    expect(result.data).toMatchObject({ returned: 6, hasNextPage: true, nextCursor: 'WATCH-CURSOR-1' });
    expect(result.meteredUnits).toBe(TWITTERAPIS_WATCH_PAGE_CREDITS);
  });

  it('refuses an answer that came from another host', async () => {
    const result = await adapter.fetch({ apiKey: KEY, query: 'from:a' }, testContext({ fetchImpl: stubFetch({ ...json(readFixture('twitterapis-watch-search.json')), url: 'https://evil.example/x' }).fetchImpl }));
    expect(result.status).toBe('error');
  });
});

describe('twitterapis conversation reads', () => {
  const adapter = createTwitterApisConversationAdapter();

  it('asks replies and quotes by time, the thread from its first post, and applies the window to the page read', async () => {
    const stub = stubFetch([json(readFixture('twitterapis-replies.json')), json(readFixture('twitterapis-quotes.json')), json(readFixture('twitterapis-thread.json'))]);
    const ctx = testContext({ fetchImpl: stub.fetchImpl });
    const since = new Date('2026-10-20T08:00:00.000Z');
    const replies = await adapter.fetch({ apiKey: KEY, postId: '1980000000000000010', relation: 'replies', sinceTime: since, cursor: 'C1' }, ctx);
    const quotes = await adapter.fetch({ apiKey: KEY, postId: '1980000000000000010', relation: 'quotes', sinceTime: since }, ctx);
    const thread = await adapter.fetch({ apiKey: KEY, postId: '1980000000000000015', conversationId: '1970000000000000001', relation: 'thread' }, ctx);
    expect(stub.requests.map((request) => request.url)).toEqual([
      `${TWITTERAPIS_BASE_URL}/twitter/tweet/replies?id=1980000000000000010&sort=latest&cursor=C1`,
      `${TWITTERAPIS_BASE_URL}/twitter/tweet/quotes?id=1980000000000000010&product=Latest`,
      `${TWITTERAPIS_BASE_URL}/twitter/tweet/thread?id=1970000000000000001`,
    ]);
    expect(replies.data!.posts.map((post) => post.authorId)).toEqual(['5000000000000000005', '1567890123456789012', '6000000000000000006']);
    expect(replies.data!.posts.every((post) => post.kind === 'REPLY')).toBe(true);
    expect(replies.data).toMatchObject({ hasNextPage: true, nextCursor: 'REPLIES-CURSOR-1' });
    expect(quotes.data).toMatchObject({ hasNextPage: false, returned: 1 });
    expect(thread.data!.posts).toHaveLength(2);
    // The thread is one read: no cursor to follow.
    expect(thread.data!.hasNextPage).toBe(false);
    expect(JSON.stringify([replies.data, quotes.data, thread.data])).not.toMatch(ENGAGEMENT);
    expect(replies.meteredUnits).toBe(TWITTERAPIS_CALL_CREDITS);
    expect(thread.meteredUnits).toBe(TWITTERAPIS_THREAD_PAGE_CREDITS);
  });

  it('drops a reply older than the window it was asked for', async () => {
    const late = new Date('2026-10-20T09:05:00.000Z');
    const result = await adapter.fetch({ apiKey: KEY, postId: '1980000000000000010', relation: 'replies', sinceTime: late }, testContext({ fetchImpl: stubFetch(json(readFixture('twitterapis-replies.json'))).fetchImpl }));
    expect(result.data!.posts.map((post) => post.id)).toEqual(['1980000000000000102', '1980000000000000103']);
    expect(result.data!.returned).toBe(3);
  });

  it('reads an empty page that still carries a cursor as the end (the provider’s rule)', async () => {
    const result = await adapter.fetch({ apiKey: KEY, postId: '1', relation: 'replies' }, testContext({ fetchImpl: stubFetch(json(readFixture('twitterapis-replies-empty-next.json'))).fetchImpl }));
    expect(result.data).toMatchObject({ posts: [], returned: 0, hasNextPage: false });
    // A call that returns nothing still costs a call.
    expect(result.meteredUnits).toBe(TWITTERAPIS_CALL_CREDITS);
  });

  it('books the most a page can cost when it fails', async () => {
    const result = await adapter.fetch({ apiKey: KEY, postId: '1', relation: 'thread' }, testContext({ fetchImpl: stubFetch(json('{"tweets":[{"id":{"bad":1}}]}')).fetchImpl }));
    expect(result.status).toBe('error');
    expect(result.meteredUnits).toBe(TWITTERAPIS_THREAD_PAGE_CREDITS * (result.attempts ?? 1));
    expect(conversationPageCredits('replies')).toBe(TWITTERAPIS_CALL_CREDITS);
    expect(conversationPageCredits('thread')).toBe(5 * TWITTERAPIS_CALL_CREDITS);
  });
});

describe('a research read never meters past the maximum its caller reserves (2026-10-20 review, P3a)', () => {
  const tweet = (i: number) => ({ id: `1980000000000000${100 + i}`, text: 'gm', created_at: 'Tue Oct 20 08:00:00 +0000 2026', author: { id: '2000000000000000001' } });
  const page = (n: number) => JSON.stringify({ tweets: Array.from({ length: n }, (_, i) => tweet(i)), next_cursor: 'C' });

  it('meters a page that took a retried request at most the page price per request sent', async () => {
    const search = createTwitterApisWatchSearchAdapter();
    const stub = stubFetch([{ status: 503, body: '' }, json(page(20))]);
    const result = await search.fetch({ apiKey: KEY, query: 'from:a' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.status).toBe('fresh');
    expect(result.attempts).toBe(2);
    expect(result.meteredUnits).toBe(TWITTERAPIS_WATCH_PAGE_CREDITS * 2);
    expect(result.meteredUnits).toBeLessThanOrEqual(TWITTERAPIS_WATCH_PAGE_CREDITS * MAX_ATTEMPTS_IN_PROCESS);
  });

  it('refuses a page longer than the one it reads, and books it at the call’s price', async () => {
    const search = createTwitterApisWatchSearchAdapter();
    const long = await search.fetch({ apiKey: KEY, query: 'from:a' }, testContext({ fetchImpl: stubFetch(json(page(101))).fetchImpl }));
    expect(long.status).toBe('error');
    expect(long.meteredUnits).toBe(TWITTERAPIS_WATCH_PAGE_CREDITS);
    const byId = createTwitterApisPostsByIdAdapter();
    const ids = ['1980000000000000100', '1980000000000000101'];
    const read = await byId.fetch({ apiKey: KEY, postIds: ids }, testContext({ fetchImpl: stubFetch([json(JSON.stringify({ tweet: tweet(0) })), json(JSON.stringify({ tweet: tweet(1) }))]).fetchImpl }));
    expect(read.status).toBe('fresh');
    expect(read.meteredUnits).toBeLessThanOrEqual(postsByIdMaxCredits(ids.length));
  });
});

describe('the twitterapis adapters only read', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const files = ['twitterapis.ts', 'twitterapis-research.ts'].map((name) => readFileSync(path.join(here, name), 'utf8'));

  it('have no write endpoint, no non-GET method and no engagement field mapped out', () => {
    for (const source of files) {
      const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      // Every path HEY asks is a read; none of the provider's acting endpoints is ever named in code.
      expect(code).not.toMatch(/create_tweet|tweet\/create|delete_tweet|like_tweet|\/like\b|retweet_tweet|\/retweet\b|follow_user|\/follow\b|send_dm|\/dm\b|login|upload_media|bookmark|\/community\/(create|join|post)|webhook|monitor/i);
      expect(code).not.toMatch(/method:\s*'(POST|PUT|PATCH|DELETE)'/);
      // Counts may arrive (passthrough) but are never read into anything HEY keeps.
      expect(code).not.toMatch(/\.(favorite_count|view_count|retweet_count|reply_count|quote_count|bookmark_count|followers_count|following_count)\b/);
      // Never an engagement-ordered selection.
      expect(code).not.toMatch(/product=Top|sort=(likes|relevance)/i);
    }
  });
});
