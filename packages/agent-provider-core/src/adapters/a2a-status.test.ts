import { describe, expect, it } from 'vitest';

import { A2A_METADATA_STATUS, A2A_METADATA_STATUSES } from './provider';

/*
 * State-machine audit #7 (2026-11-30): `metadata.status` was documented as `ok | not_found | unavailable` while the
 * plain-text and subject-skill paths sent `ambiguous`. The behaviour stays; the known values now say so.
 */
describe('A2A metadata.status', () => {
  it('lists every value the contract path maps to, and ambiguous from the plain-text paths', () => {
    for (const value of Object.values(A2A_METADATA_STATUS)) expect(A2A_METADATA_STATUSES).toContain(value);
    expect(A2A_METADATA_STATUSES).toContain('ambiguous');
    expect(A2A_METADATA_STATUS.ambiguous).toBe('not_found');
  });
});
