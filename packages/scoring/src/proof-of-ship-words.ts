/**
 * The tie route's public reason vocabularies (2026-11-30, state-machine audit #11): `GET /api/v1/proof-of-ship/tie`'s
 * `reason`, `deployerTie`, `attestation` and each tie's `kind`. They were typed by hand as closed `enum`s, so a new
 * token-standing reason would have broken a strict client with nothing catching the drift. The tie rule's own code
 * (`@hey/domain` `ships/counted-window.ts`) reads these lists, and a domain test holds its types equal to them. Nothing
 * here decides a tie: the lists name what the rule already answers.
 *
 * Proof of Ship was retired on 21 December 2026 (founder decision; `docs/rules/PROOF_OF_SHIP.md` POS.A08). The tie route
 * stays, because HEY's ERC-8004 validator ties an asking agent by the same rule, and so do these codes and their
 * vocabulary ids (machine rule 10). The window reasons moved to `ship-window-words.ts` and the token-standing reasons to
 * `token-standing-words.ts`; a word module re-exports nothing, so they are not repeated here.
 *
 * A word module: it imports nothing at run time (`word-modules.test.ts`).
 */

/** What ties a payout address to a project (`ties[].kind`): a verified wallet-signature claim's signer, or the tracked token's deployer. */
export const PROOF_OF_SHIP_TIE_KINDS = ['wallet_claim', 'token_deployer'] as const;
export type ProofOfShipTieKind = (typeof PROOF_OF_SHIP_TIE_KINDS)[number];

export const PROOF_OF_SHIP_TIE_KIND_WORDS: Readonly<Record<ProofOfShipTieKind, string>> = {
  wallet_claim: 'The signer of the project’s ownership proof for its tracked token',
  token_deployer: 'The tracked token’s recorded deployer',
};

/**
 * Why the tie route lists no address (`reason`, present only when `ties` is empty): the first condition that failed. The
 * middle four are `TOKEN_STANDING_WITHHELD_REASONS` (`token-standing-words.ts`), written out because a word module
 * imports nothing at run time; the registry's coverage test holds them a part of this list.
 */
export const PROOF_OF_SHIP_TIE_REASONS = ['no_token', 'token_not_verified', 'issuer_token', 'site_disclaims_contract', 'site_names_another_contract', 'contested', 'no_tie'] as const;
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

/**
 * Whether the attestation route signs on this host now (`attestation` on the tie route). Since 21 December 2026 the
 * route answers only `retired` (additive, machine rule 10): Proof of Ship was retired and HEY signs no attestation. The
 * three earlier codes stay known so an old answer still reads, and are never sent again.
 */
export const PROOF_OF_SHIP_ATTESTATION_STATES = ['signing', 'paused', 'not_configured', 'retired'] as const;
export type ProofOfShipAttestationState = (typeof PROOF_OF_SHIP_ATTESTATION_STATES)[number];

export const PROOF_OF_SHIP_ATTESTATION_STATE_WORDS: Readonly<Record<ProofOfShipAttestationState, string>> = {
  signing: 'The attestation route signed on this host (before 21 December 2026)',
  paused: 'The operator had paused attestations (before 21 December 2026)',
  not_configured: 'No attester key was set on this host (before 21 December 2026)',
  retired: 'Proof of Ship was retired on 21 December 2026: HEY signs no attestation',
};
