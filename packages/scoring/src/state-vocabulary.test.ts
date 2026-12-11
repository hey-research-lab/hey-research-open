import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { knownValuesByField, STATE_VOCABULARIES, stateVocabulary } from './state-vocabulary';

/**
 * The public state vocabularies (2026-11-13, state-machine audit): one declaration per machine a reader or an agent
 * meets, each held to the tables it reads, so a value added where it is decided cannot reach a surface without words.
 */
describe('the public state vocabularies', () => {
  it('names each machine once, with a stable kebab-case id', () => {
    const ids = STATE_VOCABULARIES.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9-]+$/);
    expect(stateVocabulary('activity-status')?.title).toBe('Activity status');
    expect(stateVocabulary('no-such-machine')).toBeUndefined();
  });

  it.each(STATE_VOCABULARIES.map((entry) => [entry.id, entry] as const))('%s: every value once, with words, and its unknowns among them', (_id, entry) => {
    expect(entry.codes.length).toBeGreaterThan(0);
    expect(new Set(entry.codes).size).toBe(entry.codes.length);
    for (const code of entry.notKnown) expect(entry.codes, code).toContain(code);
    for (const code of entry.codes) expect(entry.words(code).trim().length, `${entry.id}: ${code} has no words`).toBeGreaterThan(0);
    expect(entry.meaning.trim().length).toBeGreaterThan(0);
  });

  it('documents each public field once', () => {
    const fields = STATE_VOCABULARIES.flatMap((entry) => entry.fields);
    expect(new Set(fields).size).toBe(fields.length);
    // `Schema`, `Schema.field` or a deeper path (2026-11-30): through `properties`, `items` and a `oneOf`'s branches.
    for (const field of fields) expect(field).toMatch(/^[A-Z][A-Za-z]+(\.[a-z][A-Za-z_]*)*$/);
    expect(knownValuesByField().get('Project.activityStatus')).toEqual(stateVocabulary('activity-status')?.codes);
  });

  it('keeps the vocabularies that mean "not measured" from reading as a value', () => {
    // UNKNOWN activity, every withheld reason and an unread token check are unknowns: never zero, never a pass.
    expect(stateVocabulary('activity-status')?.notKnown).toEqual(['UNKNOWN']);
    expect(stateVocabulary('discovery-gap-withheld')?.notKnown).toEqual(stateVocabulary('discovery-gap-withheld')?.codes);
    expect(stateVocabulary('still-building-withheld')?.notKnown).toEqual(stateVocabulary('still-building-withheld')?.codes);
    expect(stateVocabulary('token-verification-reason')?.notKnown).toContain('not_checked');
    expect(stateVocabulary('build-momentum-withheld')?.notKnown).toEqual(stateVocabulary('build-momentum-withheld')?.codes);
    expect(stateVocabulary('contract-control-counterparty-kind')?.notKnown).toEqual(['UNREAD']);
  });

  it('says one code one way wherever two “not measured” machines share it', () => {
    // 2026-11-30: `builder_sources_unavailable` read "unavailable" for Still Building and "stopped answering" elsewhere.
    const byCode = new Map<string, Set<string>>();
    for (const entry of STATE_VOCABULARIES) {
      for (const code of entry.codes) {
        const words = entry.words(code);
        if (!/^Not measured/.test(words)) continue;
        byCode.set(code, (byCode.get(code) ?? new Set()).add(words));
      }
    }
    for (const [code, words] of byCode) expect([...words], code).toHaveLength(1);
    expect(stateVocabulary('still-building-withheld')?.words('builder_sources_unavailable')).toBe('Not measured — builder sources stopped answering');
  });

  it('names every SDK list once', () => {
    const lists = STATE_VOCABULARIES.map((entry) => entry.sdkList);
    expect(new Set(lists).size).toBe(lists.length);
    for (const list of lists) expect(list).toMatch(/^HEY_[A-Z_]+$/);
  });

  it('words a per-chain machine on every chain it names, each naming its chain', () => {
    const standing = stateVocabulary('chain-standing')!;
    expect(standing.perChain?.chains.map((chain) => chain.id)).toEqual([1, 56, 4663, 8453, 99901]);
    for (const chain of standing.perChain!.chains) {
      for (const code of standing.codes) expect(standing.perChain!.words(code, chain.id), `${code} on ${chain.name}`).toContain(chain.name);
    }
    expect(standing.perChain!.words('VERIFIED_BUILDER', 8453)).toBe('Verified Builder on Base');
    expect(standing.perChain!.words('VERIFIED_BUILDER', 1)).toBe('Verified Builder on Ethereum');
    expect(standing.perChain!.words('VERIFIED_BUILDER', 56)).toBe('Verified Builder on BNB Smart Chain');
    expect(standing.perChain!.words('VERIFIED_BUILDER', 99901)).toBe('Verified Builder on Elysium');
    expect(standing.perChain!.words('VERIFIED_BUILDER', 792703809)).toBe('');
  });

  it('declares the three states of a list machine: absent (not read), empty, and its codes', () => {
    const entry = stateVocabulary('ship-entry-evidence')!;
    expect(entry.listStates?.absent).toMatch(/^Not read/);
    expect(entry.listStates?.empty).toBe('Project’s own word');
  });

  it('reads only the word modules, so the MCP and the agent contract can bundle it', () => {
    const source = readFileSync(new URL('./state-vocabulary.ts', import.meta.url), 'utf8');
    const from = [...source.matchAll(/from '([^']+)'/g)].map((match) => match[1]);
    for (const module of from) expect(module, module).toMatch(/^\.\/[a-z-]+-words$/);
  });
});
