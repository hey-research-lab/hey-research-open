import { describe, expect, it } from 'vitest';

import { readFixture, stubFetch, testContext } from '../testing';
import {
  createTweetApiAccountInfoAdapter,
  createTweetApiBatchUsersAdapter,
  createTweetApiLastPostsAdapter,
  createTweetApiSearchPostsAdapter,
  createTweetApiSearchUsersAdapter,
  createTweetApiUserInfoAdapter,
  TWEETAPI_BASE_URL,
  TWEETAPI_BATCH_MAX,
  TWEETAPI_CALL_CREDITS,
  TWEETAPI_CREDITS_PER_USD,
  TWEETAPI_QUERY_MAX_CHARS,
  tweetApiBatchCredits,
  tweetApiCreditsOfUnits,
  tweetApiNotAnswered,
  tweetApiOutcome,
  tweetApiUnitsOfCredits,
} from './tweetapi';

/**
 * TweetAPI (2026-12-19, after twitterapis.com could not answer for capacity): every read the X jobs make, against saved
 * fixtures in the shapes read live from production that day (`user/by-username`, `user/by-ids`, `user/by-usernames`,
 * `user/tweets`, `search`, `account/usage`, and the 403/404 refusal bodies). The fixtures' accounts, posts and ids are
 * made up: no third party's post or profile is committed. No live network: `vitest.setup.ts` fails any real fetch.
 */
const json = (body: string, status = 200, extra: Record<string, string> = {}) => ({ status, body, headers: { 'content-type': 'application/json; charset=utf-8', ...extra } });
const KEY = 'test-key-not-a-secret';

describe('HEY’s X credit stays a hundred-thousandth of a dollar', () => {
  it('books a TweetAPI unit at its pay-as-you-go price, 50 credits ($0.0005), so the 115,000-credit day is 2,300 calls', () => {
    expect(TWEETAPI_CREDITS_PER_USD).toBe(100_000);
    expect(TWEETAPI_CALL_CREDITS).toBe(50);
    expect(115_000 / TWEETAPI_CALL_CREDITS).toBe(2_300);
    expect(tweetApiCreditsOfUnits(52_500)).toBe(2_625_000);
    expect(tweetApiUnitsOfCredits(2_625_000)).toBe(52_500);
  });

  it('meters a batch of profiles at two calls whatever its size', () => {
    expect(TWEETAPI_BATCH_MAX).toBe(100);
    expect(tweetApiBatchCredits(1)).toBe(100);
    expect(tweetApiBatchCredits(100)).toBe(100);
  });
});

describe('TweetAPI profile read', () => {
  const adapter = createTweetApiUserInfoAdapter();

  it('asks for one handle with the key in X-API-Key and keeps identity facts only', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-user-active.json')));
    const result = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: stub.fetchImpl }));

    expect(stub.callCount()).toBe(1);
    expect(stub.requests[0]!.url).toBe(`${TWEETAPI_BASE_URL}/user/by-username?username=agentos_hq`);
    const headers = new Headers(stub.requests[0]!.init?.headers);
    expect(headers.get('x-api-key')).toBe(KEY);
    expect(headers.get('authorization')).toBeNull();
    expect(result.status).toBe('fresh');
    expect(result.data).toEqual({
      kind: 'ACTIVE',
      userId: '1567890123456789012',
      userName: 'agentos_hq',
      displayName: 'AgentOS',
      createdAt: new Date('2022-09-08T11:20:31.000Z'),
      isBlueVerified: true,
      verifiedType: 'Business',
      // The profile website and the bio's link, expanded; the t.co short link is never a destination.
      profileUrls: ['https://www.agentos.example/', 'https://docs.agentos.example/'],
      profileImageUrl: 'https://pbs.twimg.com/profile_images/1/a_400x400.jpg',
    });
    // Popularity is not research: no follower, following or engagement count leaves the adapter.
    expect(JSON.stringify(result.data)).not.toMatch(/follow|favourite|tweetCount|12873|1840/i);
    expect(result.meteredUnits).toBe(TWEETAPI_CALL_CREDITS);
  });

  it('keeps a t.co profile website apart, to be followed one redirect', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-user-shortlink-only.json')));
    const result = await adapter.fetch({ apiKey: KEY, userName: 'shortlink_only' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.data).toMatchObject({ kind: 'ACTIVE', profileUrls: [], profileShortLinks: ['https://t.co/AbCd1234'] });
  });

  it('reads TweetAPI’s own words: 403 "User is suspended" is SUSPENDED, 404 "User not found" is NOT_FOUND, one call each', async () => {
    const suspended = stubFetch(json(readFixture('tweetapi-error-suspended.json'), 403));
    const s = await adapter.fetch({ apiKey: KEY, userName: 'gone_rogue' }, testContext({ fetchImpl: suspended.fetchImpl }));
    expect(s.status).toBe('fresh');
    expect(s.data).toEqual({ kind: 'SUSPENDED', reason: 'Suspended' });
    expect(suspended.callCount()).toBe(1);
    expect(s.meteredUnits).toBe(TWEETAPI_CALL_CREDITS);

    const missing = stubFetch(json(readFixture('tweetapi-error-not-found.json'), 404));
    const m = await adapter.fetch({ apiKey: KEY, userName: 'never_was' }, testContext({ fetchImpl: missing.fetchImpl }));
    expect(m.status).toBe('fresh');
    expect(m.data).toEqual({ kind: 'NOT_FOUND' });
  });

  it('never guesses an account’s state from a bare status: another 403 or 404 says nothing about the account', async () => {
    const forbidden = stubFetch(json(readFixture('tweetapi-error-forbidden.json'), 403));
    const f = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: forbidden.fetchImpl }));
    expect(f.status).toBe('error');
    expect(f.data).toBeUndefined();

    const route = stubFetch(json(readFixture('tweetapi-error-route.json'), 404));
    const r = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: route.fetchImpl }));
    expect(r.status).toBe('missing');
    expect(r.data).toBeUndefined();
  });

  it('reads an unavailable account as UNAVAILABLE with X’s reason, and refuses an answer about another handle', async () => {
    const held = stubFetch(json(readFixture('tweetapi-user-unavailable.json')));
    const h = await adapter.fetch({ apiKey: KEY, userName: 'held_back' }, testContext({ fetchImpl: held.fetchImpl }));
    expect(h.data).toEqual({ kind: 'UNAVAILABLE', reason: 'Withheld in this country' });

    const other = stubFetch(json(readFixture('tweetapi-user-other-handle.json')));
    const o = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: other.fetchImpl }));
    expect(o.status).toBe('error');
    expect(o.errorCode).toBe('INVALID_RESPONSE');
    expect(o.meteredUnits).toBe(TWEETAPI_CALL_CREDITS);
  });

  it('asks nothing for a handle X would not allow', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-user-active.json')));
    const result = await adapter.fetch({ apiKey: KEY, userName: 'not a handle' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.callCount()).toBe(0);
    expect(result.status).toBe('error');
  });
});

describe('TweetAPI refusals for everyone are a source that did not answer', () => {
  const adapter = createTweetApiUserInfoAdapter();

  it('reads a spent balance (429 QUOTA_EXHAUSTED) as a refused balance, never a rate limit a minute clears', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-error-quota.json'), 429));
    const result = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.status).toBe('error');
    expect(result.httpStatus).toBe(402);
    expect(result.errorMessage).toMatch(/QUOTA_EXHAUSTED/);
    expect(tweetApiNotAnswered(result)).toBe(true);
  });

  it('reads the provider’s own proxy failing, a 401 and a 5xx as not answered, and keeps a plain 429 the rate limit’s', async () => {
    const proxy = stubFetch(json(readFixture('tweetapi-error-proxy.json'), 503, { 'retry-after': '30' }));
    const p = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: proxy.fetchImpl, retry: { attempts: 1, baseDelayMs: 1, maxDelayMs: 2, sleep: async () => {} } }));
    expect(p.status).toBe('error');
    expect(tweetApiNotAnswered(p)).toBe(true);

    const key = stubFetch(json(readFixture('tweetapi-error-unauthorized.json'), 401));
    const k = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: key.fetchImpl }));
    expect(k.data).toBeUndefined();
    expect(tweetApiNotAnswered(k)).toBe(true);

    const limited = stubFetch(json('{"statusCode":429,"code":"RATE_LIMITED","message":"slow down"}', 429, { 'retry-after': '2' }));
    const l = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: limited.fetchImpl, retry: { attempts: 1, baseDelayMs: 1, maxDelayMs: 2, sleep: async () => {} } }));
    expect(l.status).toBe('rate_limited');
    expect(tweetApiNotAnswered(l)).toBe(false);
  });

  it('turns a 410 into a provider error, never "this account is gone"', () => {
    const outcome = tweetApiOutcome({ status: 'missing', httpStatus: 410, fetchedAt: new Date(0), cacheTtlSeconds: 0, sourceUrl: 'x' } as never);
    expect(outcome.status).toBe('error');
    expect(tweetApiNotAnswered(outcome)).toBe(true);
  });
});

describe('TweetAPI profiles by stable id', () => {
  const adapter = createTweetApiBatchUsersAdapter();

  it('names the handles by id, reads them whole in one more call, and reports the ids neither answer carried as missing', async () => {
    const stub = stubFetch([json(readFixture('tweetapi-users-by-ids.json')), json(readFixture('tweetapi-users-by-usernames.json'))]);
    const result = await adapter.fetch(
      { apiKey: KEY, userIds: ['1567890123456789012', '1567890123456789020', '1567890123456789030'] },
      testContext({ fetchImpl: stub.fetchImpl }),
    );
    expect(stub.callCount()).toBe(2);
    expect(stub.requests[0]!.url).toBe(`${TWEETAPI_BASE_URL}/user/by-ids?userIds=1567890123456789012,1567890123456789020,1567890123456789030`);
    // The renamed account is read under the handle it holds now.
    expect(stub.requests[1]!.url).toBe(`${TWEETAPI_BASE_URL}/user/by-usernames?usernames=agentos_hq,agentos_labs`);
    expect(result.status).toBe('fresh');
    expect(result.data?.accounts.map((a) => [a.userId, a.reading.kind === 'ACTIVE' ? a.reading.userName : a.reading.kind])).toEqual([
      ['1567890123456789012', 'agentos_hq'],
      ['1567890123456789020', 'agentos_labs'],
    ]);
    // A whole profile, links and all: the short by-ids object is never a reading.
    expect(result.data?.accounts[0]!.reading).toMatchObject({ profileUrls: ['https://www.agentos.example/', 'https://docs.agentos.example/'] });
    expect(result.data?.missing).toEqual(['1567890123456789030']);
    expect(result.meteredUnits).toBe(2 * TWEETAPI_CALL_CREDITS);
  });

  it('asks once when no id answers, and reports every id missing (unknown, never gone)', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-users-empty.json')));
    const result = await adapter.fetch({ apiKey: KEY, userIds: ['1567890123456789030'] }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.callCount()).toBe(1);
    expect(result.data).toEqual({ accounts: [], missing: ['1567890123456789030'] });
    expect(result.meteredUnits).toBe(TWEETAPI_CALL_CREDITS);
  });

  it('fails whole when either call is not answered, and learns nothing', async () => {
    const stub = stubFetch([json(readFixture('tweetapi-users-by-ids.json')), json(readFixture('tweetapi-error-quota.json'), 429)]);
    const result = await adapter.fetch({ apiKey: KEY, userIds: ['1567890123456789012'] }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.status).toBe('error');
    expect(result.data).toBeUndefined();
    expect(tweetApiNotAnswered(result)).toBe(true);
    expect(result.meteredUnits).toBe(2 * TWEETAPI_CALL_CREDITS);
  });

  it('refuses more than a hundred ids without asking', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-users-empty.json')));
    const ids = Array.from({ length: TWEETAPI_BATCH_MAX + 1 }, (_, i) => String(1_000 + i));
    const result = await adapter.fetch({ apiKey: KEY, userIds: ids }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.callCount()).toBe(0);
    expect(result.status).toBe('error');
  });
});

describe('TweetAPI posts of an official account', () => {
  const adapter = createTweetApiLastPostsAdapter();

  it('keeps the account’s own originals and quotes, newest first, drops retweets, replies and another author’s post', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-user-tweets.json')));
    const result = await adapter.fetch({ apiKey: KEY, userId: '1567890123456789012' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]!.url).toBe(`${TWEETAPI_BASE_URL}/user/tweets?userId=1567890123456789012`);
    expect(result.status).toBe('fresh');
    expect(result.data?.posts.map((p) => p.id)).toEqual(['1870000000000000010', '1870000000000000013', '1870000000000000001']);
    expect(result.data?.posts[0]).toEqual({
      id: '1870000000000000010',
      url: 'https://x.com/i/status/1870000000000000010',
      createdAt: new Date('2026-12-18T09:15:00.000Z'),
      text: 'v2.1 is live on Robinhood Chain: https://github.com/agentos/agentos/releases/tag/v2.1 token 0xAbCdEf0123456789abcdef0123456789ABCDEF01',
      expandedUrls: ['https://github.com/agentos/agentos/releases/tag/v2.1'],
      contractAddresses: ['0xabcdef0123456789abcdef0123456789abcdef01'],
    });
    expect(result.data).toMatchObject({ skipped: 3, returned: 6, hasNextPage: true });
    expect(JSON.stringify(result.data)).not.toMatch(/likeCount|viewCount|4410/);
    expect(result.meteredUnits).toBe(TWEETAPI_CALL_CREDITS);
  });

  it('reads an empty page as the end', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-user-tweets-empty.json')));
    const result = await adapter.fetch({ apiKey: KEY, userId: '1567890123456789012' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.data).toEqual({ posts: [], skipped: 0, returned: 0, hasNextPage: false });
  });
});

describe('TweetAPI discovery search and account search', () => {
  it('keeps of a post only its id, date, links and addresses — never its author — and passes the cursor on', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-search-posts.json')));
    const result = await createTweetApiSearchPostsAdapter().fetch(
      { apiKey: KEY, query: '"Robinhood Chain" github.com', cursor: 'C0' },
      testContext({ fetchImpl: stub.fetchImpl }),
    );
    expect(stub.requests[0]!.url).toBe(`${TWEETAPI_BASE_URL}/search?query=%22Robinhood%20Chain%22%20github.com&type=Latest&cursor=C0`);
    expect(result.data?.posts.map((p) => p.id)).toEqual(['1880000000000000001', '1880000000000000003']);
    expect(result.data?.posts[0]).toEqual({
      id: '1880000000000000001',
      url: 'https://x.com/i/status/1880000000000000001',
      createdAt: new Date('2026-12-19T09:00:00.000Z'),
      expandedUrls: ['https://github.com/rc-builder/vault'],
      contractAddresses: ['0x1111111111111111111111111111111111111111'],
    });
    expect(JSON.stringify(result.data)).not.toMatch(/rc_builder|replier|fan/);
    expect(result.data).toMatchObject({ returned: 3, hasNextPage: true, nextCursor: 'CURSOR-S-1' });
  });

  it('refuses a query over 512 characters without asking', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-search-posts.json')));
    const result = await createTweetApiSearchPostsAdapter().fetch({ apiKey: KEY, query: 'x'.repeat(TWEETAPI_QUERY_MAX_CHARS + 1) }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.callCount()).toBe(0);
    expect(result.status).toBe('error');
  });

  it('returns the ids X gave for a name, in order, with the whole profiles, and drops an id it cannot read', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-search-people.json')));
    const result = await createTweetApiSearchUsersAdapter().fetch({ apiKey: KEY, query: 'AgentOS' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]!.url).toBe(`${TWEETAPI_BASE_URL}/search?query=AgentOS&type=People`);
    expect(result.data?.userIds).toEqual(['3001', '1567890123456789012', '3003']);
    expect(result.data?.readings?.map((r) => r.userId)).toEqual(['3001', '1567890123456789012']);
    expect(result.data?.readings?.[1]!.reading).toMatchObject({ kind: 'ACTIVE', profileUrls: ['https://www.agentos.example/', 'https://docs.agentos.example/'] });
    expect(result.meteredUnits).toBe(TWEETAPI_CALL_CREDITS);
  });
});

describe('TweetAPI units left (free)', () => {
  it('keeps the units left, plan and pay-as-you-go together, in HEY’s credits, and nothing else', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-account-usage.json')));
    const result = await createTweetApiAccountInfoAdapter().fetch({ apiKey: KEY }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]!.url).toBe(`${TWEETAPI_BASE_URL}/account/usage`);
    expect(result.data).toEqual({ rechargeCredits: 52_500 * TWEETAPI_CALL_CREDITS });
    expect(result.meteredUnits).toBeUndefined();
  });

  it('refuses a figure that is not a number', async () => {
    const stub = stubFetch(json(readFixture('tweetapi-account-usage-malformed.json')));
    const result = await createTweetApiAccountInfoAdapter().fetch({ apiKey: KEY }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.status).toBe('error');
    expect(result.errorCode).toBe('INVALID_RESPONSE');
  });
});

describe('the TweetAPI adapters only read', () => {
  it('names no endpoint that writes, follows or posts', async () => {
    const source = (await import('node:fs')).readFileSync(new URL('./tweetapi.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/xchat|auth\/login|\/(follow|like|retweet|post|tweet\/create|dm)\b|method:\s*'(POST|PUT|DELETE)'/i);
  });
});
