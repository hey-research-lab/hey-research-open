/**
 * Why a project's tracked token does not stand as the project's own (`@hey/domain` `tokens/token-standing.ts`, the one
 * rule): the reasons that withhold a builder tie on the tie route and a Uniswap v4 hook's launch-window tie. Moved here
 * from `proof-of-ship-words.ts` on 2026-12-21, when Proof of Ship was retired; the codes are unchanged (machine rule 10).
 *
 * A word module: it imports nothing at run time (`word-modules.test.ts`).
 */

/** The token-standing reasons that withhold a tie. */
export const TOKEN_STANDING_WITHHELD_REASONS = ['issuer_token', 'site_disclaims_contract', 'site_names_another_contract', 'contested'] as const;
export type TokenStandingWithheldCode = (typeof TOKEN_STANDING_WITHHELD_REASONS)[number];
