import { describe, expect, it } from 'vitest';

import { hasData } from '../adapter';
import { readFixture, stubFetch, testContext } from '../testing';
import { createGithubSearchAdapter } from './github';

describe('GitHub repository search', () => {
  const adapter = createGithubSearchAdapter();

  it('normalizes hits and drops forks', async () => {
    const stub = stubFetch({ status: 200, body: readFixture('github-search.json') });
    const result = await adapter.fetch(
      { query: 'topic:robinhood-chain' },
      testContext({ fetchImpl: stub.fetchImpl }),
    );

    expect(hasData(result)).toBe(true);
    // Three in the fixture; the third is a fork and says nothing about its owner.
    expect(result.data?.hits.map((hit) => hit.fullName)).toEqual([
      'eurotropica01-spec/squeeze',
      'Meridian402/meridian',
    ]);
    // The raw page held three; paging is judged on that, not on the two kept.
    expect(result.data?.pageSize).toBe(3);
    expect(result.data?.hits[1]).toMatchObject({
      owner: 'Meridian402',
      name: 'meridian',
      homepage: 'https://meridian402.xyz',
      stars: 3,
      isArchived: false,
    });
    expect(result.data?.hits[1]?.topics).toContain('robinhood-chain');
  });

  it('requests the page it was asked for, defaulting to the first', async () => {
    const stub = stubFetch({ status: 200, body: readFixture('github-search.json') });
    const ctx = testContext({ fetchImpl: stub.fetchImpl });

    await adapter.fetch({ query: 'topic:robinhood-chain' }, ctx);
    await adapter.fetch({ query: 'topic:robinhood-chain', page: 3, perPage: 100 }, ctx);

    expect(stub.requests[0]?.url).toContain('&per_page=50&page=1');
    expect(stub.requests[1]?.url).toContain('&per_page=100&page=3');
  });

  it('never sends a token header when none is configured', async () => {
    const stub = stubFetch({ status: 200, body: readFixture('github-search.json') });
    await adapter.fetch({ query: 'topic:robinhood-chain' }, testContext({ fetchImpl: stub.fetchImpl }));
    const headers = stub.requests[0]?.init?.headers as Record<string, string> | undefined;
    expect(headers?.authorization).toBeUndefined();
  });
});

describe('GitHub repository search by topic (the topic seed pass, 2026-12-14)', () => {
  const adapter = createGithubSearchAdapter();

  it('keeps each repository’s topics, homepage, main language, owner kind and dates from a recorded `topic:base` answer', async () => {
    const stub = stubFetch({ status: 200, body: readFixture('github-search-topic-base.json') });
    const result = await adapter.fetch(
      { query: 'topic:base created:>=2026-12-07 pushed:>=2026-12-07 fork:false archived:false', perPage: 100 },
      testContext({ fetchImpl: stub.fetchImpl }),
    );
    expect(hasData(result)).toBe(true);
    expect(stub.requests[0]?.url).toContain('/search/repositories?q=topic%3Abase%20created%3A%3E%3D2026-12-07');
    expect(result.data?.totalCount).toBe(119);
    expect(result.data?.hits.map((hit) => hit.fullName)).toEqual([
      'proofofian/x402-budget-conformance',
      'maxxingdotad/maxxing-contracts',
      'LMilfont/base-spring-boot-starter',
      'stdlib-js/number-int64-base-mul',
      'yolkolabs/contracts',
    ]);
    expect(result.data?.hits.find((hit) => hit.fullName === 'yolkolabs/contracts')).toMatchObject({
      language: 'Solidity',
      ownerType: 'Organization',
      homepage: 'https://yolko.xyz/protocol',
      isArchived: false,
    });
    // "base" is a common word: a JavaScript integer library carries the topic with no chain beside it.
    expect(result.data?.hits.find((hit) => hit.fullName === 'stdlib-js/number-int64-base-mul')?.topics).not.toContain('solidity');
    expect(result.data?.hits[0]?.createdAt?.toISOString().slice(0, 10)).toMatch(/^2026-12-/);
  });
});
