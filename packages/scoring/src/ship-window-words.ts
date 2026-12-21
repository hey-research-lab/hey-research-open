/**
 * Why a window of counted ships is not measured (2026-11-03 full audit, product invariants findings 2 and 3; moved here
 * from `proof-of-ship-words.ts` on 2026-12-21, when Proof of Ship was retired). One rule for the unsigned restatement
 * (`GET /api/v1/proof-of-ship/ships`, whose URL is the permanent `responseURI` of HEY's ERC-8004 validation responses)
 * and the ERC-8004 validator's decline, so the response URI and the response it explains never disagree. The codes and
 * sentences are unchanged (machine rule 10).
 *
 * A word module: it imports nothing at run time (`word-modules.test.ts`).
 */

/** Why a window is not measured on the unsigned restatement (`reason` beside a null `ships`). */
export const SHIP_WINDOW_WITHHELD_REASONS = ['window_before_hey_read', 'activity_not_measured'] as const;
export type ShipWindowWithheldCode = (typeof SHIP_WINDOW_WITHHELD_REASONS)[number];

/** The one sentence each withheld window carries on the public restatement. */
export const SHIP_WINDOW_WITHHELD_SENTENCES: Readonly<Record<ShipWindowWithheldCode, string>> = {
  window_before_hey_read: 'Not measured: the window began before HEY first recorded this project, so HEY cannot say what shipped in it.',
  activity_not_measured: 'Not measured: HEY counted no ship in the window, but it cannot read this project’s building, so it cannot say none shipped.',
};
