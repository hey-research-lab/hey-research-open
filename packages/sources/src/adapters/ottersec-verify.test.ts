import { describe, expect, it } from 'vitest';

import { hasData } from '../adapter';
import { readFixture, stubFetch, testContext } from '../testing';
import { createOtterSecVerifyAdapter } from './ottersec-verify';

/**
 * Contract test for OtterSec's verified-builds registry (2026-12-01, the Solana groundwork). The fixture
 * (`ottersec-verify.json`) was recorded once by hand; no job reads the API until OtterSec answers (advisor B10).
 */
type Fixture = { statusAll: Record<string, unknown>; verifiedPrograms: unknown };
const fixture = JSON.parse(readFixture('ottersec-verify.json')) as Fixture;
const PHOENIX = 'PhoeNiXZ8ByJGLkxNfZRnkUfjvmuYqLR89jjFHGqdXY';

describe('ottersec verify adapter', () => {
  const adapter = createOtterSecVerifyAdapter();

  it('reads /status-all, never /status: every record, the placeholder and signer-less ones included', async () => {
    const stub = stubFetch({ status: 200, body: JSON.stringify(fixture.statusAll[PHOENIX]) });
    const result = await adapter.fetch({ read: 'statusAll', programId: PHOENIX }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]!.url).toBe(`https://verify.osec.io/status-all/${PHOENIX}`);
    if (!hasData(result) || result.data.read !== 'statusAll') throw new Error('no records');
    expect(result.data.records).toHaveLength(14);
    expect(result.data.records.filter((record) => record.signer === null)).toHaveLength(1);
    expect(result.data.records.filter((record) => record.signer === '11111111111111111111111111111111')).toHaveLength(1);
    expect(result.data.records.filter((record) => record.commit === 'None').length).toBeGreaterThan(0);
  });

  it('reads one page of the verified-programs list (a seed, never evidence)', async () => {
    const stub = stubFetch({ status: 200, body: JSON.stringify(fixture.verifiedPrograms) });
    const result = await adapter.fetch({ read: 'verifiedPrograms', page: 1 }, testContext({ fetchImpl: stub.fetchImpl }));
    expect(stub.requests[0]!.url).toBe('https://verify.osec.io/verified-programs/1');
    if (!hasData(result) || result.data.read !== 'verifiedPrograms') throw new Error('no list');
    expect(result.data).toMatchObject({ page: 1, totalPages: 36, total: 711 });
    expect(result.data.programIds).toHaveLength(20);
  });

  it('refuses a malformed answer and a malformed program id', async () => {
    const result = await adapter.fetch({ read: 'statusAll', programId: PHOENIX }, testContext({ fetchImpl: stubFetch({ status: 200, body: '{"is_verified":true}' }).fetchImpl }));
    expect(result.status).toBe('error');
    expect(adapter.canHandle({ read: 'statusAll', programId: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913' })).toBe(false);
    expect(adapter.canHandle({ read: 'verifiedPrograms', page: 0 })).toBe(false);
  });
});
