import { readdirSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import * as activityWords from './activity-words';
import * as chainWords from './chain-words';
import { CHAIN_NAMES } from './chain-words';
import * as controlWords from './control-words';
import * as launchOriginWords from './launch-origin-words';
import * as marketStatusWords from './market-status-words';
import * as researchLevelWords from './research-level-words';
import { STATE_VOCABULARIES, stateVocabulary } from './state-vocabulary';
import * as verificationWords from './verification-words';
import * as withheldWords from './withheld-words';
import * as xAccountWords from './x-account-words';

/**
 * The registry covers every public state machine (2026-11-30, state-machine registry). Every word module (`*-words.ts`)
 * is read here, and every list or table of codes it exports must be declared: either it is a registry vocabulary's
 * codes (`equal`), or a part of one (`subset`), or it is named below as no state machine, with why. So a code added to a
 * word module that the registry's words do not cover fails here, and so does a new list, a new table or a new word
 * module the registry does not declare. A pair of words (`{ label, help }`) and a single sentence are not machines.
 */
type Declared = { vocabulary: string; relation: 'equal' | 'subset' };

const DECLARED: Readonly<Record<string, Declared>> = {
  'activity-words.ACTIVITY_STATUS_WORDS': { vocabulary: 'activity-status', relation: 'equal' },
  'activity-words.UNKNOWN_ACTIVITY_REASONS': { vocabulary: 'activity-unknown-reason', relation: 'equal' },
  'activity-words.UNKNOWN_ACTIVITY_REASON_WORDS': { vocabulary: 'activity-unknown-reason', relation: 'equal' },
  'activity-words.CODE_WEEK_VERDICT_WORDS': { vocabulary: 'code-week-verdict', relation: 'equal' },
  'research-level-words.RESEARCH_LEVEL_WORDS': { vocabulary: 'research-level', relation: 'equal' },
  'market-status-words.TOKEN_MARKET_LABELS': { vocabulary: 'token-market-status', relation: 'equal' },
  'market-status-words.TOKEN_MARKET_REASON_WORDS': { vocabulary: 'token-market-reason', relation: 'equal' },
  'market-status-words.UNCONFIRMED_MARKET_REASONS': { vocabulary: 'token-market-reason', relation: 'subset' },
  'verification-words.TOKEN_VERIFICATION_WORDS': { vocabulary: 'token-verification', relation: 'equal' },
  'verification-words.TOKEN_VERIFICATION_REASONS': { vocabulary: 'token-verification-reason', relation: 'equal' },
  'verification-words.TOKEN_REASON_SENTENCES': { vocabulary: 'token-verification-reason', relation: 'equal' },
  'verification-words.TOKEN_VERIFIED_REASONS': { vocabulary: 'token-verification-reason', relation: 'subset' },
  'verification-words.TOKEN_MISMATCH_REASONS': { vocabulary: 'token-verification-reason', relation: 'subset' },
  'verification-words.TOKEN_UNVERIFIED_REASONS': { vocabulary: 'token-verification-reason', relation: 'subset' },
  'verification-words.SHIP_VERIFICATION_WORDS': { vocabulary: 'ship-verification', relation: 'equal' },
  'verification-words.ENTRY_EVIDENCE_KIND_WORDS': { vocabulary: 'ship-entry-evidence', relation: 'equal' },
  'withheld-words.DISCOVERY_GAP_WITHHELD_REASONS': { vocabulary: 'discovery-gap-withheld', relation: 'equal' },
  'withheld-words.DISCOVERY_GAP_WITHHELD_WORDS': { vocabulary: 'discovery-gap-withheld', relation: 'equal' },
  'withheld-words.STILL_BUILDING_WITHHELD_REASONS': { vocabulary: 'still-building-withheld', relation: 'equal' },
  'withheld-words.STILL_BUILDING_WITHHELD_WORDS': { vocabulary: 'still-building-withheld', relation: 'equal' },
  'withheld-words.BUILD_MOMENTUM_WITHHELD_REASONS': { vocabulary: 'build-momentum-withheld', relation: 'equal' },
  'withheld-words.BUILD_MOMENTUM_WITHHELD_WORDS': { vocabulary: 'build-momentum-withheld', relation: 'equal' },
  'x-account-words.OFFICIAL_X_LINK_HOLDS': { vocabulary: 'official-x-link-held', relation: 'equal' },
  'x-account-words.OFFICIAL_X_LINK_HOLD_WORDS': { vocabulary: 'official-x-link-held', relation: 'equal' },
  'chain-words.CHAIN_STANDINGS': { vocabulary: 'chain-standing', relation: 'equal' },
  'control-words.CONTRACT_CONTROL_EVENT_KINDS': { vocabulary: 'contract-control-event-kind', relation: 'equal' },
  'control-words.CONTROL_EVENT_KIND_WORDS': { vocabulary: 'contract-control-event-kind', relation: 'equal' },
  'control-words.CONTROL_COUNTERPARTY_KINDS': { vocabulary: 'contract-control-counterparty-kind', relation: 'equal' },
  'control-words.CONTROL_COUNTERPARTY_KIND_WORDS': { vocabulary: 'contract-control-counterparty-kind', relation: 'equal' },
  'control-words.CONTROL_TARGET_KINDS': { vocabulary: 'contract-control-target-kind', relation: 'equal' },
  'control-words.CONTROL_TARGET_KIND_WORDS': { vocabulary: 'contract-control-target-kind', relation: 'equal' },
};

/** Exports that carry keys but are no public state machine, each with why. */
const NOT_A_MACHINE: Readonly<Record<string, string>> = {
  'research-level-words.VERIFIED_BUILDER_SCOPE_WORDS': 'the badge’s scope sentence, chosen by whether the page is claimed; no field carries it as a value',
  'market-status-words.UNKNOWN_HEADS': 'the heads an unknown line opens with ("Not measured", "Not read"); words, not values',
  'verification-words.LEDGER_MARKET_WORDS': 'a rewrite of the change ledger’s stored market words to the canonical labels; the market-status vocabulary owns the states',
  'chain-words.CHAIN_NAMES': 'the chains a machine is read on, by id; the chain-standing vocabulary’s `perChain.chains` (checked below)',
};

const WORD_PAIR_KEYS = new Set(['label', 'help']);

/** Every word module, by file; the first test fails when a `*-words.ts` file is missing here. */
const modules: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  'activity-words': activityWords,
  'chain-words': chainWords,
  'control-words': controlWords,
  'launch-origin-words': launchOriginWords,
  'market-status-words': marketStatusWords,
  'research-level-words': researchLevelWords,
  'verification-words': verificationWords,
  'withheld-words': withheldWords,
  'x-account-words': xAccountWords,
};

/** Every list of strings and every table a word module exports, by `module.EXPORT`, with the codes it carries. */
function exportedCodeLists(): Map<string, readonly string[]> {
  const out = new Map<string, readonly string[]>();
  for (const [module, mod] of Object.entries(modules)) {
    for (const [name, value] of Object.entries(mod)) {
      if (Array.isArray(value)) {
        if (value.every((item) => typeof item === 'string')) out.set(`${module}.${name}`, value as string[]);
      } else if (value !== null && typeof value === 'object') {
        const keys = Object.keys(value);
        if (keys.length > 0 && keys.every((key) => WORD_PAIR_KEYS.has(key))) continue;
        out.set(`${module}.${name}`, keys);
      }
    }
  }
  return out;
}

describe('the registry covers every code a word module carries', () => {
  const lists = exportedCodeLists();

  it('reads every word module in the package', () => {
    const files = readdirSync(new URL('./', import.meta.url)).filter((file) => /-words\.ts$/.test(file)).map((file) => file.replace(/\.ts$/, ''));
    expect(Object.keys(modules).sort()).toEqual(files.sort());
  });

  it('declares every list and table of codes, or names why it is no machine', () => {
    const undeclared = [...lists.keys()].filter((key) => !DECLARED[key] && !NOT_A_MACHINE[key]);
    expect(undeclared, 'declare it in STATE_VOCABULARIES and here, or name it in NOT_A_MACHINE').toEqual([]);
    for (const key of [...Object.keys(DECLARED), ...Object.keys(NOT_A_MACHINE)]) expect(lists.has(key), `${key} is declared but no word module exports it`).toBe(true);
  });

  it.each(Object.entries(DECLARED))('%s is covered by its vocabulary', (key, declared) => {
    const vocabulary = stateVocabulary(declared.vocabulary);
    expect(vocabulary, `no vocabulary ${declared.vocabulary}`).toBeDefined();
    const codes = lists.get(key) ?? [];
    for (const code of codes) {
      expect(vocabulary!.codes, `${key}: ${code}`).toContain(code);
      expect(vocabulary!.words(code).trim().length, `${key}: ${code} has no words`).toBeGreaterThan(0);
    }
    if (declared.relation === 'equal') expect([...codes].sort()).toEqual([...vocabulary!.codes].sort());
  });

  it('owns every vocabulary’s codes in a word module', () => {
    const owned = new Set(Object.entries(DECLARED).filter(([, declared]) => declared.relation === 'equal').map(([, declared]) => declared.vocabulary));
    for (const entry of STATE_VOCABULARIES) expect(owned.has(entry.id), `${entry.id} has no word-module list`).toBe(true);
  });

  it('reads a per-chain machine on exactly the chains the word module names', () => {
    for (const entry of STATE_VOCABULARIES.filter((vocabulary) => vocabulary.perChain)) {
      expect(entry.perChain!.chains.map((chain) => chain.id).sort()).toEqual(Object.keys(CHAIN_NAMES).map(Number).sort());
    }
  });
});
