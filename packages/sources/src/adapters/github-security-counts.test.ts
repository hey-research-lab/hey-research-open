import { describe, expect, it } from 'vitest';

import { readFixture, stubFetch, testContext } from '../testing';
import { createGithubSecurityCountsAdapter } from './github-security-counts';

/** HEY's own public security counts (2026-12-26). The fixture is `data/advisories.json` as it stood that day. */
const body = readFixture('github-security-counts.json');
const HEADERS = { 'content-type': 'text/plain; charset=utf-8' };
const read = async (text: string) => {
  const stub = stubFetch({ status: 200, body: text, headers: HEADERS });
  const result = await createGithubSecurityCountsAdapter().fetch({}, testContext({ fetchImpl: stub.fetchImpl }));
  return { result, stub };
};
const edited = (change: (file: { asOf: string; filed: { advisories: number; projects: number }; states: Record<string, number> }) => void) => {
  const file = JSON.parse(body);
  change(file);
  return JSON.stringify(file);
};

describe('HEY’s public security counts', () => {
  it('reads the one public file, with no token', async () => {
    const { stub } = await read(body);
    expect(stub.requests).toHaveLength(1);
    expect(stub.requests[0]!.url).toBe('https://raw.githubusercontent.com/hey-research-lab/security/main/data/advisories.json');
    expect(JSON.stringify(stub.requests[0]!.init?.headers ?? {})).not.toMatch(/authorization/i);
  });

  it('keeps the totals and the day, and no team', async () => {
    const { result } = await read(body);
    expect(result.status).toBe('fresh');
    expect(result.data).toEqual({
      asOf: '2026-12-26',
      advisoriesFiled: 252,
      projects: 121,
      elsewhereMoreThan: 160,
      published: 53,
      publishedOpenedByTeams: 6,
      acceptedNotPublished: 6,
      triage: 173,
      closed: 11,
      notReachable: 15,
    });
  });

  it('refuses a file whose states do not add up, a negative count, a missing day or an answer that is no JSON', async () => {
    for (const text of [
      edited((file) => (file.states.triage! += 1)),
      edited((file) => (file.states.closed = -1)),
      edited((file) => (file.asOf = 'today')),
      edited((file) => (file.filed.projects = 9_999)),
      '<html>404</html>',
    ]) {
      const { result } = await read(text);
      expect(result.status).not.toBe('fresh');
      expect(result.data).toBeFalsy();
    }
  });
});
