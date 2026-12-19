import { describe, expect, it } from 'vitest';

import { isTwitterApisEnabled, isXEcosystemWatchEnabled, isXOpportunityContextEnabled, isXPostRecheckEnabled, parseServerEnv } from './env';

/** The twitterapis switches (2026-12-19, kept off since TweetAPI): off unless the flag is exactly "true" and a key is set. */
describe('twitterapis configuration', () => {
  const base = { DATABASE_URL: 'postgresql://hey:hey@localhost:5432/hey_research' };

  it('is off with nothing set, and no key or ceiling is invented', () => {
    const env = parseServerEnv(base);
    expect(env.twitterapis).toEqual({ enabled: false, apiKey: undefined, dailyCredits: undefined });
    expect(isTwitterApisEnabled(env)).toBe(false);
  });

  it('needs both the literal "true" and a key', () => {
    expect(isTwitterApisEnabled(parseServerEnv({ ...base, TWITTERAPIS_KEY: 'k' }))).toBe(false);
    expect(isTwitterApisEnabled(parseServerEnv({ ...base, TWITTERAPIS_ENABLED: 'true' }))).toBe(false);
    expect(isTwitterApisEnabled(parseServerEnv({ ...base, TWITTERAPIS_ENABLED: 'true', TWITTERAPIS_KEY: 'k' }))).toBe(true);
    for (const value of ['1', 'yes', 'TRUE', 'on', '']) {
      expect(isTwitterApisEnabled(parseServerEnv({ ...base, TWITTERAPIS_ENABLED: value, TWITTERAPIS_KEY: 'k' })), value).toBe(false);
    }
  });

  // Kept off since 2026-12-19: the bounded X research reads follow TweetAPI, never this key.
  it('no longer opens the bounded X research reads', () => {
    const flags = { X_ECOSYSTEM_WATCH_ENABLED: 'true', X_OPPORTUNITIES_ENABLED: 'true', X_POST_RECHECK_ENABLED: 'true' };
    const keyed = parseServerEnv({ ...base, ...flags, TWITTERAPIS_ENABLED: 'true', TWITTERAPIS_KEY: 'k' });
    expect([isXEcosystemWatchEnabled(keyed), isXPostRecheckEnabled(keyed), isXOpportunityContextEnabled(keyed)]).toEqual([false, false, false]);
  });

  it('reads an optional lower ceiling and refuses a nonsense one', () => {
    expect(parseServerEnv({ ...base, TWITTERAPIS_DAILY_CREDITS: '12000' }).twitterapis.dailyCredits).toBe(12_000);
    expect(parseServerEnv({ ...base, TWITTERAPIS_DAILY_CREDITS: '0' }).twitterapis.dailyCredits).toBe(0);
    expect(() => parseServerEnv({ ...base, TWITTERAPIS_DAILY_CREDITS: '-5' })).toThrow();
  });
});
