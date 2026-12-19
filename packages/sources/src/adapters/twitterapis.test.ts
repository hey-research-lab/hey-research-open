import { describe, expect, it } from 'vitest';

import { readFixture, stubFetch, testContext } from '../testing';
import {
  contractAddressesIn,
  createTwitterApisAccountInfoAdapter,
  createTwitterApisLastPostsAdapter,
  createTwitterApisUserInfoAdapter,
  TWITTERAPIS_BASE_URL,
  TWITTERAPIS_CALL_CREDITS,
  TWITTERAPIS_CREDITS_PER_USD,
  TWITTERAPIS_PROFILE_CREDITS,
  twitterApisCreditsOfUsd,
  twitterApisNotAnswered,
  twitterApisOutcome,
  twitterApisUsdOfCredits,
  X_POST_TEXT_MAX,
  resolveXShortLink,
  xProfileImageUrl,
  xShortLinkOf,
} from './twitterapis';

/**
 * twitterapis.com (2026-12-19, after twitterapi.io shut): the official-account profile read and the newest page of that
 * account's own posts, against saved fixtures in the shapes the provider documents (docs.twitterapis.com, openapi.json,
 * read 2026-12-19) and one live profile answer read from production that day. No live network: `vitest.setup.ts` fails
 * any real fetch.
 */
const json = (body: string, extra: Record<string, string> = {}, status = 200) => ({ status, body, headers: { 'content-type': 'application/json', ...extra } });
const KEY = 'test-key-not-a-secret';

describe('HEY’s X credit is a hundred-thousandth of a dollar', () => {
  it('keeps the 60,000-credit day at $0.60, a call at 80 credits ($0.0008)', () => {
    expect(TWITTERAPIS_CREDITS_PER_USD).toBe(100_000);
    expect(twitterApisUsdOfCredits(60_000)).toBeCloseTo(0.6, 10);
    expect(twitterApisCreditsOfUsd(0.0008)).toBe(TWITTERAPIS_CALL_CREDITS);
    expect(TWITTERAPIS_CALL_CREDITS).toBe(80);
    expect(twitterApisCreditsOfUsd(10.5492)).toBe(1_054_920);
  });
});

describe('twitterapis profile read', () => {
  const adapter = createTwitterApisUserInfoAdapter();

  it('asks for one handle with the key as a bearer token and keeps identity facts only', async () => {
    const stub = stubFetch(json(readFixture('twitterapis-user-active.json')));
    const result = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: stub.fetchImpl }));

    expect(stub.callCount()).toBe(1);
    expect(stub.requests[0]!.url).toBe(`${TWITTERAPIS_BASE_URL}/twitter/user/info?username=agentos_hq`);
    expect(new Headers(stub.requests[0]!.init?.headers).get('authorization')).toBe(`Bearer ${KEY}`);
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
      // The account's own picture (2026-10-31): the logo of a project whose account HEY confirmed; never the banner.
      profileImageUrl: 'https://pbs.twimg.com/profile_images/1/a.jpg',
    });
    // Popularity is not research: no follower, following or engagement count leaves the adapter.
    expect(JSON.stringify(result.data)).not.toMatch(/follow|favourite|statuses|media|12873/i);
    expect(result.meteredUnits).toBe(TWITTERAPIS_CALL_CREDITS);
  });

  it('reads the live answer of 2026-12-19: links in profile_bio.entities, X’s own date format, the website beside them', async () => {
    const stub = stubFetch(json(readFixture('twitterapis-user-live.json')));
    const result = await adapter.fetch({ apiKey: KEY, userName: 'HeyResearch' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.status).toBe('fresh');
    expect(result.data).toEqual({
      kind: 'ACTIVE',
      userId: '1585178811179859969',
      userName: 'HeyResearch',
      displayName: 'Hey Research Lab',
      createdAt: new Date('2022-10-26T07:57:48.000Z'),
      isBlueVerified: true,
      verifiedType: 'Business',
      profileUrls: ['https://heyresearch.xyz/'],
      profileImageUrl: 'https://pbs.twimg.com/profile_images/2096175200895479808/7hXaak-u_400x400.jpg',
    });
    expect(JSON.stringify(result.data)).not.toMatch(/4411|followers|banner/);
  });

  it('reads links from a top-level `entities` as well as from profile_bio', async () => {
    const stub = stubFetch(json(readFixture('twitterapis-user-entities-top.json')));
    const result = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.data).toMatchObject({ kind: 'ACTIVE', userId: '1567890123456789012', profileUrls: ['https://www.agentos.example/', 'https://docs.agentos.example/'] });
  });

  it('reads a suspended account as SUSPENDED with the provider’s reason', async () => {
    const stub = stubFetch(json(readFixture('twitterapis-user-suspended.json')));
    const result = await adapter.fetch({ apiKey: KEY, userName: 'gone_project' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.status).toBe('fresh');
    expect(result.data).toEqual({ kind: 'SUSPENDED', reason: 'Suspended' });
  });

  it('reads an account unavailable for another reason as UNAVAILABLE', async () => {
    const stub = stubFetch(json(readFixture('twitterapis-user-unavailable.json')));
    const result = await adapter.fetch({ apiKey: KEY, userName: 'locked_project' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.data).toEqual({ kind: 'UNAVAILABLE', reason: 'Protected' });
  });

  it('asks user/status after a 404, which says suspended, missing or held back — two calls, both metered', async () => {
    const notFound = json(readFixture('twitterapis-user-not-found.json'), {}, 404);
    const suspended = stubFetch([notFound, json(readFixture('twitterapis-status-suspended.json'))]);
    const a = await adapter.fetch({ apiKey: KEY, userName: 'gone_project' }, testContext({ fetchImpl: suspended.fetchImpl }));
    expect(suspended.requests.map((r) => r.url)).toEqual([`${TWITTERAPIS_BASE_URL}/twitter/user/info?username=gone_project`, `${TWITTERAPIS_BASE_URL}/twitter/user/status?username=gone_project`]);
    expect(a.status).toBe('fresh');
    expect(a.data).toEqual({ kind: 'SUSPENDED', reason: 'Suspended' });
    expect(a.meteredUnits).toBe(TWITTERAPIS_PROFILE_CREDITS);

    const gone = await adapter.fetch({ apiKey: KEY, userName: 'never_existed' }, testContext({ fetchImpl: stubFetch([notFound, json(readFixture('twitterapis-status-not-found.json'))]).fetchImpl }));
    expect(gone.data).toEqual({ kind: 'NOT_FOUND' });

    // `alive` beside a profile 404 is an account HEY cannot read, never one that is gone.
    const alive = await adapter.fetch({ apiKey: KEY, userName: 'held_back' }, testContext({ fetchImpl: stubFetch([notFound, json(readFixture('twitterapis-status-alive.json'))]).fetchImpl }));
    expect(alive.data).toMatchObject({ kind: 'UNAVAILABLE' });
  });

  it('learns nothing when the status read after a 404 is not answered', async () => {
    const notFound = json(readFixture('twitterapis-user-not-found.json'), {}, 404);
    const capacity = json(readFixture('twitterapis-error-503.json'), { 'retry-after': '120' }, 503);
    const result = await adapter.fetch({ apiKey: KEY, userName: 'gone_project' }, testContext({ fetchImpl: stubFetch([notFound, capacity, capacity]).fetchImpl }));
    expect(result.status).toBe('error');
    expect(result.data).toBeUndefined();
    expect(twitterApisNotAnswered(result)).toBe(true);
  });

  it('refuses a malformed answer whole', async () => {
    const result = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: stubFetch(json(readFixture('twitterapis-user-malformed.json'))).fetchImpl }));
    expect(result.status).toBe('error');
    expect(result.errorCode).toBe('INVALID_RESPONSE');
    expect(result.data).toBeUndefined();
  });

  it('refuses an oversized answer before parsing it', async () => {
    const big = JSON.stringify({ user: { id: '1', username: 'agentos_hq', name: 'x', padding: 'a'.repeat(70 * 1024) } });
    const result = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: stubFetch(json(big)).fetchImpl }));
    expect(result.status).toBe('error');
    expect(result.errorCode).toBe('TOO_LARGE');
  });

  it('refuses an answer about another handle, and one served from another host', async () => {
    const other = await adapter.fetch({ apiKey: KEY, userName: 'somebody_else' }, testContext({ fetchImpl: stubFetch(json(readFixture('twitterapis-user-active.json'))).fetchImpl }));
    expect(other.status).toBe('error');
    expect(other.errorMessage).toMatch(/answered for @agentos_hq/);

    const moved = await adapter.fetch(
      { apiKey: KEY, userName: 'agentos_hq' },
      testContext({ fetchImpl: stubFetch({ ...json(readFixture('twitterapis-user-active.json')), url: 'https://evil.example/twitter/user/info' }).fetchImpl }),
    );
    expect(moved.status).toBe('error');
    expect(moved.errorMessage).toMatch(/another host/);
  });

  it('asks nothing for a string that is not an X handle, or without a key', async () => {
    const stub = stubFetch(json('{}'));
    for (const userName of ['', 'has space', 'a'.repeat(16), '../../etc', 'x.com/abc']) {
      const result = await adapter.fetch({ apiKey: KEY, userName }, testContext({ fetchImpl: stub.fetchImpl }));
      expect(result.status).toBe('error');
    }
    await adapter.fetch({ apiKey: '', userName: 'agentos_hq' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.callCount()).toBe(0);
  });

  it('meters a refused call too: the meter errs high', async () => {
    const result = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: stubFetch({ status: 429, body: '', headers: { 'retry-after': '30' } }).fetchImpl }));
    expect(result.status).toBe('rate_limited');
    expect(result.meteredUnits).toBe(TWITTERAPIS_CALL_CREDITS);
    expect(twitterApisNotAnswered(result)).toBe(false);
  });
});

describe('a provider that answers nobody (2026-12-19)', () => {
  const adapter = createTwitterApisUserInfoAdapter();

  it('reads a 410 as the API gone, an error on the meter, never as an account that is gone', async () => {
    const stub = stubFetch(json('{"error":"gone","message":"This API has been shut down."}', {}, 410));
    const result = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.callCount()).toBe(1);
    expect(result.status).toBe('error');
    expect(result.httpStatus).toBe(410);
    expect(result.data).toBeUndefined();
    expect(twitterApisNotAnswered(result)).toBe(true);
  });

  it('reads the provider’s own capacity 503, a refused key and a spent balance as not answered', async () => {
    const capacity = json(readFixture('twitterapis-error-503.json'), { 'retry-after': '120' }, 503);
    const busy = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: stubFetch([capacity, capacity]).fetchImpl }));
    expect(busy.status).toBe('error');
    expect(twitterApisNotAnswered(busy)).toBe(true);
    for (const status of [401, 402]) {
      const refused = await adapter.fetch({ apiKey: KEY, userName: 'agentos_hq' }, testContext({ fetchImpl: stubFetch(json('{"error":"x"}', {}, status)).fetchImpl }));
      expect(twitterApisNotAnswered(refused)).toBe(true);
    }
  });

  it('keeps an answer about one account or post apart: a 404 or 403 is not the provider down', () => {
    expect(twitterApisNotAnswered({ status: 'missing', httpStatus: 404 })).toBe(false);
    expect(twitterApisNotAnswered({ status: 'error', errorCode: 'UPSTREAM_ERROR', httpStatus: 403 })).toBe(false);
    expect(twitterApisNotAnswered({ status: 'error', errorCode: 'INVALID_RESPONSE' })).toBe(false);
    expect(twitterApisNotAnswered({ status: 'fresh' })).toBe(false);
    expect(twitterApisNotAnswered({ status: 'error', errorCode: 'TIMEOUT' })).toBe(true);
    expect(twitterApisNotAnswered({ status: 'error', errorCode: 'NETWORK' })).toBe(true);
  });

  it('turns only a 410 back into an error; a 404 stays missing', () => {
    const at = new Date('2026-12-19T00:00:00Z');
    expect(twitterApisOutcome({ status: 'missing', httpStatus: 410, fetchedAt: at, cacheTtlSeconds: 0 })).toMatchObject({ status: 'error', errorCode: 'UPSTREAM_ERROR', httpStatus: 410 });
    expect(twitterApisOutcome({ status: 'missing', httpStatus: 404, fetchedAt: at, cacheTtlSeconds: 0 })).toMatchObject({ status: 'missing' });
  });
});

describe('an account’s own profile picture (2026-10-31)', () => {
  it('keeps pbs.twimg.com profile images only, at 400×400', () => {
    expect(xProfileImageUrl('https://pbs.twimg.com/profile_images/2115270562654441472/Fercs4z__normal.png')).toBe('https://pbs.twimg.com/profile_images/2115270562654441472/Fercs4z__400x400.png');
    expect(xProfileImageUrl('https://pbs.twimg.com/profile_images/1/a_bigger.jpg?x=1')).toBe('https://pbs.twimg.com/profile_images/1/a_400x400.jpg');
    expect(xProfileImageUrl('https://pbs.twimg.com/profile_images/1/a.jpg')).toBe('https://pbs.twimg.com/profile_images/1/a.jpg');
  });

  it('refuses X’s default picture, a post’s media, a banner and anything not https', () => {
    expect(xProfileImageUrl('https://abs.twimg.com/sticky/default_profile_images/default_profile_normal.png')).toBeUndefined();
    expect(xProfileImageUrl('https://pbs.twimg.com/media/GabcDEF.jpg')).toBeUndefined();
    expect(xProfileImageUrl('https://pbs.twimg.com/profile_banners/1/a')).toBeUndefined();
    expect(xProfileImageUrl('http://pbs.twimg.com/profile_images/1/a.jpg')).toBeUndefined();
    expect(xProfileImageUrl('https://pbs.twimg.com.evil.example/profile_images/1/a.jpg')).toBeUndefined();
    expect(xProfileImageUrl(null)).toBeUndefined();
  });
});

describe('twitterapis newest posts read', () => {
  const adapter = createTwitterApisLastPostsAdapter();

  it('reads the account’s own posts only: no repost of another, no reply, no other author', async () => {
    const stub = stubFetch(json(readFixture('twitterapis-user-tweets.json')));
    const result = await adapter.fetch({ apiKey: KEY, userId: '1567890123456789012' }, testContext({ fetchImpl: stub.fetchImpl }));

    expect(stub.requests[0]!.url).toBe(`${TWITTERAPIS_BASE_URL}/twitter/user/tweets?user_id=1567890123456789012`);
    expect(result.status).toBe('fresh');
    const page = result.data!;
    expect(page.posts.map((post) => post.id)).toEqual(['1846000000000000005', '1845900000000000004', '1845400000000000000']);
    expect(page.skipped).toBe(3);
    expect(page.returned).toBe(6);
    expect(page.hasNextPage).toBe(true);
    // One call, one price, however many posts it returned.
    expect(result.meteredUnits).toBe(TWITTERAPIS_CALL_CREDITS);

    const [release, changelog, quote] = page.posts;
    expect(release).toMatchObject({
      url: 'https://x.com/agentos_hq/status/1846000000000000005',
      createdAt: new Date('2026-10-17T14:02:11.000Z'),
      expandedUrls: ['https://github.com/agentos/agentos/releases/tag/v2.4.0', 'https://github.com/agentos/router'],
      contractAddresses: ['0xa000000000000000000000000000000000000001'],
    });
    expect(changelog!.contractAddresses).toEqual(['0xb000000000000000000000000000000000000002']);
    expect(quote!.expandedUrls).toEqual(['https://gitlab.com/agentos/integrations/-/releases/v1.0']);
    // Kept: id, url, date, bounded text, links and addresses. No counts, no author profile.
    expect(Object.keys(release!).sort()).toEqual(['contractAddresses', 'createdAt', 'expandedUrls', 'id', 'text', 'url']);
    expect(JSON.stringify(page)).not.toMatch(/favorite|view_count|retweet_count|followers|someone_else|a_reader/);
  });

  it('keeps at most 280 characters of a post, and reads an address beyond them', async () => {
    const long = `${'word '.repeat(80)}0xc000000000000000000000000000000000000003`;
    const body = JSON.stringify({ tweets: [{ id: '1', url: 'https://x.com/agentos_hq/status/1', text: long, created_at: 'Sat Oct 17 00:00:00 +0000 2026', is_reply: false, author: { id: '5' }, entities: { urls: [] } }], next_cursor: null });
    const result = await adapter.fetch({ apiKey: KEY, userId: '5' }, testContext({ fetchImpl: stubFetch(json(body)).fetchImpl }));
    const [post] = result.data!.posts;
    expect(Array.from(post!.text).length).toBeLessThanOrEqual(X_POST_TEXT_MAX);
    expect(post!.contractAddresses).toEqual(['0xc000000000000000000000000000000000000003']);
    expect(result.data!.hasNextPage).toBe(false);
  });

  it('reads an empty page as the end, whatever cursor it carries', async () => {
    const result = await adapter.fetch({ apiKey: KEY, userId: '5' }, testContext({ fetchImpl: stubFetch(json('{"tweets":[],"next_cursor":"MORE","has_more":true}')).fetchImpl }));
    expect(result.data).toMatchObject({ posts: [], returned: 0, hasNextPage: false });
  });

  it('refuses a malformed page and an oversized one', async () => {
    const malformed = await adapter.fetch({ apiKey: KEY, userId: '5' }, testContext({ fetchImpl: stubFetch(json('{"tweets":[{"id":{"bad":1}}]}')).fetchImpl }));
    expect(malformed.status).toBe('error');
    expect(malformed.errorCode).toBe('INVALID_RESPONSE');

    const big = JSON.stringify({ tweets: [], padding: 'a'.repeat(3 * 1024 * 1024) });
    const oversized = await adapter.fetch({ apiKey: KEY, userId: '5' }, testContext({ fetchImpl: stubFetch(json(big)).fetchImpl }));
    expect(oversized.errorCode).toBe('TOO_LARGE');
  });

  it('books a call for an answer that is not fresh: the meter errs high', async () => {
    const malformed = await adapter.fetch({ apiKey: KEY, userId: '5' }, testContext({ fetchImpl: stubFetch(json('{"tweets":[{"id":{"bad":1}}]}')).fetchImpl }));
    expect(malformed.status).toBe('error');
    expect(malformed.meteredUnits).toBe(TWITTERAPIS_CALL_CREDITS * (malformed.attempts ?? 1));
  });

  it('asks nothing for an id that is not numeric', async () => {
    const stub = stubFetch(json('{}'));
    const result = await adapter.fetch({ apiKey: KEY, userId: 'agentos_hq' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.status).toBe('error');
    expect(stub.callCount()).toBe(0);
  });
});

describe('twitterapis account balance', () => {
  const adapter = createTwitterApisAccountInfoAdapter();

  it('asks /account/me with the bearer key and keeps the balance only, in HEY’s X credits', async () => {
    const stub = stubFetch(json(readFixture('twitterapis-account-me.json')));
    const result = await adapter.fetch({ apiKey: KEY }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.callCount()).toBe(1);
    expect(stub.requests[0]!.url).toBe(`${TWITTERAPIS_BASE_URL}/account/me`);
    expect(new Headers(stub.requests[0]!.init?.headers).get('authorization')).toBe(`Bearer ${KEY}`);
    expect(result.status).toBe('fresh');
    expect(result.data).toEqual({ rechargeCredits: 1_054_920 });
    // The account's email and name in the same answer are never kept.
    expect(JSON.stringify(result.data)).not.toMatch(/example|@/);
    // Plumbing, not a metered X read: the balance costs no credits of the day's ceiling.
    expect(result.meteredUnits).toBeUndefined();
  });

  it('reads a balance of 0 as 0', async () => {
    const result = await adapter.fetch({ apiKey: KEY }, testContext({ fetchImpl: stubFetch(json('{"credits_remaining":0}')).fetchImpl }));
    expect(result.data).toEqual({ rechargeCredits: 0 });
  });

  it('refuses a figure that is not a number, a missing balance, and an answer from another host', async () => {
    const malformed = await adapter.fetch({ apiKey: KEY }, testContext({ fetchImpl: stubFetch(json(readFixture('twitterapis-account-me-malformed.json'))).fetchImpl }));
    expect(malformed.status).toBe('error');
    expect(malformed.data).toBeUndefined();
    const missing = await adapter.fetch({ apiKey: KEY }, testContext({ fetchImpl: stubFetch(json('{"credits_used":5}')).fetchImpl }));
    expect(missing.status).toBe('error');
    const moved = await adapter.fetch({ apiKey: KEY }, testContext({ fetchImpl: stubFetch({ ...json(readFixture('twitterapis-account-me.json')), url: 'https://evil.example/account/me' }).fetchImpl }));
    expect(moved.status).toBe('error');
    expect(moved.errorMessage).toMatch(/another host/);
  });

  it('reports a refusal with its status, and asks nothing without a key', async () => {
    const refused = await adapter.fetch({ apiKey: KEY }, testContext({ fetchImpl: stubFetch({ status: 402, body: '{"error":"insufficient_credits"}', headers: { 'content-type': 'application/json' } }).fetchImpl }));
    expect(refused.status).toBe('error');
    expect(refused.httpStatus).toBe(402);
    const stub = stubFetch(json('{}'));
    const none = await adapter.fetch({ apiKey: '' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(none.status).toBe('error');
    expect(stub.callCount()).toBe(0);
  });
});

describe('contract addresses in a post', () => {
  it('finds each 0x…40-hex address once, lower-cased, in the text and the links', () => {
    expect(
      contractAddressesIn('CA: 0xAbCdEf0000000000000000000000000000000001 and again 0xabcdef0000000000000000000000000000000001', [
        'https://explorer.example/address/0x1111111111111111111111111111111111111111',
      ]),
    ).toEqual(['0xabcdef0000000000000000000000000000000001', '0x1111111111111111111111111111111111111111']);
  });

  it('ignores a hash, a short hex and an address glued to more hex', () => {
    expect(contractAddressesIn(`tx 0x${'a'.repeat(64)} short 0x1234 glued 0x${'b'.repeat(41)}`)).toEqual([]);
    expect(contractAddressesIn(null)).toEqual([]);
  });
});

describe('X short links on a profile (2026-11-08)', () => {
  const adapter = createTwitterApisUserInfoAdapter();

  it('keeps a profile website that arrives only as a t.co link apart, never as a destination', async () => {
    const stub = stubFetch(json(readFixture('twitterapis-user-shortlink-only.json')));
    const result = await adapter.fetch({ apiKey: KEY, userName: 'shortlink_hq' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.status).toBe('fresh');
    expect(result.data).toMatchObject({ kind: 'ACTIVE', profileUrls: [], profileShortLinks: ['https://t.co/X3ZZQwi2hB'] });
  });

  it('keeps no short link when the answer expanded the links itself', async () => {
    const stub = stubFetch(json(readFixture('twitterapis-user-live.json')));
    const result = await adapter.fetch({ apiKey: KEY, userName: 'HeyResearch' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.data && 'profileShortLinks' in result.data).toBe(false);
  });

  it('reads where a t.co link leads from its redirect, asking t.co alone', async () => {
    const asked: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      asked.push({ url, init });
      return new Response(null, { status: 301, headers: { location: 'https://t0ll.example/' } });
    }) as unknown as typeof fetch;
    expect(await resolveXShortLink('https://t.co/X3ZZQwi2hB', { fetchImpl })).toBe('https://t0ll.example/');
    expect(asked).toHaveLength(1);
    expect(asked[0]!.url).toBe('https://t.co/X3ZZQwi2hB');
    expect(asked[0]!.init).toMatchObject({ method: 'HEAD', redirect: 'manual' });
  });

  it('asks nothing for a link that is not a t.co short link, and refuses odd answers', async () => {
    let calls = 0;
    const answer = (status: number, location?: string) =>
      (async () => {
        calls += 1;
        return new Response(null, { status, headers: location ? { location } : {} });
      }) as unknown as typeof fetch;
    expect(await resolveXShortLink('https://evil.example/t.co/abc', { fetchImpl: answer(301, 'https://x.example/') })).toBeUndefined();
    expect(await resolveXShortLink('https://t.co/abc/def', { fetchImpl: answer(301, 'https://x.example/') })).toBeUndefined();
    expect(calls).toBe(0);
    expect(await resolveXShortLink('https://t.co/X3ZZQwi2hB', { fetchImpl: answer(200) })).toBeUndefined();
    expect(await resolveXShortLink('https://t.co/X3ZZQwi2hB', { fetchImpl: answer(301, 'javascript:alert(1)') })).toBeUndefined();
    expect(await resolveXShortLink('https://t.co/X3ZZQwi2hB', { fetchImpl: answer(301, 'https://t.co/loop1') })).toBeUndefined();
    expect(xShortLinkOf('http://t.co/X3ZZQwi2hB')).toBe('https://t.co/X3ZZQwi2hB');
  });
});
