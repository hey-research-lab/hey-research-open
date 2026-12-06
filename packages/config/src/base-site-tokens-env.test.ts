import { describe, expect, it } from 'vitest';

import { parseServerEnv } from './env';

const base = { DATABASE_URL: 'postgresql://hey:hey@localhost:5432/hey_research' };

/** The Base site-token writer's switch (2026-12-06): it ships off, and only exactly "write" turns writing on. */
describe('HEY_BASE_SITE_TOKENS', () => {
  it('is off unless set to exactly "write"', () => {
    expect(parseServerEnv(base).baseSiteTokens.write).toBe(false);
    for (const value of ['', 'true', '1', 'WRITE', 'on', 'dry-run']) {
      expect(parseServerEnv({ ...base, HEY_BASE_SITE_TOKENS: value }).baseSiteTokens.write).toBe(false);
    }
    expect(parseServerEnv({ ...base, HEY_BASE_SITE_TOKENS: 'write' }).baseSiteTokens.write).toBe(true);
  });
});
