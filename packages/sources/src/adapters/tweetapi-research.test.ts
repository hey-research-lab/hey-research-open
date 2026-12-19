import { describe, expect, it } from 'vitest';

import { readFixture, stubFetch, testContext } from '../testing';
import { TWEETAPI_BASE_URL, TWEETAPI_CALL_CREDITS, tweetApiNotAnswered } from './tweetapi';
import {
  createTweetApiConversationAdapter,
  createTweetApiPostsByIdAdapter,
  createTweetApiWatchSearchAdapter,
  TWEETAPI_TWEETS_BY_ID_MAX,
} from './tweetapi-research';

/**
 * The bounded X research reads through TweetAPI (2026-12-19): posts by id, the ecosystem watch's search, and one page of
 * replies, quotes or the thread around a post. Fixtures follow the shapes read live that day; their posts are made up.
 */
const json = (body: string, status = 200) => ({ status, body, headers: { 'content-type': 'application/json; charset=utf-8' } });
const KEY = 'test-key-not-a-secret';

describe('posts by id', () => {
  const adapter = createTweetApiPostsByIdAdapter();

  it('asks for every id in one call and reports a null in its place as missing, never with a reason', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-details-by-ids.json')));
    const result = await adapter.fetch(
      { apiKey: KEY, postIds: ['1870000000000000010', '1870000000000000099', '1870000000000000013'] },
      testContext({ fetchImpl: stub.fetchImpl }),
    );
    expect(stub.callCount()).toBe(1);
    expect(stub.requests[0]!.url).toBe(`${TWEETAPI_BASE_URL}/tweet/details-by-ids?ids=1870000000000000010,1870000000000000099,1870000000000000013`);
    expect(result.data?.found.map((p) => [p.id, p.kind])).toEqual([
      ['1870000000000000010', 'ORIGINAL'],
      ['1870000000000000013', 'QUOTE'],
    ]);
    expect(result.data?.found[1]).toMatchObject({ quotedPostId: '1860000000000000003', authorId: '1567890123456789012', url: 'https://x.com/i/status/1870000000000000013' });
    expect(result.data?.missing).toEqual(['1870000000000000099']);
    expect(result.meteredUnits).toBe(TWEETAPI_CALL_CREDITS);
  });

  it('refuses an answer that does not line up with the ids asked, and withdraws nothing on it', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-details-by-ids.json')));
    const result = await adapter.fetch({ apiKey: KEY, postIds: ['1870000000000000010'] }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.status).toBe('error');
    expect(result.errorCode).toBe('INVALID_RESPONSE');
    expect(result.data).toBeUndefined();
    expect(tweetApiNotAnswered(result)).toBe(false);
  });

  it('fails whole when TweetAPI does not answer', async () => {
    const stub = stubFetch(json('{"statusCode":503,"message":"Service temporarily unavailable"}', 503));
    const result = await adapter.fetch(
      { apiKey: KEY, postIds: ['1870000000000000010'] },
      testContext({ fetchImpl: stub.fetchImpl, retry: { attempts: 1, baseDelayMs: 1, maxDelayMs: 2, sleep: async () => {} } }),
    );
    expect(result.data).toBeUndefined();
    expect(tweetApiNotAnswered(result)).toBe(true);
  });

  it('asks nothing for more than twenty ids', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-details-by-ids.json')));
    const ids = Array.from({ length: TWEETAPI_TWEETS_BY_ID_MAX + 1 }, (_, i) => String(1_000 + i));
    const result = await adapter.fetch({ apiKey: KEY, postIds: ids }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.callCount()).toBe(0);
    expect(result.status).toBe('error');
  });
});

describe('the ecosystem watch search', () => {
  it('reads one Latest page, keeps each post’s author id and mentions, drops reposts, and passes the cursor on', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-search-posts.json')));
    const result = await createTweetApiWatchSearchAdapter().fetch({ apiKey: KEY, query: '(from:rc_builder) -is:retweet', cursor: 'W0' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]!.url).toBe(`${TWEETAPI_BASE_URL}/search?query=(from%3Arc_builder)%20-is%3Aretweet&type=Latest&cursor=W0`);
    expect(result.data?.posts.map((p) => [p.id, p.kind, p.authorId])).toEqual([
      ['1880000000000000001', 'ORIGINAL', '2001'],
      ['1880000000000000003', 'REPLY', '2003'],
    ]);
    expect(result.data?.posts[1]).toMatchObject({ inReplyToPostId: '1880000000000000001', conversationId: '1880000000000000001', mentionedHandles: ['rc_builder'] });
    expect(result.data).toMatchObject({ hasNextPage: true, nextCursor: 'CURSOR-S-1' });
    expect(JSON.stringify(result.data)).not.toMatch(/likeCount|viewCount|replier|"fan"/);
  });
});

describe('a shortlisted post’s conversation', () => {
  const adapter = createTweetApiConversationAdapter();

  it('reads the replies newest first (Recency, never Relevance or Likes) and applies the window to the page', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-details-conversation.json')));
    const result = await adapter.fetch(
      { apiKey: KEY, postId: '1890000000000000003', relation: 'replies', sinceTime: new Date('2026-12-18T00:00:00.000Z') },
      testContext({ fetchImpl: stub.fetchImpl }),
    );
    expect(stub.requests[0]!.url).toBe(`${TWEETAPI_BASE_URL}/tweet/details?tweetId=1890000000000000003&sortBy=Recency`);
    expect(result.data?.posts.map((p) => p.id)).toEqual(['1890000000000000010']);
    expect(result.data).toMatchObject({ returned: 2, hasNextPage: true, nextCursor: 'CURSOR-R-1' });
    expect(result.meteredUnits).toBe(TWEETAPI_CALL_CREDITS);
  });

  it('reads the thread above a post, oldest first, in one call, leaving the post and its replies to the replies read', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-details-conversation.json')));
    const result = await adapter.fetch({ apiKey: KEY, postId: '1890000000000000003', relation: 'thread', cursor: 'ignored' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]!.url).toBe(`${TWEETAPI_BASE_URL}/tweet/details?tweetId=1890000000000000003&sortBy=Recency`);
    expect(result.data?.posts.map((p) => p.id)).toEqual(['1890000000000000001', '1890000000000000002']);
    expect(result.data?.hasNextPage).toBe(false);
  });

  it('reads a page of quotes with its cursor', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-quotes.json')));
    const result = await adapter.fetch({ apiKey: KEY, postId: '1890000000000000003', relation: 'quotes', cursor: 'Q0' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]!.url).toBe(`${TWEETAPI_BASE_URL}/tweet/quotes?tweetId=1890000000000000003&cursor=Q0`);
    expect(result.data?.posts.map((p) => [p.id, p.kind, p.quotedPostId])).toEqual([['1890000000000000020', 'QUOTE', '1890000000000000003']]);
    expect(result.data).toMatchObject({ hasNextPage: true, nextCursor: 'CURSOR-Q-1' });
  });

  it('reads a cursor page of replies, where TweetAPI sends no post and no ancestors', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-details-replies-page.json')));
    const result = await adapter.fetch({ apiKey: KEY, postId: '1890000000000000003', relation: 'replies', cursor: 'CURSOR-R-1' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]!.url).toBe(`${TWEETAPI_BASE_URL}/tweet/details?tweetId=1890000000000000003&sortBy=Recency&cursor=CURSOR-R-1`);
    expect(result.data).toMatchObject({ returned: 1, hasNextPage: false });
  });
});
