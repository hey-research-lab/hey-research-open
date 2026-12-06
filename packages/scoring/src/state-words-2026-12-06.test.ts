import { describe, expect, it } from 'vitest';

import { API_ERROR_REASON_WORDS, API_ERROR_REASONS } from './api-words';
import { PUBLISHED_ELSEWHERE_NOT_READ, PUBLISHED_ELSEWHERE_NOT_READ_SENTENCE } from './chain-words';
import { INTEGRATION_RECORD_SENTENCE, VERIFIED_BUILDER_WITHHELD_REASONS, VERIFIED_BUILDER_WITHHELD_WORDS, verifiedBuilderWithheldSentence } from './research-level-words';
import { STATE_VOCABULARIES } from './state-vocabulary';

/** The 2026-12-06 surfaces audit's words (a private HEY record, B-3, B-6, B-8, B-10). */
describe('the Verified Builder withheld sentence (B-8)', () => {
  it('is the registry word module’s words for every reason, one sentence', () => {
    for (const reason of VERIFIED_BUILDER_WITHHELD_REASONS) {
      expect(verifiedBuilderWithheldSentence(reason)).toBe(`${VERIFIED_BUILDER_WITHHELD_WORDS[reason]}.`);
    }
    expect(verifiedBuilderWithheldSentence('single_ship_day')).toBe('Not a Verified Builder yet — counted ships on one UTC day so far; the badge needs a second day.');
  });

  it('says nothing for no reason or one this build does not know, and never twice beside the integration sentence', () => {
    expect(verifiedBuilderWithheldSentence(null)).toBeUndefined();
    expect(verifiedBuilderWithheldSentence(undefined)).toBeUndefined();
    expect(verifiedBuilderWithheldSentence('a_future_reason')).toBeUndefined();
    expect(verifiedBuilderWithheldSentence('integration_record', { besideIntegrationSentence: true })).toBeUndefined();
    expect(verifiedBuilderWithheldSentence('single_ship_day', { besideIntegrationSentence: true })).toBeDefined();
    expect(INTEGRATION_RECORD_SENTENCE).toMatch(/not a Verified Builder/);
  });

  it('says "verified" only inside "Verified Builder" (R2)', () => {
    for (const reason of VERIFIED_BUILDER_WITHHELD_REASONS) {
      expect(verifiedBuilderWithheldSentence(reason)!.replace(/Verified Builder/g, '')).not.toMatch(/verified/i);
    }
  });
});

describe('a not-read answer is a reason, never a none (B-3, B-6)', () => {
  it('the API error reasons hold both, as not known, with words', () => {
    expect(API_ERROR_REASONS).toContain(PUBLISHED_ELSEWHERE_NOT_READ);
    expect(API_ERROR_REASONS).toContain('chain_unread');
    const entry = STATE_VOCABULARIES.find((vocabulary) => vocabulary.id === 'api-error-reason')!;
    expect(entry.notKnown).toEqual(expect.arrayContaining([PUBLISHED_ELSEWHERE_NOT_READ, 'chain_unread']));
    expect(API_ERROR_REASON_WORDS.published_elsewhere_not_read).toMatch(/^Not read/);
    expect(API_ERROR_REASON_WORDS.chain_unread).toMatch(/^Not read/);
  });

  it('the agent contract’s error.reason is declared by the same vocabulary (B-10)', () => {
    const entry = STATE_VOCABULARIES.find((vocabulary) => vocabulary.id === 'api-error-reason')!;
    expect(entry.fields).toContain('AgentIntelligenceResponse.error.reason');
  });

  it('the not-read sentence covers Robinhood Chain only and claims nothing about other chains', () => {
    expect(PUBLISHED_ELSEWHERE_NOT_READ_SENTENCE).toMatch(/Robinhood Chain only/);
    expect(PUBLISHED_ELSEWHERE_NOT_READ_SENTENCE).not.toMatch(/no (?:published )?(?:project|page)/i);
  });
});
