/**
 * Proof of Ship's public reason vocabularies (2026-11-30, state-machine audit #11): the tie route's `reason`,
 * `deployerTie`, `attestation` and each tie's `kind`, and the unsigned restatement's window `reason`. They were typed by
 * hand as closed `enum`s on the payment path, so a new token-standing reason would have broken a funder's strict client
 * with nothing catching the drift. The money path's own code (`@hey/domain` `proof-of-ship/*`) reads these lists, and a
 * domain test holds its types equal to them. Nothing here decides a tie: the lists name what the rule already answers.
 *
 * A word module: it imports nothing at run time (`word-modules.test.ts`).
 */

/** What ties a payout address to a project (`ties[].kind`): a verified wallet-signature claim's signer, or the tracked token's deployer. */
export const PROOF_OF_SHIP_TIE_KINDS = ['wallet_claim', 'token_deployer'] as const;
export type ProofOfShipTieKind = (typeof PROOF_OF_SHIP_TIE_KINDS)[number];

export const PROOF_OF_SHIP_TIE_KIND_WORDS: Readonly<Record<ProofOfShipTieKind, string>> = {
  wallet_claim: 'The signer of a verified wallet-signature claim for the project’s tracked token',
  token_deployer: 'The tracked token’s recorded deployer',
};

/** The token-standing reasons that withhold a payout tie (`@hey/domain` `tokens/token-standing.ts`). */
export const TOKEN_STANDING_WITHHELD_REASONS = ['issuer_token', 'site_disclaims_contract', 'site_names_another_contract', 'contested'] as const;
export type TokenStandingWithheldCode = (typeof TOKEN_STANDING_WITHHELD_REASONS)[number];

/** Why the tie route lists no address (`reason`, present only when `ties` is empty): the first condition that failed. */
export const PROOF_OF_SHIP_TIE_REASONS = ['no_token', 'token_not_verified', ...TOKEN_STANDING_WITHHELD_REASONS, 'no_tie'] as const;
export type ProofOfShipTieReason = (typeof PROOF_OF_SHIP_TIE_REASONS)[number];

export const PROOF_OF_SHIP_TIE_REASON_WORDS: Readonly<Record<ProofOfShipTieReason, string>> = {
  no_token: 'The project has no tracked token',
  token_not_verified: 'The project does not name its tracked token',
  issuer_token: 'The tracked token is an issuer’s token, never the project’s',
  site_disclaims_contract: 'The project’s own site says the token is not its own',
  site_names_another_contract: 'The project’s own site names another contract',
  contested: 'A lookalike page’s own site names a different contract',
  no_tie: 'No address is tied: no verified claim signer, and the deployer ties nothing (`deployerTie` says why)',
};

/** Why the tracked token's recorded deployer ties nothing (`deployerTie`, with `reason: no_tie`). */
export const PROOF_OF_SHIP_DEPLOYER_TIE_GAPS = ['not_measured', 'serial_launcher', 'shared', 'other_token', 'none_recorded'] as const;
export type ProofOfShipDeployerTieGap = (typeof PROOF_OF_SHIP_DEPLOYER_TIE_GAPS)[number];

export const PROOF_OF_SHIP_DEPLOYER_TIE_GAP_WORDS: Readonly<Record<ProofOfShipDeployerTieGap, string>> = {
  not_measured: 'HEY has not measured whether the deployer is a serial launcher, so a payment fails closed',
  serial_launcher: 'The deployer is a serial launcher',
  shared: 'The deployer is a launch service HEY holds as shared',
  other_token: 'HEY’s deployer rows are for another token than the one tracked now',
  none_recorded: 'HEY holds no deployer for the page on the token’s chain',
};

/** Whether the attestation route signs on this host now (`attestation` on the tie route). */
export const PROOF_OF_SHIP_ATTESTATION_STATES = ['signing', 'paused', 'not_configured'] as const;
export type ProofOfShipAttestationState = (typeof PROOF_OF_SHIP_ATTESTATION_STATES)[number];

export const PROOF_OF_SHIP_ATTESTATION_STATE_WORDS: Readonly<Record<ProofOfShipAttestationState, string>> = {
  signing: 'The attestation route signs on this host',
  paused: 'The operator has paused attestations',
  not_configured: 'No attester key is set on this host',
};

/** Why a window is not measured on the unsigned restatement (`reason` beside a null `ships`). */
export const PROOF_OF_SHIP_WINDOW_WITHHELD_REASONS = ['window_before_hey_read', 'activity_not_measured'] as const;
export type ProofOfShipWindowWithheldCode = (typeof PROOF_OF_SHIP_WINDOW_WITHHELD_REASONS)[number];

/** The one sentence each withheld window carries on the public restatement. */
export const PROOF_OF_SHIP_WINDOW_WITHHELD_SENTENCES: Readonly<Record<ProofOfShipWindowWithheldCode, string>> = {
  window_before_hey_read: 'Not measured: the window began before HEY first recorded this project, so HEY cannot say what shipped in it.',
  activity_not_measured: 'Not measured: HEY counted no ship in the window, but it cannot read this project’s building, so it cannot say none shipped.',
};
