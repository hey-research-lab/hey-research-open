import { describe, expect, it } from 'vitest';

import { readFixture, stubFetch, testContext } from '../testing';
import {
  batchCredits,
  createTwitterApisBatchUsersAdapter,
  createTwitterApisSearchPostsAdapter,
  createTwitterApisSearchUsersAdapter,
  TWITTERAPIS_BASE_URL,
  TWITTERAPIS_BATCH_MAX,
  TWITTERAPIS_CALL_CREDITS,
  TWITTERAPIS_QUERY_MAX_BYTES,
  twitterApisNotAnswered,
} from './twitterapis';

/**
 * The 2026-10-18 extension through twitterapis.com (2026-12-19): profiles by stable id, one page of a fixed discovery
 * query, and the accounts X returns for a project's name. Fixtures in the shapes the provider documents (openapi.json,
 * read 2026-12-19). No live network: `vitest.setup.ts` fails any real fetch.
 */
const json = (body: string, status = 200, extra: Record<string, string> = {}) => ({ status, body, headers: { 'content-type': 'application/json', ...extra } });
const KEY = 'test-key-not-a-secret';
const notFound = () => json('{"error":"not_found","message":"No such user."}', 404);

describe('twitterapis profiles by id', () => {
  const adapter = createTwitterApisBatchUsersAdapter();
  const asked = ['1567890123456789012', '1700000000000000002', '1800000000000000003'];

  it('reads one whole profile an id, reports the one not found as missing, and every request at a call’s price', async () => {
    const stub = stubFetch([json(readFixture('twitterapis-user-by-id-agentos.json')), json(readFixture('twitterapis-user-by-id-renamed.json')), notFound()]);
    const result = await adapter.fetch({ apiKey: KEY, userIds: asked }, testContext({ fetchImpl: stub.fetchImpl }));

    expect(stub.requests.map((request) => request.url)).toEqual(asked.map((id) => `${TWITTERAPIS_BASE_URL}/twitter/user/info_by_id?user_id=${id}`));
    expect(new Headers(stub.requests[0]!.init?.headers).get('authorization')).toBe(`Bearer ${KEY}`);
    expect(result.status).toBe('fresh');
    expect(result.data!.accounts.map((entry) => entry.userId)).toEqual(['1567890123456789012', '1700000000000000002']);
    expect(result.data!.accounts[0]!.reading).toMatchObject({ kind: 'ACTIVE', userName: 'agentos_hq', profileUrls: ['https://www.agentos.example/'] });
    expect(result.data!.accounts[1]!.reading).toMatchObject({ kind: 'ACTIVE', userName: 'renamed_labs', profileUrls: [] });
    // Unknown, never gone: the caller reads a missing account by its handle.
    expect(result.data!.missing).toEqual(['1800000000000000003']);
    expect(JSON.stringify(result.data)).not.toMatch(/follow|favourite|statuses|12873/i);
    expect(result.meteredUnits).toBe(3 * TWITTERAPIS_CALL_CREDITS);
  });

  it('drops an answer about an account nobody asked for: that id is missing', async () => {
    const result = await adapter.fetch({ apiKey: KEY, userIds: ['1800000000000000003'] }, testContext({ fetchImpl: stubFetch(json(readFixture('twitterapis-user-by-id-other.json'))).fetchImpl }));
    expect(result.data).toEqual({ accounts: [], missing: ['1800000000000000003'] });
  });

  it('reads a forbidden account as missing (read again by handle), never failing the others', async () => {
    const stub = stubFetch([json('{"error":"forbidden"}', 403), json(readFixture('twitterapis-user-by-id-agentos.json'))]);
    const result = await adapter.fetch({ apiKey: KEY, userIds: ['1800000000000000003', '1567890123456789012'] }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.status).toBe('fresh');
    expect(result.data!.accounts.map((entry) => entry.userId)).toEqual(['1567890123456789012']);
    expect(result.data!.missing).toEqual(['1800000000000000003']);
  });

  it('fails the whole read, and learns nothing, when twitterapis answers nobody', async () => {
    const capacity = json(readFixture('twitterapis-error-503.json'), 503, { 'retry-after': '120' });
    const stub = stubFetch([json(readFixture('twitterapis-user-by-id-agentos.json')), capacity, capacity]);
    const result = await adapter.fetch({ apiKey: KEY, userIds: asked }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.status).toBe('error');
    expect(result.data).toBeUndefined();
    expect(result.retryAfterSeconds).toBe(120);
    expect(twitterApisNotAnswered(result)).toBe(true);
    // The account read before the provider stopped answering is not kept from a read that failed.
    expect(stub.callCount()).toBe(3);

    const gone = await adapter.fetch({ apiKey: KEY, userIds: asked }, testContext({ fetchImpl: stubFetch(json('{"error":"gone"}', 410)).fetchImpl }));
    expect(gone.status).toBe('error');
    expect(twitterApisNotAnswered(gone)).toBe(true);
  });

  it('prices every account the same', () => {
    expect(batchCredits(TWITTERAPIS_BATCH_MAX)).toBe(TWITTERAPIS_BATCH_MAX * TWITTERAPIS_CALL_CREDITS);
    expect(batchCredits(1)).toBe(TWITTERAPIS_CALL_CREDITS);
    expect(batchCredits(0)).toBe(TWITTERAPIS_CALL_CREDITS);
  });

  it('asks nothing for more than the batch, a non-numeric id or no key', async () => {
    const stub = stubFetch(json('{}'));
    const ctx = testContext({ fetchImpl: stub.fetchImpl });
    expect((await adapter.fetch({ apiKey: KEY, userIds: Array.from({ length: TWITTERAPIS_BATCH_MAX + 1 }, (_, i) => String(i + 1)) }, ctx)).status).toBe('error');
    expect((await adapter.fetch({ apiKey: KEY, userIds: ['agentos_hq'] }, ctx)).status).toBe('error');
    expect((await adapter.fetch({ apiKey: '', userIds: ['1'] }, ctx)).status).toBe('error');
    expect(stub.callCount()).toBe(0);
  });
});

describe('twitterapis discovery search', () => {
  const adapter = createTwitterApisSearchPostsAdapter();

  it('keeps a post’s id, date, links and addresses — never its text, its author or a count — and skips reposts', async () => {
    const stub = stubFetch(json(readFixture('twitterapis-search-posts.json')));
    const result = await adapter.fetch({ apiKey: KEY, query: '"Robinhood Chain" url:github.com' }, testContext({ fetchImpl: stub.fetchImpl }));

    expect(stub.requests[0]!.url).toBe(`${TWITTERAPIS_BASE_URL}/twitter/tweet/advanced_search?query=%22Robinhood%20Chain%22%20url%3Agithub.com&product=Latest`);
    expect(result.status).toBe('fresh');
    expect(result.data!.posts.map((post) => post.id)).toEqual(['1979000000000000001', '1979000000000000003']);
    expect(result.data!.posts[0]).toEqual({
      id: '1979000000000000001',
      url: 'https://x.com/i/status/1979000000000000001',
      createdAt: new Date('2026-10-18T16:17:52.000Z'),
      expandedUrls: ['https://github.com/acme/rh-indexer'],
      contractAddresses: ['0xabcdef0123456789abcdef0123456789abcdef01'],
    });
    const kept = JSON.stringify(result.data);
    expect(kept).not.toMatch(/someone|open-sourced|favorite|view_count|followers/);
    expect(result.data!.nextCursor).toBe('DAABCgABGQ');
    expect(result.meteredUnits).toBe(TWITTERAPIS_CALL_CREDITS);
  });

  it('sends the cursor it was given, and never a query over 511 bytes', async () => {
    const stub = stubFetch(json(readFixture('twitterapis-search-posts.json')));
    await adapter.fetch({ apiKey: KEY, query: 'a', cursor: 'C/1' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]!.url).toBe(`${TWITTERAPIS_BASE_URL}/twitter/tweet/advanced_search?query=a&product=Latest&cursor=C%2F1`);
    const long = await adapter.fetch({ apiKey: KEY, query: 'a'.repeat(TWITTERAPIS_QUERY_MAX_BYTES + 1) }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(long.status).toBe('error');
    expect(stub.callCount()).toBe(1);
  });
});

describe('twitterapis account search', () => {
  const adapter = createTwitterApisSearchUsersAdapter();

  it('keeps the ids X returned for a name, once each, in order, and the whole profiles the answer carried', async () => {
    const stub = stubFetch(json(readFixture('twitterapis-search-users.json')));
    const result = await adapter.fetch({ apiKey: KEY, query: 'AgentOS' }, testContext({ fetchImpl: stub.fetchImpl }));

    expect(stub.requests[0]!.url).toBe(`${TWITTERAPIS_BASE_URL}/twitter/user/search?query=AgentOS&count=20`);
    expect(result.data!.userIds).toEqual(['1567890123456789012', '1700000000000000002']);
    // The short user object (no website, no bio links) is no reading: the caller reads that account by id.
    expect(result.data!.readings!.map((entry) => entry.userId)).toEqual(['1567890123456789012']);
    expect(result.data!.readings![0]!.reading).toMatchObject({ kind: 'ACTIVE', userName: 'agentos_hq', profileUrls: ['https://www.agentos.example/', 'https://docs.agentos.example/'] });
    expect(JSON.stringify(result.data)).not.toMatch(/follow|12873/i);
    expect(result.meteredUnits).toBe(TWITTERAPIS_CALL_CREDITS);
  });

  it('asks nothing for a one-letter name', async () => {
    const stub = stubFetch(json('{}'));
    expect((await adapter.fetch({ apiKey: KEY, query: 'a' }, testContext({ fetchImpl: stub.fetchImpl }))).status).toBe('error');
    expect(stub.callCount()).toBe(0);
  });
});
