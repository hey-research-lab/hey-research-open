import { decodeSolanaAddress } from './base58';

/**
 * Solana's explorer links and base58 in text (2026-12-01, the Solana groundwork, S2: the shared surfaces learn base58
 * where Solana reaches them).
 *
 * Every EVM link reader (`explorerContractLink`, the Base explorer pattern, the SQL `substring(url from '0x…')` parsers)
 * lower-cases a `0x` address and never sees a Solana link. These readers are their Solana twins: they keep case, because
 * case is meaning in base58, and accept only text that decodes to 32 bytes. Nothing in the EVM harvest, screening or
 * search calls them: a Solana page does not exist until its dark phase opens, and the readers that will call them are
 * Solana's own.
 *
 * Pure: no network.
 */

/** The explorers a project's site links a Solana program or account on: exact hosts, `www.` allowed. */
export const SOLANA_EXPLORER_HOSTS: ReadonlySet<string> = new Set(['solscan.io', 'explorer.solana.com', 'solana.fm']);

/** The canonical page HEY stores a Solana account link as: Solscan's account page (the registry's explorer). */
export const SOLANA_CANONICAL_EXPLORER = 'https://solscan.io/account/';

/**
 * The account a Solana explorer link names, as the canonical Solscan account URL and the base58 id with its case kept;
 * undefined for any other link. `solscan.io/account/<id>` and `/token/<id>`, `explorer.solana.com/address/<id>`,
 * `solana.fm/address/<id>`. A link with a `cluster` other than mainnet (`?cluster=devnet`, `testnet`) is not mainnet and
 * names nothing.
 */
export function solanaExplorerAccountLink(url: string): { url: string; id: string } | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!SOLANA_EXPLORER_HOSTS.has(host)) return undefined;
  const cluster = parsed.searchParams.get('cluster');
  if (cluster !== null && cluster !== '' && cluster !== 'mainnet' && cluster !== 'mainnet-beta') return undefined;
  const path = host === 'solscan.io' ? /^\/(?:account|token)\/([1-9A-HJ-NP-Za-km-z]{32,44})(?:\/|$)/ : /^\/address\/([1-9A-HJ-NP-Za-km-z]{32,44})(?:\/|$)/;
  const match = path.exec(parsed.pathname);
  const id = match?.[1];
  if (!id || !decodeSolanaAddress(id)) return undefined;
  return { url: `${SOLANA_CANONICAL_EXPLORER}${id}`, id };
}

/** The Solana explorer links among a page's anchors, deduplicated by id in the order found, at most `limit`. */
export function solanaExplorerLinksIn(hrefs: readonly string[], limit = 10): { url: string; id: string }[] {
  const seen = new Set<string>();
  const links: { url: string; id: string }[] = [];
  for (const href of hrefs) {
    const link = solanaExplorerAccountLink(href);
    if (!link || seen.has(link.id)) continue;
    seen.add(link.id);
    links.push(link);
    if (links.length >= limit) break;
  }
  return links;
}

const BASE58_RUN = /(?<![1-9A-HJ-NP-Za-km-z])[1-9A-HJ-NP-Za-km-z]{32,44}(?![1-9A-HJ-NP-Za-km-z])/g;

/**
 * The Solana addresses a text names, case-sensitively (S2: the site screening's base58 pass). The EVM screening lower-
 * cases a whole page before it looks for a `0x` contract; base58 must be read on the page as written, so this reads the
 * raw text. Each run of base58 characters of a Solana address's length is kept only when it decodes to 32 bytes —
 * a long word, a hash in hex (it has a 0) or a run of 45 or more never is. Deduplicated in order, at most `limit`.
 */
export function solanaAddressesNamedIn(text: string, limit = 50): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(BASE58_RUN)) {
    const id = match[0];
    if (seen.has(id) || !decodeSolanaAddress(id)) continue;
    seen.add(id);
    found.push(id);
    if (found.length >= limit) break;
  }
  return found;
}
