/**
 * A page's standing on one chain, and the lines every surface says about another chain, in words (multichain WP3.2,
 * CLAUDE.md "Multichain rules (2026-11-11)": D2 — the badge is held per chain; D9 — the machine surfaces stay on
 * Robinhood Chain). Moved here from the web app's `chain-words.ts` (2026-11-30, state-machine registry) so the public
 * vocabulary registry can declare the standing with the very words the pages print; the web module
 * re-exports them by chain id, and its callers are unchanged.
 *
 * Pure and import-free (`word-modules.test.ts`): a chain is named by the caller, or read from `CHAIN_NAMES`, the names
 * the switcher's marks print. Never "verified" except in "Verified Builder" (R2); "Base" and "Robinhood Chain" by name,
 * never a partnership (UI rule 16).
 */

/** The gate's states on one chain (`project_chains.catalog_state`, `projects.catalog_status` on Robinhood Chain). */
export const CHAIN_STANDINGS = ['HIDDEN_CANDIDATE', 'QUALIFIED', 'VERIFIED_BUILDER'] as const;
export type ChainStanding = (typeof CHAIN_STANDINGS)[number];

/**
 * The chains a page may be labelled with, by id, as every surface names them. A new chain joins by its own ruling: Base
 * (2026-11-30), Ethereum (2026-12-07, founder "proceed": opt-in on the machine surfaces), each a chain the machine
 * surfaces read (`MACHINE_SURFACE_CHAINS`).
 */
export const CHAIN_NAMES: Readonly<Record<number, string>> = {
  1: 'Ethereum',
  4663: 'Robinhood Chain',
  8453: 'Base',
};

/** A chain's name, or undefined for a chain HEY does not label. */
export const chainNameOf = (chainId: number): string | undefined => CHAIN_NAMES[chainId];

export type ChainStandingWords = { label: string; badge: boolean; help: string };

/** A page's standing on one chain, always naming the chain: the badge, published there, or not published there. */
export function chainStandingWordsOn(state: ChainStanding, chain: string): ChainStandingWords {
  switch (state) {
    case 'VERIFIED_BUILDER':
      return {
        label: `Verified Builder on ${chain}`,
        badge: true,
        help: `HEY's gate holds this project's building and its evidence on ${chain}. Held per chain: one chain's evidence never lends the badge on another.`,
      };
    case 'QUALIFIED':
      return {
        label: `Published on ${chain}`,
        badge: false,
        help: `HEY's gate published this project on ${chain} from its evidence there; it does not hold the Verified Builder badge on ${chain}.`,
      };
    case 'HIDDEN_CANDIDATE':
      return {
        label: `Not published on ${chain}`,
        badge: false,
        help: `HEY holds this project on ${chain} but its gate has not published it there: not a judgement about the project.`,
      };
  }
}

/** Under a chain's "Published on <chain>": the badge is not held there yet (UX-0 sign-off, 17 Nov; D2). */
export const verifiedBuilderNotYetOnChain = (chain: string): string => `Verified Builder on ${chain}: not yet`;

/** "Not measured on Base yet": the market, the Discovery Gap, Under the Radar and Still Building on another chain. */
export const notMeasuredOnChainNamed = (chain: string): string => `Not measured on ${chain} yet`;

/**
 * Why another chain's market states are absent (D7: the chain's own lines are not ruled yet): one sentence, said once.
 * Since 2026-11-30 (Base phase 4a) HEY reads Base's markets as context, so the sentence says what is not measured, not
 * that nothing is read.
 */
export const notMeasuredOnChainHelpNamed = (chain: string): string =>
  `HEY has not set ${chain}’s own market lines yet, so no market status, Discovery Gap, Under the Radar or Still Building is measured there.`;

/**
 * The beta's one line on the machine surfaces (the 2026-11-14 ruling: web first; reworded with WP3.3, 2026-11-30: Base is
 * opt-in on the API and MCP; reworded 2026-12-07, founder "proceed": Ethereum is opt-in too).
 */
export const MACHINE_SURFACES_HOME_ONLY =
  'Base and Ethereum on HEY are in beta. The API and MCP read them only where a call names their chain (8453 for Base, 1 for Ethereum); every default, each project answer and the agent contract read Robinhood Chain for now.';

/**
 * A page HEY publishes only on another chain that the scorer has not judged yet carries no activity status. Since
 * 2026-11-30 (founder, "ok buat dua-dua") such a page is scored by the same per-project rules as a Robinhood Chain page
 * (D4), so this reads only until its first score.
 */
export const ACTIVITY_NOT_SCORED_ON_CHAIN = 'Activity status not scored yet';
export const ACTIVITY_NOT_SCORED_ON_CHAIN_HELP =
  'HEY has not scored this page’s activity status yet. It shows its counted ships and its evidence on that chain until the first score.';

/**
 * Whether a page's stored activity status is a measurement HEY publishes on a chain's surfaces (founder, 2026-11-30, "ok
 * buat dua-dua"): the page is published on Robinhood Chain, or the scorer has judged it (`activityScored`, a
 * `project_score_current` row). A page published only on Base is scored by the same per-project rules (D4: one page, one
 * activity status); only a page the scorer has not reached reads {@link ACTIVITY_NOT_SCORED_ON_CHAIN}. Pure.
 */
export function chainActivityScored(row: { homePublished: boolean; activityScored?: boolean | undefined; activityStatus?: string | null | undefined }): boolean {
  return typeof row.activityStatus === 'string' && (row.homePublished || row.activityScored === true);
}

/** The additive reason a 404 carries for a page published only on another chain (2026-11-30, state-machine words). */
export const PUBLISHED_ON_ANOTHER_CHAIN = 'published_on_another_chain';

/**
 * The additive reason a not-found answer carries when HEY could not check its other chains (2026-12-06, state-machine audit
 * B-3): the answer is about Robinhood Chain only, never "nothing published" (machine rule 4).
 */
export const PUBLISHED_ELSEWHERE_NOT_READ = 'published_elsewhere_not_read';

/** The sentence beside that reason, on the API's 404s, the agent contract, `/search`, `/scan` and the bot. */
export const PUBLISHED_ELSEWHERE_NOT_READ_SENTENCE = 'That covers Robinhood Chain only: HEY could not check its other chains just now. Try again shortly.';

/** A page's standing on one chain, always naming the chain (D2: per chain, never pooled). */
export function chainStandingLabel(state: 'QUALIFIED' | 'VERIFIED_BUILDER', chain: string): string {
  return chainStandingWordsOn(state, chain).label;
}

/** `servedByApi` (2026-12-10, consistency audit B-2, additive): whether the API reads the chain; false for a chain the website alone shows. */
export type ChainPublication = { chainId: number; chain: string; standing: string; servedByApi?: boolean };

/**
 * "Published on Base. Base and Ethereum on HEY are in beta. The API and MCP read them only where a call names their chain …;
 * every default, each project answer and the agent contract read Robinhood Chain for now. The page is
 * https://…/project/x." — the standing on each chain, the beta line, and the page.
 */
export function publishedOnAnotherChainMessage(publishedOn: readonly ChainPublication[], pageUrl: string): string {
  const standings = publishedOn.map((entry) => entry.standing).join('; ');
  // A chain the website alone shows (BNB Smart Chain, Elysium): said, never "holds nothing" (2026-12-10, B-2).
  const notRead = [...new Set(publishedOn.filter((entry) => entry.servedByApi === false).map((entry) => entry.chain))];
  const apiLine = notRead.length > 0 ? ` The API does not read ${notRead.join(' or ')} yet.` : '';
  return `${standings || 'Published on another chain'}.${apiLine} ${MACHINE_SURFACES_HOME_ONLY} The page is ${pageUrl}.`;
}

/**
 * Why a page on another chain carries no activity status (`activityStatusWithheld` on `/api/projects?chain=`,
 * `status_withheld` on the scan card, `hey_status_withheld` on the builder card): the scorer has not judged it yet
 * (2026-11-30, state-machine audit #5 and #6). Read as unknown, never as a status.
 */
export const CHAIN_ACTIVITY_WITHHELD_REASONS = ['not_scored_on_chain'] as const;
export type ChainActivityWithheldReason = (typeof CHAIN_ACTIVITY_WITHHELD_REASONS)[number];

export const CHAIN_ACTIVITY_WITHHELD_WORDS: Readonly<Record<ChainActivityWithheldReason, string>> = {
  not_scored_on_chain: ACTIVITY_NOT_SCORED_ON_CHAIN,
};
