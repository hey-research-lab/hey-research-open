/**
 * The contract control watch's kinds, declared once, with a word for each (2026-11-22, the contract control watch;
 * owner since 2026-11-30, state-machine registry).
 *
 * The three lists below are the one source: the database's CHECKs (`@hey/db`, the control-event table), the Bitquery
 * adapter's decoded kinds (`@hey/sources` `bitquery-control-events.ts`) and the domain's sentences
 * (`@hey/domain` `contracts/control-words.ts`) restate them, and `contracts/control-kinds-parity.test.ts` holds each copy
 * equal to these. A kind reaches the API (a receipt's `metadata.toKind`, `targetKind`), the SDK, the MCP and the
 * Telegram card through the ledger's summaries, so the public vocabulary registry declares them from here.
 *
 * Contract-level and neutral: a new owner or admin is named by its kind, never an account (machine rule 12). Import-free
 * (`word-modules.test.ts`).
 */

/** What a control log is: an ownership moved or proposed, a proxy's admin moved, a timelock operation. */
export const CONTRACT_CONTROL_EVENT_KINDS = ['OWNERSHIP_TRANSFERRED', 'OWNERSHIP_TRANSFER_STARTED', 'ADMIN_CHANGED', 'TIMELOCK_SCHEDULED', 'TIMELOCK_EXECUTED', 'TIMELOCK_CANCELLED'] as const;
export type ContractControlEventKind = (typeof CONTRACT_CONTROL_EVENT_KINDS)[number];

/** What a new owner or admin is, never who: `UNREAD` is "not read", never an account HEY knows. */
export const CONTROL_COUNTERPARTY_KINDS = ['ZERO', 'PROJECT_CONTRACT', 'CONTRACT', 'NO_CODE', 'UNREAD'] as const;
export type ControlCounterpartyKind = (typeof CONTROL_COUNTERPARTY_KINDS)[number];

/** What a timelock operation calls into. */
export const CONTROL_TARGET_KINDS = ['PROJECT_CONTRACT', 'OTHER', 'UNREAD'] as const;
export type ControlTargetKind = (typeof CONTROL_TARGET_KINDS)[number];

/** Each event kind in words, before the row's own facts refine it ("Ownership renounced", "Upgrade queued …"). */
export const CONTROL_EVENT_KIND_WORDS: Readonly<Record<ContractControlEventKind, string>> = {
  OWNERSHIP_TRANSFERRED: 'Ownership transferred',
  OWNERSHIP_TRANSFER_STARTED: 'Ownership transfer proposed',
  ADMIN_CHANGED: 'Proxy admin changed',
  TIMELOCK_SCHEDULED: 'Operation queued in a timelock',
  TIMELOCK_EXECUTED: 'Timelock operation executed',
  TIMELOCK_CANCELLED: 'Timelock operation cancelled',
};

/** Each counterparty kind in words, as a sentence names a new owner or admin. */
export const CONTROL_COUNTERPARTY_KIND_WORDS: Readonly<Record<ControlCounterpartyKind, string>> = {
  ZERO: 'the zero address',
  PROJECT_CONTRACT: 'one of the project’s own contracts',
  CONTRACT: 'a contract',
  NO_CODE: 'an address with no contract code',
  UNREAD: 'an address HEY has not checked',
};

/** Each target kind in words. A sentence leaves an unread target out; the vocabulary still names it. */
export const CONTROL_TARGET_KIND_WORDS: Readonly<Record<ControlTargetKind, string>> = {
  PROJECT_CONTRACT: 'one of the project’s own contracts',
  OTHER: 'another contract',
  UNREAD: 'a target HEY has not read',
};
