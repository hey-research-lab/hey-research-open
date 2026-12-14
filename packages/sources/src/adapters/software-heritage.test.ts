import { describe, expect, it } from 'vitest';

import { hasData } from '../adapter';
import { readFixture, stubFetch, testContext } from '../testing';
import {
  createSoftwareHeritageSaveAdapter,
  createSoftwareHeritageSaveStatusAdapter,
  SOFTWARE_HERITAGE_API_BASE_URL,
} from './software-heritage';

/**
 * Contract test for Software Heritage's "Save code now" (2026-12-14). `software-heritage-save-request.json` is
 * `GET https://archive.softwareheritage.org/api/1/origin/save/2604159/` as recorded that day, verbatim (a finished save of
 * a public repository). `software-heritage-save-request-pending.json` is the same object at the moment a POST answers it
 * — accepted, its task not yet run, no visit — derived from the recorded one: the docs say the POST answers "a single
 * object", the same shape. CI never calls the provider (CLAUDE.md rule 16).
 */
const json = { 'content-type': 'application/json' };

describe('Software Heritage save request adapter', () => {
  it('posts one save request for a GitHub repository and reads the answer', async () => {
    const stub = stubFetch({ status: 200, body: readFixture('software-heritage-save-request-pending.json'), headers: json });
    const result = await createSoftwareHeritageSaveAdapter().fetch({ originUrl: 'https://github.com/torvalds/linux' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests).toHaveLength(1);
    expect(stub.requests[0]?.url).toBe(`${SOFTWARE_HERITAGE_API_BASE_URL}/origin/save/git/url/https://github.com/torvalds/linux/`);
    expect(stub.requests[0]?.init?.method).toBe('POST');
    expect(hasData(result)).toBe(true);
    expect(result.data).toEqual({
      requestId: 2604159,
      originUrl: 'https://github.com/torvalds/linux',
      requestedAt: new Date('2026-11-01T20:51:20.795Z'),
      requestStatus: 'accepted',
      taskStatus: 'pending',
      visitStatus: null,
      visitDate: null,
      snapshotSwhid: null,
      note: null,
    });
  });

  it('never sends anything but a GitHub repository URL', async () => {
    for (const originUrl of ['https://gitlab.com/a/b', 'https://github.com/a', 'https://github.com/a/b/tree/main', 'http://github.com/a/b', 'https://github.com/a/b?x=1', 'https://github.com/a/b c']) {
      const stub = stubFetch({ status: 200, body: '{}', headers: json });
      const adapter = createSoftwareHeritageSaveAdapter();
      expect(adapter.canHandle({ originUrl }), originUrl).toBe(false);
      const result = await adapter.fetch({ originUrl }, testContext({ fetchImpl: stub.fetchImpl }));
      expect(stub.requests, originUrl).toHaveLength(0);
      expect(result.errorCode, originUrl).toBe('BLOCKED_URL');
    }
  });

  it('reads a rate limit as a rate limit, with its cool-off', async () => {
    const stub = stubFetch({ status: 429, body: '{"exception":"Throttled"}', headers: { ...json, 'retry-after': '1800' } });
    const result = await createSoftwareHeritageSaveAdapter().fetch({ originUrl: 'https://github.com/torvalds/linux' }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.status).toBe('rate_limited');
    expect(result.errorCode).toBe('RATE_LIMITED');
    expect(result.retryAfterSeconds).toBe(1800);
  });

  it('keeps the HTTP status of a refused origin (403 blocked, 400 invalid) so the caller records it', async () => {
    for (const status of [400, 403]) {
      const stub = stubFetch({ status, body: '{"exception":"Forbidden"}', headers: { ...json, 'x-ratelimit-remaining': '9' } });
      const result = await createSoftwareHeritageSaveAdapter().fetch({ originUrl: 'https://github.com/torvalds/linux' }, testContext({ fetchImpl: stub.fetchImpl }));
      expect(result.status).toBe('error');
      expect(result.httpStatus).toBe(status);
    }
  });
});

describe('Software Heritage save status adapter', () => {
  it('reads a finished save: the visit, its date and the snapshot SWHID', async () => {
    const stub = stubFetch({ status: 200, body: readFixture('software-heritage-save-request.json'), headers: json });
    const result = await createSoftwareHeritageSaveStatusAdapter().fetch({ requestId: 2604159 }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]?.url).toBe(`${SOFTWARE_HERITAGE_API_BASE_URL}/origin/save/2604159/`);
    expect(stub.requests[0]?.init?.method ?? 'GET').toBe('GET');
    expect(result.data).toMatchObject({
      requestId: 2604159,
      requestStatus: 'accepted',
      taskStatus: 'succeeded',
      visitStatus: 'full',
      visitDate: new Date('2026-11-01T20:51:21.417Z'),
      snapshotSwhid: 'swh:1:snp:f26bdb0c254128e9d643232fe65ba115049d0b41',
    });
  });

  it('refuses a body that is not a save request, and a snapshot id not in SWHID form reads as none', async () => {
    for (const body of ['[]', '{"id":"x"}', 'not json']) {
      const stub = stubFetch({ status: 200, body, headers: json });
      const result = await createSoftwareHeritageSaveStatusAdapter().fetch({ requestId: 1 }, testContext({ fetchImpl: stub.fetchImpl }));
      expect(result.errorCode, body).toBe('INVALID_RESPONSE');
    }
    const odd = { ...JSON.parse(readFixture('software-heritage-save-request.json')), snapshot_swhid: 'swh:1:rev:abc' };
    const stub = stubFetch({ status: 200, body: JSON.stringify(odd), headers: json });
    const result = await createSoftwareHeritageSaveStatusAdapter().fetch({ requestId: 2604159 }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(result.data?.snapshotSwhid).toBeNull();
  });

  it('asks nothing for an id that is not one', async () => {
    const stub = stubFetch({ status: 200, body: '{}', headers: json });
    const result = await createSoftwareHeritageSaveStatusAdapter().fetch({ requestId: -1 }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests).toHaveLength(0);
    expect(result.status).toBe('error');
  });
});
