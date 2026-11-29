import type { HeyUsageSummary } from '@hey-research-lab/sdk';
import { describe, expect, it } from 'vitest';

import { codeSubstanceLine, entryWords, tokenMarketWords } from './render';
import { usageLines } from './render-machine';

/** One wording per state, and never an unknown as a value (2026-11-30, state-machine words). */
describe('MCP state words', () => {
  it('reads an unclassified or unknown market as "not measured — not classified yet", never the raw code', () => {
    expect(tokenMarketWords('SOMETHING_NEW')).toBe('not measured — not classified yet');
    expect(tokenMarketWords('INSUFFICIENT_DATA', null, undefined, false)).toBe('not measured — not classified yet');
    expect(tokenMarketWords('LIQUIDITY_REMOVED')).toBe('liquidity no longer detected');
    expect(tokenMarketWords('ACTIVE_MARKET', null, 'Launch pool only')).toBe('launch pool only');
  });

  it('says an unread split of calls is not read, never 0', () => {
    const usage: HeyUsageSummary = {
      dimension: 'usage',
      state: 'MEASURED',
      reason: 'measured',
      source: 'decoded_calls',
      window: { days: 7, from: '2026-11-23', to: '2026-11-29' },
      watchedContracts: 2,
      calls: 120,
      topMethods: [],
      names: 'WITHHELD',
      methodEvents: null,
      contextOnly: true,
      url: 'https://hey.test/api/projects/x/usage',
    };
    const [line] = usageLines(usage);
    expect(line).toContain('the ERC-20 surface not read');
    expect(line).toContain("the contracts' own functions not read");
    expect(line).not.toMatch(/\b0 of them/);
    const [measured] = usageLines({ ...usage, erc20Calls: 20, otherCalls: 100 });
    expect(measured).toContain('20 of them the ERC-20 surface, 100 the contracts\' own functions');
  });

  it('prints an entry’s link words only where they were read, and a code week’s verdict from the one table', () => {
    expect(entryWords({ links: [{ kind: 'commit' }] })).toBe(' · links a commit');
    expect(entryWords({ links: [] })).toBe(' · project’s own word');
    expect(entryWords(undefined)).toBe('');
    expect(codeSubstanceLine({ verdict: 'UNKNOWN', classifierVersion: 'commit-substance-v5', summary: 'HEY has not looked inside.' })).toContain('not fully read.');
  });
});
