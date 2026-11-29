import { describe, expect, it } from 'vitest';

import { ENTRY_OWN_WORD_LABEL, entryEvidenceWords } from './verification-words';

/** A changelog or feed entry's checkable links in words (2026-11-29): one phrase every surface prints. */
describe('entryEvidenceWords', () => {
  it('names what the entry links to, in a fixed order, each kind once', () => {
    expect(entryEvidenceWords(['commit'])?.label).toBe('Links a commit');
    expect(entryEvidenceWords(['transaction'])?.label).toBe('Links a transaction');
    expect(entryEvidenceWords(['release', 'commit', 'commit'])?.label).toBe('Links a commit and a release');
    expect(entryEvidenceWords(['address', 'package', 'pull_request'])?.label).toBe('Links a pull request, a package version and an on-chain address');
  });

  it('says "Project’s own word" for an entry that links none', () => {
    expect(entryEvidenceWords([])).toMatchObject({ label: ENTRY_OWN_WORD_LABEL, ownWord: true });
  });

  it('says nothing when HEY holds no reading: unknown is never the project’s own word', () => {
    expect(entryEvidenceWords(undefined)).toBeUndefined();
    expect(entryEvidenceWords(null)).toBeUndefined();
    // Links of kinds this build cannot name are not a reading of none.
    expect(entryEvidenceWords(['some_future_kind'])).toBeUndefined();
  });

  it('never says "verified" or "unverified" (R2)', () => {
    const all = [entryEvidenceWords([]), entryEvidenceWords(['commit', 'pull_request', 'release', 'transaction', 'address', 'package'])];
    for (const words of all) expect(`${words?.label} ${words?.help}`).not.toMatch(/verif/i);
  });
});
