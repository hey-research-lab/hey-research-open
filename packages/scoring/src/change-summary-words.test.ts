import { describe, expect, it } from 'vitest';

import { ACTIVITY_STATUS_WORDS } from './activity-words';
import { TOKEN_MARKET_LABELS } from './market-status-words';
import { changeSummaryWords, LEDGER_ACTIVITY_UNKNOWN_WORDS, LEDGER_MARKET_WORDS } from './verification-words';

/** The ledger's own stored sentences (`transitionSentence`, `claimCandidates`, `abiCandidates` in @hey/domain). */
describe('changeSummaryWords (2026-10-30 UI audit, R2)', () => {
  it('reads a builder standing move as the badge, never "Research standing" or "Published"', () => {
    expect(changeSummaryWords('Research standing moved from Published to Verified builder')).toBe('Became a Verified Builder');
    expect(changeSummaryWords('Research standing moved from Not published to Verified builder')).toBe('Became a Verified Builder');
    expect(changeSummaryWords('Research standing moved from Verified builder to Published')).toBe('No longer a Verified Builder');
    expect(changeSummaryWords('Research standing moved from Not published to Published')).toBe('Project page published');
    expect(changeSummaryWords('Research standing moved from Published to Not published')).toBe('Project page no longer published');
    expect(changeSummaryWords('Project page published (Verified builder)')).toBe('Project page published as a Verified Builder');
  });

  it('reads a token check in the token words every other surface prints', () => {
    expect(changeSummaryWords('Token verification moved from Unverified to Verified')).toBe('Token check: now “Project names this contract” (was “Not named by the project”)');
    expect(changeSummaryWords('Token verification moved from Verified to Site names another contract')).toBe(
      'Token check: now “Project names another contract” (was “Project names this contract”)',
    );
    expect(changeSummaryWords('Token verification: Verified')).toBe('Token check: “Project names this contract”');
  });

  it('reads an ownership claim and an explorer source without the word', () => {
    expect(changeSummaryWords('Verified owner (GitHub)')).toBe('Owner proved control (GitHub)');
    expect(changeSummaryWords('Verified owner (on-chain signature)')).toBe('Owner proved control (on-chain signature)');
    expect(changeSummaryWords('Token verified')).toBe('Project names this contract');
    expect(changeSummaryWords('Contract 0xab…cd12 source verified on the explorer')).toBe('Contract 0xab…cd12 source published on the explorer');
    expect(changeSummaryWords('Contract 0xab…cd12 no longer shown as verified on the explorer')).toBe('Contract 0xab…cd12 source no longer shown on the explorer');
  });

  it('leaves every other summary as stored', () => {
    for (const summary of ['Released v1.2.0', 'Activity status moved from Quiet to Shipping', 'Verified the fix for issue #12 in v2', 'Official source added: website']) {
      expect(changeSummaryWords(summary)).toBe(summary);
    }
  });

  it('never leaves "verified" in a summary it rewrote', () => {
    const stored = [
      'Research standing moved from Published to Verified builder',
      'Project page published (Verified builder)',
      'Token verification moved from Unverified to Verified',
      'Token verification: Unverified',
      'Verified owner (domain record)',
      'Contract 0x1 source verified on the explorer',
      'Contract 0x1 no longer shown as verified on the explorer',
    ];
    for (const summary of stored) expect(changeSummaryWords(summary).replace(/Verified Builders?/g, '')).not.toMatch(/verif/i);
  });
});

describe('the ledger’s stored market and unknown-status words read as every other surface’s (2026-11-30)', () => {
  it('maps every stored market word to the canonical market label', () => {
    const codeAsWords = (code: string) => `${code.charAt(0)}${code.slice(1).toLowerCase().replace(/_/g, ' ')}`;
    for (const [code, label] of Object.entries(TOKEN_MARKET_LABELS)) expect(LEDGER_MARKET_WORDS[codeAsWords(code)], code).toBe(label);
    expect(Object.keys(LEDGER_MARKET_WORDS)).toHaveLength(Object.keys(TOKEN_MARKET_LABELS).length);
    expect(LEDGER_ACTIVITY_UNKNOWN_WORDS).toBe(ACTIVITY_STATUS_WORDS.UNKNOWN.label);
  });

  it('rewrites a stored market move and an unknown status, and leaves other moves as stored', () => {
    expect(changeSummaryWords('Token market moved from Market abandoned to Liquidity removed')).toBe('Token market moved from Market not detected to Liquidity no longer detected');
    expect(changeSummaryWords('Token market moved from Insufficient data to Launch pool only')).toBe('Token market moved from Market data insufficient to Launch pool only');
    expect(changeSummaryWords('Token market: Insufficient data')).toBe('Token market: Market data insufficient');
    expect(changeSummaryWords('Activity status moved from Activity unknown to Shipping')).toBe('Activity status moved from Not measured — activity unknown to Shipping');
    expect(changeSummaryWords('Activity status moved from Quiet to Activity unknown')).toBe('Activity status moved from Quiet to Not measured — activity unknown');
    expect(changeSummaryWords('Token market moved from Low liquidity to Active market')).toBe('Token market moved from Low liquidity to Active market');
    // Already canonical: unchanged.
    expect(changeSummaryWords('Token market moved from Market not detected to Liquidity no longer detected')).toBe('Token market moved from Market not detected to Liquidity no longer detected');
  });
});
