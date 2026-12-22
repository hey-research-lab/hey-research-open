import { readdirSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import * as activityWords from './activity-words';
import * as agentWords from './agent-words';
import * as apiWords from './api-words';
import * as archiveWords from './archive-words';
import * as chainWords from './chain-words';
import * as contextReasonWords from './context-reason-words';
import { CHAIN_NAMES } from './chain-words';
import * as controlWords from './control-words';
import * as launchOriginWords from './launch-origin-words';
import * as marketIntegrityWords from './market-integrity-words';
import * as marketStatusWords from './market-status-words';
import * as precisionWords from './precision-words';
import * as proofOfShipWords from './proof-of-ship-words';
import * as recordAgeWords from './record-age-words';
import * as researchLevelWords from './research-level-words';
import * as shipWindowWords from './ship-window-words';
import { STATE_VOCABULARIES, stateVocabulary } from './state-vocabulary';
import * as tokenStandingWords from './token-standing-words';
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
  'market-status-words.TOKEN_MARKET_REASON_WORDS': { vocabulary: 'token-market-reason', relation: 'subset' },
  'market-status-words.TOKEN_MARKET_PUBLIC_REASON_WORDS': { vocabulary: 'token-market-reason', relation: 'equal' },
  'market-status-words.UNCONFIRMED_MARKET_REASONS': { vocabulary: 'token-market-reason', relation: 'subset' },
  // Base's market lines (2026-12-11): the two reasons another chain's lines add.
  'market-status-words.CHAIN_MARKET_LINE_REASON_WORDS': { vocabulary: 'token-market-reason', relation: 'subset' },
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
  // 2026-11-30: the machine surfaces' and the schema audit's machines.
  'activity-words.CODE_SUBSTANCE_BASES': { vocabulary: 'code-substance-basis', relation: 'equal' },
  'activity-words.CODE_SUBSTANCE_BASIS_WORDS': { vocabulary: 'code-substance-basis', relation: 'equal' },
  'activity-words.CODE_WEEK_READINGS': { vocabulary: 'code-week-reading', relation: 'equal' },
  'activity-words.CODE_WEEK_READING_WORDS': { vocabulary: 'code-week-reading', relation: 'equal' },
  'agent-words.AGENT_RESPONSE_STATUSES': { vocabulary: 'agent-response-status', relation: 'equal' },
  'agent-words.AGENT_RESPONSE_STATUS_WORDS': { vocabulary: 'agent-response-status', relation: 'equal' },
  'agent-words.AGENT_CLAIM_STATUSES': { vocabulary: 'agent-claim-status', relation: 'equal' },
  'agent-words.AGENT_CLAIM_STATUS_WORDS': { vocabulary: 'agent-claim-status', relation: 'equal' },
  'agent-words.AGENT_FRESHNESS_STATUSES': { vocabulary: 'agent-freshness-status', relation: 'equal' },
  'agent-words.AGENT_FRESHNESS_STATUS_WORDS': { vocabulary: 'agent-freshness-status', relation: 'equal' },
  'agent-words.AGENT_UNKNOWN_CATEGORIES': { vocabulary: 'agent-unknown-category', relation: 'equal' },
  'agent-words.DO_NOT_CONCLUDE': { vocabulary: 'agent-unknown-category', relation: 'equal' },
  'agent-words.AGENT_EVIDENCE_KINDS': { vocabulary: 'agent-evidence-kind', relation: 'equal' },
  'agent-words.AGENT_EVIDENCE_KIND_MEANINGS': { vocabulary: 'agent-evidence-kind', relation: 'equal' },
  'agent-words.SOURCE_FRESHNESS_STATES': { vocabulary: 'source-freshness', relation: 'equal' },
  'agent-words.SOURCE_FRESHNESS_WORDS': { vocabulary: 'source-freshness', relation: 'equal' },
  'api-words.PARTNER_ACTIVITY_STATUSES': { vocabulary: 'partner-activity-status', relation: 'equal' },
  'api-words.PARTNER_BUILDER_STATUSES': { vocabulary: 'partner-builder-status', relation: 'equal' },
  'api-words.PARTNER_BUILDER_STATUS_WORDS': { vocabulary: 'partner-builder-status', relation: 'equal' },
  'api-words.PARTNER_BUILDER_STATUS_OF': { vocabulary: 'activity-status', relation: 'equal' },
  'api-words.SCAN_CARD_REASONS': { vocabulary: 'scan-card-reason', relation: 'equal' },
  'api-words.SCAN_CARD_REASON_WORDS': { vocabulary: 'scan-card-reason', relation: 'equal' },
  'api-words.SCAN_RESEARCH_STATES': { vocabulary: 'scan-research-state', relation: 'equal' },
  'api-words.SCAN_RESEARCH_STATE_WORDS': { vocabulary: 'scan-research-state', relation: 'equal' },
  'api-words.PARTNER_COVERAGE_STATES': { vocabulary: 'partner-coverage', relation: 'equal' },
  'api-words.PARTNER_COVERAGE_WORDS': { vocabulary: 'partner-coverage', relation: 'equal' },
  'api-words.TOKEN_LOOKUP_STATUSES': { vocabulary: 'token-lookup-status', relation: 'equal' },
  'api-words.TOKEN_LOOKUP_STATUS_WORDS': { vocabulary: 'token-lookup-status', relation: 'equal' },
  'api-words.API_ERROR_REASONS': { vocabulary: 'api-error-reason', relation: 'equal' },
  'api-words.API_ERROR_REASON_WORDS': { vocabulary: 'api-error-reason', relation: 'equal' },
  'api-words.WEBHOOK_DISABLED_CAUSES': { vocabulary: 'webhook-disabled-cause', relation: 'equal' },
  'api-words.WEBHOOK_DISABLED_CAUSE_WORDS': { vocabulary: 'webhook-disabled-cause', relation: 'equal' },
  'api-words.SCAN_UNAVAILABLE_REASONS': { vocabulary: 'scan-unavailable-reason', relation: 'equal' },
  'api-words.SCAN_UNAVAILABLE_REASON_WORDS': { vocabulary: 'scan-unavailable-reason', relation: 'equal' },
  'api-words.SOURCE_TERMS_WITHHELD_REASONS': { vocabulary: 'source-terms-withheld', relation: 'equal' },
  'api-words.SOURCE_TERMS_WITHHELD_WORDS': { vocabulary: 'source-terms-withheld', relation: 'equal' },
  'chain-words.CHAIN_ACTIVITY_WITHHELD_REASONS': { vocabulary: 'chain-activity-withheld', relation: 'equal' },
  'chain-words.CHAIN_ACTIVITY_WITHHELD_WORDS': { vocabulary: 'chain-activity-withheld', relation: 'equal' },
  'launch-origin-words.LAUNCH_STAGE_WORDS': { vocabulary: 'launch-stage', relation: 'equal' },
  'market-integrity-words.MARKET_INTEGRITY_COLLAPSE_LEVELS': { vocabulary: 'market-integrity-collapse', relation: 'equal' },
  'market-integrity-words.MARKET_INTEGRITY_COLLAPSE_WORDS': { vocabulary: 'market-integrity-collapse', relation: 'equal' },
  'market-integrity-words.MARKET_INTEGRITY_LOCK_STATES': { vocabulary: 'market-integrity-lock-state', relation: 'equal' },
  'market-integrity-words.MARKET_INTEGRITY_LOCK_STATE_WORDS': { vocabulary: 'market-integrity-lock-state', relation: 'equal' },
  'market-integrity-words.CONFLICT_COPY': { vocabulary: 'market-integrity-event-kind', relation: 'subset' },
  'market-integrity-words.MARKET_INTEGRITY_EVENT_KIND_WORDS': { vocabulary: 'market-integrity-event-kind', relation: 'equal' },
  'precision-words.PRECISIONS': { vocabulary: 'precision', relation: 'equal' },
  'precision-words.PRECISION_WORDS': { vocabulary: 'precision', relation: 'equal' },
  'proof-of-ship-words.PROOF_OF_SHIP_TIE_KINDS': { vocabulary: 'proof-of-ship-tie-kind', relation: 'equal' },
  'proof-of-ship-words.PROOF_OF_SHIP_TIE_KIND_WORDS': { vocabulary: 'proof-of-ship-tie-kind', relation: 'equal' },
  'token-standing-words.TOKEN_STANDING_WITHHELD_REASONS': { vocabulary: 'proof-of-ship-tie-reason', relation: 'subset' },
  'proof-of-ship-words.PROOF_OF_SHIP_TIE_REASONS': { vocabulary: 'proof-of-ship-tie-reason', relation: 'equal' },
  'proof-of-ship-words.PROOF_OF_SHIP_TIE_REASON_WORDS': { vocabulary: 'proof-of-ship-tie-reason', relation: 'equal' },
  'proof-of-ship-words.PROOF_OF_SHIP_DEPLOYER_TIE_GAPS': { vocabulary: 'proof-of-ship-deployer-tie', relation: 'equal' },
  'proof-of-ship-words.PROOF_OF_SHIP_DEPLOYER_TIE_GAP_WORDS': { vocabulary: 'proof-of-ship-deployer-tie', relation: 'equal' },
  'proof-of-ship-words.PROOF_OF_SHIP_ATTESTATION_STATES': { vocabulary: 'proof-of-ship-attestation-state', relation: 'equal' },
  'proof-of-ship-words.PROOF_OF_SHIP_ATTESTATION_STATE_WORDS': { vocabulary: 'proof-of-ship-attestation-state', relation: 'equal' },
  'ship-window-words.SHIP_WINDOW_WITHHELD_REASONS': { vocabulary: 'proof-of-ship-window-withheld', relation: 'equal' },
  'ship-window-words.SHIP_WINDOW_WITHHELD_SENTENCES': { vocabulary: 'proof-of-ship-window-withheld', relation: 'equal' },
  'research-level-words.VERIFIED_BUILDER_WITHHELD_REASONS': { vocabulary: 'verified-builder-withheld', relation: 'equal' },
  'research-level-words.VERIFIED_BUILDER_WITHHELD_WORDS': { vocabulary: 'verified-builder-withheld', relation: 'equal' },
  'withheld-words.STILL_BUILDING_STATES': { vocabulary: 'still-building-state', relation: 'equal' },
  'withheld-words.STILL_BUILDING_STATE_WORDS': { vocabulary: 'still-building-state', relation: 'equal' },
  'withheld-words.UNDER_THE_RADAR_STATES': { vocabulary: 'under-the-radar-state', relation: 'equal' },
  'withheld-words.UNDER_THE_RADAR_STATE_WORDS': { vocabulary: 'under-the-radar-state', relation: 'equal' },
  'withheld-words.UNDER_THE_RADAR_REASON_WORDS': { vocabulary: 'under-the-radar-reason', relation: 'equal' },
  'x-account-words.OFFICIAL_X_STATUS_WORDS': { vocabulary: 'official-x-status', relation: 'equal' },
  'x-account-words.OFFICIAL_X_STATUS_REASONS': { vocabulary: 'official-x-status-reason', relation: 'equal' },
  'x-account-words.OFFICIAL_X_STATUS_REASON_WORDS': { vocabulary: 'official-x-status-reason', relation: 'equal' },
  'x-account-words.OFFICIAL_X_CORROBORATIONS': { vocabulary: 'official-x-corroboration', relation: 'equal' },
  'x-account-words.OFFICIAL_X_CORROBORATION_WORDS': { vocabulary: 'official-x-corroboration', relation: 'equal' },
  'context-reason-words.SOURCE_CONTEXT_REASONS': { vocabulary: 'source-context-reason', relation: 'equal' },
  'context-reason-words.SOURCE_CONTEXT_REASON_WORDS': { vocabulary: 'source-context-reason', relation: 'equal' },
  'context-reason-words.SHIP_CONTEXT_REASON_CODES': { vocabulary: 'ship-context-reason', relation: 'equal' },
  'context-reason-words.SHIP_CONTEXT_REASONS': { vocabulary: 'ship-context-reason', relation: 'subset' },
  'context-reason-words.SHIP_CONTEXT_REASON_WORDS': { vocabulary: 'ship-context-reason', relation: 'subset' },
  // The record age (2026-12-14): why a project has no record start.
  'record-age-words.RECORD_AGE_WITHHELD_REASONS': { vocabulary: 'record-age-withheld', relation: 'equal' },
  'record-age-words.RECORD_AGE_WITHHELD_WORDS': { vocabulary: 'record-age-withheld', relation: 'equal' },
};

/** Exports that carry keys but are no public state machine, each with why. */
const NOT_A_MACHINE: Readonly<Record<string, string>> = {
  'research-level-words.VERIFIED_BUILDER_SCOPE_WORDS': 'the badge’s scope sentence, chosen by whether the page is claimed; no field carries it as a value',
  'market-status-words.UNKNOWN_HEADS': 'the heads an unknown line opens with ("Not measured", "Not read"); words, not values',
  'verification-words.LEDGER_MARKET_WORDS': 'a rewrite of the change ledger’s stored market words to the canonical labels; the market-status vocabulary owns the states',
  'chain-words.CHAIN_NAMES': 'the chains a machine is read on, by id; the chain-standing vocabulary’s `perChain.chains` (checked below)',
  'context-reason-words.SHIP_CONTEXT_SOURCE_SUFFIXES': 'the suffixes of the ship-context-reason vocabulary’s `source:` family; its codes spell each one out',
};

const WORD_PAIR_KEYS = new Set(['label', 'help']);

/** Every word module, by file; the first test fails when a `*-words.ts` file is missing here. */
const modules: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  'activity-words': activityWords,
  'agent-words': agentWords,
  'api-words': apiWords,
  'archive-words': archiveWords,
  'chain-words': chainWords,
  'context-reason-words': contextReasonWords,
  'control-words': controlWords,
  'launch-origin-words': launchOriginWords,
  'market-integrity-words': marketIntegrityWords,
  'market-status-words': marketStatusWords,
  'precision-words': precisionWords,
  'proof-of-ship-words': proofOfShipWords,
  'record-age-words': recordAgeWords,
  'research-level-words': researchLevelWords,
  'ship-window-words': shipWindowWords,
  'token-standing-words': tokenStandingWords,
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
