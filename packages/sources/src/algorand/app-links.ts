/**
 * Algorand application links and app-id statements in a project's own pages (2026-12-12, the Algorand groundwork; D5 for
 * Algorand). An Algorand "contract" is an application keyed by an integer app id. A project's own site or docs names its
 * app in one of two ways HEY reads:
 *
 *  - a link to an explorer's application page, on mainnet only, exact hosts: Allo (`allo.info/application/<id>`), Lora
 *    (`lora.algokit.io/mainnet/application/<id>`) and Pera's explorer (`explorer.perawallet.app/application/<id>`). A
 *    testnet host (`testnet.allo.info`, `testnet.explorer.perawallet.app`) or Lora's `/testnet/`, `/localnet/` or
 *    `/fnet/` path names nothing. Kept as the canonical `https://allo.info/application/<id>` (the registry's explorer).
 *  - a statement in the page's own text: "App ID: <n>", "app id <n>", "Application ID #<n>", "appId = <n>".
 *
 * An identifier only: HEY never fetches an explorer. A page naming more than ten app ids is a list of other people's apps
 * and adds none (the site read's rule on every chain). An app id is a positive integer of at most 20 digits (a uint64); an
 * id under 1,000 is never an app HEY reads (the chain's first apps, long deleted). Pure: no network.
 */
export const ALGORAND_EXPLORER_HOSTS: ReadonlySet<string> = new Set(['allo.info', 'lora.algokit.io', 'explorer.perawallet.app']);

/** The canonical page HEY stores an Algorand app link as: Allo's application page (the registry's explorer). */
export const ALGORAND_CANONICAL_APP_PAGE = 'https://allo.info/application/';

/** The smallest app id HEY reads, and the largest a uint64 holds. */
const MIN_APP_ID = 1_000n;
const MAX_APP_ID = 18_446_744_073_709_551_615n;

/** An app id as HEY keeps it (a decimal string with no leading zero), or undefined when the text is not one. */
export function algorandAppIdOf(raw: string | number | bigint): string | undefined {
  const text = String(raw).trim();
  if (!/^[1-9][0-9]{0,19}$/.test(text)) return undefined;
  const value = BigInt(text);
  return value >= MIN_APP_ID && value <= MAX_APP_ID ? text : undefined;
}

/** The app an Algorand explorer link names (mainnet only), as the canonical Allo URL and the app id; undefined otherwise. */
export function algorandAppLink(url: string): { url: string; appId: string } | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!ALGORAND_EXPLORER_HOSTS.has(host)) return undefined;
  const path = host === 'lora.algokit.io' ? /^\/mainnet\/application\/([0-9]+)(?:\/|$)/ : /^\/application\/([0-9]+)(?:\/|$)/;
  const match = path.exec(parsed.pathname);
  const appId = match?.[1] ? algorandAppIdOf(match[1]) : undefined;
  if (!appId) return undefined;
  return { url: `${ALGORAND_CANONICAL_APP_PAGE}${appId}`, appId };
}

/** An app-id statement in prose: "App ID: 123456", "Application ID #123456", "appId = 123456", "app id 123456". */
const APP_ID_STATEMENT = /\bapp(?:lication)?[\s_-]?id\b\s*(?:[:#=]|is)?\s*#?\s*([0-9]{4,20})\b/gi;

/** The app ids a page's own text states, in page order, once each, at most `limit` (+1 to tell a list). */
export function algorandAppIdStatementsIn(text: string, limit = 11): string[] {
  const ids: string[] = [];
  for (const match of text.matchAll(APP_ID_STATEMENT)) {
    const appId = algorandAppIdOf(match[1]!);
    if (!appId || ids.includes(appId)) continue;
    ids.push(appId);
    if (ids.length >= limit) break;
  }
  return ids;
}
