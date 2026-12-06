import { describe, expect, it } from 'vitest';

import { parseServerEnv } from './env';

const base = { DATABASE_URL: 'postgresql://hey:hey@localhost:5432/hey_research' };

/** Solana's seed-owner tie switch (2026-12-06, founder "ok buat nombor 1"): it ships off; only exactly "on" counts it. */
describe('HEY_SOLANA_SEED_OWNER_TIE', () => {
  it('is off unless set to exactly "on" or "read"', () => {
    expect(parseServerEnv(base).solana.seedOwnerTie).toBe('off');
    for (const value of ['', 'true', '1', 'ON', 'On', 'yes', 'write', 'enabled', 'READ']) {
      expect(parseServerEnv({ ...base, HEY_SOLANA_SEED_OWNER_TIE: value }).solana.seedOwnerTie).toBe('off');
    }
    expect(parseServerEnv({ ...base, HEY_SOLANA_SEED_OWNER_TIE: 'read' }).solana.seedOwnerTie).toBe('read');
    expect(parseServerEnv({ ...base, HEY_SOLANA_SEED_OWNER_TIE: 'on' }).solana.seedOwnerTie).toBe('on');
  });
});
