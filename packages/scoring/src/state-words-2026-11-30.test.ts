import { describe, expect, it } from 'vitest';

import { CODE_WEEK_VERDICT_WORDS, codeWeekVerdictWords } from './activity-words';
import { chainStandingLabel, MACHINE_SURFACES_HOME_ONLY, PUBLISHED_ON_ANOTHER_CHAIN, publishedOnAnotherChainMessage } from './chain-words';
import { marketStatusWords, NOT_CLASSIFIED_YET_LABEL, tokenMarketLabelOrNotClassified } from './market-status-words';
import { entryLinksLabel, shipBackingWords, TOKEN_NOT_CHECKED_WORDS, tokenCheckNotRun, tokenVerificationHelpFor, tokenVerificationLabelFor, tokenVerificationWords } from './verification-words';
import { MARKET_READINGS_NOT_CONFIRMED_LABEL, withheldMarketWords, DISCOVERY_GAP_WITHHELD_WORDS } from './withheld-words';

/** One wording per state on every surface, and never an unknown as a value (2026-11-30, state-machine words). */
describe('a token whose check never ran reads "Not checked yet"', () => {
  it('for the reason not_checked and for no verification at all', () => {
    expect(tokenVerificationLabelFor('UNVERIFIED', 'not_checked')).toBe(TOKEN_NOT_CHECKED_WORDS.label);
    expect(tokenVerificationLabelFor(null, null)).toBe('Not checked yet');
    expect(tokenVerificationLabelFor(undefined)).toBe('Not checked yet');
    expect(tokenVerificationWords(null).label).toBe('Not checked yet');
    expect(tokenVerificationHelpFor('UNVERIFIED', 'not_checked')).toBe(TOKEN_NOT_CHECKED_WORDS.help);
    expect(tokenCheckNotRun('UNVERIFIED', 'site_silent')).toBe(false);
  });

  it('never says a checked token was not checked', () => {
    expect(tokenVerificationLabelFor('UNVERIFIED', 'site_silent')).toBe('Not named by the project');
    expect(tokenVerificationLabelFor('UNVERIFIED', null)).toBe('Not named by the project');
    expect(tokenVerificationLabelFor('VERIFIED', 'site_names_contract')).toBe('Project names this contract');
    expect(tokenVerificationLabelFor('UNVERIFIED', 'site_disclaims_contract')).toBe('Not confirmed by the project');
    expect(TOKEN_NOT_CHECKED_WORDS.label).not.toMatch(/verified/i);
  });
});

describe('a ship’s backing carries its entry words where the entry’s links were read', () => {
  it('adds "Links a commit" or "Project’s own word", and nothing without a reading', () => {
    expect(shipBackingWords('PUBLICLY_VERIFIED', { links: [{ kind: 'commit' }] })).toBe('Source-backed · Links a commit');
    expect(shipBackingWords('SOURCE_LINKED', { links: [] })).toBe('Source-backed · Project’s own word');
    expect(shipBackingWords('SELF_REPORTED')).toBe('Self-reported');
    expect(shipBackingWords('PUBLICLY_VERIFIED', null)).toBe('Source-backed');
    // Only kinds this build cannot name: no reading, never "own word".
    expect(shipBackingWords('PUBLICLY_VERIFIED', { links: [{ kind: 'mystery' }] })).toBe('Source-backed');
    expect(entryLinksLabel(undefined)).toBeUndefined();
    expect(entryLinksLabel({ links: [{ kind: 'release' }, { kind: 'commit' }] })).toBe('Links a commit and a release');
  });
});

describe('an unclassified market has one label', () => {
  it('reads "Not measured — not classified yet" from the facts and from an unknown status', () => {
    expect(marketStatusWords('INSUFFICIENT_DATA', { hasCurrentReading: true, pricedDays: 5, classified: false })).toBe(NOT_CLASSIFIED_YET_LABEL);
    expect(marketStatusWords('ACTIVE_MARKET', { hasCurrentReading: true, classified: false })).toBe(NOT_CLASSIFIED_YET_LABEL);
    expect(marketStatusWords('ACTIVE_MARKET', { hasCurrentReading: true, classified: true })).toBe('Active market');
    expect(tokenMarketLabelOrNotClassified('SOMETHING_NEW')).toBe(NOT_CLASSIFIED_YET_LABEL);
  });
});

describe('the market-too-thin words beside an unconfirmed market', () => {
  it('reads "market readings not confirmed" only on INSUFFICIENT_DATA', () => {
    expect(withheldMarketWords(DISCOVERY_GAP_WITHHELD_WORDS.market_too_thin, 'market_too_thin', 'INSUFFICIENT_DATA')).toBe(MARKET_READINGS_NOT_CONFIRMED_LABEL);
    expect(withheldMarketWords(DISCOVERY_GAP_WITHHELD_WORDS.market_too_thin, 'market_too_thin', 'LOW_LIQUIDITY')).toBe('Not measured — market too thin');
    expect(withheldMarketWords('Not measured — no tracked token', 'no_token', 'INSUFFICIENT_DATA')).toBe('Not measured — no tracked token');
  });
});

describe('a code week’s verdict has one table', () => {
  it('reads every stored verdict, and an unknown one as not fully read', () => {
    expect(codeWeekVerdictWords('SUBSTANTIVE')).toBe(CODE_WEEK_VERDICT_WORDS.SUBSTANTIVE);
    expect(codeWeekVerdictWords('LOW_INFORMATION')).toBe('Documentation or maintenance only');
    expect(codeWeekVerdictWords('WHATEVER')).toBe('Not fully read');
    expect(codeWeekVerdictWords(null)).toBe('Not fully read');
  });
});

describe('a page published only on another chain, on the machine surfaces', () => {
  it('names the chain and its standing, the beta line and the page; never "verified" outside the badge', () => {
    const publishedOn = [{ chainId: 8453, chain: 'Base', standing: chainStandingLabel('VERIFIED_BUILDER', 'Base') }];
    const message = publishedOnAnotherChainMessage(publishedOn, 'https://hey.test/project/aegis');
    expect(message).toBe(`Verified Builder on Base. ${MACHINE_SURFACES_HOME_ONLY} The page is https://hey.test/project/aegis.`);
    expect(chainStandingLabel('QUALIFIED', 'Base')).toBe('Published on Base');
    expect(PUBLISHED_ON_ANOTHER_CHAIN).toBe('published_on_another_chain');
    expect(message.replace(/Verified Builder/g, '')).not.toMatch(/verified/i);
  });
});
